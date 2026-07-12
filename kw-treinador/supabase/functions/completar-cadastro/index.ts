// Supabase Edge Function: completar-cadastro
// Chamada publicamente (sem login) pelo próprio aluno, ao final do
// "Cadastro Inteligente" via link. Valida o convite, cria o acesso do
// aluno (mesmo fluxo de convite por e-mail do criar-aluno), vincula os
// dados enviados, marca o convite como usado e avisa o treinador.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SITE_URL = 'https://appkevinwillian.vercel.app'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
    const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

    const body = await req.json()
    const { convite_id, aluno } = body as { convite_id: string; aluno: Record<string, unknown> }

    if (!convite_id) return json({ error: 'Link inválido.' }, 400)
    if (!aluno?.email || !aluno?.nome) {
      return json({ error: 'Nome e e-mail são obrigatórios.' }, 400)
    }

    const { data: convite, error: conviteError } = await admin
      .from('convites_cadastro')
      .select('id, trainer_id, usado_em')
      .eq('id', convite_id)
      .single()

    if (conviteError || !convite) {
      return json({ error: 'Este link de cadastro não foi encontrado.' }, 404)
    }
    if (convite.usado_em) {
      return json({ error: 'Este link já foi utilizado.' }, 400)
    }

    // Cria o usuário e dispara o e-mail de convite nativo do Supabase
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(
      aluno.email as string,
      { data: { name: aluno.nome }, redirectTo: `${SITE_URL}/definir-senha` }
    )

    let newUserId: string

    if (inviteError) {
      const jaExiste = /already|registered|exists/i.test(inviteError.message)
      if (!jaExiste) {
        return json({ error: `Erro ao convidar aluno: ${inviteError.message}` }, 400)
      }
      const { data: lista, error: listaError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
      if (listaError) {
        return json({ error: `Erro ao localizar usuário existente: ${listaError.message}` }, 400)
      }
      const existente = lista.users.find(
        (u) => u.email?.toLowerCase() === (aluno.email as string).toLowerCase()
      )
      if (!existente) {
        return json({ error: 'E-mail já cadastrado, mas usuário não foi localizado.' }, 400)
      }
      newUserId = existente.id
    } else {
      newUserId = invited.user.id
    }

    const { data: perfilExistente } = await admin
      .from('profiles')
      .select('id, role')
      .eq('id', newUserId)
      .maybeSingle()

    if (!perfilExistente) {
      const { error: profileError } = await admin.from('profiles').insert({
        id: newUserId,
        name: aluno.nome,
        role: 'student',
      })
      if (profileError) {
        return json({ error: `Erro ao criar perfil: ${profileError.message}` }, 400)
      }
    }

    const { data: novoAluno, error: alunoError } = await admin
      .from('alunos')
      .insert({
        ...aluno,
        profile_id: newUserId,
        trainer_id: convite.trainer_id,
        // Campos comerciais ainda não definidos pelo aluno — o treinador
        // completa depois em "Editar Aluno" (modalidade, plano, preço etc.)
        modalidade: aluno.modalidade ?? 'Online',
        tipo: aluno.tipo ?? 'Individual',
        status: aluno.status ?? 'Ativo',
      })
      .select()
      .single()

    if (alunoError || !novoAluno) {
      return json({ error: `Erro ao salvar dados do aluno: ${alunoError?.message}` }, 400)
    }

    await admin
      .from('convites_cadastro')
      .update({ usado_em: new Date().toISOString(), aluno_id: novoAluno.id })
      .eq('id', convite_id)

    await admin.from('notificacoes').insert({
      user_id: convite.trainer_id,
      titulo: 'Novo Cadastro',
      mensagem: `${aluno.nome} concluiu o Cadastro Inteligente.`,
      tipo: 'novo_cadastro',
      dados: { aluno_id: novoAluno.id },
    })

    return json({ success: true })
  } catch (err) {
    return json({ error: (err as Error).message ?? 'Erro inesperado.' }, 500)
  }
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}
