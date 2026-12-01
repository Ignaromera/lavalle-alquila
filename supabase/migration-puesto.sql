-- Tipo «puesto» (casa rural del secano) dentro de la sección de eventos,
-- junto a quincho y salón: mismos turnero, capacidad y «Busco» por días.
-- Es aditiva y se puede correr más de una vez.

alter table public.listings drop constraint if exists listings_type_check;
alter table public.listings add constraint listings_type_check
  check (type in ('casa', 'departamento', 'cabana', 'local', 'terreno', 'quincho', 'salon', 'puesto'));

alter table public.listings drop constraint if exists listing_booking_type;
alter table public.listings add constraint listing_booking_type
  check (booking_enabled = false or type in ('quincho', 'salon', 'puesto'));

alter table public.seeks drop constraint if exists seeks_type_check;
alter table public.seeks add constraint seeks_type_check
  check (type in ('casa', 'departamento', 'cabana', 'local', 'terreno', 'quincho', 'salon', 'puesto', 'cualquiera'));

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
      or p_types <@ array['casa', 'departamento', 'cabana', 'local', 'terreno', 'quincho', 'salon', 'puesto']::text[]
    );
$$;

create or replace function public.listings_before_write()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  lim integer;
  cnt integer;
  counts_new boolean;
  counts_old boolean;
  super boolean := public.is_db_owner();
begin
  -- El trigger de denuncias marca este GUC y corre como postgres.
  if current_setting('lavalle.system', true) = 'on' and super and tg_op = 'UPDATE' then
    new.owner_id := old.owner_id;
    new.featured := old.featured;
    new.booking_enabled := old.booking_enabled;
    new.expires_at := old.expires_at;
    new.title := old.title;
    new.description := old.description;
    new.price_ars := old.price_ars;
    new.price_unit := old.price_unit;
    new.district := old.district;
    new.address := old.address;
    new.requirements := old.requirements;
    new.pets_allowed := old.pets_allowed;
    new.guarantee_required := old.guarantee_required;
    new.capacity := old.capacity;
    new.amenities := old.amenities;
    new.lat := old.lat;
    new.lng := old.lng;
    new.photo_urls := old.photo_urls;
    new.created_at := old.created_at;
    new.type := old.type;
    new.status := 'hidden';
    new.hidden_reason := 'reports';
    new.updated_at := now();
    return new;
  end if;

  if tg_op = 'INSERT' then
    if not super and not public.is_admin() then
      new.owner_id := auth.uid();
      new.featured := false;
      new.status := 'active';
      new.hidden_reason := null;
      new.expires_at := now() + interval '60 days';
    end if;
  elsif not super and not public.is_admin() then
    if old.owner_id is distinct from auth.uid() then
      raise exception 'No autorizado';
    end if;
    new.owner_id := old.owner_id;
    new.featured := old.featured;
    new.booking_enabled := old.booking_enabled;
    new.hidden_reason := old.hidden_reason;
    if old.status = 'hidden' then
      new.status := 'hidden';
      new.expires_at := old.expires_at;
    else
      if new.status not in ('active', 'rented', 'deleted') then
        new.status := old.status;
      end if;
      if new.expires_at is null or new.expires_at > now() + interval '60 days' then
        new.expires_at := now() + interval '60 days';
      end if;
    end if;
  elsif not super and public.is_admin() then
    if new.expires_at is null or new.expires_at > now() + interval '60 days' then
      new.expires_at := now() + interval '60 days';
    end if;
  end if;

  if tg_op = 'INSERT' and not super and not public.is_admin() then
    if new.type in ('quincho', 'salon', 'puesto') and exists (
      select 1 from public.profiles p
      where p.id = new.owner_id and (p.booking_enabled or p.plan = 'pro')
    ) then
      new.booking_enabled := true;
    else
      new.booking_enabled := false;
    end if;
  end if;

  if new.booking_enabled and new.type not in ('quincho', 'salon', 'puesto') then
    new.booking_enabled := false;
  end if;

  if new.type = 'cabana' then
    -- Vivienda con precio por noche y capacidad, sin turnero ni horarios.
    new.amenities := '{}';
    new.price_unit := 'dia';
    new.pets_allowed := coalesce(new.pets_allowed, false);
    new.guarantee_required := coalesce(new.guarantee_required, true);
    if new.capacity is null or new.capacity < 1 or new.capacity > 2000 then
      raise exception 'Indicá la capacidad del lugar';
    end if;
  elsif new.type not in ('quincho', 'salon', 'puesto') then
    new.capacity := null;
    new.amenities := '{}';
    new.price_unit := 'mes';
    new.pets_allowed := coalesce(new.pets_allowed, false);
    new.guarantee_required := coalesce(new.guarantee_required, true);
  else
    new.pets_allowed := false;
    new.guarantee_required := false;
    if new.price_unit not in ('dia', 'turno') then
      raise exception 'Definí si alquilás por turnos o el día completo';
    end if;
    if new.capacity is null or new.capacity < 1 or new.capacity > 2000 then
      raise exception 'Indicá la capacidad del lugar';
    end if;
  end if;

  new.address := btrim(coalesce(new.address, ''));
  if char_length(new.address) < 4 then
    raise exception 'Escribí la dirección: calle y número, o una referencia para llegar';
  end if;

  if not public.point_in_lavalle(new.lat, new.lng) then
    raise exception 'La ubicación tiene que estar dentro del departamento de Lavalle';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = new.owner_id and p.full_name is not null and p.whatsapp is not null
  ) then
    raise exception 'Completá tu nombre y WhatsApp antes de publicar';
  end if;

  counts_new := new.status in ('active', 'hidden') and new.expires_at > now();
  counts_old := tg_op = 'UPDATE' and old.status in ('active', 'hidden') and old.expires_at > now();
  if counts_new and not coalesce(counts_old, false) then
    select max_listings into lim from public.profiles where id = new.owner_id;
    if lim is null then
      raise exception 'Completá tu perfil antes de publicar';
    end if;
    select count(*) into cnt
    from public.listings
    where owner_id = new.owner_id
      and id is distinct from new.id
      and status in ('active', 'hidden')
      and expires_at > now();
    if cnt >= lim then
      raise exception 'Tu plan permite % aviso(s) activo(s). Marcá como alquilado o eliminá el que ya tenés.', lim;
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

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
      when cardinality(new.types) > 0 and new.types <@ array['cabana', 'quincho', 'salon', 'puesto']::text[] then 'por_dias'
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
    if new.types && array['cabana', 'quincho', 'salon', 'puesto']::text[] and new.people is null then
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

