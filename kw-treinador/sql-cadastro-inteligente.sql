-- Campos de anamnese no aluno (JSON flexível — o formato exato vem depois)
alter table alunos add column if not exists anamnese_pessoal jsonb;
alter table alunos add column if not exists anamnese_metabolica jsonb;

-- Convites de Cadastro Inteligente (o aluno preenche pelo link, sem precisar de conta)
create table if not exists convites_cadastro (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid references auth.users(id) on delete cascade,
  criado_em timestamptz default now(),
  usado_em timestamptz,
  aluno_id uuid references alunos(id) on delete set null
);

alter table convites_cadastro enable row level security;

create policy "convites_select" on convites_cadastro for select using (trainer_id = auth.uid());
create policy "convites_insert" on convites_cadastro for insert with check (trainer_id = auth.uid());

notify pgrst, 'reload schema';
