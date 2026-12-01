// Edge Function «enviar-mail» de Lavalle Alquila.
// La llaman los triggers de la base (pg_net) con el header x-webhook-secret.
// Manda por Resend (API HTTP) los mails de bienvenida, «aviso publicado» y los 4 de suscripción
// (subscription_started, payment_failed, subscription_cancelled, subscription_ended),
// la denuncia al equipo, el botón de arrepentimiento (equipo + quien lo pide), el código de regalo
// la alerta de búsqueda del plan Pro (seek_alert) y los reportes/sugerencias (feedback_received).
// Secrets necesarios: RESEND_API_KEY, WEBHOOK_SECRET.
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya los inyecta Supabase solo.
// Desplegar SIN verificación de JWT (la autenticación es el secreto compartido).
import { createClient } from "npm:@supabase/supabase-js@2";

const FROM = "Lavalle Alquila <no-responder@lavallealquila.com.ar>";
const SITE = "https://lavallealquila.com.ar";

const TEMPLATES: Record<string, { subject: string; html: string }> = {
  welcome: {
    subject: "Te damos la bienvenida a Lavalle Alquila",
    html: "<!DOCTYPE html>\n<html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"color-scheme\" content=\"light only\"><title>¡Te damos la bienvenida!</title></head>\n<body style=\"margin:0;padding:0;background:#FEE8D0;\">\n<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:#FEE8D0;font-size:1px;line-height:1px;\">Así se alquila en Lavalle: publicá gratis y te escriben por WhatsApp.&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;\"><tr><td align=\"center\" style=\"padding:24px 12px;\">\n<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;max-width:600px;background:#FFF8F0;border:1px solid #EBD4B8;border-radius:20px;\">\n<tr><td style=\"padding:28px 32px 8px 32px;\" align=\"left\"><a href=\"https://lavallealquila.com.ar\" style=\"text-decoration:none;\"><img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-horizontal.png\" width=\"150\" height=\"50\" alt=\"Lavalle Alquila\" style=\"display:block;border:0;width:150px;height:auto;\"></a></td></tr>\n<tr><td style=\"padding:16px 32px 0 32px;\">\n  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;border-radius:16px;\"><tr><td style=\"padding:28px 24px;\" align=\"center\">\n    <img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-marca-512.png\" width=\"96\" alt=\"\" style=\"display:block;border:0;width:96px;height:auto;margin:0 auto 16px auto;\">\n    <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 auto 14px auto;\"><tr><td width=\"22\" height=\"5\" style=\"background:#FC6F20;font-size:0;line-height:0;\">&nbsp;</td><td width=\"4\"></td><td width=\"22\" height=\"5\" style=\"background:#D9A51E;font-size:0;line-height:0;\">&nbsp;</td><td width=\"4\"></td><td width=\"22\" height=\"5\" style=\"background:#9E2B25;font-size:0;line-height:0;\">&nbsp;</td></tr></table>\n    <div style=\"font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.5px;font-weight:700;color:#C34B0B;text-transform:uppercase;\">Ya sos parte</div>\n    <h1 style=\"margin:8px 0 0 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:32px;line-height:38px;font-weight:800;color:#323232;\">¡Te damos la bienvenida!</h1>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:24px 32px 0 32px;\" align=\"left\"><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">¡Hola, {{NOMBRE}}! Tu cuenta ya está lista.</p><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Acá se publican casas, departamentos, quinchos, salones y puestos de Lavalle. Publicar es gratis y los interesados te escriben por WhatsApp.</p><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\"><strong>Un consejo:</strong> nunca pagues una seña sin ver la propiedad. Lavalle Alquila no cobra señas ni intermedia el pago.</p></td></tr>\n<tr><td style=\"padding:8px 32px 8px 32px;\" align=\"center\">\n  <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;\"><tr><td align=\"center\" bgcolor=\"#FC6F20\" style=\"border-radius:999px;\">\n    <a href=\"https://lavallealquila.com.ar/\" target=\"_blank\" style=\"display:block;padding:15px 24px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:17px;line-height:20px;font-weight:700;color:#323232;text-decoration:none;border-radius:999px;\">Ver los alquileres</a>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:14px 32px 0 32px;\" align=\"left\">\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Si el botón no funciona, copiá y pegá este link en tu navegador:<br><a href=\"https://lavallealquila.com.ar/\" style=\"color:#C34B0B;word-break:break-all;\">https://lavallealquila.com.ar/</a></p>\n</td></tr>\n\n<tr><td style=\"padding:20px 32px 28px 32px;\" align=\"left\"><p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">¿Tenés algo para alquilar? Publicarlo es gratis y lleva un par de minutos.</p></td></tr>\n<tr><td style=\"background:#323232;border-radius:0 0 19px 19px;padding:22px 32px;\" align=\"left\">\n  <p style=\"margin:0 0 4px 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:800;color:#FFF8F0;\">Lavalle <span style=\"color:#FC6F20;\">Alquila</span></p>\n  <p style=\"margin:0 0 10px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#EBD4B8;\">Alquileres en Lavalle, Mendoza. Publicá gratis, te escriben por WhatsApp.</p>\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#EBD4B8;\"><a href=\"https://lavallealquila.com.ar\" style=\"color:#FFF8F0;text-decoration:underline;\">lavallealquila.com.ar</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#privacidad\" style=\"color:#EBD4B8;\">Privacidad</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#terminos\" style=\"color:#EBD4B8;\">Términos</a><br>Este mail es automático, no hace falta que lo respondas.</p>\n</td></tr>\n</table></td></tr></table></body></html>",
  },
  listing_published: {
    subject: "Tu aviso ya está publicado",
    html: "<!DOCTYPE html>\n<html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"color-scheme\" content=\"light only\"><title>¡Tu aviso ya está online!</title></head>\n<body style=\"margin:0;padding:0;background:#FEE8D0;\">\n<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:#FEE8D0;font-size:1px;line-height:1px;\">Ya lo pueden ver los vecinos. Compartilo.&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;\"><tr><td align=\"center\" style=\"padding:24px 12px;\">\n<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;max-width:600px;background:#FFF8F0;border:1px solid #EBD4B8;border-radius:20px;\">\n<tr><td style=\"padding:28px 32px 8px 32px;\" align=\"left\"><a href=\"https://lavallealquila.com.ar\" style=\"text-decoration:none;\"><img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-horizontal.png\" width=\"150\" height=\"50\" alt=\"Lavalle Alquila\" style=\"display:block;border:0;width:150px;height:auto;\"></a></td></tr>\n<tr><td style=\"padding:16px 32px 0 32px;\">\n  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;border-radius:16px;\"><tr><td style=\"padding:28px 24px;\" align=\"center\">\n    <img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-marca-512.png\" width=\"96\" alt=\"\" style=\"display:block;border:0;width:96px;height:auto;margin:0 auto 16px auto;\">\n    <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 auto 14px auto;\"><tr><td width=\"22\" height=\"5\" style=\"background:#FC6F20;font-size:0;line-height:0;\">&nbsp;</td><td width=\"4\"></td><td width=\"22\" height=\"5\" style=\"background:#D9A51E;font-size:0;line-height:0;\">&nbsp;</td><td width=\"4\"></td><td width=\"22\" height=\"5\" style=\"background:#9E2B25;font-size:0;line-height:0;\">&nbsp;</td></tr></table>\n    <div style=\"font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.5px;font-weight:700;color:#C34B0B;text-transform:uppercase;\">Aviso publicado</div>\n    <h1 style=\"margin:8px 0 0 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:32px;line-height:38px;font-weight:800;color:#323232;\">¡Tu aviso ya está online!</h1>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:24px 32px 0 32px;\" align=\"left\"><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">¡Hola, {{NOMBRE}}! Publicamos <strong>{{TITULO_AVISO}}</strong> y ya lo puede ver cualquiera en Lavalle Alquila.</p><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Compartí el link por WhatsApp o redes para que llegue a más gente. Cuando se alquile, entrá a Mis avisos y marcalo como alquilado para que nadie te escriba de más.</p></td></tr>\n<tr><td style=\"padding:8px 32px 8px 32px;\" align=\"center\">\n  <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;\"><tr><td align=\"center\" bgcolor=\"#FC6F20\" style=\"border-radius:999px;\">\n    <a href=\"{{LINK_AVISO}}\" target=\"_blank\" style=\"display:block;padding:15px 24px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:17px;line-height:20px;font-weight:700;color:#323232;text-decoration:none;border-radius:999px;\">Ver mi aviso</a>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:14px 32px 0 32px;\" align=\"left\">\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Si el botón no funciona, copiá y pegá este link en tu navegador:<br><a href=\"{{LINK_AVISO}}\" style=\"color:#C34B0B;word-break:break-all;\">{{LINK_AVISO}}</a></p>\n</td></tr>\n\n<tr><td style=\"padding:20px 32px 28px 32px;\" align=\"left\"><p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Recordá: nunca pidas ni pagues una seña sin que el inquilino vea la propiedad.</p></td></tr>\n<tr><td style=\"background:#323232;border-radius:0 0 19px 19px;padding:22px 32px;\" align=\"left\">\n  <p style=\"margin:0 0 4px 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:800;color:#FFF8F0;\">Lavalle <span style=\"color:#FC6F20;\">Alquila</span></p>\n  <p style=\"margin:0 0 10px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#EBD4B8;\">Alquileres en Lavalle, Mendoza. Publicá gratis, te escriben por WhatsApp.</p>\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#EBD4B8;\"><a href=\"https://lavallealquila.com.ar\" style=\"color:#FFF8F0;text-decoration:underline;\">lavallealquila.com.ar</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#privacidad\" style=\"color:#EBD4B8;\">Privacidad</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#terminos\" style=\"color:#EBD4B8;\">Términos</a><br>Este mail es automático, no hace falta que lo respondas.</p>\n</td></tr>\n</table></td></tr></table></body></html>",
  },
  subscription_started: {
    subject: "Ya sos {{PLAN}} en Lavalle Alquila",
    html: "<!DOCTYPE html>\n<html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"color-scheme\" content=\"light only\"><title>¡Ya sos {{PLAN}}!</title></head>\n<body style=\"margin:0;padding:0;background:#FEE8D0;\">\n<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:#FEE8D0;font-size:1px;line-height:1px;\">Recibimos tu pago. Acá tenés el detalle de tu suscripción.&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;\"><tr><td align=\"center\" style=\"padding:24px 12px;\">\n<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;max-width:600px;background:#FFF8F0;border:1px solid #EBD4B8;border-radius:20px;\">\n<tr><td style=\"padding:28px 32px 8px 32px;\" align=\"left\"><a href=\"https://lavallealquila.com.ar\" style=\"text-decoration:none;\"><img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-horizontal.png\" width=\"150\" height=\"50\" alt=\"Lavalle Alquila\" style=\"display:block;border:0;width:150px;height:auto;\"></a></td></tr>\n<tr><td style=\"padding:16px 32px 0 32px;\">\n  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;border-radius:16px;\"><tr><td style=\"padding:28px 24px;\" align=\"center\">\n    <img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-marca-512.png\" width=\"96\" alt=\"\" style=\"display:block;border:0;width:96px;height:auto;margin:0 auto 16px auto;\">\n    <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 auto 14px auto;\"><tr><td width=\"22\" height=\"5\" style=\"background:#FC6F20;font-size:0;line-height:0;\">&nbsp;</td><td width=\"4\"></td><td width=\"22\" height=\"5\" style=\"background:#D9A51E;font-size:0;line-height:0;\">&nbsp;</td><td width=\"4\"></td><td width=\"22\" height=\"5\" style=\"background:#9E2B25;font-size:0;line-height:0;\">&nbsp;</td></tr></table>\n    <div style=\"font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.5px;font-weight:700;color:#C34B0B;text-transform:uppercase;\">Suscripción confirmada</div>\n    <h1 style=\"margin:8px 0 0 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:32px;line-height:38px;font-weight:800;color:#323232;\">¡Ya sos {{PLAN}}!</h1>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:24px 32px 0 32px;\" align=\"left\"><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">¡Hola, {{NOMBRE}}! Recibimos tu pago y tu suscripción ya está activa.</p><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\"><strong>Plan:</strong> {{PLAN}} · {{IMPORTE}} {{PERIODO}}, con Mercado Pago.<br><strong>Renovación:</strong> {{FRASE}}</p><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Tu plan incluye:</p>{{BENEFICIOS}}<p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\"><strong>¿Querés darte de baja?</strong> Tenés dos opciones:</p><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\"><strong>Botón de arrepentimiento:</strong> dentro de los 10 días desde que te suscribiste. Cancelamos la suscripción y te devolvemos todo lo que pagaste.<br><strong>Cancelar suscripción:</strong> en cualquier momento, desde «Mi suscripción». No te cobramos más y el plan sigue hasta el fin del período pagado.</p><table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 0 14px 0;\"><tr><td align=\"center\" bgcolor=\"#FC6F20\" style=\"border-radius:999px;\"><a href=\"https://lavallealquila.com.ar/#/arrepentimiento\" target=\"_blank\" style=\"display:block;padding:12px 18px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:15px;line-height:20px;font-weight:700;color:#323232;text-decoration:none;border-radius:999px;\">Botón de arrepentimiento</a></td><td width=\"10\" style=\"font-size:0;line-height:0;\">&nbsp;</td><td align=\"center\" bgcolor=\"#FC6F20\" style=\"border-radius:999px;\"><a href=\"https://lavallealquila.com.ar/#/suscripcion\" target=\"_blank\" style=\"display:block;padding:12px 18px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:15px;line-height:20px;font-weight:700;color:#323232;text-decoration:none;border-radius:999px;\">Cancelar suscripción</a></td></tr></table><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">¿Dudas? Escribinos a <a href=\"mailto:lavallealquila@gmail.com\" style=\"color:#C34B0B;\">lavallealquila@gmail.com</a>.</p></td></tr>\n<tr><td style=\"padding:8px 32px 8px 32px;\" align=\"center\">\n  <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;\"><tr><td align=\"center\" bgcolor=\"#FC6F20\" style=\"border-radius:999px;\">\n    <a href=\"{{LINK}}\" target=\"_blank\" style=\"display:block;padding:15px 24px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:17px;line-height:20px;font-weight:700;color:#323232;text-decoration:none;border-radius:999px;\">Ver mi suscripción</a>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:14px 32px 0 32px;\" align=\"left\">\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Si el botón no funciona, copiá y pegá este link en tu navegador:<br><a href=\"{{LINK}}\" style=\"color:#C34B0B;word-break:break-all;\">{{LINK}}</a></p>\n</td></tr>\n\n<tr><td style=\"padding:20px 32px 28px 32px;\" align=\"left\"><p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Tus datos de tarjeta los guarda Mercado Pago. Lavalle Alquila nunca los ve.</p></td></tr>\n<tr><td style=\"background:#323232;border-radius:0 0 19px 19px;padding:22px 32px;\" align=\"left\">\n  <p style=\"margin:0 0 4px 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:800;color:#FFF8F0;\">Lavalle <span style=\"color:#FC6F20;\">Alquila</span></p>\n  <p style=\"margin:0 0 10px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#EBD4B8;\">Alquileres en Lavalle, Mendoza. Publicá gratis, te escriben por WhatsApp.</p>\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#EBD4B8;\"><a href=\"https://lavallealquila.com.ar\" style=\"color:#FFF8F0;text-decoration:underline;\">lavallealquila.com.ar</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#privacidad\" style=\"color:#EBD4B8;\">Privacidad</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#terminos\" style=\"color:#EBD4B8;\">Términos</a><br>Este mail es automático, no hace falta que lo respondas.</p>\n</td></tr>\n</table></td></tr></table></body></html>",
  },
  payment_failed: {
    subject: "No pudimos cobrar tu suscripción",
    html: "<!DOCTYPE html>\n<html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"color-scheme\" content=\"light only\"><title>No pudimos cobrar tu suscripción</title></head>\n<body style=\"margin:0;padding:0;background:#FEE8D0;\">\n<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:#FEE8D0;font-size:1px;line-height:1px;\">Revisá tu medio de pago en Mercado Pago.&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;\"><tr><td align=\"center\" style=\"padding:24px 12px;\">\n<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;max-width:600px;background:#FFF8F0;border:1px solid #EBD4B8;border-radius:20px;\">\n<tr><td style=\"padding:28px 32px 8px 32px;\" align=\"left\"><a href=\"https://lavallealquila.com.ar\" style=\"text-decoration:none;\"><img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-horizontal.png\" width=\"150\" height=\"50\" alt=\"Lavalle Alquila\" style=\"display:block;border:0;width:150px;height:auto;\"></a></td></tr>\n<tr><td style=\"padding:16px 32px 0 32px;\">\n  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;border-radius:16px;\"><tr><td style=\"padding:28px 24px;\" align=\"center\">\n    <img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-marca-512.png\" width=\"96\" alt=\"\" style=\"display:block;border:0;width:96px;height:auto;margin:0 auto 16px auto;\">\n    <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 auto 14px auto;\"><tr><td width=\"22\" height=\"5\" style=\"background:#FC6F20;font-size:0;line-height:0;\">&nbsp;</td><td width=\"4\"></td><td width=\"22\" height=\"5\" style=\"background:#D9A51E;font-size:0;line-height:0;\">&nbsp;</td><td width=\"4\"></td><td width=\"22\" height=\"5\" style=\"background:#9E2B25;font-size:0;line-height:0;\">&nbsp;</td></tr></table>\n    <div style=\"font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.5px;font-weight:700;color:#C34B0B;text-transform:uppercase;\">Pago pendiente</div>\n    <h1 style=\"margin:8px 0 0 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:32px;line-height:38px;font-weight:800;color:#323232;\">No pudimos cobrar tu suscripción</h1>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:24px 32px 0 32px;\" align=\"left\"><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">¡Hola, {{NOMBRE}}! Mercado Pago no pudo cobrar tu plan <strong>{{PLAN}}</strong>. Suele pasar por falta de saldo o por una tarjeta vencida.</p><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Mercado Pago va a reintentar solo. {{FRASE}} Si hace falta, cambiá el medio de pago desde tu cuenta de Mercado Pago.</p></td></tr>\n<tr><td style=\"padding:8px 32px 8px 32px;\" align=\"center\">\n  <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;\"><tr><td align=\"center\" bgcolor=\"#FC6F20\" style=\"border-radius:999px;\">\n    <a href=\"{{LINK}}\" target=\"_blank\" style=\"display:block;padding:15px 24px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:17px;line-height:20px;font-weight:700;color:#323232;text-decoration:none;border-radius:999px;\">Revisar mi suscripción</a>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:14px 32px 0 32px;\" align=\"left\">\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Si el botón no funciona, copiá y pegá este link en tu navegador:<br><a href=\"{{LINK}}\" style=\"color:#C34B0B;word-break:break-all;\">{{LINK}}</a></p>\n</td></tr>\n\n<tr><td style=\"padding:20px 32px 28px 32px;\" align=\"left\"><p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Si ya lo arreglaste, no tenés que hacer nada más.</p></td></tr>\n<tr><td style=\"background:#323232;border-radius:0 0 19px 19px;padding:22px 32px;\" align=\"left\">\n  <p style=\"margin:0 0 4px 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:800;color:#FFF8F0;\">Lavalle <span style=\"color:#FC6F20;\">Alquila</span></p>\n  <p style=\"margin:0 0 10px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#EBD4B8;\">Alquileres en Lavalle, Mendoza. Publicá gratis, te escriben por WhatsApp.</p>\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#EBD4B8;\"><a href=\"https://lavallealquila.com.ar\" style=\"color:#FFF8F0;text-decoration:underline;\">lavallealquila.com.ar</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#privacidad\" style=\"color:#EBD4B8;\">Privacidad</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#terminos\" style=\"color:#EBD4B8;\">Términos</a><br>Este mail es automático, no hace falta que lo respondas.</p>\n</td></tr>\n</table></td></tr></table></body></html>",
  },
  subscription_cancelled: {
    subject: "Cancelaste tu suscripción",
    html: "<!DOCTYPE html>\n<html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"color-scheme\" content=\"light only\"><title>Cancelaste tu suscripción</title></head>\n<body style=\"margin:0;padding:0;background:#FEE8D0;\">\n<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:#FEE8D0;font-size:1px;line-height:1px;\">No te vamos a cobrar más.&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;\"><tr><td align=\"center\" style=\"padding:24px 12px;\">\n<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;max-width:600px;background:#FFF8F0;border:1px solid #EBD4B8;border-radius:20px;\">\n<tr><td style=\"padding:28px 32px 8px 32px;\" align=\"left\"><a href=\"https://lavallealquila.com.ar\" style=\"text-decoration:none;\"><img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-horizontal.png\" width=\"150\" height=\"50\" alt=\"Lavalle Alquila\" style=\"display:block;border:0;width:150px;height:auto;\"></a></td></tr>\n<tr><td style=\"padding:16px 32px 0 32px;\">\n  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;border-radius:16px;\"><tr><td style=\"padding:28px 24px;\" align=\"center\">\n    <img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-marca-512.png\" width=\"96\" alt=\"\" style=\"display:block;border:0;width:96px;height:auto;margin:0 auto 16px auto;\">\n    <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 auto 14px auto;\"><tr><td width=\"22\" height=\"5\" style=\"background:#FC6F20;font-size:0;line-height:0;\">&nbsp;</td><td width=\"4\"></td><td width=\"22\" height=\"5\" style=\"background:#D9A51E;font-size:0;line-height:0;\">&nbsp;</td><td width=\"4\"></td><td width=\"22\" height=\"5\" style=\"background:#9E2B25;font-size:0;line-height:0;\">&nbsp;</td></tr></table>\n    <div style=\"font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.5px;font-weight:700;color:#C34B0B;text-transform:uppercase;\">Suscripción cancelada</div>\n    <h1 style=\"margin:8px 0 0 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:32px;line-height:38px;font-weight:800;color:#323232;\">Cancelaste tu suscripción</h1>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:24px 32px 0 32px;\" align=\"left\"><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">¡Hola, {{NOMBRE}}! Cancelamos tu suscripción al plan <strong>{{PLAN}}</strong> y no te vamos a cobrar más. {{FRASE}}</p><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Después vas a volver al plan Gratis: queda 1 aviso activo (el más reciente) y los demás vencen, pero no se borra nada. Si cambiás de idea, podés volver a suscribirte cuando quieras.</p></td></tr>\n<tr><td style=\"padding:8px 32px 8px 32px;\" align=\"center\">\n  <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;\"><tr><td align=\"center\" bgcolor=\"#FC6F20\" style=\"border-radius:999px;\">\n    <a href=\"{{LINK}}\" target=\"_blank\" style=\"display:block;padding:15px 24px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:17px;line-height:20px;font-weight:700;color:#323232;text-decoration:none;border-radius:999px;\">Ver mi suscripción</a>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:14px 32px 0 32px;\" align=\"left\">\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Si el botón no funciona, copiá y pegá este link en tu navegador:<br><a href=\"{{LINK}}\" style=\"color:#C34B0B;word-break:break-all;\">{{LINK}}</a></p>\n</td></tr>\n\n<tr><td style=\"padding:20px 32px 28px 32px;\" align=\"left\"><p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Gracias por haber usado el plan {{PLAN}}.</p></td></tr>\n<tr><td style=\"background:#323232;border-radius:0 0 19px 19px;padding:22px 32px;\" align=\"left\">\n  <p style=\"margin:0 0 4px 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:800;color:#FFF8F0;\">Lavalle <span style=\"color:#FC6F20;\">Alquila</span></p>\n  <p style=\"margin:0 0 10px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#EBD4B8;\">Alquileres en Lavalle, Mendoza. Publicá gratis, te escriben por WhatsApp.</p>\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#EBD4B8;\"><a href=\"https://lavallealquila.com.ar\" style=\"color:#FFF8F0;text-decoration:underline;\">lavallealquila.com.ar</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#privacidad\" style=\"color:#EBD4B8;\">Privacidad</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#terminos\" style=\"color:#EBD4B8;\">Términos</a><br>Este mail es automático, no hace falta que lo respondas.</p>\n</td></tr>\n</table></td></tr></table></body></html>",
  },
  subscription_ended: {
    subject: "Volviste al plan Gratis",
    html: "<!DOCTYPE html>\n<html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"color-scheme\" content=\"light only\"><title>Volviste al plan Gratis</title></head>\n<body style=\"margin:0;padding:0;background:#FEE8D0;\">\n<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:#FEE8D0;font-size:1px;line-height:1px;\">Tu plan terminó. Tus avisos siguen guardados.&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;\"><tr><td align=\"center\" style=\"padding:24px 12px;\">\n<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;max-width:600px;background:#FFF8F0;border:1px solid #EBD4B8;border-radius:20px;\">\n<tr><td style=\"padding:28px 32px 8px 32px;\" align=\"left\"><a href=\"https://lavallealquila.com.ar\" style=\"text-decoration:none;\"><img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-horizontal.png\" width=\"150\" height=\"50\" alt=\"Lavalle Alquila\" style=\"display:block;border:0;width:150px;height:auto;\"></a></td></tr>\n<tr><td style=\"padding:16px 32px 0 32px;\">\n  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;border-radius:16px;\"><tr><td style=\"padding:28px 24px;\" align=\"center\">\n    <img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-marca-512.png\" width=\"96\" alt=\"\" style=\"display:block;border:0;width:96px;height:auto;margin:0 auto 16px auto;\">\n    <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 auto 14px auto;\"><tr><td width=\"22\" height=\"5\" style=\"background:#FC6F20;font-size:0;line-height:0;\">&nbsp;</td><td width=\"4\"></td><td width=\"22\" height=\"5\" style=\"background:#D9A51E;font-size:0;line-height:0;\">&nbsp;</td><td width=\"4\"></td><td width=\"22\" height=\"5\" style=\"background:#9E2B25;font-size:0;line-height:0;\">&nbsp;</td></tr></table>\n    <div style=\"font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.5px;font-weight:700;color:#C34B0B;text-transform:uppercase;\">Plan terminado</div>\n    <h1 style=\"margin:8px 0 0 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:32px;line-height:38px;font-weight:800;color:#323232;\">Volviste al plan Gratis</h1>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:24px 32px 0 32px;\" align=\"left\"><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">¡Hola, {{NOMBRE}}! Tu plan <strong>{{PLAN}}</strong> terminó y ahora tenés el plan Gratis: queda 1 aviso activo, el más reciente.</p><p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Los demás avisos vencieron, pero no se borraron: los podés renovar cuando vuelvas a suscribirte. Cuando quieras, mirá los planes.</p></td></tr>\n<tr><td style=\"padding:8px 32px 8px 32px;\" align=\"center\">\n  <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;\"><tr><td align=\"center\" bgcolor=\"#FC6F20\" style=\"border-radius:999px;\">\n    <a href=\"{{LINK}}\" target=\"_blank\" style=\"display:block;padding:15px 24px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:17px;line-height:20px;font-weight:700;color:#323232;text-decoration:none;border-radius:999px;\">Ver los planes</a>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:14px 32px 0 32px;\" align=\"left\">\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Si el botón no funciona, copiá y pegá este link en tu navegador:<br><a href=\"{{LINK}}\" style=\"color:#C34B0B;word-break:break-all;\">{{LINK}}</a></p>\n</td></tr>\n\n<tr><td style=\"padding:20px 32px 28px 32px;\" align=\"left\"><p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Gracias por haber estado con nosotros.</p></td></tr>\n<tr><td style=\"background:#323232;border-radius:0 0 19px 19px;padding:22px 32px;\" align=\"left\">\n  <p style=\"margin:0 0 4px 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:800;color:#FFF8F0;\">Lavalle <span style=\"color:#FC6F20;\">Alquila</span></p>\n  <p style=\"margin:0 0 10px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#EBD4B8;\">Alquileres en Lavalle, Mendoza. Publicá gratis, te escriben por WhatsApp.</p>\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#EBD4B8;\"><a href=\"https://lavallealquila.com.ar\" style=\"color:#FFF8F0;text-decoration:underline;\">lavallealquila.com.ar</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#privacidad\" style=\"color:#EBD4B8;\">Privacidad</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#terminos\" style=\"color:#EBD4B8;\">Términos</a><br>Este mail es automático, no hace falta que lo respondas.</p>\n</td></tr>\n</table></td></tr></table></body></html>",
  },
  report_received: {
    subject: "Nueva denuncia en Lavalle Alquila",
    html: "<!DOCTYPE html>\n<html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"color-scheme\" content=\"light only\"><title>Nueva denuncia en Lavalle Alquila</title></head>\n<body style=\"margin:0;padding:0;background:#FEE8D0;\">\n<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:#FEE8D0;font-size:1px;line-height:1px;\">Alguien denunció una publicación.&nbsp;&zwnj;</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;\"><tr><td align=\"center\" style=\"padding:24px 12px;\">\n<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;max-width:600px;background:#FFF8F0;border:1px solid #EBD4B8;border-radius:20px;\">\n<tr><td style=\"padding:28px 32px 8px 32px;\" align=\"left\"><a href=\"https://lavallealquila.com.ar\" style=\"text-decoration:none;\"><img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-horizontal.png\" width=\"150\" height=\"50\" alt=\"Lavalle Alquila\" style=\"display:block;border:0;width:150px;height:auto;\"></a></td></tr>\n<tr><td style=\"padding:16px 32px 0 32px;\">\n  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;border-radius:16px;\"><tr><td style=\"padding:28px 24px;\" align=\"center\">\n    <div style=\"font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.5px;font-weight:700;color:#9E2B25;text-transform:uppercase;\">Moderación</div>\n    <h1 style=\"margin:8px 0 0 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:32px;line-height:38px;font-weight:800;color:#323232;\">Nueva denuncia</h1>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:24px 32px 0 32px;\" align=\"left\">\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Alguien denunció <strong>{{TITULO}}</strong>.</p>\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Motivo: <strong>{{MOTIVO}}</strong></p>\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">{{DETALLE}}</p>\n</td></tr>\n<tr><td style=\"padding:8px 32px 8px 32px;\" align=\"center\">\n  <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;\"><tr><td align=\"center\" bgcolor=\"#FC6F20\" style=\"border-radius:999px;\">\n    <a href=\"{{LINK}}\" target=\"_blank\" style=\"display:block;padding:15px 24px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:17px;line-height:20px;font-weight:700;color:#323232;text-decoration:none;border-radius:999px;\">Ver la publicación</a>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:14px 32px 28px 32px;\" align=\"left\">\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Revisala en Moderación. Podés marcarla como resuelta u ocultar el aviso.</p>\n</td></tr>\n<tr><td style=\"background:#323232;border-radius:0 0 19px 19px;padding:22px 32px;\" align=\"left\">\n  <p style=\"margin:0 0 4px 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:800;color:#FFF8F0;\">Lavalle <span style=\"color:#FC6F20;\">Alquila</span></p>\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#EBD4B8;\"><a href=\"https://lavallealquila.com.ar/#/admin\" style=\"color:#FFF8F0;text-decoration:underline;\">Abrir moderación</a></p>\n</td></tr>\n</table></td></tr></table></body></html>\n",
  },
  regret_team: {
    subject: "Pedido de arrepentimiento {{CODIGO}}",
    html: "<!DOCTYPE html>\n<html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"color-scheme\" content=\"light only\"><title>Pedido de arrepentimiento {{CODIGO}}</title></head>\n<body style=\"margin:0;padding:0;background:#FEE8D0;\">\n<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:#FEE8D0;font-size:1px;line-height:1px;\">Alguien pidió la baja y el reintegro de su suscripción.&nbsp;&zwnj;</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;\"><tr><td align=\"center\" style=\"padding:24px 12px;\">\n<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;max-width:600px;background:#FFF8F0;border:1px solid #EBD4B8;border-radius:20px;\">\n<tr><td style=\"padding:28px 32px 8px 32px;\" align=\"left\"><a href=\"https://lavallealquila.com.ar\" style=\"text-decoration:none;\"><img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-horizontal.png\" width=\"150\" height=\"50\" alt=\"Lavalle Alquila\" style=\"display:block;border:0;width:150px;height:auto;\"></a></td></tr>\n<tr><td style=\"padding:16px 32px 0 32px;\">\n  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;border-radius:16px;\"><tr><td style=\"padding:28px 24px;\" align=\"center\">\n    <div style=\"font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.5px;font-weight:700;color:#9E2B25;text-transform:uppercase;\">Arrepentimiento</div>\n    <h1 style=\"margin:8px 0 0 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:32px;line-height:38px;font-weight:800;color:#323232;\">Pedido de arrepentimiento</h1>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:24px 32px 0 32px;\" align=\"left\">\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Código de trámite: <strong>{{CODIGO}}</strong></p>\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Nombre: <strong>{{NOMBRE_PEDIDO}}</strong><br>Mail de contacto: <strong>{{MAIL_CONTACTO}}</strong><br>Mail de la cuenta: <strong>{{MAIL_CUENTA}}</strong></p>\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Motivo: {{MOTIVO}}</p>\n</td></tr>\n<tr><td style=\"padding:8px 32px 8px 32px;\" align=\"center\">\n  <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;\"><tr><td align=\"center\" bgcolor=\"#FC6F20\" style=\"border-radius:999px;\">\n    <a href=\"https://lavallealquila.com.ar/#/admin\" target=\"_blank\" style=\"display:block;padding:15px 24px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:17px;line-height:20px;font-weight:700;color:#323232;text-decoration:none;border-radius:999px;\">Abrir moderación</a>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:14px 32px 28px 32px;\" align=\"left\">\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Hay que cancelar la suscripción en Mercado Pago, devolver el total pagado y marcar el pedido como resuelto en Moderación. Respondele a quien lo pidió por mail.</p>\n</td></tr>\n<tr><td style=\"background:#323232;border-radius:0 0 19px 19px;padding:22px 32px;\" align=\"left\">\n  <p style=\"margin:0 0 4px 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:800;color:#FFF8F0;\">Lavalle <span style=\"color:#FC6F20;\">Alquila</span></p>\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#EBD4B8;\"><a href=\"https://lavallealquila.com.ar/#/admin\" style=\"color:#FFF8F0;text-decoration:underline;\">Abrir moderación</a></p>\n</td></tr>\n</table></td></tr></table></body></html>\n",
  },
  regret_requester: {
    subject: "Recibimos tu pedido de arrepentimiento ({{CODIGO}})",
    html: "<!DOCTYPE html>\n<html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"color-scheme\" content=\"light only\"><title>Recibimos tu pedido de arrepentimiento</title></head>\n<body style=\"margin:0;padding:0;background:#FEE8D0;\">\n<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:#FEE8D0;font-size:1px;line-height:1px;\">Tu código de trámite es {{CODIGO}}.&nbsp;&zwnj;</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;\"><tr><td align=\"center\" style=\"padding:24px 12px;\">\n<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;max-width:600px;background:#FFF8F0;border:1px solid #EBD4B8;border-radius:20px;\">\n<tr><td style=\"padding:28px 32px 8px 32px;\" align=\"left\"><a href=\"https://lavallealquila.com.ar\" style=\"text-decoration:none;\"><img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-horizontal.png\" width=\"150\" height=\"50\" alt=\"Lavalle Alquila\" style=\"display:block;border:0;width:150px;height:auto;\"></a></td></tr>\n<tr><td style=\"padding:16px 32px 0 32px;\">\n  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;border-radius:16px;\"><tr><td style=\"padding:28px 24px;\" align=\"center\">\n    <div style=\"font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.5px;font-weight:700;color:#9E2B25;text-transform:uppercase;\">Botón de arrepentimiento</div>\n    <h1 style=\"margin:8px 0 0 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:32px;line-height:38px;font-weight:800;color:#323232;\">Recibimos tu pedido</h1>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:24px 32px 0 32px;\" align=\"left\">\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">¡Hola, {{NOMBRE}}! Recibimos tu pedido para arrepentirte de tu suscripción a Lavalle Alquila.</p>\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Tu código de trámite es <strong>{{CODIGO}}</strong>. Guardalo: sirve para cualquier consulta sobre este pedido.</p>\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Mail de la cuenta: <strong>{{MAIL_CUENTA}}</strong></p>\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Si estás dentro de los 10 días corridos desde que contrataste, cancelamos la suscripción y te devolvemos el total que pagaste, por el mismo medio de pago. Te escribimos a este mail cuando esté hecho.</p>\n</td></tr>\n<tr><td style=\"padding:8px 32px 8px 32px;\" align=\"center\">\n  <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;\"><tr><td align=\"center\" bgcolor=\"#FC6F20\" style=\"border-radius:999px;\">\n    <a href=\"https://lavallealquila.com.ar/legales.html#arrepentimiento\" target=\"_blank\" style=\"display:block;padding:15px 24px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:17px;line-height:20px;font-weight:700;color:#323232;text-decoration:none;border-radius:999px;\">Ver los términos</a>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:14px 32px 28px 32px;\" align=\"left\">\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Si no fuiste vos quien hizo este pedido, respondé este mail o escribinos a lavallealquila@gmail.com.</p>\n</td></tr>\n<tr><td style=\"background:#323232;border-radius:0 0 19px 19px;padding:22px 32px;\" align=\"left\">\n  <p style=\"margin:0 0 4px 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:800;color:#FFF8F0;\">Lavalle <span style=\"color:#FC6F20;\">Alquila</span></p>\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#EBD4B8;\"><a href=\"https://lavallealquila.com.ar\" style=\"color:#FFF8F0;text-decoration:underline;\">lavallealquila.com.ar</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#terminos\" style=\"color:#FFF8F0;text-decoration:underline;\">Términos</a></p>\n</td></tr>\n</table></td></tr></table></body></html>\n",
  },
  promo_started: {
    subject: "Tenés Pro de regalo por {{DIAS}} días",
    html: "<!DOCTYPE html>\n<html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"color-scheme\" content=\"light only\"><title>Tenés Pro de regalo por {{DIAS}} días</title></head>\n<body style=\"margin:0;padding:0;background:#FEE8D0;\">\n<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:#FEE8D0;font-size:1px;line-height:1px;\">Tu código ya está activo.&nbsp;&zwnj;</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;\"><tr><td align=\"center\" style=\"padding:24px 12px;\">\n<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;max-width:600px;background:#FFF8F0;border:1px solid #EBD4B8;border-radius:20px;\">\n<tr><td style=\"padding:28px 32px 8px 32px;\" align=\"left\"><a href=\"https://lavallealquila.com.ar\" style=\"text-decoration:none;\"><img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-horizontal.png\" width=\"150\" height=\"50\" alt=\"Lavalle Alquila\" style=\"display:block;border:0;width:150px;height:auto;\"></a></td></tr>\n<tr><td style=\"padding:16px 32px 0 32px;\">\n  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;border-radius:16px;\"><tr><td style=\"padding:28px 24px;\" align=\"center\">\n    <div style=\"font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.5px;font-weight:700;color:#9E2B25;text-transform:uppercase;\">Código de regalo</div>\n    <h1 style=\"margin:8px 0 0 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:32px;line-height:38px;font-weight:800;color:#323232;\">Tenés Pro de regalo</h1>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:24px 32px 0 32px;\" align=\"left\">\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">¡Hola, {{NOMBRE}}! Tu código ya está activo: tenés el plan <strong>Pro</strong> gratis por {{DIAS}} días, hasta el <strong>{{HASTA}}</strong>.</p>\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Con Pro publicás todos los avisos que quieras, tenés 2 destacados que salen primero, el turnero para eventos, alertas por mail cuando alguien busca lo que ofrecés, un cartel con QR para imprimir y respuestas guardadas para WhatsApp.</p>\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">No te vamos a cobrar nada. Cuando termine, volvés solo al plan Gratis: queda activo tu aviso más reciente y los demás vencen, sin borrarse. Si querés seguir con Pro, te podés suscribir cuando quieras.</p>\n</td></tr>\n<tr><td style=\"padding:8px 32px 8px 32px;\" align=\"center\">\n  <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;\"><tr><td align=\"center\" bgcolor=\"#FC6F20\" style=\"border-radius:999px;\">\n    <a href=\"https://lavallealquila.com.ar/#/publicar\" target=\"_blank\" style=\"display:block;padding:15px 24px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:17px;line-height:20px;font-weight:700;color:#323232;text-decoration:none;border-radius:999px;\">Publicar un aviso</a>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:14px 32px 28px 32px;\" align=\"left\">\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Lo ves también en «Mi suscripción», dentro de tu cuenta.</p>\n</td></tr>\n<tr><td style=\"background:#323232;border-radius:0 0 19px 19px;padding:22px 32px;\" align=\"left\">\n  <p style=\"margin:0 0 4px 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:800;color:#FFF8F0;\">Lavalle <span style=\"color:#FC6F20;\">Alquila</span></p>\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#EBD4B8;\"><a href=\"https://lavallealquila.com.ar\" style=\"color:#FFF8F0;text-decoration:underline;\">lavallealquila.com.ar</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#terminos\" style=\"color:#FFF8F0;text-decoration:underline;\">Términos</a></p>\n</td></tr>\n</table></td></tr></table></body></html>\n",
  },
  seek_alert: {
    subject: "Alguien busca {{TIPO_ARTICULO}} en Lavalle",
    html: "<!DOCTYPE html>\n<html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"color-scheme\" content=\"light only\"><title>Alguien busca {{TIPO_ARTICULO}} en Lavalle</title></head>\n<body style=\"margin:0;padding:0;background:#FEE8D0;\">\n<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:#FEE8D0;font-size:1px;line-height:1px;\">{{RESUMEN}}&nbsp;&zwnj;</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;\"><tr><td align=\"center\" style=\"padding:24px 12px;\">\n<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;max-width:600px;background:#FFF8F0;border:1px solid #EBD4B8;border-radius:20px;\">\n<tr><td style=\"padding:28px 32px 8px 32px;\" align=\"left\"><a href=\"https://lavallealquila.com.ar\" style=\"text-decoration:none;\"><img src=\"https://lavallealquila.com.ar/brand/lavalle-alquila-horizontal.png\" width=\"150\" height=\"50\" alt=\"Lavalle Alquila\" style=\"display:block;border:0;width:150px;height:auto;\"></a></td></tr>\n<tr><td style=\"padding:16px 32px 0 32px;\">\n  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;border-radius:16px;\"><tr><td style=\"padding:28px 24px;\" align=\"center\">\n    <div style=\"font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.5px;font-weight:700;color:#9E2B25;text-transform:uppercase;\">Alerta de búsqueda · Pro</div>\n    <h1 style=\"margin:8px 0 0 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:32px;line-height:38px;font-weight:800;color:#323232;\">Alguien busca {{TIPO_ARTICULO}}</h1>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:24px 32px 0 32px;\" align=\"left\">\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">¡Hola, {{NOMBRE}}! Entró un pedido en «Busco alquiler» que coincide con tu aviso <strong>{{TITULO_AVISO}}</strong>. Te avisamos antes de que lo vean los demás.</p>\n  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#FEE8D0;border-radius:14px;margin:0 0 14px 0;\"><tr><td style=\"padding:16px 18px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:15px;line-height:23px;color:#323232;\">{{DETALLE}}<p style=\"margin:10px 0 0 0;font-style:italic;\">«{{NOTA}}»</p><p style=\"margin:10px 0 0 0;font-size:13px;color:#6b5a4a;\">Publicó: {{QUIEN}}</p></td></tr></table>\n  <p style=\"margin:0 0 14px 0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;\">Si te sirve, escribile por WhatsApp. El contacto es directo: nosotros no intervenimos.</p>\n</td></tr>\n<tr><td style=\"padding:8px 32px 8px 32px;\" align=\"center\">\n  <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;\"><tr><td align=\"center\" bgcolor=\"#FC6F20\" style=\"border-radius:999px;\">\n    <a href=\"{{LINK}}\" target=\"_blank\" style=\"display:block;padding:15px 24px;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:17px;line-height:20px;font-weight:700;color:#323232;text-decoration:none;border-radius:999px;\">{{BOTON}}</a>\n  </td></tr></table>\n</td></tr>\n<tr><td style=\"padding:14px 32px 28px 32px;\" align=\"left\">\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5a4a;\">Si el botón no funciona, mirá el pedido acá: <a href=\"{{LINK_PEDIDO}}\" style=\"color:#C34B0B;word-break:break-all;\">{{LINK_PEDIDO}}</a><br>Te llegó porque tenés el plan Pro y un aviso activo del mismo tipo.</p>\n</td></tr>\n<tr><td style=\"background:#323232;border-radius:0 0 19px 19px;padding:22px 32px;\" align=\"left\">\n  <p style=\"margin:0 0 4px 0;font-family:'Bricolage Grotesque','Arial Black',Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:800;color:#FFF8F0;\">Lavalle <span style=\"color:#FC6F20;\">Alquila</span></p>\n  <p style=\"margin:0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#EBD4B8;\"><a href=\"https://lavallealquila.com.ar\" style=\"color:#FFF8F0;text-decoration:underline;\">lavallealquila.com.ar</a> &nbsp;·&nbsp; <a href=\"https://lavallealquila.com.ar/legales.html#terminos\" style=\"color:#FFF8F0;text-decoration:underline;\">Términos</a></p>\n</td></tr>\n</table></td></tr></table></body></html>\n",
  },
};

