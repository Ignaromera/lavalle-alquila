-- Cabaña: precio por noche (unidad «dia») y capacidad obligatoria.
-- Sigue siendo un aviso de vivienda: sin turnero ni horarios de quincho/salón.
-- «Busco» de cabaña también pide cantidad de personas, para que las alertas
-- comparen capacidad. Es aditiva y se puede correr más de una vez.
-- En producción, al escribirla, no había avisos de tipo cabaña.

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
    if new.type in ('quincho', 'salon') and exists (
      select 1 from public.profiles p
      where p.id = new.owner_id and (p.booking_enabled or p.plan = 'pro')
    ) then
      new.booking_enabled := true;
    else
      new.booking_enabled := false;
    end if;
  end if;

  if new.booking_enabled and new.type not in ('quincho', 'salon') then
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
  elsif new.type not in ('quincho', 'salon') then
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
    if new.type in ('quincho', 'salon', 'cabana') and new.people is null then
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
