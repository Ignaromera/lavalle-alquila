-- Reseñas para todos los avisos.
--   * Solo con cuenta, una por persona y por aviso, 1 a 5 estrellas y un comentario.
--   * El dueño no opina de sus propios avisos y puede contestar cada reseña una sola vez.
--   * Cualquiera denuncia una reseña con el mismo sistema de denuncias de avisos y búsquedas;
--     se oculta sola con las mismas reglas que los avisos (el número no se muestra en el sitio).
--   * El promedio y la cantidad salen en listings_public (dos columnas nuevas al final).
-- Se puede correr más de una vez.

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null,
  comment text not null,
  reply text,
  replied_at timestamptz,
  status text not null default 'visible',
  hidden_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint review_rating check (rating between 1 and 5),
  constraint review_comment check (char_length(btrim(comment)) between 10 and 800),
  constraint review_reply check (reply is null or char_length(btrim(reply)) between 2 and 800),
  constraint review_status check (status in ('visible', 'hidden', 'deleted'))
);

create unique index if not exists reviews_one_per_author
  on public.reviews (listing_id, author_id)
  where status <> 'deleted';
create index if not exists reviews_listing_idx on public.reviews (listing_id) where status = 'visible';
create index if not exists reviews_author_idx on public.reviews (author_id);

-- security definer: lee el aviso aunque quien opina no lo vea (p. ej. si ya está alquilado).
create or replace function public.reviews_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  listing_owner uuid;
  listing_status text;
  today integer;
begin
  -- La base misma (ocultar por denuncias, SQL del panel, service_role) no pasa por estas reglas.
  -- anon no tiene permiso de escribir la tabla, así que «sin sesión» es siempre la base.
  if me is null or current_setting('lavalle.system', true) = 'on' then
    new.updated_at := now();
    return new;
  end if;

  select l.owner_id, l.status into listing_owner, listing_status
  from public.listings l where l.id = coalesce(new.listing_id, old.listing_id);

  if tg_op = 'INSERT' then
    new.author_id := me;
    new.status := 'visible';
    new.hidden_reason := null;
    new.reply := null;
    new.replied_at := null;
    new.created_at := now();
    new.comment := btrim(coalesce(new.comment, ''));
    if listing_owner is null or listing_status not in ('active', 'rented') then
      raise exception 'Ese aviso no está disponible';
    end if;
    if listing_owner = me then
      raise exception 'No podés dejar una reseña en tu propio aviso';
    end if;
    if not exists (
      select 1 from public.profiles p where p.id = me and p.full_name is not null and char_length(btrim(p.full_name)) >= 2
    ) then
      raise exception 'Completá tu nombre en «Yo» antes de dejar una reseña';
    end if;
    if exists (
      select 1 from public.reviews r where r.listing_id = new.listing_id and r.author_id = me and r.status <> 'deleted'
    ) then
      raise exception 'Ya dejaste una reseña en este aviso';
    end if;
    select count(*) into today from public.reviews r where r.author_id = me and r.created_at > now() - interval '24 hours';
    if today >= 10 then
      raise exception 'Llegaste al límite de reseñas por hoy. Probá mañana.';
    end if;
    new.updated_at := now();
    return new;
  end if;

  -- UPDATE
  new.id := old.id;
  new.listing_id := old.listing_id;
  new.author_id := old.author_id;
  new.created_at := old.created_at;
  new.updated_at := now();

  if public.is_admin() then
    return new;
  end if;

  if me is not null and me = listing_owner and me <> old.author_id then
    -- El dueño solo contesta, y una sola vez.
    if old.reply is not null then
      raise exception 'Ya contestaste esta reseña';
    end if;
    if new.reply is null or char_length(btrim(new.reply)) < 2 then
      raise exception 'Escribí la respuesta';
    end if;
    new.reply := btrim(new.reply);
    new.replied_at := now();
    new.rating := old.rating;
    new.comment := old.comment;
    new.status := old.status;
    new.hidden_reason := old.hidden_reason;
    return new;
  end if;

  if me is not null and me = old.author_id then
    -- Quien escribió la reseña solo la puede borrar.
    if new.status <> 'deleted' then
      raise exception 'Una reseña no se edita: la podés borrar y escribir otra';
    end if;
    new.rating := old.rating;
    new.comment := old.comment;
    new.reply := old.reply;
    new.replied_at := old.replied_at;
    new.hidden_reason := old.hidden_reason;
    return new;
  end if;

  raise exception 'No autorizado';
