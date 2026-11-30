-- Lavalle Alquila · repaso periódico de suscripciones contra Mercado Pago.
-- Por qué: Mercado Pago ignora la notification_url que mandamos al crear cada suscripción
-- (preapproval). Los avisos solo llegan si la URL está cargada en el panel de la aplicación
-- (Tus integraciones > Webhooks). Si no llegan, un pago queda «pendiente» en nuestra base
-- aunque Mercado Pago ya haya cobrado. Este repaso llama cada 10 minutos a la Edge Function
-- mp-webhook ({action:"reconcile"}), que vuelve a leer el estado en Mercado Pago de las
-- suscripciones pendientes (últimos 2 días) y de las vigentes (renovaciones, bajas).
-- NO lleva secretos: usa el mismo x-webhook-secret que ya tiene private.avisar_mail
-- (el secret WEBHOOK_SECRET de las Edge Functions, que es de todo el proyecto).

create or replace function private.repasar_suscripciones()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  if not exists (
    select 1 from public.subscriptions
    where mp_preapproval_id is not null
      and (status in ('authorized', 'paused')
           or (status = 'pending' and created_at > now() - interval '2 days'))
  ) then
    return 'nada';
  end if;
  v_secret := substring(pg_get_functiondef('private.avisar_mail(jsonb)'::regprocedure)
                        from '''x-webhook-secret'', ''([^'']+)''');
  if v_secret is null or v_secret = '__WEBHOOK_SECRET__' then
    raise warning 'repasar_suscripciones: no encontré el secreto en private.avisar_mail';
    return 'sin_secreto';
  end if;
  perform net.http_post(
    url := 'https://tfiggzureidsozbzkyif.supabase.co/functions/v1/mp-webhook',
    body := jsonb_build_object('action', 'reconcile'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
    timeout_milliseconds := 30000
  );
  return 'enviado';
exception when others then
  raise warning 'repasar_suscripciones falló: %', sqlerrm;
  return 'error';
end;
$$;
revoke all on function private.repasar_suscripciones() from public, anon, authenticated;

do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'repasar-suscripciones';
  perform cron.schedule('repasar-suscripciones', '*/10 * * * *', 'select private.repasar_suscripciones()');
exception when others then
  raise notice 'pg_cron no quedó activo (%). Activalo en Database > Extensions y repetí este bloque.', sqlerrm;
end $$;