const TEAM = "lavallealquila@gmail.com";
const MAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function resend(apiKey: string, to: string, subject: string, html: string) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], subject, html }),
  });
  if (!r.ok) {
    console.error("Resend", r.status, await r.text());
    return { ok: false, status: r.status, id: null };
  }
  const sent = await r.json().catch(() => ({}));
  return { ok: true, status: r.status, id: sent?.id ?? null };
}

const SUB_KINDS = new Set(["subscription_started", "payment_failed", "subscription_cancelled", "subscription_ended"]);
const PLAN_NAMES: Record<string, string> = { free: "Gratis", plus: "Plus", pro: "Pro" };
const GRACE_DAYS = 3; // mismo número que supabase/migration-suscripciones.sql y src/plans.js

function ars(n: unknown): string {
  const v = Math.round(Number(n));
  return Number.isFinite(v) && v > 0 ? "$" + String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ".") : "";
}

// «12 de diciembre de 2026» en hora de Argentina; vacío si la fecha no sirve.
function longDate(iso: unknown, minusDays = 0): string {
  const t = new Date(String(iso ?? "")).getTime();
  if (!Number.isFinite(t)) return "";
  return new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Argentina/Mendoza" })
    .format(new Date(t - minusDays * 86400000));
}

// Lo que incluye cada plan pago (mismo contenido que src/plans.js y la página de Planes).
const PLAN_BENEFITS: Record<string, string[]> = {
  plus: ["Hasta 3 avisos activos", "Estadísticas de tus avisos"],
  pro: [
    "Avisos ilimitados",
    "Hasta 2 avisos destacados",
    "Turnero para eventos",
    "Alertas por mail cuando alguien publica un «Busco» que coincide con lo que ofrecés",
    "Cartel con QR para imprimir",
    "Respuestas guardadas para WhatsApp",
    "Estadísticas de tus avisos",
  ],
};
export function benefitsHtml(plan: string): string {
  const items = PLAN_BENEFITS[plan] ?? [];
  if (!items.length) return "";
  return '<ul style="margin:0 0 14px 0;padding:0 0 0 22px;font-family:\'Instrument Sans\',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;">'
    + items.map((t) => `<li style="margin:0 0 4px 0;">${t}</li>`).join("") + "</ul>";
}
function subscriptionVars(kind: string, p: Record<string, unknown>): Record<string, string> {
  const plan = PLAN_NAMES[String(p.plan ?? "")] ?? "";
  let frase = "";
  if (kind === "subscription_started") {
    // Próximo cobro: el que dice Mercado Pago (next) o, si no vino, el acceso menos los días de gracia.
    const d = p.next ? longDate(p.next) : longDate(p.until, GRACE_DAYS);
    const cada = p.interval === "year" ? "cada año" : "cada mes";
    if (d) frase = `se renueva sola ${cada}. El próximo cobro es el ${d}.`;
    else {
      const since = new Date(String(p.since ?? ""));
      const dm = Number.isFinite(since.getTime())
        ? new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Mendoza", day: "2-digit", month: "2-digit" }).format(since)
        : "";
      frase = dm ? `se renueva sola ${cada} desde el ${dm}.` : `se renueva sola ${cada}.`;
    }
  } else if (kind === "payment_failed") {
    const d = longDate(p.until);
    frase = d ? `Mientras tanto, tu plan sigue activo hasta el ${d}.` : "";
  } else if (kind === "subscription_cancelled") {
    const d = longDate(p.until);
    frase = d ? `Tu plan sigue activo hasta el ${d}.` : "";
  }
  return {
    PLAN: plan,
    PERIODO: p.interval === "year" ? "por año" : "por mes",
    IMPORTE: ars(p.amount),
    FRASE: frase,
    BENEFICIOS: kind === "subscription_started" ? benefitsHtml(String(p.plan ?? "")) : "",
    LINK: kind === "subscription_ended" ? `${SITE}/#/planes` : `${SITE}/#/suscripcion`,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function firstName(full: unknown): string {
  const s = typeof full === "string" ? full.trim() : "";
  return s ? s.split(/\s+/)[0].slice(0, 40) : "";
}

// Si no hay nombre, el saludo queda «¡Hola!» en vez de «¡Hola, !».
function fill(html: string, vars: Record<string, string>, name: string): string {
  let out = html;
  if (!name) out = out.replace(", {{NOMBRE}}", "");
  for (const [k, v] of Object.entries(vars)) out = out.split(`{{${k}}}`).join(v);
  return out;
}

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}


const TIPOS: Record<string, [string, string]> = {
  casa: ["Casa", "una casa"], departamento: ["Departamento", "un departamento"], cabana: ["Cabaña", "una cabaña"],
  local: ["Local", "un local"], terreno: ["Terreno", "un terreno"], quincho: ["Quincho", "un quincho"], salon: ["Salón", "un salón"], puesto: ["Puesto", "un puesto"],
};

// Misma regla que src/format.js (normalizeWhatsapp + isWhatsapp).
function waNumber(raw: unknown): string {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  const national10 = (rest: string): string | null => {
    let n = rest.startsWith("0") ? rest.slice(1) : rest;
    if (n.length === 10) return n;
    if (n.length === 12) {
      for (const areaLen of [3, 2, 4]) {
        if (n.slice(areaLen, areaLen + 2) === "15") {
          const out = n.slice(0, areaLen) + n.slice(areaLen + 2);
          if (out.length === 10) return out;
        }
      }
    }
    return null;
  };
  if (d.startsWith("549") || d.startsWith("54")) {
    const rest = d.startsWith("549") ? d.slice(3) : d.slice(2);
    const national = national10(rest);
    if (national) d = `549${national}`;
  } else {
    const national = national10(d);
    if (national) d = `549${national}`;
  }
  if (/^549[0-9]{10}$/.test(d)) return d;
  if (/^[0-9]{10,15}$/.test(d) && !d.startsWith("54")) return d;
  return "";
}

// Variables del mail de alerta de búsqueda (todo escapado; los links se arman acá).
function seekAlertVars(p: Record<string, unknown>): Record<string, string> | null {
  const seekId = String(p.seek_id ?? "");
  const listingId = String(p.listing_id ?? "");
  const tipo = TIPOS[String(p.seek_type ?? "")];
  if (!UUID.test(seekId) || !tipo) return null;
  const pedido = `${SITE}/#/busco/${seekId}`;
  const aviso = UUID.test(listingId) ? `${SITE}/#/aviso/${listingId}` : SITE;
  const quien = String(p.seeker_name ?? "").trim().slice(0, 80);
  const lines = [`<strong>Busca:</strong> ${esc(tipo[0])}`];
  const people = Math.round(Number(p.people));
  if (Number.isFinite(people) && people > 0) lines.push(`<strong>Personas:</strong> ${people}`);
  const fecha = p.wanted_date ? longDate(`${String(p.wanted_date).slice(0, 10)}T12:00:00-03:00`) : "";
  if (fecha) lines.push(`<strong>Fecha:</strong> ${esc(fecha)}`);
  const district = String(p.district ?? "").trim();
  lines.push(`<strong>Dónde:</strong> ${esc(district || "cualquier distrito de Lavalle")}`);
  const budget = ars(p.budget);
  if (budget) lines.push(`<strong>Presupuesto:</strong> hasta ${budget}`);
  const wa = waNumber(p.seeker_whatsapp);
  const texto = `Hola${quien ? ` ${quien.split(/\s+/)[0]}` : ""}. Vi en Lavalle Alquila que buscás ${tipo[1]}. Tengo algo que te puede servir: ${aviso}`;
  return {
    TIPO_ARTICULO: tipo[1],
    RESUMEN: esc(`${tipo[0]}${people > 0 ? ` para ${people} personas` : ""}${fecha ? `, el ${fecha}` : ""}`),
    DETALLE: lines.join("<br>"),
    NOTA: esc(String(p.note ?? "").trim().slice(0, 500)),
    QUIEN: esc(quien || "un vecino"),
    LINK: wa ? `https://wa.me/${wa}?text=${encodeURIComponent(texto)}` : pedido,
    BOTON: wa ? "Escribir por WhatsApp" : "Ver el pedido",
    LINK_PEDIDO: pedido,
    TITULO_AVISO: esc(String(p.listing_title ?? "").slice(0, 120)),
  };
}

type ListingRow = { id?: string; owner_id?: string; title?: string; status?: string };

async function loadListing(sb: ReturnType<typeof createClient>, id: string): Promise<ListingRow | null> {
  for (const table of ["listings", "listings_public"] as const) {
    const { data, error } = await sb.from(table).select("id, owner_id, title, status").eq("id", id).maybeSingle();
    if (data) return data as ListingRow;
    if (error) console.error("lookup", table, error.message);
  }
  // Si el cliente de Supabase no puede leer la tabla, intentamos PostgREST a mano.
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !key) return null;
  for (const table of ["listings", "listings_public"]) {
    try {
      const r = await fetch(`${url}/rest/v1/${table}?id=eq.${id}&select=id,owner_id,title,status`, {
        headers: { apikey: key, Authorization: `Bearer ${key}`, accept: "application/json" },
      });
      if (!r.ok) {
        console.error("lookup fetch", table, r.status, await r.text());
        continue;
      }
      const rows = await r.json();
      if (Array.isArray(rows) && rows[0]) return rows[0] as ListingRow;
    } catch (err) {
      console.error("lookup fetch", table, err);
    }
  }
  return null;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("WEBHOOK_SECRET") ?? "";
  const got = req.headers.get("x-webhook-secret") ?? "";
  if (req.method !== "POST" || !secret || !same(got, secret)) return json({ error: "no autorizado" }, 401);

  let payload: { type?: string; user_id?: string; listing_id?: string; owner_id?: string; title?: string; plan?: string; interval?: string; amount?: number; until?: string; reason?: string; details?: string; link?: string; seek_id?: string; report_id?: string };
  try { payload = await req.json(); } catch { return json({ error: "json inválido" }, 400); }

  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) return json({ error: "falta RESEND_API_KEY" }, 500);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  let userId = "";
  let title = "";
  let link = "";
  const kind = payload.type;

  if (kind === "welcome") {
    if (!payload.user_id || !UUID.test(payload.user_id)) return json({ error: "user_id inválido" }, 400);
    userId = payload.user_id;
  } else if (kind === "listing_published") {
    if (!payload.listing_id || !UUID.test(payload.listing_id)) return json({ error: "listing_id inválido" }, 400);
    // El trigger manda owner_id y title para no depender de un SELECT
    // (si el rol de la función no puede leer listings, el mail no salía).
    title = typeof payload.title === "string" ? payload.title : "";
    if (payload.owner_id && UUID.test(payload.owner_id)) userId = payload.owner_id;
    link = `${SITE}/#/aviso/${payload.listing_id}`;
    const listing = await loadListing(sb, payload.listing_id);
    if (listing) {
      if (listing.status && listing.status !== "active") return json({ skipped: "el aviso no está activo" });
      userId = listing.owner_id || userId;
      title = listing.title || title;
      link = `${SITE}/#/aviso/${listing.id || payload.listing_id}`;
    } else if (!userId) {
      return json({ error: "aviso no encontrado" }, 404);
    }
  } else if (kind && SUB_KINDS.has(kind)) {
    if (!payload.user_id || !UUID.test(payload.user_id)) return json({ error: "user_id inválido" }, 400);
    userId = payload.user_id;
  } else if (kind === "regret_requested") {
    const p = payload as Record<string, unknown>;
    const code = String(p.code ?? "").slice(0, 40);
    const contact = String(p.contact_email ?? "").trim();
    const account = String(p.account_email ?? "").trim();
    if (!/^ARR-\d{8}-\d{4,}$/.test(code) || !MAIL_RE.test(contact)) return json({ error: "pedido inválido" }, 400);
    const who = String(p.name ?? "").trim().slice(0, 120);
    const vars = {
      CODIGO: esc(code),
      NOMBRE_PEDIDO: esc(who || "sin nombre"),
      MAIL_CONTACTO: esc(contact),
      MAIL_CUENTA: esc(account || contact),
      MOTIVO: esc(String(p.reason ?? "").trim().slice(0, 1000) || "sin motivo"),
    };
    const team = TEMPLATES.regret_team;
    const mine = TEMPLATES.regret_requester;
    const name = firstName(who);
    const a = await resend(apiKey, TEAM, team.subject.split("{{CODIGO}}").join(code), fill(team.html, vars, ""));
    const b = await resend(apiKey, contact, mine.subject.split("{{CODIGO}}").join(code), fill(mine.html, { ...vars, NOMBRE: esc(name) }, name));
    console.log("enviado", kind, code, a.id ?? "sin id", b.id ?? "sin id");
    if (!a.ok || !b.ok) return json({ error: "Resend rechazó el envío", team: a.status, requester: b.status }, 502);
    return json({ ok: true, type: kind, ids: [a.id, b.id] });
  } else if (kind === "promo_started") {
    if (!payload.user_id || !UUID.test(payload.user_id)) return json({ error: "user_id inválido" }, 400);
    userId = payload.user_id;
  } else if (kind === "seek_alert") {
    if (!payload.user_id || !UUID.test(payload.user_id)) return json({ error: "user_id inválido" }, 400);
    if (!seekAlertVars(payload as Record<string, unknown>)) return json({ error: "pedido inválido" }, 400);
    userId = payload.user_id;
  } else if (kind === "feedback_received") {
    const p = payload as Record<string, unknown>;
    const tipo = p.kind === "suggestion" ? "Sugerencia" : "Problema";
    const msg = String(p.message ?? "").trim().slice(0, 2000);
    if (!msg) return json({ error: "pedido inválido" }, 400);
    const contact = String(p.email ?? "").trim().slice(0, 200);
    const replyTo = MAIL_RE.test(contact) ? contact : "";
    const row = (k: string, v: string) => `<tr><td style="padding:4px 12px 4px 0;color:#6b5a4a;vertical-align:top;white-space:nowrap;">${k}</td><td style="padding:4px 0;color:#323232;">${v}</td></tr>`;
    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"></head><body style="margin:0;padding:24px 12px;background:#FEE8D0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;">
<div style="max-width:600px;margin:0 auto;background:#FFF8F0;border:1px solid #EBD4B8;border-radius:20px;padding:28px 32px;">
<div style="font-size:12px;letter-spacing:1.5px;font-weight:700;color:#9E2B25;text-transform:uppercase;">${tipo} desde la página</div>
<p style="font-size:16px;line-height:25px;color:#323232;white-space:pre-wrap;margin:14px 0 18px;">${esc(msg)}</p>
<table role="presentation" style="font-size:13px;line-height:19px;border-collapse:collapse;">
${row("Mail", replyTo ? esc(replyTo) : "no dejó")}${row("Pantalla", esc(String(p.route ?? "").slice(0, 300) || "sin dato"))}${row("Cuenta", p.user_id ? esc(String(p.user_id)) : "sin sesión")}${row("Navegador", esc(String(p.user_agent ?? "").slice(0, 300) || "sin dato"))}
</table>
<p style="font-size:13px;color:#6b5a4a;margin:18px 0 0;">${replyTo ? "Respondé este mail para contestarle." : ""} Lo ves y lo marcás resuelto en <a href="${SITE}/#/admin" style="color:#9E2B25;">Moderación</a>.</p>
</div></body></html>`;
    const subject = `${tipo}: ${msg.replace(/\s+/g, " ").slice(0, 60)}${msg.length > 60 ? "…" : ""}`;
    const body: Record<string, unknown> = { from: FROM, to: [TEAM], subject, html };
    if (replyTo) body.reply_to = replyTo;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      console.error("Resend", r.status, await r.text());
      return json({ error: "Resend rechazó el envío", status: r.status }, 502);
    }
    const sent = await r.json().catch(() => ({}));
    console.log("enviado", kind, TEAM, sent?.id ?? "sin id");
    return json({ ok: true, type: kind, id: sent?.id ?? null });
  } else if (kind === "report_received") {
    const tpl = TEMPLATES.report_received;
    const motivo = String(payload.reason ?? "");
    const detalle = String(payload.details ?? "").trim();
    const titulo = String(payload.title ?? "una publicación");
    const href = String(payload.link ?? `${SITE}/#/admin`);
    const html = fill(tpl.html, {
      TITULO: esc(titulo || "una publicación"),
      MOTIVO: esc(motivo || "sin motivo"),
      DETALLE: detalle ? esc(detalle) : "Sin comentario.",
      LINK: href,
    }, "");
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [TEAM], subject: tpl.subject, html }),
    });
    if (!r.ok) {
      console.error("Resend", r.status, await r.text());
      return json({ error: "Resend rechazó el envío", status: r.status }, 502);
    }
    const sent = await r.json().catch(() => ({}));
    console.log("enviado", kind, TEAM, sent?.id ?? "sin id");
    return json({ ok: true, type: kind, id: sent?.id ?? null });
  } else {
    return json({ error: "tipo desconocido" }, 400);
  }

  const { data: u, error: uerr } = await sb.auth.admin.getUserById(userId);
  const email = u?.user?.email;
  if (uerr || !email) return json({ error: "usuario sin mail" }, 404);

  const meta = (u.user.user_metadata ?? {}) as Record<string, unknown>;
  let name = firstName(meta.full_name ?? meta.name);
  const { data: p } = await sb.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  if (p?.full_name) name = firstName(p.full_name);

  const tpl = TEMPLATES[kind!];
  const extra: Record<string, string> = SUB_KINDS.has(kind!) ? subscriptionVars(kind!, payload as Record<string, unknown>) : {};
  if (kind === "promo_started") {
    const days = Math.max(1, Math.round(Number((payload as Record<string, unknown>).days) || 15));
    extra.DIAS = String(days);
    extra.HASTA = longDate(payload.until) || `dentro de ${days} días`;
  }
  if (kind === "seek_alert") Object.assign(extra, seekAlertVars(payload as Record<string, unknown>));
  const html = fill(tpl.html, { NOMBRE: esc(name), TITULO_AVISO: esc(title), LINK_AVISO: link, ...extra }, name);
  const subject = tpl.subject.split("{{PLAN}}").join(extra.PLAN ?? "").split("{{DIAS}}").join(extra.DIAS ?? "")
    .split("{{TIPO_ARTICULO}}").join(extra.TIPO_ARTICULO ?? "");

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [email], subject, html }),
  });
  if (!r.ok) {
    console.error("Resend", r.status, await r.text());
    return json({ error: "Resend rechazó el envío", status: r.status }, 502);
  }
  // Guardamos el id de Resend: queda en net._http_response y en los logs,
  // así se puede rastrear si el mail se entregó, rebotó o fue a spam.
  const sent = await r.json().catch(() => ({}));
  console.log("enviado", kind, userId, sent?.id ?? "sin id");
  return json({ ok: true, type: kind, id: sent?.id ?? null });
});
