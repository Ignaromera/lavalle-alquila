-- Cabaña como tipo nuevo y «Busco» con campos: tipo obligatorio, cantidad de personas y fecha.
-- Es aditiva: las búsquedas viejas quedan como están (tipo «cualquiera», sin personas ni fecha)
-- y se siguen viendo. Se puede correr más de una vez.

alter table public.listings drop constraint if exists listings_type_check;
alter table public.listings add constraint listings_type_check
  check (type in ('casa', 'departamento', 'cabana', 'local', 'terreno', 'quincho', 'salon'));

alter table public.seeks drop constraint if exists seeks_type_check;
alter table public.seeks add constraint seeks_type_check
  check (type in ('casa', 'departamento', 'cabana', 'local', 'terreno', 'quincho', 'salon', 'cualquiera'));

alter table public.seeks
  add column if not exists people integer,
  add column if not exists wanted_date date;

alter table public.seeks drop constraint if exists seeks_people_check;
alter table public.seeks add constraint seeks_people_check
  check (people is null or people between 1 and 2000);

create index if not exists seeks_type_idx on public.seeks (type) where status = 'active';

create or replace function public.seeks_before_write()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  total integer;
begin
  if tg_op = 'INSERT' then
    if not public.is_db_owner() and not public.is_admin() then
      new.owner_id := auth.uid();
      new.status := 'active';
      new.expires_at := now() + interval '60 days';
    end if;
  end if;
  if tg_op = 'INSERT' and not public.is_db_owner() and not public.is_admin() then
    -- Las búsquedas nuevas dicen qué tipo de lugar buscan (las viejas pueden ser «cualquiera»).
    if new.type = 'cualquiera' then
      raise exception 'Elegí qué tipo de lugar buscás';
    end if;
    if new.type in ('quincho', 'salon') and new.people is null then
      raise exception 'Indicá para cuántas personas es';
    end if;
    if new.wanted_date is not null and new.wanted_date < (now() at time zone 'America/Argentina/Mendoza')::date then
      raise exception 'La fecha ya pasó';
    end if;
  elsif tg_op = 'UPDATE' and not public.is_db_owner() and not public.is_admin() then
    if old.owner_id is distinct from auth.uid() then
      raise exception 'No autorizado';
    end if;
    new.owner_id := old.owner_id;
    if new.status not in ('active', 'deleted') then
      new.status := old.status;
    end if;
    if new.expires_at is null or new.expires_at > now() + interval '60 days' then
      new.expires_at := now() + interval '60 days';
    end if;
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = new.owner_id and p.full_name is not null and p.whatsapp is not null
  ) then
    raise exception 'Completá tu nombre y WhatsApp antes de publicar';
  end if;

  if tg_op = 'INSERT' and new.status = 'active' then
    select count(*) into total
    from public.seeks
    where owner_id = new.owner_id
      and status = 'active'
      and expires_at > now();
    if total >= 5 then
      raise exception 'Ya tenés varias búsquedas activas. Renová o borrá una.';
    end if;
  end if;
  return new;
end;
$$;

-- Mismas columnas que antes y dos nuevas al final (create or replace solo permite agregar al final).
create or replace view public.seeks_public
with (security_invoker = false) as
select
  s.id,
  s.owner_id,
  s.type,
  s.district,
  s.budget_ars,
  s.note,
  s.expires_at,
  s.created_at,
  p.full_name as owner_name,
  p.whatsapp,
  s.people,
  s.wanted_date
from public.seeks s
join public.profiles p on p.id = s.owner_id
where s.status = 'active'
  and s.expires_at > now();

grant select on public.seeks_public to anon, authenticated;
