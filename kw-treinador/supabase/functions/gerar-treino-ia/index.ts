// Supabase Edge Function: gerar-treino-ia
//
// Gera uma prescrição de treino completa (Treino A, B, C...) com periodização
// individualizada, usando a Anthropic API, a partir de TODOS os dados já
// cadastrados do aluno: avaliação postural, anamneses, objetivo, fase do
// mesociclo, e a Biblioteca de Exercícios real do treinador (só usa
// exercícios que o treinador já cadastrou, nunca inventa).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
    const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY')
    if (!GEMINI_API_KEY) return json({ error: 'GEMINI_API_KEY não configurada nos segredos da função.' }, 500)

    const authHeader = req.headers.get('Authorization') ?? ''
    const callerClient = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: callerData, error: callerError } = await callerClient.auth.getUser()
    if (callerError || !callerData.user) return json({ error: 'Não autenticado.' }, 401)

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

    const { data: callerProfile } = await admin.from('profiles').select('role').eq('id', callerData.user.id).single()
    if (callerProfile?.role !== 'trainer') return json({ error: 'Apenas treinadores podem usar esta função.' }, 403)

    const { aluno_id, plano_id } = await req.json()
    if (!aluno_id || !plano_id) return json({ error: 'aluno_id e plano_id são obrigatórios.' }, 400)

    const [
      { data: aluno, error: alunoError },
      { data: plano, error: planoError },
      { data: avaliacao },
      { data: biblioteca, error: bibliotecaError },
    ] = await Promise.all([
      admin.from('alunos').select('*').eq('id', aluno_id).single(),
      admin.from('planos').select('*').eq('id', plano_id).single(),
      admin.from('avaliacoes').select('*').eq('aluno_id', aluno_id).order('data', { ascending: false }).limit(1).maybeSingle(),
      admin.from('exercicios').select('id, nome, categoria, desvios_posturais').eq('trainer_id', callerData.user.id),
    ])

    if (alunoError) return json({ error: `Erro ao buscar aluno: ${alunoError.message}` }, 500)
    if (planoError) return json({ error: `Erro ao buscar plano: ${planoError.message}` }, 500)
    if (bibliotecaError) return json({ error: `Erro ao buscar Biblioteca de Exercícios: ${bibliotecaError.message}` }, 500)

    if (!aluno) return json({ error: 'Aluno não encontrado.' }, 404)
    if (!plano) return json({ error: 'Plano não encontrado.' }, 404)
    if (!biblioteca || biblioteca.length === 0) {
      return json({
        error: `Nenhum exercício encontrado na sua Biblioteca para este usuário (trainer_id: ${callerData.user.id}). Confira em Supabase → Table Editor → exercicios se a coluna trainer_id dos seus exercícios cadastrados bate com esse ID — se você usa mais de uma conta de treinador, pode ser um cadastro em conta diferente da que está logada agora.`,
      }, 400)
    }

    const idade = aluno.nascimento
      ? Math.floor((Date.now() - new Date(aluno.nascimento).getTime()) / (365.25 * 24 * 3600 * 1000))
      : null

    const CATEGORIAS_RESISTIDOS = new Set(['Abdômen', 'Bíceps', 'Dorsal', 'Glúteo', 'Isquiotibiais', 'Deltoides', 'Panturrilha', 'Peito', 'Quadríceps', 'Tríceps'])
    function tipoDaCategoria(categoria: string): string {
      if (CATEGORIAS_RESISTIDOS.has(categoria)) return 'Resistidos'
      if (categoria === 'Core' || categoria === 'Respiratório') return 'Respiratório/Core'
      return categoria
    }
    const ORDEM_SECOES = ['Alongamento', 'Liberação Miofascial', 'Mobilidade', 'Respiratório/Core', 'Resistidos', 'Funcional', 'Aeróbico']

    const contexto = {
      aluno: {
        nome: aluno.nome,
        sexo: aluno.sexo,
        idade,
        objetivo: aluno.objetivo,
      },
      anamnese_pessoal: aluno.anamnese_pessoal ?? null,
      anamnese_metabolica: aluno.anamnese_metabolica ?? null,
      avaliacao_mais_recente: avaliacao
        ? {
            data: avaliacao.data,
            peso_kg: avaliacao.peso,
            altura_cm: avaliacao.altura,
            percentual_gordura: avaliacao.percentual_gordura,
            padrao_postural: avaliacao.padrao_postural,
            achados_posturais: avaliacao.avaliacao_postural,
            observacoes_postura: avaliacao.observacoes_postura,
            observacoes_gerais: avaliacao.observacoes,
          }
        : null,
      mesociclo: {
        nome: plano.nome,
        objetivo: plano.objetivo,
        fase: plano.fase,
        data_inicio: plano.data_inicio,
        data_fim: plano.data_fim,
      },
      biblioteca_de_exercicios_disponiveis: biblioteca.map((e: { id: string; nome: string; categoria: string; desvios_posturais: string | null }) => ({
        id: e.id,
        nome: e.nome,
        categoria: e.categoria,
        tipo_secao: tipoDaCategoria(e.categoria),
        desvios_posturais_trabalhados: e.desvios_posturais,
      })),
    }

    const systemPrompt = `Você é um especialista em prescrição de treino de musculação, com formação em biomecânica e fisiologia do exercício, seguindo princípios de treinamento baseados em evidência (volume, intensidade, frequência, RIR/Repetições em Reserva, periodização).

Sua tarefa: montar uma prescrição de treino COMPLETA e individualizada para o aluno descrito, dividida em treinos (Treino A, Treino B, Treino C...), considerando:
- Objetivo do aluno, sexo, idade
- Nível de experiência do aluno (campo "nivel" dentro de "anamnese_pessoal": Iniciante, Intermediário ou Avançado):
  * Iniciante: menos exercícios por treino (no mínimo do intervalo permitido), movimentos mais simples e multiarticulares, evite técnicas avançadas, RIR mais alto (mais longe da falha) para priorizar aprendizado motor
  * Intermediário: volume moderado, pode incluir 1-2 técnicas avançadas por treino quando fizer sentido
  * Avançado: pode usar volume maior (perto do máximo do intervalo permitido), maior variedade de exercícios e uso mais liberal de técnicas avançadas
- Achados da avaliação postural (priorize exercícios da biblioteca cujo campo "desvios_posturais_trabalhados" combine com os achados do aluno)
- Anamnese pessoal e metabólica/nutricional (restrições, limitações, histórico)
- Fase do mesociclo (Base = volume moderado e RIR mais alto ~3-4; Progressão = RIR ~2-3; Pico = intensidade alta e RIR baixo ~0-1; Regeneração = volume e intensidade reduzidos, RIR alto ~4-5)

DIVISÃO DE TREINO (escolha automaticamente a mais adequada):
- Analise objetivo, frequência semanal implícita no nível/rotina do aluno e experiência para decidir entre AB, ABC, ABCD ou ABCDE.
- Iniciantes com pouca disponibilidade: prefira AB ou ABC (full body ou upper/lower simples).
- Intermediários/avançados com boa disponibilidade e objetivo de hipertrofia: ABCD ou ABCDE (divisão por grupo muscular) costuma ser mais adequado.
- Isso é apenas uma sugestão inicial — o treinador poderá editar, adicionar ou remover treinos livremente depois.

ESTRUTURA OBRIGATÓRIA DE CADA TREINO (seções, nesta ordem exata):
1. Alongamento
2. Liberação Miofascial — inclua exercícios desta seção APENAS se a anamnese ou avaliação indicar necessidade (ex: dor lombar, tensão muscular, relatos de rigidez, aderências, pontos de gatilho)
3. Mobilidade — inclua apenas quando fizer sentido pela avaliação/objetivo do aluno (ex: limitação de amplitude, rigidez articular)
4. Resistidos — seção principal, sempre presente
5. Funcional — inclua apenas quando o objetivo, nível ou anamnese do aluno indicar necessidade (ex: objetivo de performance esportiva, condicionamento geral, estabilidade/core avançado)
6. Aeróbico — inclua apenas quando o objetivo do aluno envolver emagrecimento, condicionamento cardiovascular, ou for indicado pela anamnese metabólica

Cada exercício da biblioteca já vem com o campo "tipo_secao" indicando a qual dessas seções ele pertence — use esse campo para classificar corretamente, não tente adivinhar pela categoria.

REGRAS OBRIGATÓRIAS:
1. Use APENAS exercícios da lista "biblioteca_de_exercicios_disponiveis" fornecida — nunca invente exercícios nem IDs. Use o campo "id" exatamente como fornecido.
2. A seção "Resistidos" de cada treino deve ter entre 5 e 8 exercícios. As demais seções, quando incluídas, devem ter no máximo 2 exercícios cada — inclua-as apenas quando genuinamente necessário, não em todo treino.
3. Monte entre 2 e 4 treinos (ex: Treino A, B, C), de acordo com a divisão escolhida.
4. Seja conciso: "observacoes" deve ter no máximo 8 palavras ou ficar vazio ("").
5. Cada exercício prescrito deve incluir: exercicio_id, series (número), repeticoes (ex: "8-12"), rir (número de 0 a 5, como texto), descanso (formato mm:ss, obrigatório), tecnicas_avancadas (array de ids da lista abaixo, ou array vazio — nunca invente ids, use apenas em exercícios da seção Resistidos, e no máximo em metade dos exercícios de cada treino), observacoes (opcional, curta).
6. Técnicas avançadas disponíveis (use o "id" exatamente como está aqui): pico_contracao (Pico de Contração), rest_pause (Rest-Pause), drop_set (Drop Set), bi_set (Bi-Set), tri_set (Tri-Set), fst7 (FST-7), cluster_set (Cluster Set), repeticoes_parciais (Repetições Parciais), isometria (Isometria), negativas (Negativas/Excêntricas), pre_exaustao (Pré-Exaustão), pos_exaustao (Pós-Exaustão), vinte_e_uns (21's), superlento (Superlento/Tempo Controlado). Use com moderação, e apenas quando o nível do aluno permitir.
7. Responda APENAS com um JSON válido, compacto, sem espaçamento desnecessário, sem nenhum texto antes ou depois, seguindo exatamente este formato:

{
  "resumo_periodizacao": "2-3 frases explicando a divisão escolhida (ex: ABCD) e o raciocínio da periodização usada (volume, intensidade, frequência, progressão)",
  "treinos": [
    {
      "nome": "Treino A · Peito e Tríceps",
      "dias_semana": "Seg, Qui",
      "exercicios": [
        { "exercicio_id": "uuid-real-da-biblioteca", "series": 4, "repeticoes": "8-12", "rir": "2", "descanso": "01:00", "tecnicas_avancadas": [], "observacoes": "" }
      ]
    }
  ]
}`

    const userPrompt = `Dados do aluno para a prescrição:\n\n${JSON.stringify(contexto, null, 2)}`

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 55000)

    let resposta: Response
    try {
      resposta = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: userPrompt }] }],
            systemInstruction: { parts: [{ text: systemPrompt }] },
            generationConfig: {
              responseMimeType: 'application/json',
              maxOutputTokens: 16000,
              thinkingConfig: { thinkingLevel: 'low' },
            },
          }),
          signal: controller.signal,
        }
      )
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        return json({ error: 'A IA demorou demais para responder (mais de 55 segundos). Tente novamente.' }, 504)
      }
      return json({ error: `Erro de rede ao consultar a IA: ${(err as Error).message}` }, 502)
    } finally {
      clearTimeout(timeoutId)
    }

    if (!resposta.ok) {
      const erroTexto = await resposta.text()
      console.error('Erro da Gemini API:', resposta.status, erroTexto)
      return json({ error: `Erro ao consultar a IA (${resposta.status}): ${erroTexto.slice(0, 400)}` }, 502)
    }

    const respostaJson = await resposta.json()
    const candidato = respostaJson.candidates?.[0]

    if (candidato?.finishReason === 'MAX_TOKENS') {
      console.error('Resposta da IA foi cortada por atingir o limite de tokens. Uso:', JSON.stringify(respostaJson.usageMetadata))
      return json({ error: 'A resposta da IA foi cortada (ficou grande demais). Tente novamente — se persistir, reduza o número de exercícios pedidos.' }, 502)
    }

    if (candidato?.finishReason && candidato.finishReason !== 'STOP') {
      console.error('Finish reason inesperado da IA:', candidato.finishReason, JSON.stringify(respostaJson).slice(0, 500))
      return json({ error: `A IA interrompeu a resposta por um motivo inesperado (${candidato.finishReason}). Tente novamente.` }, 502)
    }

    const textoResposta = (candidato?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('')

    if (!textoResposta) {
      console.error('Resposta vazia da IA:', JSON.stringify(respostaJson).slice(0, 500))
      return json({ error: 'A IA retornou uma resposta vazia. Tente novamente.' }, 502)
    }

    let plano_gerado: {
      resumo_periodizacao: string
      treinos: { nome: string; dias_semana?: string; exercicios: { exercicio_id: string; series: number; repeticoes: string; rir?: string; descanso: string; tecnicas_avancadas?: string[]; observacoes?: string }[] }[]
    }
    try {
      const limpo = textoResposta.trim().replace(/^```json\s*/i, '').replace(/```\s*$/i, '')
      plano_gerado = JSON.parse(limpo)
    } catch {
      console.error('Falha ao interpretar JSON da IA. Resposta bruta:', textoResposta.slice(0, 800))
      return json({ error: `A IA retornou uma resposta em formato inesperado: "${textoResposta.slice(0, 200)}..."` }, 502)
    }

    if (!plano_gerado.treinos || plano_gerado.treinos.length === 0) {
      return json({ error: 'A IA não conseguiu montar treinos com os dados disponíveis.' }, 502)
    }

    // Comparação tolerante (maiúsculas/minúsculas e espaços) — evita perder
    // exercícios válidos por causa de uma pequena diferença de formatação do id
    const idsValidos = new Map(biblioteca.map((e: { id: string }) => [e.id.trim().toLowerCase(), e.id]))
    const secaoDoExercicio = new Map(biblioteca.map((e: { id: string; categoria: string }) => [e.id, tipoDaCategoria(e.categoria)]))
    const tecnicasValidas = new Set([
      'pico_contracao', 'rest_pause', 'drop_set', 'bi_set', 'tri_set', 'fst7', 'cluster_set',
      'repeticoes_parciais', 'isometria', 'negativas', 'pre_exaustao', 'pos_exaustao', 'vinte_e_uns', 'superlento',
    ])

    let treinosCriados = 0
    let exerciciosIgnorados = 0

    for (const treino of plano_gerado.treinos) {
      const exerciciosValidos = (treino.exercicios ?? [])
        .map((ex) => ({ ...ex, exercicio_id: idsValidos.get(String(ex.exercicio_id ?? '').trim().toLowerCase()) }))
        .filter((ex): ex is typeof ex & { exercicio_id: string } => {
          if (!ex.exercicio_id) {
            exerciciosIgnorados++
            return false
          }
          return true
        })
        .sort((a, b) => {
          const secaoA = ORDEM_SECOES.indexOf(secaoDoExercicio.get(a.exercicio_id) ?? '')
          const secaoB = ORDEM_SECOES.indexOf(secaoDoExercicio.get(b.exercicio_id) ?? '')
          return (secaoA === -1 ? 99 : secaoA) - (secaoB === -1 ? 99 : secaoB)
        })

      if (exerciciosValidos.length === 0) continue

      const { data: novoTreino, error: treinoError } = await admin
        .from('treinos')
        .insert({
          plano_id,
          aluno_id,
          trainer_id: callerData.user.id,
          nome: treino.nome,
          dias_semana: treino.dias_semana ?? null,
          objetivo: aluno.objetivo ?? null,
        })
        .select()
        .single()

      if (treinoError || !novoTreino) continue

      const { error: itensError } = await admin.from('treino_exercicios').insert(
        exerciciosValidos.map((ex, i) => ({
          treino_id: novoTreino.id,
          exercicio_id: ex.exercicio_id,
          ordem: i,
          series: String(ex.series ?? ''),
          repeticoes: ex.repeticoes ?? '',
          rir: ex.rir ?? '',
          descanso: ex.descanso ?? '',
          tecnicas_avancadas: (ex.tecnicas_avancadas ?? []).filter((t) => tecnicasValidas.has(t)).join(','),
          observacoes: ex.observacoes ?? null,
        }))
      )

      if (!itensError) treinosCriados++
    }

    if (treinosCriados === 0) {
      return json({
        error: `A IA respondeu, mas nenhum treino pôde ser salvo (${exerciciosIgnorados} exercício(s) sugerido(s) não correspondiam à sua Biblioteca). Tente novamente — se persistir, cadastre mais exercícios na Biblioteca antes de gerar.`,
      }, 502)
    }

    return json({ success: true, resumo: plano_gerado.resumo_periodizacao, treinos_criados: treinosCriados })
  } catch (err) {
    return json({ error: (err as Error).message ?? 'Erro inesperado ao gerar a prescrição.' }, 500)
  }
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}
