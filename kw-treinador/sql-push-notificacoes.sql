-- Assinaturas de notificação push (uma por dispositivo/navegador em que o
-- usuário ativou "Ativar notificações")
create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz default now()
);

alter table push_subscriptions enable row level security;

create policy "push_sub_insert" on push_subscriptions for insert with check (user_id = auth.uid());
create policy "push_sub_select" on push_subscriptions for select using (user_id = auth.uid());
create policy "push_sub_delete" on push_subscriptions for delete using (user_id = auth.uid());

-- Extensão necessária pra Postgres conseguir chamar a Edge Function via HTTP
create extension if not exists pg_net;

-- Sempre que uma notificação nova for criada, chama a Edge Function que
-- manda o push de verdade pro celular do usuário (mesmo com o app fechado)
create or replace function public.disparar_push_notificacao()
returns trigger
language plpgsql
security definer
as $$
begin
  perform net.http_post(
    url := 'https://eaxiqynzdkrgsbzikgiq.supabase.co/functions/v1/enviar-push',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object(
      'user_id', new.user_id,
      'titulo', new.titulo,
      'mensagem', new.mensagem,
      'tipo', new.tipo
    )
  );
  return new;
end;
$$;

drop trigger if exists trigger_disparar_push on notificacoes;
create trigger trigger_disparar_push
after insert on notificacoes
for each row execute function public.disparar_push_notificacao();

notify pgrst, 'reload schema';
