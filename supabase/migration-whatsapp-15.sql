-- Normaliza celulares argentinos escritos con el 15 (0261 15 555-1234 → 5492615551234).
-- Si el número empieza con 54, tiene que quedar 549 y 10 dígitos. Otros países siguen
-- con 10 a 15 dígitos. Se usa en el perfil y en los pedidos del turnero.

create or replace function public.whatsapp_national10(rest text)
returns text
language plpgsql
immutable
as $$
declare
  d text := coalesce(rest, '');
  area_len int;
  out text;
begin
  if left(d, 1) = '0' then d := substr(d, 2); end if;
  if length(d) = 10 then return d; end if;
  if length(d) = 12 then
    foreach area_len in array array[3, 2, 4] loop
      if substr(d, area_len + 1, 2) = '15' then
        out := substr(d, 1, area_len) || substr(d, area_len + 3);
        if length(out) = 10 then return out; end if;
      end if;
    end loop;
  end if;
  return null;
end;
$$;

create or replace function public.normalize_whatsapp(raw text)
returns text
language plpgsql
immutable
as $$
declare
  d text;
  national text;
begin
  d := regexp_replace(coalesce(raw, ''), '\D', '', 'g');
  if left(d, 2) = '00' then d := substr(d, 3); end if;
  if left(d, 1) = '0' then d := substr(d, 2); end if;

  if left(d, 3) = '549' then
    national := public.whatsapp_national10(substr(d, 4));
    if national is not null then return '549' || national; end if;
    return d;
  end if;
  if left(d, 2) = '54' then
    national := public.whatsapp_national10(substr(d, 3));
    if national is not null then return '549' || national; end if;
    return d;
  end if;
  national := public.whatsapp_national10(d);
  if national is not null then return '549' || national; end if;
  return d;
end;
$$;

create or replace function public.is_whatsapp(digits text)
returns boolean
language plpgsql
immutable
as $$
declare
  d text := coalesce(digits, '');
  area_len int;
  needed int;
begin
  if d !~ '^[0-9]{10,15}$' then return false; end if;
  if left(d, 2) = '54' then
    return d ~ '^549[0-9]{10}$';
  end if;
  if length(d) not in (11, 13, 14) then return true; end if;
  foreach area_len in array array[3, 2, 4] loop
    if length(d) > area_len + 2 and substr(d, area_len + 1, 2) = '15' then
      needed := 10 - area_len;
      if length(substr(d, area_len + 3)) <> needed then return false; end if;
    end if;
  end loop;
  return true;
end;
$$;

alter table public.profiles drop constraint if exists profile_phone;
alter table public.profiles
  add constraint profile_phone check (whatsapp is null or public.is_whatsapp(whatsapp));

do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.booking_requests'::regclass
      and pg_get_constraintdef(oid) ~* 'requester_whatsapp'
  loop
    execute format('alter table public.booking_requests drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.booking_requests
  add constraint booking_requests_phone check (public.is_whatsapp(requester_whatsapp));

create or replace function public.profiles_before_write()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if public.is_db_owner() then
      new.plan := coalesce(new.plan, 'free');
      new.max_listings := coalesce(new.max_listings, 1);
      new.booking_enabled := coalesce(new.booking_enabled, false);
    else
      if new.id is distinct from auth.uid() and not public.is_admin() then
        raise exception 'No autorizado';
      end if;
      if not public.is_admin() then
        new.plan := 'free';
        new.max_listings := 1;
        new.booking_enabled := false;
      end if;
    end if;
  else
    if not public.is_db_owner() and not public.is_admin() then
      if old.id is distinct from auth.uid() then
        raise exception 'No autorizado';
      end if;
      new.plan := old.plan;
      new.max_listings := old.max_listings;
      new.booking_enabled := old.booking_enabled;
      new.id := old.id;
    end if;
  end if;

  new.full_name := nullif(btrim(new.full_name), '');
  if new.full_name is not null and char_length(new.full_name) < 2 then
    raise exception 'Escribí tu nombre';
  end if;
  new.whatsapp := nullif(btrim(new.whatsapp), '');
  if new.whatsapp is not null then
    new.whatsapp := public.normalize_whatsapp(new.whatsapp);
    if not public.is_whatsapp(new.whatsapp) then
      raise exception 'Revisá el WhatsApp: solo números, con código de país';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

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

  if v_listing is null or not v_enabled or v_type not in ('quincho', 'salon')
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
  v_phone := public.normalize_whatsapp(p_whatsapp);
  if not public.is_whatsapp(v_phone) then
    raise exception 'Revisá el WhatsApp: solo números, con código de país';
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