end;
$$;

drop trigger if exists reviews_before_write on public.reviews;
create trigger reviews_before_write
  before insert or update on public.reviews
  for each row execute function public.reviews_before_write();

alter table public.reviews enable row level security;

drop policy if exists reviews_select on public.reviews;
create policy reviews_select on public.reviews
  for select to authenticated
  using (
    author_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = auth.uid())
  );

drop policy if exists reviews_insert on public.reviews;
create policy reviews_insert on public.reviews
  for insert to authenticated
  with check (author_id = auth.uid());

drop policy if exists reviews_update on public.reviews;
create policy reviews_update on public.reviews
  for update to authenticated
  using (
    author_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = auth.uid())
  )
  with check (true);

grant select, insert, update on public.reviews to authenticated;
-- anon no tiene política de lectura (no ve filas); el permiso es para que la política de denuncias pueda mirar la tabla.
grant select on public.reviews to anon;
revoke delete on public.reviews from anon, authenticated;

-- Lo que ve cualquiera: reseñas visibles con el nombre corto de quien opinó («Ana G.»).
create or replace view public.reviews_public
with (security_invoker = false) as
select
  r.id,
  r.listing_id,
  l.owner_id,
  r.author_id,
  r.rating,
  r.comment,
  r.reply,
  r.replied_at,
  r.created_at,
  (
    select case
      when array_length(parts, 1) > 1 then parts[1] || ' ' || left(parts[array_length(parts, 1)], 1) || '.'
      else coalesce(parts[1], 'Vecino')
    end
    from (select regexp_split_to_array(btrim(coalesce(p.full_name, '')), '\s+') as parts) n
  ) as author_name
from public.reviews r
join public.listings l on l.id = r.listing_id
join public.profiles p on p.id = r.author_id
where r.status = 'visible'
  and l.status <> 'deleted';

grant select on public.reviews_public to anon, authenticated;

-- listings_public: las mismas columnas de siempre y, al final, cantidad y promedio de reseñas.
create or replace view public.listings_public
with (security_invoker = false) as
select
  l.id,
  l.owner_id,
  l.type,
  l.title,
  l.description,
  l.price_ars,
  l.price_unit,
  l.district,
  l.address,
  l.requirements,
  l.pets_allowed,
  l.guarantee_required,
  l.capacity,
  l.amenities,
  l.lat,
  l.lng,
  l.photo_urls,
  l.status,
  l.featured,
  l.booking_enabled,
  l.expires_at,
  l.created_at,
  p.full_name as owner_name,
  p.whatsapp,
  coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id,
      'name', o.name,
      'starts_at', to_char(o.starts_at, 'HH24:MI'),
      'ends_at', to_char(o.ends_at, 'HH24:MI'),
      'price_ars', o.price_ars
    ) order by o.sort_order)
    from public.listing_offers o
    where o.listing_id = l.id
  ), '[]'::jsonb) as offers,
  coalesce(rs.review_count, 0) as review_count,
  rs.rating_avg
from public.listings l
join public.profiles p on p.id = l.owner_id
left join lateral (
  select count(*)::integer as review_count, round(avg(r.rating)::numeric, 1) as rating_avg
  from public.reviews r
  where r.listing_id = l.id and r.status = 'visible'
) rs on true
where l.status = 'active'
  and l.expires_at > now();

grant select on public.listings_public to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Denuncias de reseñas (mismo sistema: tabla reports, mismo tope diario por visitante)
-- ---------------------------------------------------------------------------

alter table public.reports
  add column if not exists review_id uuid references public.reviews (id) on delete cascade;

alter table public.reports drop constraint if exists reports_subject_check;
alter table public.reports add constraint reports_subject_check
  check (num_nonnulls(listing_id, seek_id, review_id) = 1);

