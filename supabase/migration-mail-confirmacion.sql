-- Lavalle Alquila · mail de confirmación de suscripción: UNA sola vez por suscripción.
-- Es idempotente y NO lleva secretos. Necesita migration-suscripciones.sql.
--
-- El mail «Ya sos {{PLAN}}» (subscription_started) sale cuando la fila pasa a 'authorized',
-- venga del webhook de Mercado Pago, del repaso cada 10 minutos o del sync de la página.
-- La marca confirmation_sent_at se pone en un trigger BEFORE (con la fila bloqueada), así que
-- aunque lleguen a la vez el webhook y el repaso, o la suscripción se pause y vuelva, sale un solo mail.

alter table public.subscriptions add column if not exists confirmation_sent_at timestamptz;
comment on column public.subscriptions.confirmation_sent_at is 'Cuándo salió el mail de confirmación (subscription_started). Una vez por suscripción.';

-- Las que ya se activaron alguna vez no vuelven a recibirlo.
update public.subscriptions
set confirmation_sent_at = coalesce(last_paid_at, created_at)
where confirmation_sent_at is null
  and (status = 'authorized' or last_paid_at is not null);

create or replace function private.subscriptions_confirmacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.confirmation_sent_at is not null then
    new.confirmation_sent_at := old.confirmation_sent_at; -- nunca se borra ni se mueve
  elsif new.status = 'authorized' and new.confirmation_sent_at is null then
    new.confirmation_sent_at := now();
  elsif tg_op = 'INSERT' then
    new.confirmation_sent_at := null;
  end if;
  return new;
end;
$$;
revoke all on function private.subscriptions_confirmacion() from public, anon, authenticated;

drop trigger if exists subscriptions_confirmacion on public.subscriptions;
create trigger subscriptions_confirmacion
  before insert or update on public.subscriptions
  for each row execute function private.subscriptions_confirmacion();

create or replace function private.trg_suscripcion_mail()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Suscripción confirmada (primera vez que Mercado Pago la autoriza).
  if new.confirmation_sent_at is not null
     and (tg_op = 'INSERT' or old.confirmation_sent_at is null) then
    perform private.avisar_mail(jsonb_build_object(
      'type', 'subscription_started',
      'user_id', new.user_id,
      'plan', new.plan_id,
      'interval', new.billing_interval,
      'amount', new.amount_ars,
      'until', new.access_until,
      'next', new.next_payment_at,
      'since', coalesce(new.last_paid_at, new.confirmation_sent_at)
    ));
  end if;

  -- Falló un cobro: una vez por cobro fallido.
  if new.payment_failed_at is not null
     and (tg_op = 'INSERT' or new.payment_failed_at is distinct from old.payment_failed_at) then
    perform private.avisar_mail(jsonb_build_object(
      'type', 'payment_failed',
      'user_id', new.user_id,
      'plan', new.plan_id,
      'until', new.access_until
    ));
  end if;

  -- El usuario canceló: el plan sigue hasta access_until.
  if tg_op = 'UPDATE' and new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    perform private.avisar_mail(jsonb_build_object(
      'type', 'subscription_cancelled',
      'user_id', new.user_id,
      'plan', new.plan_id,
      'until', new.access_until
    ));
  end if;
  return new;
exception when others then
  raise warning 'trg_suscripcion_mail falló: %', sqlerrm;
  return new;
end;
$$;
revoke all on function private.trg_suscripcion_mail() from public, anon, authenticated;
