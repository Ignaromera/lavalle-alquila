-- «Busco»: varios tipos y distritos, tipo de alquiler (para vivir / por días)
-- y «¿Para cuándo?» en vez de una sola fecha. Las columnas viejas type y
-- district se mantienen sincronizadas para no romper lecturas. Se puede
-- correr más de una vez.

create or replace function public.seek_types_ok(p_types text[])
returns boolean
language sql
immutable
set search_path = pg_catalog
as $$
  select p_types is not null
    and not exists (select 1 from unnest(p_types) t(v) where v is null)
    and (select count(*) from unnest(p_types) t(v)) = (select count(distinct v) from unnest(p_types) t(v))
    and (
      cardinality(p_types) = 0
      or p_types <@ array['casa', 'departamento', 'cabana', 'local', 'terreno', 'quincho', 'salon']::text[]
    );
$$;

alter table public.seeks
  add column if not exists types text[],
  add column if not exists districts text[],
  add column if not exists stay_kind text,
  add column if not exists urgency text,
  add column if not exists check_in date,
  add column if not exists check_out date;

update public.seeks
set
  types = case
    when types is not null then types
    when type is null or type = 'cualquiera' then '{}'::text[]
    else array[type]
  end,
  districts = case
    when districts is not null then districts
    when district is null or district = '' then '{}'::text[]
    else array[district]
  end,
  stay_kind = case
    when stay_kind in ('para_vivir', 'por_dias') then stay_kind
    when type in ('cabana', 'quincho', 'salon') then 'por_dias'
    else 'para_vivir'
  end,
  urgency = case
    when urgency in ('ya', 'proximo_mes', 'mas_adelante', 'sin_apuro') then urgency
    when wanted_date is null then 'sin_apuro'
    when wanted_date <= ((now() at time zone 'America/Argentina/Mendoza')::date + 7) then 'ya'
    when wanted_date <= ((now() at time zone 'America/Argentina/Mendoza')::date + 31) then 'proximo_mes'
    else 'mas_adelante'
  end,
  check_in = case
    when check_in is not null then check_in
    when type in ('cabana', 'quincho', 'salon') then wanted_date
    else check_in
  end
where types is null
   or districts is null
   or stay_kind is null
   or urgency is null
   or (check_in is null and type in ('cabana', 'quincho', 'salon') and wanted_date is not null);

alter table public.seeks
  alter column types set default '{}'::text[],
  alter column districts set default '{}'::text[],
  alter column urgency set default 'sin_apuro';
alter table public.seeks alter column stay_kind drop default;

update public.seeks set types = '{}'::text[] where types is null;
update public.seeks set districts = '{}'::text[] where districts is null;
update public.seeks set stay_kind = 'para_vivir' where stay_kind is null;
update public.seeks set urgency = 'sin_apuro' where urgency is null;

alter table public.seeks
  alter column types set not null,
  alter column districts set not null,
  alter column stay_kind set not null,
  alter column urgency set not null;

alter table public.seeks drop constraint if exists seeks_stay_kind_check;
alter table public.seeks add constraint seeks_stay_kind_check
  check (stay_kind in ('para_vivir', 'por_dias'));

alter table public.seeks drop constraint if exists seeks_urgency_check;
alter table public.seeks add constraint seeks_urgency_check
  check (urgency in ('ya', 'proximo_mes', 'mas_adelante', 'sin_apuro'));

alter table public.seeks drop constraint if exists seeks_types_check;
alter table public.seeks add constraint seeks_types_check
  check (public.seek_types_ok(types));

alter table public.seeks drop constraint if exists seeks_districts_check;
drop function if exists public.seek_districts_ok(text[]);

alter table public.seeks drop constraint if exists seeks_dates_check;
alter table public.seeks add constraint seeks_dates_check
  check (check_out is null or (check_in is not null and check_out >= check_in));

create index if not exists seeks_types_gin on public.seeks using gin (types) where status = 'active';
create index if not exists seeks_districts_gin on public.seeks using gin (districts) where status = 'active';

create or replace function public.seeks_before_write()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  total integer;
  today date := (now() at time zone 'America/Argentina/Mendoza')::date;
