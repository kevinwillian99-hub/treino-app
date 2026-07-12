import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { Card, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { maskTelefone } from '@/lib/masks'
import { criarAluno } from '@/lib/alunos'
import { supabase } from '@/lib/supabase'
import type { Modalidade, TipoOnline, TipoAluno, Plano, StatusAluno, MetaCorrida } from '@/types'

const diasSemana = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']

export function NovoAluno() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [etapa, setEtapa] = useState<'dados' | 'pessoal' | 'metabolica'>('dados')

  // Anamneses — modelo provisório (o padrão definitivo será enviado depois)
  const [anamnesePessoal, setAnamnesePessoal] = useState('')
  const [nivelExperiencia, setNivelExperiencia] = useState<'Iniciante' | 'Intermediário' | 'Avançado' | ''>('')
  const [anamneseMetabolica, setAnamneseMetabolica] = useState('')

  // Dados pessoais
  const [nome, setNome] = useState('')
  const [sexo, setSexo] = useState('')
  const [nascimento, setNascimento] = useState('')
  const [telefone, setTelefone] = useState('')
  const [email, setEmail] = useState('')
  const [endereco, setEndereco] = useState('')
  const [objetivo, setObjetivo] = useState('')
  const [observacoes, setObservacoes] = useState('')

  // Modalidade e dependentes
  const [modalidade, setModalidade] = useState<Modalidade | ''>('')
  const [tipoOnline, setTipoOnline] = useState<TipoOnline | ''>('')
  const [plano, setPlano] = useState<Plano | ''>('')
  const [preco, setPreco] = useState('')
  const [status, setStatus] = useState<StatusAluno>('Ativo')
  const [meta, setMeta] = useState<MetaCorrida | ''>('')
  const [diasSelecionados, setDiasSelecionados] = useState<string[]>([])
  const [horario, setHorario] = useState('')
  const [professor, setProfessor] = useState('')
  const [unidade, setUnidade] = useState('')

  // Tipo de aluno
  const [tipo, setTipo] = useState<TipoAluno>('Individual')
  const [aluno2Nome, setAluno2Nome] = useState('')
  const [aluno2Email, setAluno2Email] = useState('')
  const [familiares, setFamiliares] = useState<string[]>([''])
  const [familiaPaga, setFamiliaPaga] = useState<'sim' | 'nao'>('sim')

  function toggleDia(dia: string) {
    setDiasSelecionados((prev) =>
      prev.includes(dia) ? prev.filter((d) => d !== dia) : [...prev, dia]
    )
  }

  const ETAPAS: { id: typeof etapa; label: string }[] = [
    { id: 'dados', label: 'Dados' },
    { id: 'pessoal', label: 'Anamnese Pessoal' },
    { id: 'metabolica', label: 'Anamnese Metabólica/Nutricional' },
  ]
  const indiceEtapa = ETAPAS.findIndex((e) => e.id === etapa)
  const ultimaEtapa = indiceEtapa === ETAPAS.length - 1

  function irProximaEtapa() {
    if (etapa === 'dados' && !modalidade) {
      setError('Selecione a modalidade antes de continuar.')
      return
    }
    setError(null)
    setEtapa(ETAPAS[indiceEtapa + 1].id)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!ultimaEtapa) {
      irProximaEtapa()
      return
    }
    setError(null)

    if (!modalidade) {
      setError('Selecione a modalidade.')
      setEtapa('dados')
      return
    }
    if (!tipoOnline) {
      setError('Selecione o Tipo de Consultoria.')
      setEtapa('dados')
      return
    }

    setLoading(true)

    const { data: existentes } = await supabase
      .from('alunos')
      .select('nome, email')
      .eq('email', email)

    if (existentes && existentes.length > 0) {
      const duplicado = existentes[0]
      setError(`Já existe um aluno (${duplicado.nome}) cadastrado com esse e-mail.`)
      setLoading(false)
      return
    }

    const isento = tipo === 'Parceria' || (tipo === 'Família' && familiaPaga === 'nao')

    try {
      const resultado = await criarAluno({
        nome,
        sexo: sexo || null,
        nascimento: nascimento || null,
        telefone: telefone,
        email,
        endereco,
        objetivo,
        observacoes,
        modalidade,
        tipo,
        plano: plano || null,
        preco: isento ? 0 : Number(preco || 0),
        status,
        isento,
        meta: (tipoOnline === 'Corrida' || tipoOnline === 'Híbrido') ? meta || null : null,
        tipo_online: tipoOnline || null,
        dias_semana: modalidade === 'Presencial' ? diasSelecionados : null,
        horario: modalidade === 'Presencial' ? horario : null,
        professor: modalidade === 'Presencial' ? professor : null,
        unidade: modalidade === 'Presencial' ? unidade : null,
        anamnese_pessoal: (anamnesePessoal.trim() || nivelExperiencia)
          ? { nivel: nivelExperiencia || null, observacoes: anamnesePessoal.trim() || null }
          : null,
        anamnese_metabolica: anamneseMetabolica.trim() ? { observacoes: anamneseMetabolica.trim() } : null,
      })
      if (resultado?.avisoEmail) {
        alert(resultado.avisoEmail)
      }
      // Fluxo: após cadastrar o aluno, só salva e volta pra lista de alunos.
      // A Avaliação Postural agora é iniciada manualmente, de dentro de um Plano de Treino.
      navigate('/treinador/alunos')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold">Novo Aluno</h1>
        <p className="text-sm text-white/40">
          Ao salvar, o acesso é criado automaticamente e o aluno recebe o e-mail de boas-vindas.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="flex gap-6 overflow-x-auto border-b border-graphite-200 scrollbar-thin">
          {ETAPAS.map((et, i) => (
            <button
              type="button"
              key={et.id}
              onClick={() => setEtapa(et.id)}
              className={`relative flex-shrink-0 whitespace-nowrap pb-2.5 text-sm font-semibold transition-colors hover:text-gold/80 ${
                et.id === etapa
                  ? 'text-gold'
                  : i < indiceEtapa
                  ? 'text-white/60'
                  : 'text-white/40'
              }`}
            >
              {et.label}
              {et.id === etapa && (
                <span className="absolute -bottom-px left-0 h-0.5 w-full bg-gold" />
              )}
            </button>
          ))}
        </div>

        {etapa === 'dados' && (
        <>
        <Card>
          <CardHeader>
            <CardTitle>Dados Pessoais</CardTitle>
          </CardHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} required />
            <Input
              label="E-mail"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Select label="Sexo" value={sexo} onChange={(e) => setSexo(e.target.value)}>
              <option value="">Selecione</option>
              <option value="Masculino">Masculino</option>
              <option value="Feminino">Feminino</option>
              <option value="Outro">Outro</option>
            </Select>
            <Input
              label="Nascimento"
              type="date"
              value={nascimento}
              onChange={(e) => setNascimento(e.target.value)}
            />
            <Input
              label="Telefone"
              value={telefone}
              onChange={(e) => setTelefone(maskTelefone(e.target.value))}
              placeholder="(81) 99999-9999"
            />
            <Input
              label="Endereço"
              value={endereco}
              onChange={(e) => setEndereco(e.target.value)}
              className="sm:col-span-2"
            />
            <Select
              label="Objetivo"
              value={objetivo}
              onChange={(e) => setObjetivo(e.target.value)}
              className="sm:col-span-2"
            >
              <option value="">Selecione o objetivo</option>
              <option value="Emagrecimento">Emagrecimento</option>
              <option value="Hipertrofia">Hipertrofia</option>
              <option value="Performance">Performance</option>
              <option value="Condicionamento físico">Condicionamento físico</option>
              <option value="Saúde e bem-estar">Saúde e bem-estar</option>
              <option value="Reabilitação">Reabilitação</option>
              <option value="Correção postural">Correção postural</option>
            </Select>
            <Input
              label="Observações"
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              className="sm:col-span-2"
            />
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Modalidade</CardTitle>
          </CardHeader>
          <Select
            value={modalidade}
            onChange={(e) => {
              setModalidade(e.target.value as Modalidade)
              setTipoOnline('')
              setPlano('')
            }}
            required
          >
            <option value="">Selecione a modalidade</option>
            <option value="Online">Online</option>
            <option value="Presencial">Presencial</option>
          </Select>

          <div className="mt-4">
            <Select
              label="Tipo de Consultoria"
              value={tipoOnline}
              onChange={(e) => {
                setTipoOnline(e.target.value as TipoOnline)
                setPlano('')
              }}
              required
            >
              <option value="">Selecione o tipo</option>
              <option value="Consultoria">Consultoria</option>
              <option value="Corrida">Corrida</option>
              <option value="Híbrido">Híbrido (Musculação + Corrida)</option>
            </Select>
          </div>

          {modalidade === 'Online' && tipoOnline && (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select label="Plano" value={plano} onChange={(e) => setPlano(e.target.value as Plano)}>
                <option value="">Selecione</option>
                <option value="Mensal">Mensal</option>
                <option value="Trimestral">Trimestral</option>
                <option value="Anual">Anual</option>
              </Select>
              <Input
                label="Preço"
                type="number"
                step="0.01"
                value={preco}
                onChange={(e) => setPreco(e.target.value)}
                disabled={tipo === 'Parceria' || (tipo === 'Família' && familiaPaga === 'nao')}
                placeholder="R$ 0,00"
              />
              {tipoOnline === 'Corrida' || tipoOnline === 'Híbrido' ? (
                <Select label="Meta" value={meta} onChange={(e) => setMeta(e.target.value as MetaCorrida)}>
                  <option value="">Selecione</option>
                  <option value="5 km">5 km</option>
                  <option value="10 km">10 km</option>
                  <option value="15 km">15 km</option>
                  <option value="21 km">21 km</option>
                  <option value="42 km">42 km</option>
                </Select>
              ) : (
                <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as StatusAluno)}>
                  <option value="Ativo">Ativo</option>
                  <option value="Pausado">Pausado</option>
                  <option value="Cancelado">Cancelado</option>
                </Select>
              )}
            </div>
          )}

          {modalidade === 'Presencial' && (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Select label="Plano" value={plano} onChange={(e) => setPlano(e.target.value as Plano)}>
                  <option value="">Selecione</option>
                  <option value="Mensal">Mensal</option>
                  <option value="Quinzenal">Quinzenal</option>
                </Select>
                <Input
                  label="Preço"
                  type="number"
                  step="0.01"
                  value={preco}
                  onChange={(e) => setPreco(e.target.value)}
                  disabled={tipo === 'Parceria' || (tipo === 'Família' && familiaPaga === 'nao')}
                  placeholder="R$ 0,00"
                />
                <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as StatusAluno)}>
                  <option value="Ativo">Ativo</option>
                  <option value="Pausado">Pausado</option>
                  <option value="Cancelado">Cancelado</option>
                </Select>
              </div>
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-white/50">
                  Dias da Semana
                </p>
                <div className="flex flex-wrap gap-2">
                  {diasSemana.map((dia) => (
                    <button
                      type="button"
                      key={dia}
                      onClick={() => toggleDia(dia)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        diasSelecionados.includes(dia)
                          ? 'border-gold bg-gold/10 text-gold'
                          : 'border-graphite-100 text-white/50 hover:text-white'
                      }`}
                    >
                      {dia}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input label="Horário" value={horario} onChange={(e) => setHorario(e.target.value)} placeholder="18:00" />
                <Input label="Professor" value={professor} onChange={(e) => setProfessor(e.target.value)} />
                <Input label="Unidade" value={unidade} onChange={(e) => setUnidade(e.target.value)} />
              </div>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tipo de Aluno</CardTitle>
          </CardHeader>
          <Select value={tipo} onChange={(e) => setTipo(e.target.value as TipoAluno)}>
            <option value="Individual">Individual</option>
            <option value="Dupla">Dupla</option>
            {modalidade === 'Online' && <option value="Família">Família</option>}
            <option value="Parceria">Parceria</option>
          </Select>

          {tipo === 'Dupla' && (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="Nome do Aluno 2" value={aluno2Nome} onChange={(e) => setAluno2Nome(e.target.value)} />
              <Input
                label="E-mail do Aluno 2"
                type="email"
                value={aluno2Email}
                onChange={(e) => setAluno2Email(e.target.value)}
              />
              <p className="text-xs text-white/30 sm:col-span-2">
                O Aluno 2 recebe um cadastro completo próprio após você salvar este.
              </p>
            </div>
          )}

          {tipo === 'Família' && (
            <div className="mt-4 space-y-4">
              <Select
                label="Esse grupo familiar vai pagar?"
                value={familiaPaga}
                onChange={(e) => setFamiliaPaga(e.target.value as 'sim' | 'nao')}
              >
                <option value="sim">Sim</option>
                <option value="nao">Não (isento)</option>
              </Select>
              {familiaPaga === 'nao' && (
                <p className="flex items-center gap-2 text-sm text-gold/80">
                  <CheckCircle2 className="h-4 w-4" />
                  Cadastro marcado como isento. Não gera cobrança.
                </p>
              )}
              <div className="space-y-3">
                {familiares.map((nomeFamiliar, i) => (
                  <Input
                    key={i}
                    label={`Membro ${i + 1}`}
                    value={nomeFamiliar}
                    onChange={(e) => {
                      const copia = [...familiares]
                      copia[i] = e.target.value
                      setFamiliares(copia)
                    }}
                  />
                ))}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setFamiliares([...familiares, ''])}
                >
                  Adicionar membro
                </Button>
              </div>
            </div>
          )}

          {tipo === 'Parceria' && (
            <p className="mt-3 flex items-center gap-2 text-sm text-gold/80">
              <CheckCircle2 className="h-4 w-4" />
              Valor automaticamente definido como R$ 0,00. Não gera cobrança.
            </p>
          )}
        </Card>
        </>
        )}

        {etapa === 'pessoal' && (
          <Card>
            <CardHeader>
              <CardTitle>Anamnese Pessoal</CardTitle>
            </CardHeader>
            <p className="mb-3 text-xs text-white/30">
              Modelo provisório — o padrão definitivo da anamnese será aplicado aqui em breve.
            </p>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-white/50">
              Nível de Experiência
            </label>
            <div className="mb-4 flex gap-2">
              {(['Iniciante', 'Intermediário', 'Avançado'] as const).map((n) => (
                <button
                  type="button"
                  key={n}
                  onClick={() => setNivelExperiencia(n)}
                  className={`flex-1 rounded-xl border py-2.5 text-sm font-semibold transition-colors ${
                    nivelExperiencia === n
                      ? 'border-gold bg-gold/10 text-gold'
                      : 'border-graphite-100 text-white/50 hover:text-white'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-white/50">
              Observações gerais
            </label>
            <textarea
              value={anamnesePessoal}
              onChange={(e) => setAnamnesePessoal(e.target.value)}
              rows={6}
              placeholder="Histórico de lesões, rotina, sono, estresse, hábitos..."
              className="w-full rounded-xl border border-graphite-100 bg-graphite-300 px-4 py-3 text-sm text-white placeholder:text-white/30 focus:border-gold focus:outline-none"
            />
          </Card>
        )}

        {etapa === 'metabolica' && (
          <Card>
            <CardHeader>
              <CardTitle>Anamnese Metabólica/Nutricional</CardTitle>
            </CardHeader>
            <p className="mb-3 text-xs text-white/30">
              Modelo provisório — o padrão definitivo da anamnese será aplicado aqui em breve.
            </p>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-white/50">
              Observações gerais
            </label>
            <textarea
              value={anamneseMetabolica}
              onChange={(e) => setAnamneseMetabolica(e.target.value)}
              rows={6}
              placeholder="Alimentação, restrições, condições metabólicas, suplementação..."
              className="w-full rounded-xl border border-graphite-100 bg-graphite-300 px-4 py-3 text-sm text-white placeholder:text-white/30 focus:border-gold focus:outline-none"
            />
          </Card>
        )}

        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="flex justify-end gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => (etapa === 'dados' ? navigate('/treinador/alunos') : setEtapa(ETAPAS[indiceEtapa - 1].id))}
          >
            {etapa === 'dados' ? 'Cancelar' : 'Voltar'}
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? 'Salvando...' : ultimaEtapa ? 'Finalizar' : 'Próximo'}
          </Button>
        </div>
      </form>
    </div>
  )
}
