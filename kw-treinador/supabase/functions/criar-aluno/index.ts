// Supabase Edge Function: criar-aluno
// Cria o convite (auth + e-mail de boas-vindas automático do próprio Supabase)
// e o registro do aluno. 100% Supabase, sem serviço externo de e-mail,
// sem precisar de domínio pago.
// Só pode ser chamada por um usuário autenticado com role = 'trainer'.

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

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return json({ error: 'Não autenticado.' }, 401)
    }

    const token = authHeader.replace('Bearer ', '').trim()
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

    // Valida o token diretamente com a service role (mais estável que anon key)
    const { data: callerData, error: callerError } = await admin.auth.getUser(token)
    if (callerError || !callerData.user) {
      return json({ error: 'Sessão inválida.' }, 401)
    }

    const { data: callerProfile } = await admin
      .from('profiles')
      .select('role')
      .eq('id', callerData.user.id)
      .single()

    if (!callerProfile) {
      return json({ error: 'Perfil de treinador não encontrado. Cadastre seu perfil de treinador no Supabase.' }, 403)
    }

    if (callerProfile.role !== 'trainer') {
      return json({ error: 'Apenas o treinador pode cadastrar alunos.' }, 403)
    }

    const body = await req.json()
    const { aluno } = body as { aluno: Record<string, unknown> }

    if (!aluno?.email || !aluno?.nome) {
      return json({ error: 'Nome e e-mail são obrigatórios.' }, 400)
    }

    // Cria o usuário e dispara o e-mail de convite nativo do Supabase
    // (texto e visual do e-mail são editados em Authentication > Email Templates > Invite user)
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(
      aluno.email as string,
      { data: { name: aluno.nome }, redirectTo: `${SITE_URL}/definir-senha` }
    )

    let newUserId: string

    if (inviteError) {
      // Se o e-mail já tem conta (ex.: o próprio treinador se cadastrando como aluno),
      // reaproveita o usuário existente em vez de falhar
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

    // Cria o perfil apenas se ainda não existir (nunca sobrescreve papel de treinador)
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

    const { error: alunoError } = await admin.from('alunos').insert({
      ...aluno,
      profile_id: newUserId,
      trainer_id: callerData.user.id,
    })

    if (alunoError) {
      return json({ error: `Erro ao salvar dados do aluno: ${alunoError.message}` }, 400)
    }

    return json({ success: true, userId: newUserId })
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
