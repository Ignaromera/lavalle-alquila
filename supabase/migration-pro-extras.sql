-- Beneficios nuevos del plan Pro:
--   1. Respuestas guardadas: hasta 5 mensajes (título + texto) por cuenta.
--   2. Alertas de búsqueda: cuando entra un «Busco» que coincide en tipo (y capacidad, si el
--      aviso la tiene) con un aviso activo de una cuenta Pro, le llega un mail al dueño.
--      Una sola vez por búsqueda y por dueño, nunca al autor, y hasta 10 dueños por búsqueda.
-- Se puede correr más de una vez.

-- ---------------------------------------------------------------------------
-- 1. Respuestas guardadas
-- ---------------------------------------------------------------------------

create table if not exists public.saved_replies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint saved_reply_title check (char_length(btrim(title)) between 1 and 40),
  constraint saved_reply_body check (char_length(btrim(body)) between 1 and 1000)
);

create index if not exists saved_replies_owner_idx on public.saved_replies (owner_id, sort_order);

create or replace function public.saved_replies_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  total integer;
begin
  if me is null then
    new.updated_at := now();
    return new;
  end if;
  new.owner_id := case when tg_op = 'UPDATE' then old.owner_id else me end;
  if new.owner_id <> me then
    raise exception 'No autorizado';
  end if;
  if not exists (select 1 from public.profiles p where p.id = me and p.plan = 'pro') then
    raise exception 'Las respuestas guardadas vienen con el plan Pro';
  end if;
  new.title := btrim(new.title);
  new.body := btrim(new.body);
  if tg_op = 'INSERT' then
    select count(*) into total from public.saved_replies where owner_id = me;
    if total >= 5 then
      raise exception 'Podés guardar hasta 5 respuestas. Borrá o editá una.';
    end if;
    new.created_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists saved_replies_before_write on public.saved_replies;
create trigger saved_replies_before_write
  before insert or update on public.saved_replies
  for each row execute function public.saved_replies_before_write();

alter table public.saved_replies enable row level security;

drop policy if exists saved_replies_own on public.saved_replies;
create policy saved_replies_own on public.saved_replies
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

grant select, insert, update, delete on public.saved_replies to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Alertas de búsqueda
-- ---------------------------------------------------------------------------

create table if not exists public.seek_alerts (
  seek_id uuid not null references public.seeks (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  sent_at timestamptz not null default now(),
  primary key (seek_id, owner_id)
);

alter table public.seek_alerts enable row level security;

drop policy if exists seek_alerts_own on public.seek_alerts;
create policy seek_alerts_own on public.seek_alerts
  for select to authenticated
  using (owner_id = auth.uid() or public.is_admin());

grant select on public.seek_alerts to authenticated;

create or replace function private.trg_alerta_busqueda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec record;
  seeker_name text;
  seeker_wa text;
begin
  if new.status <> 'active' or new.type = 'cualquiera' then
    return new;
  end if;
  select p.full_name, p.whatsapp into seeker_name, seeker_wa from public.profiles p where p.id = new.owner_id;
  for rec in
    select m.owner_id, m.listing_id, m.title
    from (
      select distinct on (l.owner_id) l.owner_id, l.id as listing_id, l.title, l.featured, l.created_at
      from public.listings l
      join public.profiles p on p.id = l.owner_id
      where l.status = 'active'
        and l.expires_at > now()
        and l.type = new.type
        and p.plan = 'pro'
        and l.owner_id <> new.owner_id
        and (new.people is null or l.capacity is null or l.capacity >= new.people)
      order by l.owner_id, l.featured desc, l.created_at desc
    ) m
    order by m.featured desc, m.created_at desc
    limit 10
  loop
    insert into public.seek_alerts (seek_id, owner_id, listing_id)
    values (new.id, rec.owner_id, rec.listing_id)
    on conflict do nothing;
    if found then
      perform private.avisar_mail(jsonb_build_object(
        'type', 'seek_alert',
        'user_id', rec.owner_id,
        'seek_id', new.id,
        'listing_id', rec.listing_id,
        'listing_title', rec.title,
        'seek_type', new.type,
        'district', coalesce(new.district, ''),
        'people', new.people,
        'wanted_date', new.wanted_date,
        'budget', new.budget_ars,
        'note', left(new.note, 500),
        'seeker_name', coalesce(seeker_name, ''),
        'seeker_whatsapp', coalesce(seeker_wa, '')
      ));
    end if;
  end loop;
  return new;
exception when others then
  raise warning 'trg_alerta_busqueda falló: %', sqlerrm;
  return new;
end;
$$;

revoke all on function private.trg_alerta_busqueda() from public, anon, authenticated;

drop trigger if exists alerta_busqueda on public.seeks;
create trigger alerta_busqueda
  after insert on public.seeks
  for each row execute function private.trg_alerta_busqueda();