begin
  -- Escribe con type/district (pedidos viejos o tests) o con types/districts. Deja las dos formas alineadas.
  if (new.types is null or cardinality(new.types) = 0) and new.type is not null then
    new.types := case when new.type = 'cualquiera' then '{}'::text[] else array[new.type] end;
  end if;
  if (new.districts is null or cardinality(new.districts) = 0) and new.district is not null then
    new.districts := array[new.district];
  end if;
  new.types := coalesce(new.types, '{}'::text[]);
  new.districts := coalesce(new.districts, '{}'::text[]);
  select coalesce(array_agg(id order by min_ord), '{}') into new.types
  from (
    select id, min(ord) as min_ord
    from unnest(new.types) with ordinality as u(id, ord)
    group by id
  ) s;
  select coalesce(array_agg(name order by min_ord), '{}') into new.districts
  from (
    select name, min(ord) as min_ord
    from unnest(new.districts) with ordinality as u(name, ord)
    group by name
  ) s;
  if exists (
    select 1 from unnest(new.districts) u(name)
    where not exists (select 1 from public.districts d where d.name = u.name)
  ) then
    raise exception 'Revisá los distritos';
  end if;
  new.type := case when cardinality(new.types) = 0 then 'cualquiera' else new.types[1] end;
  new.district := case when cardinality(new.districts) = 0 then null else new.districts[1] end;

  if new.stay_kind is null or new.stay_kind not in ('para_vivir', 'por_dias') then
    new.stay_kind := case
      when cardinality(new.types) > 0 and new.types <@ array['cabana', 'quincho', 'salon']::text[] then 'por_dias'
      else 'para_vivir'
    end;
  end if;
  if new.urgency is null or new.urgency not in ('ya', 'proximo_mes', 'mas_adelante', 'sin_apuro') then
    new.urgency := 'sin_apuro';
  end if;
  if new.stay_kind = 'para_vivir' then
    new.check_in := null;
    new.check_out := null;
  elsif new.check_in is null and new.wanted_date is not null then
    new.check_in := new.wanted_date;
  end if;
  if new.stay_kind = 'por_dias' then
    new.wanted_date := new.check_in;
  end if;

  if tg_op = 'INSERT' then
    if not public.is_db_owner() and not public.is_admin() then
      new.owner_id := auth.uid();
      new.status := 'active';
      new.expires_at := now() + interval '60 days';
    end if;
  end if;
  if tg_op = 'INSERT' and not public.is_db_owner() and not public.is_admin() then
    if cardinality(new.types) = 0 then
      raise exception 'Elegí qué tipo de lugar buscás';
    end if;
    if new.types && array['cabana', 'quincho', 'salon']::text[] and new.people is null then
      raise exception 'Indicá para cuántas personas es';
    end if;
    if new.check_in is not null and new.check_in < today then
      raise exception 'La fecha ya pasó';
    end if;
    if new.check_out is not null and new.check_out < today then
      raise exception 'La fecha ya pasó';
    end if;
    if new.wanted_date is not null and new.wanted_date < today then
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
  if new.status <> 'active' or cardinality(new.types) = 0 then
    return new;
  end if;
  select p.full_name, p.whatsapp into seeker_name, seeker_wa from public.profiles p where p.id = new.owner_id;
  for rec in
    select m.owner_id, m.listing_id, m.title, m.listing_type
    from (
      select distinct on (l.owner_id) l.owner_id, l.id as listing_id, l.title, l.type as listing_type, l.featured, l.created_at
      from public.listings l
      join public.profiles p on p.id = l.owner_id
      where l.status = 'active'
        and l.expires_at > now()
        and l.type = any (new.types)
        and (cardinality(new.districts) = 0 or l.district = any (new.districts))
        and (
          case
            when l.type = 'cabana' or l.price_unit in ('dia', 'turno') then 'por_dias'
            else 'para_vivir'
          end
        ) = new.stay_kind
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
        'seek_type', rec.listing_type,
        'seek_types', to_jsonb(new.types),
        'district', array_to_string(new.districts, ', '),
        'districts', to_jsonb(new.districts),
        'stay_kind', new.stay_kind,
        'urgency', new.urgency,
        'people', new.people,
        'wanted_date', coalesce(new.check_in, new.wanted_date),
        'check_in', new.check_in,
        'check_out', new.check_out,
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
  s.wanted_date,
  s.types,
  s.districts,
  s.stay_kind,
  s.urgency,
  s.check_in,
  s.check_out
from public.seeks s
join public.profiles p on p.id = s.owner_id
where s.status = 'active'
  and s.expires_at > now();

grant select on public.seeks_public to anon, authenticated;