create or replace function public.booking_slots_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  row_listing public.listings;
begin
  select * into row_listing from public.listings where id = new.listing_id;
  if row_listing.id is null then
    raise exception 'No encontramos el aviso';
  end if;
  if row_listing.owner_id is distinct from auth.uid()
     and not public.is_admin()
     and not public.is_db_owner() then
    raise exception 'No autorizado';
  end if;
  if not row_listing.booking_enabled or row_listing.type not in ('quincho', 'salon', 'puesto') then
    raise exception 'El turnero no está activo en este aviso';
  end if;
  if not exists (
    select 1 from public.listing_offers o
    where o.id = new.offer_id and o.listing_id = new.listing_id
  ) then
    raise exception 'Ese horario no está en el aviso';
  end if;
  if new.slot_date < current_date or new.slot_date > current_date + 180 then
    raise exception 'La fecha tiene que estar entre hoy y los próximos 6 meses';
  end if;
  if tg_op = 'INSERT' and new.status is distinct from 'open' and not public.is_admin() and not public.is_db_owner() then
    new.status := 'open';
  end if;
  return new;
end;
$$;

-- La versión de producción (whatsapp_15) ya normaliza el WhatsApp.
-- Si normalize_whatsapp todavía no existe (bases de prueba intermedias),
-- se mantiene el chequeo anterior de dígitos.
create or replace function public.create_booking_request(
  p_slot uuid,
  p_name text,
  p_whatsapp text,
  p_guests integer,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listing uuid;
  v_status text;
  v_cap integer;
  v_enabled boolean;
  v_listing_status text;
  v_expires timestamptz;
  v_type text;
  v_phone text;
  new_id uuid;
begin
  select s.listing_id, s.status, l.capacity, l.booking_enabled, l.status, l.expires_at, l.type
    into v_listing, v_status, v_cap, v_enabled, v_listing_status, v_expires, v_type
  from public.booking_slots s
  join public.listings l on l.id = s.listing_id
  where s.id = p_slot
  for update;

  if v_listing is null or not v_enabled or v_type not in ('quincho', 'salon', 'puesto')
     or v_listing_status <> 'active' or v_expires <= now() then
    raise exception 'El turnero no está activo en este aviso';
  end if;
  if v_status <> 'open' then
    raise exception 'Ese turno ya está tomado o en consulta';
  end if;
  if p_guests is null or p_guests < 1 or p_guests > v_cap then
    raise exception 'La cantidad de personas no entra en la capacidad del lugar';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) < 2 then
    raise exception 'Escribí tu nombre';
  end if;
  if to_regprocedure('public.normalize_whatsapp(text)') is not null then
    v_phone := public.normalize_whatsapp(p_whatsapp);
    if not public.is_whatsapp(v_phone) then
      raise exception 'Revisá el WhatsApp: solo números, con código de país';
    end if;
  else
    v_phone := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
    if v_phone !~ '^[0-9]{10,15}$' then
      raise exception 'Revisá el WhatsApp: solo números, con código de país';
    end if;
  end if;

  insert into public.booking_requests (
    slot_id, listing_id, requester_name, requester_whatsapp, guests, note, status
  ) values (
    p_slot, v_listing, btrim(p_name), v_phone, p_guests, left(btrim(coalesce(p_note, '')), 400), 'pending'
  )
  returning id into new_id;

  update public.booking_slots set status = 'held' where id = p_slot and status = 'open';
  return new_id;
end;
$$;

drop policy if exists offers_write on public.listing_offers;
create policy offers_write on public.listing_offers
  for all to authenticated
  using (
    exists (
      select 1 from public.listings l
      where l.id = listing_offers.listing_id and l.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.listings l
      where l.id = listing_offers.listing_id
        and l.owner_id = auth.uid()
        and l.type in ('quincho', 'salon', 'puesto')
    )
  );

drop policy if exists slots_insert on public.booking_slots;
create policy slots_insert on public.booking_slots
  for insert to authenticated
  with check (
    status = 'open'
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.owner_id = auth.uid()
        and l.booking_enabled
        and l.type in ('quincho', 'salon', 'puesto')
    )
  );
