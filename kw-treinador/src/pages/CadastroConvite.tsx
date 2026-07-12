import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { Card, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { maskTelefone } from '@/lib/masks'
import { supabase } from '@/lib/supabase'

type Etapa = 'dados' | 'pessoal' | 'metabolica'

const ETAPAS: { id: Etapa; label: string }[] = [
  { id: 'dados', label: 'Dados' },
  { id: 'pessoal', label: 'Anamnese Pessoal' },
  { id: 'metabolica', label: 'Anamnese Metabólica/Nutricional' },
]

export function CadastroConvite() {
  const { conviteId } = useParams<{ conviteId: string }>()
  const [etapa, setEtapa] = useState<Etapa>('dados')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [concluido, setConcluido] = useState(false)

  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [sexo, setSexo] = useState('')
  const [nascimento, setNascimento] = useState('')
  const [telefone, setTelefone] = useState('')
  const [endereco, setEndereco] = useState('')
  const [objetivo, setObjetivo] = useState('')

  const [anamnesePessoal, setAnamnesePessoal] = useState('')
  const [nivelExperiencia, setNivelExperiencia] = useState<'Iniciante' | 'Intermediário' | 'Avançado' | ''>('')
  const [anamneseMetabolica, setAnamneseMetabolica] = useState('')

  const indiceEtapa = ETAPAS.findIndex((e) => e.id === etapa)
  const ultimaEtapa = indiceEtapa === ETAPAS.length - 1

  function irProximaEtapa() {
    if (etapa === 'dados' && (!nome.trim() || !email.trim())) {
      setError('Preencha ao menos nome e e-mail antes de continuar.')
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
    if (!conviteId) {
      setError('Link inválido.')
      return
    }
    setError(null)
    setLoading(true)

    const { data, error: fnError } = await supabase.functions.invoke('completar-cadastro', {
      body: {
        convite_id: conviteId,
        aluno: {
          nome,
          email,
          sexo: sexo || null,
          nascimento: nascimento || null,
          telefone,
          endereco,
          objetivo,
          anamnese_pessoal: (anamnesePessoal.trim() || nivelExperiencia)
            ? { nivel: nivelExperiencia || null, observacoes: anamnesePessoal.trim() || null }
            : null,
          anamnese_metabolica: anamneseMetabolica.trim() ? { observacoes: anamneseMetabolica.trim() } : null,
        },
      },
    })

    setLoading(false)

    if (fnError || data?.error) {
      setError(data?.error ?? fnError?.message ?? 'Erro ao concluir o cadastro.')
      return
    }
    setConcluido(true)
  }

  if (concluido) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-graphite-600 px-4 py-10 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-400/10">
          <CheckCircle2 className="h-9 w-9 text-emerald-400" />
        </div>
        <h1 className="text-xl font-bold text-white">Cadastro concluído!</h1>
        <p className="mt-2 max-w-xs text-sm text-white/50">
          Seu treinador já foi avisado. Você vai receber um e-mail para criar sua senha e acessar o
          aplicativo.
        </p>
      </div>
    )
  }

  return (
    <div className="flex min-h-[100dvh] flex-col items-center bg-graphite-600 px-4 py-10">
      <div className="w-full max-w-lg space-y-6">
        <div className="text-center">
          <img src="/logo-mark.png" alt="KW" className="mx-auto h-10 w-10 object-contain" />
          <h1 className="mt-3 text-lg font-bold text-white">Cadastro Inteligente</h1>
          <p className="text-sm text-white/40">Preencha seus dados para começar a treinar.</p>
        </div>

        <div className="flex justify-center gap-6 overflow-x-auto border-b border-graphite-200">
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

        <form onSubmit={handleSubmit} className="space-y-6">
          {etapa === 'dados' && (
            <Card>
              <CardHeader>
                <CardTitle>Dados</CardTitle>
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
                <Input label="Nascimento" type="date" value={nascimento} onChange={(e) => setNascimento(e.target.value)} />
                <Input
                  label="Telefone"
                  value={telefone}
                  onChange={(e) => setTelefone(maskTelefone(e.target.value))}
                  placeholder="(81) 99999-9999"
                />
                <Input label="Endereço" value={endereco} onChange={(e) => setEndereco(e.target.value)} />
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
              </div>
            </Card>
          )}

          {etapa === 'pessoal' && (
            <Card>
              <CardHeader>
                <CardTitle>Anamnese Pessoal</CardTitle>
              </CardHeader>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-white/50">
                Nível de Experiência
              </label>
              <div className="mb-4 flex gap-2">
                {(['Iniciante', 'Intermediário', 'Avançado'] as const).map((n) => (
                  <button
                    type="button"
                    key={n}
                    onClick={() => setNivelExperiencia(n)}
                    className={`flex-1 rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                      nivelExperiencia === n
                        ? 'border-gold bg-gold/10 text-gold'
                        : 'border-graphite-100 text-white/50'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-white/50">
                Conte um pouco sobre você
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
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-white/50">
                Conte um pouco sobre sua alimentação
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
            {etapa !== 'dados' && (
              <Button type="button" variant="secondary" onClick={() => setEtapa(ETAPAS[indiceEtapa - 1].id)}>
                Voltar
              </Button>
            )}
            <Button type="submit" disabled={loading}>
              {loading ? 'Enviando...' : ultimaEtapa ? 'Finalizar' : 'Próximo'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