create unique index if not exists reports_review_visitor_uidx
  on public.reports (review_id, visitor_id)
  where review_id is not null;
create unique index if not exists reports_review_reporter_uidx
  on public.reports (review_id, reporter_id)
  where review_id is not null and reporter_id is not null;
create index if not exists reports_review_idx on public.reports (review_id);

drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports
  for insert to anon, authenticated
  with check (
    reason in ('estafa', 'alquilado', 'falso', 'falso_alquilado', 'datos', 'inapropiado', 'otro')
    and char_length(visitor_id) between 8 and 80
    and (reporter_id is null or reporter_id = auth.uid())
    and (
      (listing_id is not null and seek_id is null and review_id is null and not exists (
        select 1 from public.listings l
        where l.id = listing_id and l.owner_id = auth.uid()
      ))
      or
      (seek_id is not null and listing_id is null and review_id is null and not exists (
        select 1 from public.seeks s
        where s.id = seek_id and s.owner_id = auth.uid()
      ))
      or
      (review_id is not null and listing_id is null and seek_id is null and not exists (
        select 1 from public.reviews r
        where r.id = review_id and r.author_id = auth.uid()
      ))
    )
  );

create or replace function public.hide_after_three_reports()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  total integer;
begin
  if new.listing_id is not null then
    select count(distinct r.reporter_id) into total
    from public.reports r
    join public.listings l on l.id = r.listing_id
    where r.listing_id = new.listing_id
      and r.resolved_at is null
      and r.reporter_id is not null
      and r.reporter_id is distinct from l.owner_id;
    if total >= 3 then
      perform set_config('lavalle.system', 'on', true);
      update public.listings
      set status = 'hidden',
          hidden_reason = 'reports'
      where id = new.listing_id
        and status = 'active';
      perform set_config('lavalle.system', 'off', true);
    end if;
  elsif new.review_id is not null then
    select count(distinct r.reporter_id) into total
    from public.reports r
    join public.reviews v on v.id = r.review_id
    where r.review_id = new.review_id
      and r.resolved_at is null
      and r.reporter_id is not null
      and r.reporter_id is distinct from v.author_id;
    if total >= 3 then
      perform set_config('lavalle.system', 'on', true);
      update public.reviews
      set status = 'hidden',
          hidden_reason = 'reports'
      where id = new.review_id
        and status = 'visible';
      perform set_config('lavalle.system', 'off', true);
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.trg_denuncia()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  titulo text := '';
  link text := 'https://lavallealquila.com.ar/';
  motivo text := coalesce(new.reason, '');
  aviso uuid;
begin
  if new.listing_id is not null then
    select l.title into titulo from public.listings l where l.id = new.listing_id;
    link := 'https://lavallealquila.com.ar/#/aviso/' || new.listing_id::text;
  elsif new.seek_id is not null then
    select left(s.note, 80) into titulo from public.seeks s where s.id = new.seek_id;
    titulo := 'Busco alquiler' || case when titulo is not null and titulo <> '' then ': ' || titulo else '' end;
    link := 'https://lavallealquila.com.ar/#/busco/' || new.seek_id::text;
  elsif new.review_id is not null then
    select left(r.comment, 80), r.listing_id into titulo, aviso from public.reviews r where r.id = new.review_id;
    titulo := 'Reseña' || case when titulo is not null and titulo <> '' then ': ' || titulo else '' end;
    link := 'https://lavallealquila.com.ar/#/admin';
  end if;
  perform private.avisar_mail(jsonb_build_object(
    'type', 'report_received',
    'report_id', new.id,
    'listing_id', coalesce(new.listing_id, aviso),
    'seek_id', new.seek_id,
    'review_id', new.review_id,
    'reason', motivo,
    'details', left(coalesce(new.details, ''), 500),
    'title', coalesce(titulo, ''),
    'link', link
  ));
  return new;
exception when others then
  raise warning 'trg_denuncia falló: %', sqlerrm;
  return new;
end;
$$;

revoke all on function private.trg_denuncia() from public, anon, authenticated;
