-- «¿Para cuándo?» es opcional en «Para vivir» (puede quedar vacío) y no aplica en «Por días».
-- Se puede correr más de una vez.

alter table public.seeks alter column urgency drop default;
alter table public.seeks alter column urgency drop not null;

alter table public.seeks drop constraint if exists seeks_urgency_check;
alter table public.seeks add constraint seeks_urgency_check
  check (urgency is null or urgency in ('ya', 'proximo_mes', 'mas_adelante', 'sin_apuro'));

update public.seeks
set urgency = null
where stay_kind = 'por_dias' and urgency is not null;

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
  if new.urgency is not null and new.urgency not in ('ya', 'proximo_mes', 'mas_adelante', 'sin_apuro') then
    new.urgency := null;
  end if;
  if new.stay_kind = 'para_vivir' then
    new.check_in := null;
    new.check_out := null;
  elsif new.check_in is null and new.wanted_date is not null then
    new.check_in := new.wanted_date;
  end if;
  if new.stay_kind = 'por_dias' then
    new.wanted_date := new.check_in;
    new.urgency := null;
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

