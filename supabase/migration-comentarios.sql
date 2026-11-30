-- Reportes de problemas y sugerencias («Reportar un problema o sugerencia»).
-- Se pega en Supabase > SQL Editor. Es idempotente y NO lleva secretos.
-- Necesita private.avisar_mail (migración de mails) y public.is_admin().
--
-- Qué hace:
--   1. Tabla feedback: cualquiera la carga (sin cuenta); solo un admin la lee y la marca resuelta.
--   2. Anti-spam en el servidor: 5 por cuenta/mail por hora y 40 en total por hora.
--   3. public.enviar_comentario(...): guarda el envío.
--   4. Mail a lavallealquila@gmail.com (enviar-mail, tipo feedback_received, reply-to = mail del usuario).

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('problem', 'suggestion')),
  message text not null check (char_length(message) between 5 and 2000),
  contact_email text check (contact_email is null or (char_length(contact_email) <= 200 and contact_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  route text not null default '' check (char_length(route) <= 300),
  user_agent text not null default '' check (char_length(user_agent) <= 300),
  user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null
);

comment on table public.feedback is 'Reportes de problemas y sugerencias. Insert anónimo; lectura y resolución solo admin.';

create index if not exists feedback_created_idx on public.feedback (created_at desc);

create or replace function private.feedback_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  total integer;
begin
  new.kind := coalesce(new.kind, 'problem');
  new.message := left(btrim(coalesce(new.message, '')), 2000);
  new.contact_email := nullif(lower(btrim(coalesce(new.contact_email, ''))), '');
  new.route := left(btrim(coalesce(new.route, '')), 300);
  new.user_agent := left(btrim(coalesce(new.user_agent, '')), 300);
  new.user_id := auth.uid();
  new.created_at := now();
  new.resolved_at := null;
  new.resolved_by := null;
  if new.user_id is not null or new.contact_email is not null then
    select count(*) into total from public.feedback
    where created_at > now() - interval '1 hour'
      and (user_id = new.user_id or contact_email = new.contact_email);
    if total >= 5 then
      raise exception 'Ya nos mandaste varios mensajes en la última hora. Probá de nuevo más tarde.';
    end if;
  end if;
  select count(*) into total from public.feedback where created_at > now() - interval '1 hour';
  if total >= 40 then
    raise exception 'Estamos recibiendo muchos mensajes. Probá de nuevo más tarde.';
  end if;
  return new;
end;
$$;

drop trigger if exists feedback_before_insert on public.feedback;
create trigger feedback_before_insert
  before insert on public.feedback
  for each row execute function private.feedback_before_insert();

alter table public.feedback enable row level security;

drop policy if exists feedback_insert on public.feedback;
create policy feedback_insert on public.feedback
  for insert to anon, authenticated
  with check (resolved_at is null and resolved_by is null);

drop policy if exists feedback_admin_read on public.feedback;
create policy feedback_admin_read on public.feedback
  for select to authenticated using (public.is_admin());

drop policy if exists feedback_admin_update on public.feedback;
create policy feedback_admin_update on public.feedback
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.feedback from anon, authenticated;
grant insert on public.feedback to anon, authenticated;
grant select, update on public.feedback to authenticated;

create or replace function public.enviar_comentario(
  p_tipo text, p_mensaje text, p_email text default '', p_ruta text default '', p_navegador text default ''
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.feedback (kind, message, contact_email, route, user_agent)
  values (p_tipo, p_mensaje, p_email, p_ruta, p_navegador);
  return true;
end;
$$;

revoke all on function public.enviar_comentario(text, text, text, text, text) from public;
grant execute on function public.enviar_comentario(text, text, text, text, text) to anon, authenticated;

create or replace function private.trg_comentario_mail()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.avisar_mail(jsonb_build_object(
    'type', 'feedback_received',
    'kind', new.kind,
    'message', new.message,
    'email', coalesce(new.contact_email, ''),
    'route', new.route,
    'user_agent', new.user_agent,
    'user_id', new.user_id,
    'created_at', new.created_at
  ));
  return new;
exception when others then
  raise warning 'trg_comentario_mail falló: %', sqlerrm;
  return new;
end;
$$;
revoke all on function private.trg_comentario_mail() from public, anon, authenticated;

drop trigger if exists mail_comentario on public.feedback;
create trigger mail_comentario
  after insert on public.feedback
  for each row execute function private.trg_comentario_mail();
