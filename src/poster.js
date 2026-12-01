import { typeLabel } from "./format.js";

/** Link del aviso para el QR: sin parámetros de más (solo ?demo=1 en el modo ejemplo). */
export function posterUrl(id, href = typeof location !== "undefined" ? location.href : "https://lavallealquila.com.ar/") {
  const url = new URL(href);
  const demo = url.searchParams.get("demo");
  url.search = demo ? "?demo=1" : "";
  url.hash = `#/aviso/${id}`;
  return url.href;
}

/** Nombre de archivo prolijo: «cartel-quincho-los-alamos.pdf». */
export function posterFileName(title) {
  const slug = String(title || "aviso")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 50) || "aviso";
  return `cartel-${slug}.pdf`;
}

const INK = [50, 50, 50];
const ORANGE = [252, 111, 32];
const ORANGE_DEEP = [195, 75, 11];
const MUTED = [107, 98, 88];
const PAPER = [255, 248, 240];
const CREAM = [254, 232, 208];

/**
 * Arma el cartel A4 con jsPDF: logo, «Se alquila», nombre del lugar, tipo y distrito, QR al aviso y la dirección web.
 * Recibe las librerías por parámetro para poder probarlo en Node (sin navegador).
 */
export async function buildPoster({ jsPDF, QRCode, listing, url, logo }) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const W = 210;
  const H = 297;
  doc.setProperties({ title: `Cartel · ${listing.title}`, creator: "Lavalle Alquila" });

  doc.setFillColor(...PAPER);
  doc.rect(0, 0, W, H, "F");
  // Las tres franjas de la marca, arriba a la izquierda.
  doc.setFillColor(...ORANGE); doc.rect(18, 16, 30, 2.6, "F");
  doc.setFillColor(217, 165, 30); doc.rect(18, 21, 20, 2.6, "F");
  doc.setFillColor(158, 43, 37); doc.rect(18, 26, 10, 2.6, "F");

  if (logo?.dataUrl) {
    const w = 96;
    const h = w * (logo.height / logo.width);
    doc.addImage(logo.dataUrl, "PNG", (W - w) / 2, 34, w, h);
  } else {
    doc.setFont("helvetica", "bold"); doc.setFontSize(30); doc.setTextColor(...INK);
    doc.text("Lavalle Alquila", W / 2, 50, { align: "center" });
  }

  doc.setFont("helvetica", "bold");
  doc.setTextColor(...ORANGE_DEEP);
  doc.setFontSize(54);
  doc.text("SE ALQUILA", W / 2, 92, { align: "center" });

  doc.setTextColor(...INK);
  doc.setFontSize(26);
  const titleLines = doc.splitTextToSize(String(listing.title || ""), W - 36).slice(0, 2);
  doc.text(titleLines, W / 2, 108, { align: "center", lineHeightFactor: 1.15 });
  const afterTitle = 108 + titleLines.length * 10.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(15);
  doc.setTextColor(...MUTED);
  const sub = [typeLabel(listing.type), listing.district].filter(Boolean).join(" · ");
  doc.text(sub, W / 2, afterTitle + 2, { align: "center" });

  const qrSize = 104;
  const qrY = afterTitle + 12;
  const qr = await QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 1, width: 900, color: { dark: "#323232", light: "#ffffff" } });
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...ORANGE);
  doc.setLineWidth(1.6);
  doc.roundedRect((W - qrSize) / 2 - 6, qrY - 6, qrSize + 12, qrSize + 12, 6, 6, "FD");
  doc.addImage(qr, "PNG", (W - qrSize) / 2, qrY, qrSize, qrSize);

  const textY = qrY + qrSize + 18;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19);
  doc.setTextColor(...INK);
  doc.text("Escaneá el código con la cámara", W / 2, textY, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(14);
  doc.setTextColor(...MUTED);
  doc.text("Mirá las fotos y el precio, y consultá por WhatsApp.", W / 2, textY + 8, { align: "center" });

  doc.setFillColor(...CREAM);
  doc.rect(0, H - 24, W, 24, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(...INK);
  doc.text("lavallealquila.com.ar", W / 2, H - 13, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text("Alquileres en Lavalle, Mendoza. Publicá gratis, te escriben por WhatsApp.", W / 2, H - 7.5, { align: "center" });
  return doc;
}

async function loadLogo() {
  const base = import.meta.env?.BASE_URL || "./";
  const response = await fetch(`${base}brand/lavalle-alquila-horizontal.png`);
  if (!response.ok) return null;
  const blob = await response.blob();
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
  return { dataUrl, width: 1192, height: 400 };
}

/** Genera el PDF en el navegador y lo descarga. Las librerías se cargan recién acá. */
export async function downloadPoster(listing) {
  const [{ jsPDF }, qrModule] = await Promise.all([import("jspdf"), import("qrcode")]);
  const QRCode = qrModule.default || qrModule;
  const logo = await loadLogo().catch(() => null);
  const doc = await buildPoster({ jsPDF, QRCode, listing, url: posterUrl(listing.id), logo });
  doc.save(posterFileName(listing.title));
}
