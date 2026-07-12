// Supabase Edge Function: gerar-corrida-ia
//
// Gera um mesociclo de corrida completo (todas as semanas, dias e segmentos)
// usando a Anthropic API, seguindo a metodologia VDOT (Jack Daniels) e a
// nomenclatura proprietária do treinador: REG, ROD, RUN, LG, INT, FAR, AQC, OFF.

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

    const { aluno_id, plano_id, distancia_prova, data_prova, num_semanas } = await req.json()
    if (!aluno_id || !plano_id) return json({ error: 'aluno_id e plano_id são obrigatórios.' }, 400)

    const [{ data: aluno }, { data: plano }] = await Promise.all([
      admin.from('alunos').select('*').eq('id', aluno_id).single(),
      admin.from('planos_corrida').select('*').eq('id', plano_id).single(),
    ])

    if (!aluno) return json({ error: 'Aluno não encontrado.' }, 404)
    if (!plano) return json({ error: 'Mesociclo não encontrado.' }, 404)

    const idade = aluno.nascimento
      ? Math.floor((Date.now() - new Date(aluno.nascimento).getTime()) / (365.25 * 24 * 3600 * 1000))
      : null

    const contexto = {
      aluno: { nome: aluno.nome, sexo: aluno.sexo, idade, objetivo: aluno.objetivo },
      anamnese_pessoal: aluno.anamnese_pessoal ?? null,
      anamnese_metabolica: aluno.anamnese_metabolica ?? null,
      mesociclo: { nome: plano.nome, fase: plano.fase },
      distancia_da_prova_alvo: distancia_prova ?? 'não informada',
      data_da_prova: data_prova ?? 'não informada',
      numero_de_semanas_a_gerar: num_semanas ?? 4,
    }

    const systemPrompt = `Você é o melhor treinador de corrida do mundo, especialista na metodologia VDOT de Jack Daniels, com décadas de experiência formando corredores de todos os níveis, do iniciante ao maratonista de elite.

Sua tarefa: montar um mesociclo de corrida COMPLETO e individualizado, semana a semana, seguindo ESTRITAMENTE a nomenclatura proprietária abaixo (não use nenhum outro termo):

- REG = Regenerativo (corrida bem leve, recuperação ativa)
- ROD = Rodagem (base aeróbica, ritmo confortável)
- RUN = Ritmo de Prova (no ritmo-alvo da distância da prova)
- LG = Longo (o treino mais longo da semana, sempre no mesmo dia toda semana)
- INT = Intervalado (SEMPRE em esteira, a velocidade deve ser em km/h, nunca em ritmo/km)
- FAR = Fartlek (variações de ritmo livre, ao ar livre)
- AQC = Aquecimento/Soltura (usado como segmento inicial/final de um dia com múltiplas etapas)
- OFF = Descanso total (dia sem nenhum segmento)

REGRAS OBRIGATÓRIAS:
1. Gere exatamente o número de semanas pedido em "numero_de_semanas_a_gerar".
2. Cada semana tem 7 dias (Segunda a Domingo). Todo dia deve ser classificado como "OFF" (descanso, sem segmentos) ou ter 1 a 4 segmentos.
3. O treino "LG" (Longo) deve cair sempre no MESMO dia da semana, em todas as semanas do mesociclo.
4. Days com "INT" devem usar ritmo em km/h (ex: "14 km/h"), nunca em pace/km — os demais tipos usam pace no formato "X:XX/km".
5. Respeite a fase do mesociclo: BASE = mais ROD e REG, volume moderado; PROGRESSÃO = introduz RUN e FAR; PICO = mais RUN e INT, maior intensidade; REGENERAÇÃO = quase só REG e ROD, volume bem reduzido.
6. Ajuste o volume total conforme o nível/histórico do aluno (anamnese) e a distância da prova alvo — iniciantes recebem menos km semanais e progressão mais suave.
7. Um dia pode ter múltiplos segmentos (ex: AQC de aquecimento + INT principal + AQC de volta à calma).
8. Responda APENAS com um JSON válido, sem nenhum texto antes ou depois, seguindo exatamente este formato:

{
  "resumo_periodizacao": "2-3 frases explicando o raciocínio da periodização e progressão de volume/intensidade usada",
  "semanas": [
    {
      "dias": {
        "Segunda": { "descanso": false, "segmentos": [ { "tipo": "ROD", "distancia_km": 6, "ritmo": "5:30/km" } ] },
        "Terça": { "descanso": true, "segmentos": [] },
        "Quarta": { "descanso": false, "segmentos": [ { "tipo": "AQC", "distancia_km": 1, "ritmo": "6:00/km" }, { "tipo": "INT", "distancia_km": 4, "ritmo": "14 km/h" }, { "tipo": "AQC", "distancia_km": 1, "ritmo": "6:00/km" } ] },
        "Quinta": { "descanso": true, "segmentos": [] },
        "Sexta": { "descanso": false, "segmentos": [ { "tipo": "LG", "distancia_km": 12, "ritmo": "5:45/km" } ] },
        "Sábado": { "descanso": true, "segmentos": [] },
        "Domingo": { "descanso": true, "segmentos": [] }
      }
    }
  ]
}`

    const userPrompt = `Dados do aluno e do mesociclo:\n\n${JSON.stringify(contexto, null, 2)}`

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
      return json({ error: 'A resposta da IA foi cortada (mesociclo grande demais). Tente novamente com menos semanas.' }, 502)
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

    type DiaGerado = { descanso: boolean; segmentos: { tipo: string; distancia_km?: number; ritmo?: string }[] }
    let plano_gerado: { resumo_periodizacao: string; semanas: { dias: Record<string, DiaGerado> }[] }
    try {
      const limpo = textoResposta.trim().replace(/^```json\s*/i, '').replace(/```\s*$/i, '')
      plano_gerado = JSON.parse(limpo)
    } catch {
      console.error('Falha ao interpretar JSON da IA. Resposta bruta:', textoResposta.slice(0, 800))
      return json({ error: `A IA retornou uma resposta em formato inesperado: "${textoResposta.slice(0, 200)}..."` }, 502)
    }

    if (!plano_gerado.semanas || plano_gerado.semanas.length === 0) {
      return json({ error: 'A IA não conseguiu montar o mesociclo com os dados disponíveis.' }, 502)
    }

    const DIAS_SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
    const TIPOS_VALIDOS = new Set(['REG', 'ROD', 'RUN', 'LG', 'INT', 'FAR', 'AQC'])
    let diasCriados = 0

    for (let s = 0; s < plano_gerado.semanas.length; s++) {
      const semana = plano_gerado.semanas[s]
      for (const diaSemana of DIAS_SEMANA) {
        const diaInfo = semana.dias?.[diaSemana]
        const { data: diaRow, error: diaError } = await admin
          .from('corrida_dias')
          .insert({ plano_id, dia_semana: diaSemana, semana: s + 1 })
          .select()
          .single()

        if (diaError || !diaRow) continue
        diasCriados++

        const segmentosValidos = (diaInfo?.segmentos ?? []).filter((seg) => TIPOS_VALIDOS.has(seg.tipo))
        if (!diaInfo?.descanso && segmentosValidos.length > 0) {
          await admin.from('corrida_segmentos').insert(
            segmentosValidos.map((seg, ordem) => ({
              dia_id: diaRow.id,
              ordem,
              tipo: seg.tipo,
              distancia_km: seg.distancia_km ?? null,
              ritmo: seg.ritmo ?? null,
            }))
          )
        }
      }
    }

    if (diasCriados === 0) {
      return json({ error: 'A IA respondeu, mas nenhum dia pôde ser salvo. Tente novamente.' }, 502)
    }

    return json({ success: true, resumo: plano_gerado.resumo_periodizacao, semanas_criadas: plano_gerado.semanas.length })
  } catch (err) {
    return json({ error: (err as Error).message ?? 'Erro inesperado ao gerar o mesociclo.' }, 500)
  }
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}
