-- El WhatsApp del perfil es opcional (la columna ya era nullable).
-- Si lo dejan vacío, lo guardamos como null. Al publicar un aviso o un «Busco»
-- los triggers existentes siguen pidiendo nombre y WhatsApp.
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
  if new.whatsapp is not null and new.whatsapp !~ '^[0-9]{10,15}$' then
    raise exception 'Revisá el WhatsApp: solo números, con código de país';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
