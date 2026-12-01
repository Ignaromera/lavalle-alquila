import { applyFilters, isPublicListing } from "./filter.js";
import { normalizeRegret, regretCode } from "./regret.js";
import { normalizeFeedback } from "./feedback.js";
import { redeemInMemory } from "./promo.js";
import { assertReportReason, canReportAgain, clipReportDetails } from "./reports.js";
import { normalizeSeek, validateSeekFields } from "./seek-fields.js";
import { addDays, clock, hoursLabel, isoDay, isWhatsapp, normalizeWhatsapp, optionalWhatsapp, plusDaysISO, WHATSAPP_ERROR } from "./format.js";
import { ALL_TYPES, AMENITY_IDS, DISTRICT_NAMES, isNightly, isVenue, needsCapacity, pointInLavalle } from "./geo.js";
import { MAX_SAVED_REPLIES, PLANS, UNLIMITED, featuredCount, hasFeature, pickSubscription, planId } from "./plans.js";
import { averageRating, shortName, validateReply, validateReview } from "./reviews.js";

export const IDS = {
  marina: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
  carlos: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
  lucia: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3",
  rosa: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4",
  pedro: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5",
  nico: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6",
  ana: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7",
  hugo: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8",
  marta: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9",
  elena: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa10",
  julieta: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa11",
  casaTulumaya: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
  deptoPlumero: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
  local: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3",
  terreno: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4",
  casaVioletas: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5",
  casaAndre: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb6",
  deptoJocoli: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb7",
  quincho: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb8",
  salon: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb9",
  cabana: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb10",
  puesto: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb11",
  offerMediodia: "cccccccc-cccc-4ccc-8ccc-0000000000a1",
  offerNoche: "cccccccc-cccc-4ccc-8ccc-0000000000a2",
  offerDia: "cccccccc-cccc-4ccc-8ccc-0000000000b1",
};

const MAX_SEEKS = 5;

function profile(partial) {
  return {
    plan: "free",
    max_listings: 1,
    booking_enabled: false,
    is_admin: false,
    ...partial,
  };
}

function baseListing(partial) {
  return {
    pets_allowed: false,
    guarantee_required: true,
    capacity: null,
    amenities: [],
    photo_urls: [],
    status: "active",
    featured: false,
    booking_enabled: false,
    hidden_reason: null,
    requirements: "",
    address: "",
    offers: [],
    ...partial,
  };
}

export function createDemoStore() {
  const profiles = [
    profile({
      id: IDS.marina,
      full_name: "Marina López",
      whatsapp: "5492615550101",
      email: "marina@ejemplo.test",
      plan: "pro",
      max_listings: UNLIMITED,
      booking_enabled: true,
    }),
    profile({
      id: IDS.carlos,
      full_name: "Carlos Pereyra",
      whatsapp: "5492615550102",
      email: "carlos@ejemplo.test",
    }),
    profile({
      id: IDS.lucia,
      full_name: "Lucía Romero",
      whatsapp: "5492615550103",
      email: "lucia@ejemplo.test",
    }),
    profile({
      id: IDS.rosa,
      full_name: "Rosa Méndez",
      whatsapp: "5492615550104",
      email: "rosa@ejemplo.test",
    }),
    profile({
      id: IDS.pedro,
      full_name: "Pedro Álvarez",
      whatsapp: "5492615550105",
      email: "pedro@ejemplo.test",
    }),
    profile({
      id: IDS.nico,
      full_name: "Nicolás Díaz",
      whatsapp: "5492615550106",
      email: "nico@ejemplo.test",
    }),
    profile({
      id: IDS.ana,
      full_name: "Ana Guzmán",
      whatsapp: "5492615550107",
      email: "ana@ejemplo.test",
    }),
    profile({
      id: IDS.hugo,
      full_name: "Hugo Sosa",
      whatsapp: "5492615550108",
      email: "hugo@ejemplo.test",
    }),
    profile({
      id: IDS.marta,
      full_name: "Marta Ríos",
      whatsapp: "5492615550109",
      email: "marta@ejemplo.test",
    }),
    profile({
      id: IDS.elena,
      full_name: "Elena Paz",
      whatsapp: "5492615550110",
      email: "elena@ejemplo.test",
    }),
    profile({
      id: IDS.julieta,
      full_name: "Julieta Sosa",
      whatsapp: "5492615550111",
      email: "julieta@ejemplo.test",
    }),
  ];

  const listings = [
    baseListing({
      id: IDS.casaTulumaya,
      owner_id: IDS.marina,
      type: "casa",
      title: "Casa con patio a cuadras de la plaza",
      description:
        "Casa de material de 3 dormitorios, cocina-comedor, baño y toilette. Patio con parrilla y una parra. Agua y gas de red. A 4 cuadras de la plaza departamental, cerca de la escuela. Se puede ver de tarde, con luz.",
      price_ars: 520000,
      price_unit: "mes",
      district: "Villa Tulumaya",
      address: "San Martín 450, a 4 cuadras de la plaza",
      requirements: "Recibo de sueldo o garantía propietaria en Mendoza.",
      lat: -32.7242,
      lng: -68.5984,
      photo_urls: ["demo/fotos/casa-patio.webp"],
      featured: true,
      created_at: addDays(-12).toISOString(),
      expires_at: plusDaysISO(48),
    }),
    baseListing({
      id: IDS.deptoPlumero,
      owner_id: IDS.carlos,
      type: "departamento",
      title: "Departamento de 2 ambientes, luminoso",
      description:
        "Depto de 2 ambientes con cocina separada, en planta baja. Entra el sol de la mañana. A una cuadra del asfalto, barrio tranquilo. Sirve para una pareja o una persona sola.",
      price_ars: 310000,
      price_unit: "mes",
      district: "El Plumero",
      address: "Los Sauces 120, a una cuadra del asfalto",
      requirements: "Mes de depósito y garantía. Sin mascotas.",
      guarantee_required: true,
      lat: -32.686,
      lng: -68.465,
      photo_urls: ["demo/fotos/depto.webp"],
      created_at: addDays(-4).toISOString(),
      expires_at: plusDaysISO(50),
    }),
    baseListing({
      id: IDS.local,
      owner_id: IDS.lucia,
      type: "local",
      title: "Local a la calle sobre San Martín",
      description:
        "Local de unos 40 m² con vidriera y baño, sobre calle San Martín. Bueno para almacén, peluquería o kiosco. Tiene cortina metálica y un pequeño depósito atrás.",
      price_ars: 380000,
      price_unit: "mes",
      district: "Villa Tulumaya",
      address: "San Martín 210, local con vidriera",
      requirements: "Contrato de 12 meses. Con depósito de 2 meses no hace falta garantía propietaria.",
      guarantee_required: false,
      lat: -32.7198,
      lng: -68.594,
      photo_urls: ["demo/fotos/local.webp"],
      created_at: addDays(-8).toISOString(),
      expires_at: plusDaysISO(40),
    }),
    baseListing({
      id: IDS.terreno,
      owner_id: IDS.marta,
      type: "terreno",
      title: "Lote con derecho de riego, 500 m²",
      description:
        "Lote de 10 por 50, cercado en dos lados, con derecho de agua de riego y acequia al frente. Calle de tierra en buen estado. Sirve para una casa o un parral chico.",
      price_ars: 150000,
      price_unit: "mes",
      district: "Costa de Araujo",
      address: "Calle de tierra, lote 10 frente a la acequia",
      requirements: "Se alquila por año. La seña se conversa después de verlo.",
      pets_allowed: true,
      guarantee_required: false,
      lat: -32.762,
      lng: -68.398,
      photo_urls: ["demo/fotos/vinedo-riego.webp", "demo/fotos/camino-rural.webp"],
      created_at: addDays(-2).toISOString(),
      expires_at: plusDaysISO(55),
    }),
    baseListing({
      id: IDS.casaVioletas,
      owner_id: IDS.elena,
      type: "casa",
      title: "Casa chica con galería y parra",
      description:
        "Casa de 2 dormitorios, galería y fondo con parra. Barrio tranquilo, a pocas cuadras del asfalto. Acepta una mascota chica. El tanque y la bomba andan bien.",
      price_ars: 420000,
      price_unit: "mes",
      district: "Las Violetas",
      address: "Las Heras 80, casa con parra al frente",
      requirements: "Garantía o seguro de caución. Disponibilidad inmediata.",
      pets_allowed: true,
      lat: -32.819,
      lng: -68.604,
      photo_urls: ["demo/fotos/casa-araujo.webp"],
      created_at: addDays(-6).toISOString(),
      expires_at: plusDaysISO(36),
    }),
    baseListing({
      id: IDS.casaAndre,
      owner_id: IDS.hugo,
      type: "casa",
      title: "Casa de 2 dormitorios con patio grande",
      description:
        "Casa recién pintada, dos dormitorios, cocina y baño. Tanque y bomba. Patio grande, a unos 10 minutos del centro del distrito. Preferencia familia.",
      price_ars: 260000,
      price_unit: "mes",
      district: "Ingeniero Gustavo André",
      address: "Calle principal, casa recién pintada a 10 minutos del centro",
      requirements: "Sin garantía propietaria. Se pide depósito. Preferencia familia.",
      pets_allowed: true,
      guarantee_required: false,
      lat: -32.683,
      lng: -68.32,
      photo_urls: ["demo/fotos/casa-antigua.webp"],
      created_at: addDays(-20).toISOString(),
      expires_at: plusDaysISO(5),
    }),
    baseListing({
      id: IDS.deptoJocoli,
      owner_id: IDS.nico,
      type: "departamento",
      title: "Departamento casi regalado, mudate ya",
      description:
        "Depto amoblado, precio de ocasión por viaje. Seña por transferencia para reservarlo hoy. Después coordinamos la visita.",
      price_ars: 90000,
      price_unit: "mes",
      district: "Jocolí",
      address: "Sobre la ruta 40, sin número visible",
      requirements: "Seña hoy por transferencia para bloquearlo.",
      lat: -32.66,
      lng: -68.615,
      photo_urls: ["demo/fotos/depto-moderno.webp"],
      status: "hidden",
      hidden_reason: "reports",
      created_at: addDays(-9).toISOString(),
      expires_at: plusDaysISO(30),
    }),
    baseListing({
      id: IDS.cabana,
      owner_id: IDS.julieta,
      type: "cabana",
      title: "Cabaña de adobe entre viñedos",
      description:
        "Cabaña de un ambiente grande con dormitorio en entrepiso, cocina equipada y baño. Galería con vista a los viñedos y parrilla. Ideal para una pareja o una familia chica, un fin de semana o unas vacaciones cerca de Costa de Araujo.",
      price_ars: 55000,
      price_unit: "dia",
      district: "Costa de Araujo",
      address: "Calle La Primavera s/n, a 2 km de la plaza",
      requirements: "La seña se acuerda por WhatsApp al reservar. En los fines de semana largos, mínimo dos noches.",
      pets_allowed: true,
      guarantee_required: false,
      capacity: 4,
      lat: -32.7612,
      lng: -68.4021,
      photo_urls: ["demo/fotos/camino-rural.webp", "demo/fotos/vinedo-riego.webp"],
      created_at: addDays(-2).toISOString(),
      expires_at: plusDaysISO(58),
    }),
    baseListing({
      id: IDS.quincho,
      owner_id: IDS.marina,
      type: "quincho",
      title: "Quincho Los Álamos, con pileta",
      description:
        "Quincho techado con mesas, parrilla grande y pileta. Fondo cerrado, ideal para cumpleaños y asados. El turno mediodía es de 11 a 16 y el de noche de 20 a 00:30. Música a volumen razonable.",
      price_ars: 180000,
      price_unit: "turno",
      district: "Villa Tulumaya",
      address: "Belgrano 75, fondo Los Álamos",
      requirements: "La reserva se confirma por WhatsApp. No se pide seña por transferencia antes de ver el lugar.",
      offers: [
        { id: IDS.offerMediodia, name: "Mediodía", starts_at: "11:00", ends_at: "16:00", price_ars: 180000 },
        { id: IDS.offerNoche, name: "Noche", starts_at: "20:00", ends_at: "00:30", price_ars: 220000 },
      ],
      capacity: 45,
      amenities: ["pileta", "parrilla", "banos", "estacionamiento"],
      pets_allowed: false,
      guarantee_required: false,
      lat: -32.7185,
      lng: -68.589,
      photo_urls: ["demo/fotos/quincho-1.webp", "demo/fotos/quincho-2.webp", "demo/fotos/asado-mendoza.webp"],
      featured: true,
      booking_enabled: true,
      created_at: addDays(-3).toISOString(),
      expires_at: plusDaysISO(52),
    }),
    baseListing({
      id: IDS.salon,
      owner_id: IDS.rosa,
      type: "salon",
      title: "Salón El Vergel para fiestas",
      description:
        "Salón con cocina equipada, baños separados y estacionamiento para unos 15 autos. Sirve para un casamiento chico, un cumpleaños de 15 o un aniversario. Se visita con turno.",
      price_ars: 320000,
      price_unit: "dia",
      district: "El Vergel",
      address: "Frente a la escuela, salón con portón verde",
      requirements: "Consultá el día por WhatsApp y pasá a verlo antes de dejar una seña.",
      offers: [
        { id: IDS.offerDia, name: "Día completo", starts_at: "11:00", ends_at: "02:00", price_ars: 320000 },
      ],
      capacity: 90,
      amenities: ["cocina", "banos", "estacionamiento", "parrilla"],
      pets_allowed: false,
      guarantee_required: false,
      lat: -32.7875,
      lng: -68.608,
      photo_urls: ["demo/fotos/quincho-3.webp", "demo/fotos/quincho-2.webp"],
      booking_enabled: false,
      created_at: addDays(-7).toISOString(),
      expires_at: plusDaysISO(44),
    }),
    baseListing({
      id: IDS.puesto,
      owner_id: IDS.rosa,
      type: "puesto",
      title: "Puesto El Retamo, para una escapada",
      description:
        "Puesto en el secano, con corrales y un asador. Sirve para un finde en el campo o una reunión chica. Hay que llevar lo que se va a comer y a tomar. Se llega por camino de tierra.",
      price_ars: 120000,
      price_unit: "dia",
      district: "El Retamo",
      address: "Puesto El Retamo, camino al secano",
      requirements: "Consultá por WhatsApp la fecha y cómo llegar. Llevar agua y lo necesario para el día.",
      offers: [
        { id: "cccccccc-cccc-4ccc-8ccc-0000000000c1", name: "Día completo", starts_at: "10:00", ends_at: "20:00", price_ars: 120000 },
      ],
      capacity: 20,
      amenities: ["parrilla", "estacionamiento"],
      pets_allowed: false,
      guarantee_required: false,
      lat: -32.46945,
      lng: -67.38031,
      photo_urls: ["demo/fotos/camino-rural.webp", "demo/fotos/casa-antigua.webp"],
      booking_enabled: false,
      created_at: addDays(-1).toISOString(),
      expires_at: plusDaysISO(59),
    }),
  ];

  const slots = [];
  let slotNumber = 1;
  const slotByKey = new Map();
  for (let day = 2; day <= 18; day += 1) {
    const date = addDays(day);
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    if (!weekend && day % 2 === 1) continue;
    for (const offerId of [IDS.offerMediodia, IDS.offerNoche]) {
      const id = `cccccccc-cccc-4ccc-8ccc-${String(slotNumber).padStart(12, "0")}`;
      slotNumber += 1;
      const slot = {
        id,
        listing_id: IDS.quincho,
        slot_date: isoDay(date),
        offer_id: offerId,
        status: "open",
      };
      slots.push(slot);
      slotByKey.set(`${day}|${offerId}`, slot);
    }
  }

  const confirmed = slotByKey.get(`4|${IDS.offerNoche}`);
  const pending = slotByKey.get(`6|${IDS.offerMediodia}`);
  if (confirmed) confirmed.status = "confirmed";
  if (pending) pending.status = "held";

  const requests = [];
  if (confirmed) {
    requests.push({
      id: "dddddddd-dddd-4ddd-8ddd-000000000001",
      slot_id: confirmed.id,
      listing_id: IDS.quincho,
      requester_name: "Familia Herrera",
      requester_whatsapp: "5492615550199",
      guests: 30,
      note: "Cumpleaños de 15. Llevamos la torta y un equipo chico de sonido.",
      status: "confirmed",
      created_at: addDays(-1).toISOString(),
    });
  }
  if (pending) {
    requests.push({
      id: "dddddddd-dddd-4ddd-8ddd-000000000002",
      slot_id: pending.id,
      listing_id: IDS.quincho,
      requester_name: "Julián Gómez",
      requester_whatsapp: "5492615550188",
      guests: 18,
      note: "Asado de fin de año con la oficina. Seríamos unos 18.",
      status: "pending",
      created_at: addDays(0).toISOString(),
    });
  }

  const reports = [1, 2, 3].map((n) => ({
    id: `eeeeeeee-eeee-4eee-8eee-${String(n).padStart(12, "0")}`,
    listing_id: IDS.deptoJocoli,
    visitor_id: `visitante-ejemplo-${n}`,
    reporter_id: n === 1 ? IDS.marina : n === 2 ? IDS.carlos : null,
    reason: n === 3 ? "falso" : "estafa",
    details: "Pide una seña por transferencia antes de mostrar el departamento.",
    created_at: addDays(-n).toISOString(),
    resolved_at: null,
    resolved_by: null,
  }));

  const seeks = [
    {
      id: "ffffffff-ffff-4fff-8fff-000000000001",
      owner_id: IDS.pedro,
      type: "casa",
      types: ["casa", "departamento"],
      district: "Villa Tulumaya",
      districts: ["Villa Tulumaya", "El Vergel"],
      stay_kind: "para_vivir",
      urgency: "ya",
      budget_ars: 450000,
      note: "Familia con una perra mediana. Buscamos patio o un departamento en planta baja.",
      people: 4,
      wanted_date: null,
      check_in: null,
      check_out: null,
      status: "active",
      created_at: addDays(-3).toISOString(),
      expires_at: plusDaysISO(40),
    },
    {
      id: "ffffffff-ffff-4fff-8fff-000000000002",
      owner_id: IDS.ana,
      type: "local",
      types: ["local"],
      district: "Villa Tulumaya",
      districts: ["Villa Tulumaya"],
      stay_kind: "para_vivir",
      urgency: "proximo_mes",
      budget_ars: 300000,
      note: "Busco un local chico para peluquería, con vidriera a la calle.",
      people: null,
      wanted_date: null,
      check_in: null,
      check_out: null,
      status: "active",
      created_at: addDays(-1).toISOString(),
      expires_at: plusDaysISO(35),
    },
    {
      id: "ffffffff-ffff-4fff-8fff-000000000003",
      owner_id: IDS.hugo,
      type: "quincho",
      types: ["quincho", "salon"],
      district: null,
      districts: [],
      stay_kind: "por_dias",
      urgency: null,
      budget_ars: 250000,
      note: "Cumpleaños de 15 de mi hija. Necesitamos pileta y lugar para un DJ.",
      people: 60,
      wanted_date: isoDay(addDays(24)),
      check_in: isoDay(addDays(24)),
      check_out: isoDay(addDays(24)),
      status: "active",
      created_at: addDays(0).toISOString(),
      expires_at: plusDaysISO(59),
    },
  ];

  const reviews = [
    {
      id: "abababab-abab-4bab-8bab-000000000001",
      listing_id: IDS.quincho,
      author_id: IDS.carlos,
      rating: 5,
      comment: "Festejamos el cumple de mi viejo y estuvo todo impecable. La pileta limpia y la parrilla enorme.",
      reply: "¡Gracias, Carlos! Los esperamos de nuevo cuando quieran.",
      replied_at: addDays(-5).toISOString(),
      status: "visible",
      hidden_reason: null,
      created_at: addDays(-6).toISOString(),
    },
    {
      id: "abababab-abab-4bab-8bab-000000000002",
      listing_id: IDS.quincho,
      author_id: IDS.lucia,
      rating: 4,
      comment: "Muy lindo y cómodo. Le pondría un poco más de luz afuera para la noche.",
      reply: null,
      replied_at: null,
      status: "visible",
      hidden_reason: null,
      created_at: addDays(-2).toISOString(),
    },
    {
      id: "abababab-abab-4bab-8bab-000000000003",
      listing_id: IDS.casaTulumaya,
      author_id: IDS.ana,
      rating: 5,
      comment: "Alquilé dos años esta casa. Marina siempre respondió rápido cuando hubo que arreglar algo.",
      reply: null,
      replied_at: null,
      status: "visible",
      hidden_reason: null,
      created_at: addDays(-9).toISOString(),
    },
    {
      id: "abababab-abab-4bab-8bab-000000000004",
      listing_id: IDS.salon,
      author_id: IDS.nico,
      rating: 1,
      comment: "No vayan, son unos chantas. Llamen al 261 555 0000 y pregunten por el dueño.",
      reply: null,
      replied_at: null,
      status: "visible",
      hidden_reason: null,
      created_at: addDays(-1).toISOString(),
    },
  ];

  const subscriptions = [
    {
      id: "dddddddd-dddd-4ddd-8ddd-000000000001",
      user_id: IDS.marina,
      plan_id: "pro",
      billing_interval: "year",
      amount_ars: PLANS.pro.yearly,
      status: "authorized",
      created_at: addDays(-40).toISOString(),
      last_paid_at: addDays(-40).toISOString(),
      access_until: addDays(325).toISOString(),
      payment_failed_at: null,
    },
  ];
  reports.push({
    id: "eeeeeeee-eeee-4eee-8eee-000000000010",
    listing_id: null,
    seek_id: null,
    review_id: "abababab-abab-4bab-8bab-000000000004",
    visitor_id: "visitante-ejemplo-10",
    reporter_id: IDS.rosa,
    reason: "datos",
    details: "Publica un teléfono y me insulta.",
    created_at: addDays(0).toISOString(),
    resolved_at: null,
    resolved_by: null,
  });
  const store = { profiles, listings, slots, requests, reports, seeks, stats: [], subscriptions, ...extrasStore() };
  store.reviews.push(...reviews);
  store.savedReplies.push(
    { id: crypto.randomUUID(), owner_id: IDS.marina, title: "Precio y seña", body: "¡Hola! El quincho sale $180.000 el turno mediodía y $220.000 la noche. La seña se paga en persona cuando vienen a verlo.", sort_order: 0, created_at: addDays(-4).toISOString() },
    { id: crypto.randomUUID(), owner_id: IDS.marina, title: "Cómo llegar", body: "Estamos en Belgrano 75, Villa Tulumaya. Entrá por el portón verde, al fondo.", sort_order: 1, created_at: addDays(-3).toISOString() },
  );
  (store.feedback ||= []).push({
    id: crypto.randomUUID(), kind: "suggestion", message: "Estaría bueno poder filtrar por cantidad de dormitorios.", contact_email: "martin@ejemplo.com",
    route: "/", user_agent: "Chrome en Android", user_id: null, created_at: addDays(-2).toISOString(), resolved_at: null,
  });
  store.regrets.push({
    id: crypto.randomUUID(), code: regretCode(1, addDays(-1)), full_name: "Lucía Gómez", contact_email: "lucia@ejemplo.com",
    account_email: "lucia@ejemplo.com", reason: "Me suscribí al plan equivocado.", user_id: null,
    created_at: addDays(-1).toISOString(), resolved_at: null,
  });
  seedStats(store);
  return store;
}

function hashText(value) {
  let hash = 0;
  for (const char of String(value)) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return hash;
}

function seedStats(store) {
  const subjects = [
    ...store.listings.filter((item) => item.status !== "deleted").map((item) => ({ type: "listing", id: item.id })),
    ...store.seeks.filter((item) => item.status === "active").map((item) => ({ type: "seek", id: item.id })),
  ];
  for (const subject of subjects) {
    for (let ago = 13; ago >= 0; ago -= 1) {
      const day = isoDay(addDays(-ago));
      const base = 8 + (hashText(`${subject.id}:${day}`) % 22);
      const view = base + (ago < 3 ? 6 : 0);
      const share = Math.max(1, Math.round(view * 0.16));
      const whatsapp = Math.max(0, Math.round(view * 0.09));
      store.stats.push(
        { subject_type: subject.type, subject_id: subject.id, kind: "view", day, count: view },
        { subject_type: subject.type, subject_id: subject.id, kind: "share", day, count: share },
        { subject_type: subject.type, subject_id: subject.id, kind: "whatsapp", day, count: whatsapp },
      );
    }
  }
}

export function trackStat(store, subjectType, subjectId, kind) {
  const listing = subjectType === "listing" ? store.listings.find((item) => item.id === subjectId) : null;
  const seek = subjectType === "seek" ? store.seeks.find((item) => item.id === subjectId) : null;
  const visible = listing
    ? listing.status === "active" && new Date(listing.expires_at) > new Date()
    : seek && seek.status === "active" && new Date(seek.expires_at) > new Date();
  if (!visible || !["view", "share", "whatsapp"].includes(kind)) return;
  const day = isoDay(new Date());
  const row = store.stats.find((item) => item.subject_type === subjectType && item.subject_id === subjectId && item.kind === kind && item.day === day);
  if (row) row.count += 1;
  else store.stats.push({ subject_type: subjectType, subject_id: subjectId, kind, day, count: 1 });
}

export function statsForOwner(store, ownerId) {
  const listings = new Set(store.listings.filter((item) => item.owner_id === ownerId).map((item) => item.id));
  const seeks = new Set(store.seeks.filter((item) => item.owner_id === ownerId).map((item) => item.id));
  return store.stats.filter((row) => (
    (row.subject_type === "listing" && listings.has(row.subject_id))
    || (row.subject_type === "seek" && seeks.has(row.subject_id))
  ));
}

export function emptyStore() {
  return { profiles: [], listings: [], slots: [], requests: [], reports: [], seeks: [], stats: [], subscriptions: [], ...extrasStore() };
}

/** Arrepentimientos y códigos de regalo del modo ejemplo (DEMO15: 15 días de Pro, 5 usos). */
function extrasStore() {
  return {
    regrets: [],
    feedback: [],
    promoGrants: [],
    reviews: [],
    savedReplies: [],
    promoCodes: { DEMO15: { plan_id: "pro", days: 15, max_uses: 5, used: 0, enabled: true, expires_at: null } },
  };
}

function findProfile(store, id) {
  return store.profiles.find((item) => item.id === id) || null;
}

function visibleReviews(store, listingId) {
  return (store.reviews || []).filter((item) => item.listing_id === listingId && item.status === "visible");
}

export function hydrateListing(store, listing) {
  const owner = findProfile(store, listing.owner_id);
  const reviews = visibleReviews(store, listing.id);
  return {
    review_count: reviews.length,
    rating_avg: averageRating(reviews),
    ...listing,
    amenities: listing.amenities || [],
    photo_urls: listing.photo_urls || [],
    offers: listing.offers || [],
    address: listing.address || "",
    owner_name: owner?.full_name || "",
    whatsapp: owner?.whatsapp || "",
    example: true,
  };
}

function hydrateSeek(store, seek) {
  const owner = findProfile(store, seek.owner_id);
  return {
    ...normalizeSeek(seek),
    owner_name: owner?.full_name || "",
    whatsapp: owner?.whatsapp || "",
    example: true,
  };
}

export function publicListings(store, filters) {
  return applyFilters(store.listings.map((item) => hydrateListing(store, item)), filters);
}

export function getListing(store, id) {
  const listing = store.listings.find((item) => item.id === id && item.status !== "deleted");
  return listing ? hydrateListing(store, listing) : null;
}

export function myListings(store, ownerId) {
  return store.listings
    .filter((item) => item.owner_id === ownerId && item.status !== "deleted")
    .map((item) => hydrateListing(store, item))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

function countsTowardLimit(listing, now = new Date()) {
  return (listing.status === "active" || listing.status === "hidden") && new Date(listing.expires_at) > now;
}

function assertDistrict(name) {
  if (!DISTRICT_NAMES.includes(name)) throw new Error("Elegí un distrito de Lavalle");
}

function assertProfileReady(person) {
  if (!person?.full_name || person.full_name.trim().length < 2 || !person.whatsapp) {
    throw new Error("Completá tu nombre y WhatsApp antes de publicar");
  }
}

export function addProfile(store, fields) {
  const whatsapp = normalizeWhatsapp(fields.whatsapp);
  if (!isWhatsapp(whatsapp)) {
    throw new Error(WHATSAPP_ERROR);
  }
  const fullName = String(fields.full_name || "").trim();
  if (fullName.length < 2) throw new Error("Escribí tu nombre");
  const id = crypto.randomUUID();
  const person = profile({
    id,
    full_name: fullName,
    whatsapp,
    email: fields.email || `${id.slice(0, 8)}@ejemplo.test`,
  });
  store.profiles.push(person);
  return person;
}

export function updateProfile(store, id, fields) {
  const person = findProfile(store, id);
  if (!person) throw new Error("No encontramos tu perfil");
  if (fields.full_name != null) {
    const name = String(fields.full_name).trim();
    if (name.length < 2) throw new Error("Escribí tu nombre");
    person.full_name = name;
  }
  if (fields.whatsapp != null) {
    person.whatsapp = optionalWhatsapp(fields.whatsapp);
  }
  return person;
}

function normalizeOffers(rawOffers, fullDay) {
  const source = Array.isArray(rawOffers) ? rawOffers : [];
  if (!source.length) throw new Error("Definí al menos un horario con su precio");
  if (fullDay && source.length !== 1) throw new Error("El día completo es un solo horario");
  return source.map((offer, index) => {
    const name = fullDay ? "Día completo" : String(offer.name || "").trim();
    if (name.length < 2 || name.length > 40) throw new Error("Poné un nombre corto a cada horario");
    const starts = clock(offer.starts_at);
    const ends = clock(offer.ends_at);
    if (!starts || !ends || starts === ends) throw new Error("Revisá la hora de inicio y de fin");
    const price = Number(offer.price_ars);
    if (!Number.isInteger(price) || price < 1000) throw new Error("Cada horario tiene que tener un precio");
    return {
      id: offer.id || crypto.randomUUID(),
      name,
      starts_at: starts,
      ends_at: ends,
      price_ars: price,
      sort_order: index,
    };
  });
}

function normalizeListingInput(input, existing) {
  const type = input.type || existing?.type;
  const venue = isVenue(type);
  const nightly = isNightly(type);
  const amenities = (input.amenities || existing?.amenities || []).filter((id) => AMENITY_IDS.includes(id));
  const fullDay = venue && (input.price_unit === "dia" || (!input.price_unit && existing?.price_unit === "dia"));
  const offers = venue ? normalizeOffers(input.offers || existing?.offers, fullDay) : [];
  const address = String(input.address ?? existing?.address ?? "").trim();
  const listing = {
    type,
    title: String(input.title ?? existing?.title ?? "").trim(),
    description: String(input.description ?? existing?.description ?? "").trim(),
    price_ars: venue ? Math.min(...offers.map((offer) => offer.price_ars)) : Number(input.price_ars ?? existing?.price_ars),
    price_unit: venue ? (fullDay ? "dia" : "turno") : nightly ? "dia" : "mes",
    district: input.district || existing?.district,
    address,
    requirements: String(input.requirements ?? existing?.requirements ?? "").trim(),
    pets_allowed: venue ? false : Boolean(input.pets_allowed),
    guarantee_required: venue ? false : Boolean(input.guarantee_required),
    capacity: needsCapacity(type) ? Number(input.capacity ?? existing?.capacity) : null,
    amenities: venue ? amenities : [],
    offers,
    lat: Number(input.lat ?? existing?.lat),
    lng: Number(input.lng ?? existing?.lng),
    photo_urls: input.photo_urls || existing?.photo_urls || [],
  };
  if (!ALL_TYPES.some((item) => item.id === listing.type)) {
    throw new Error("Elegí el tipo de aviso");
  }
  if (listing.title.length < 8 || listing.title.length > 80) throw new Error("El título tiene que tener entre 8 y 80 caracteres");
  if (listing.description.length < 20 || listing.description.length > 2000) {
    throw new Error("Contá un poco más en la descripción (mínimo 20 caracteres)");
  }
  if (!Number.isInteger(listing.price_ars) || listing.price_ars < 1000) throw new Error("El precio tiene que ser mayor a cero");
  if (address.length < 4 || address.length > 160) throw new Error("Escribí la dirección: calle y número, o una referencia para llegar");
  assertDistrict(listing.district);
  if (listing.requirements.length > 500) throw new Error("Los requisitos son demasiado largos");
  if (listing.photo_urls.length > 6) throw new Error("Podés subir hasta 6 fotos");
  if (!pointInLavalle(listing.lat, listing.lng)) {
    throw new Error("La ubicación tiene que estar dentro del departamento de Lavalle");
  }
  if (needsCapacity(type)) {
    if (!Number.isInteger(listing.capacity) || listing.capacity < 1 || listing.capacity > 2000) {
      throw new Error("Indicá la capacidad del lugar");
    }
  }
  return listing;
}

export function addListing(store, ownerId, input) {
  const person = findProfile(store, ownerId);
  assertProfileReady(person);
  const fields = normalizeListingInput(input);
  const active = store.listings.filter((item) => item.owner_id === ownerId && item.id && countsTowardLimit(item));
  if (active.length >= person.max_listings) {
    throw new Error(`Tu plan permite ${person.max_listings} aviso(s) activo(s). Marcá como alquilado o eliminá el que ya tenés.`);
  }
  const now = new Date().toISOString();
  const listing = baseListing({
    ...fields,
    id: crypto.randomUUID(),
    owner_id: ownerId,
    status: "active",
    featured: false,
    booking_enabled: isVenue(fields.type) && (person.booking_enabled || person.plan === "pro"),
    created_at: now,
    updated_at: now,
    expires_at: plusDaysISO(60),
  });
  store.listings.unshift(listing);
  return hydrateListing(store, listing);
}

export function updateListing(store, ownerId, listingId, input) {
  const listing = store.listings.find((item) => item.id === listingId);
  if (!listing || listing.owner_id !== ownerId) throw new Error("No autorizado");
  if (listing.status === "hidden") {
    throw new Error("Este aviso está en revisión. Solo un administrador puede restaurarlo.");
  }
  const next = normalizeListingInput({ ...listing, ...input, photo_urls: input.photo_urls || listing.photo_urls }, listing);
  const usedOffers = new Set(store.slots.filter((slot) => slot.listing_id === listing.id).map((slot) => slot.offer_id));
  const kept = new Set((next.offers || []).map((offer) => offer.id));
  for (const offerId of usedOffers) {
    if (!kept.has(offerId)) throw new Error("No saques un horario que ya tiene reservas en el calendario");
  }
  Object.assign(listing, next, { updated_at: new Date().toISOString() });
  return hydrateListing(store, listing);
}

export function setListingStatus(store, ownerId, listingId, status) {
  const listing = store.listings.find((item) => item.id === listingId);
  const person = findProfile(store, ownerId);
  if (!listing || listing.owner_id !== ownerId) throw new Error("No autorizado");
  if (listing.status === "hidden") {
    throw new Error("Este aviso está en revisión. Solo un administrador puede restaurarlo.");
  }
  if (!["active", "rented", "deleted"].includes(status)) throw new Error("Estado inválido");
  if (status === "active" && !countsTowardLimit(listing)) {
    const others = store.listings.filter((item) => item.owner_id === ownerId && item.id !== listing.id && countsTowardLimit(item));
    if (others.length >= person.max_listings) {
      throw new Error(`Tu plan permite ${person.max_listings} aviso(s) activo(s). Marcá como alquilado o eliminá el que ya tenés.`);
    }
    listing.expires_at = plusDaysISO(60);
  }
  listing.status = status;
  listing.updated_at = new Date().toISOString();
  return hydrateListing(store, listing);
}

export function renewListing(store, ownerId, listingId) {
  const listing = store.listings.find((item) => item.id === listingId);
  const person = findProfile(store, ownerId);
  if (!listing || listing.owner_id !== ownerId) throw new Error("No se pudo renovar");
  if (listing.status === "hidden") {
    throw new Error("Este aviso está en revisión. Solo un administrador puede restaurarlo.");
  }
  if (listing.status !== "active") throw new Error("No se pudo renovar");
  const wasCounting = countsTowardLimit(listing);
  if (!wasCounting) {
    const others = store.listings.filter((item) => item.owner_id === ownerId && item.id !== listing.id && countsTowardLimit(item));
    if (others.length >= person.max_listings) {
      throw new Error(`Tu plan permite ${person.max_listings} aviso(s) activo(s). Marcá como alquilado o eliminá el que ya tenés.`);
    }
  }
  listing.expires_at = plusDaysISO(60);
  listing.updated_at = new Date().toISOString();
  return hydrateListing(store, listing);
}

function alreadyReported(store, { listingId, seekId, visitorId, reporterId }) {
  return store.reports.some((item) => {
    if (listingId && item.listing_id !== listingId) return false;
    if (seekId && item.seek_id !== seekId) return false;
    if (!listingId && !seekId) return false;
    if (item.visitor_id === visitorId) return true;
    return !!(reporterId && item.reporter_id && item.reporter_id === reporterId);
  });
}

function countedReports(store, listing) {
  const ids = new Set(
    store.reports
      .filter((item) => item.listing_id === listing.id && !item.resolved_at && item.reporter_id && item.reporter_id !== listing.owner_id)
      .map((item) => item.reporter_id),
  );
  return ids.size;
}

export function addReport(store, listingId, visitorId, reason, details, { seekId, reporterId = null } = {}) {
  assertReportReason(reason);
  if (!canReportAgain(store.reports, visitorId)) {
    throw new Error("Llegaste al límite de denuncias por hoy. Probá mañana.");
  }
  if (seekId) {
    const seek = store.seeks.find((item) => item.id === seekId && item.status !== "deleted");
    if (!seek) throw new Error("Esa búsqueda no está");
    if (reporterId && seek.owner_id === reporterId) throw new Error("No se pudo denunciar esta búsqueda. Si es tuya, no hace falta denunciarla.");
    if (alreadyReported(store, { seekId, visitorId, reporterId })) {
      throw new Error("Ya denunciaste esta búsqueda. Gracias.");
    }
    store.reports.push({
      id: crypto.randomUUID(),
      listing_id: null,
      seek_id: seekId,
      visitor_id: visitorId,
      reporter_id: reporterId || null,
      reason,
      details: clipReportDetails(details),
      created_at: new Date().toISOString(),
      resolved_at: null,
      resolved_by: null,
    });
    return store.reports.filter((item) => item.seek_id === seekId && !item.resolved_at).length;
  }
  const listing = store.listings.find((item) => item.id === listingId && item.status !== "deleted");
  if (!listing) throw new Error("Ese aviso no está");
  if (reporterId && listing.owner_id === reporterId) throw new Error("No se pudo denunciar este aviso. Si es tuyo, no hace falta denunciarlo.");
  if (alreadyReported(store, { listingId, visitorId, reporterId })) {
    throw new Error("Ya denunciaste este aviso. Gracias.");
  }
  store.reports.push({
    id: crypto.randomUUID(),
    listing_id: listingId,
    seek_id: null,
    visitor_id: visitorId,
    reporter_id: reporterId || null,
    reason,
    details: clipReportDetails(details),
    created_at: new Date().toISOString(),
    resolved_at: null,
    resolved_by: null,
  });
  const count = countedReports(store, listing);
  if (count >= 3 && listing.status === "active") {
    listing.status = "hidden";
    listing.hidden_reason = "reports";
  }
  return count;
}

export function adminReports(store) {
  return store.reports
    .map((report) => decorateReport(store, report))
    .sort((a, b) => Number(!!a.resolved_at) - Number(!!b.resolved_at) || new Date(b.created_at) - new Date(a.created_at));
}

function decorateReport(store, report) {
  if (report.review_id) {
    const review = (store.reviews || []).find((item) => item.id === report.review_id);
    return {
      ...report,
      subject_type: "review",
      subject_title: review ? `Reseña: ${review.comment}` : "Reseña",
      subject_status: review?.status || "",
      subject_href: review ? `#/aviso/${review.listing_id}` : "#/admin",
    };
  }
  const listing = report.listing_id ? store.listings.find((item) => item.id === report.listing_id) : null;
  const seek = report.seek_id ? store.seeks.find((item) => item.id === report.seek_id) : null;
  return {
    ...report,
    subject_type: listing ? "listing" : "seek",
    subject_title: listing?.title || (seek ? `Busco alquiler: ${seek.note}` : "Publicación"),
    subject_status: listing?.status || seek?.status || "",
    subject_href: listing ? `#/aviso/${listing.id}` : seek ? `#/busco/${seek.id}` : "#/",
  };
}

export function adminResolveReport(store, reportId, actorId = null) {
  const report = store.reports.find((item) => item.id === reportId);
  if (!report) throw new Error("Esa denuncia no está");
  report.resolved_at = new Date().toISOString();
  report.resolved_by = actorId;
  return decorateReport(store, report);
}

export function adminHideListing(store, listingId) {
  const listing = store.listings.find((item) => item.id === listingId);
  if (!listing) throw new Error("Ese aviso no está");
  listing.status = "hidden";
  listing.hidden_reason = listing.hidden_reason || "admin";
  return hydrateListing(store, listing);
}

export function adminRemoveSeek(store, seekId) {
  const seek = store.seeks.find((item) => item.id === seekId);
  if (!seek) throw new Error("Esa búsqueda no está");
  seek.status = "deleted";
}

export function publicSeeks(store) {
  return store.seeks
    .filter((item) => item.status === "active" && new Date(item.expires_at) > new Date())
    .map((item) => hydrateSeek(store, item))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

export function mySeeks(store, ownerId) {
  return store.seeks
    .filter((item) => item.owner_id === ownerId && item.status !== "deleted")
    .map((item) => hydrateSeek(store, item));
}

export function addSeek(store, ownerId, input) {
  const person = findProfile(store, ownerId);
  assertProfileReady(person);
  const active = store.seeks.filter((item) => item.owner_id === ownerId && item.status === "active" && new Date(item.expires_at) > new Date());
  if (active.length >= MAX_SEEKS) throw new Error("Ya tenés varias búsquedas activas. Renová o borrá una.");
  const fields = validateSeekFields(input);
  const note = String(input.note || "").trim();
  if (note.length < 10) throw new Error("Contá en una frase qué necesitás");
  const budget = Number(input.budget_ars);
  if (!Number.isInteger(budget) || budget < 1000) throw new Error("Indicá un presupuesto por mes");
  const seek = {
    id: crypto.randomUUID(),
    owner_id: ownerId,
    type: fields.type,
    types: fields.types,
    district: fields.district,
    districts: fields.districts,
    stay_kind: fields.stay_kind,
    urgency: fields.urgency,
    budget_ars: budget,
    note,
    people: fields.people,
    wanted_date: fields.wanted_date,
    check_in: fields.check_in,
    check_out: fields.check_out,
    status: "active",
    created_at: new Date().toISOString(),
    expires_at: plusDaysISO(60),
  };
  store.seeks.unshift(seek);
  return hydrateSeek(store, seek);
}

export function renewSeek(store, ownerId, seekId) {
  const seek = store.seeks.find((item) => item.id === seekId && item.owner_id === ownerId);
  if (!seek || seek.status !== "active") throw new Error("No se pudo renovar");
  seek.expires_at = plusDaysISO(60);
  return hydrateSeek(store, seek);
}

export function deleteSeek(store, ownerId, seekId) {
  const seek = store.seeks.find((item) => item.id === seekId && item.owner_id === ownerId);
  if (!seek) throw new Error("No autorizado");
  seek.status = "deleted";
}

function venueOwned(store, ownerId, listingId) {
  const listing = store.listings.find((item) => item.id === listingId);
  if (!listing || listing.owner_id !== ownerId) throw new Error("No autorizado");
  if (!isVenue(listing.type) || !listing.booking_enabled) {
    throw new Error("El turnero no está activo en este aviso");
  }
  return listing;
}

export function listSlots(store, listingId) {
  const listing = store.listings.find((item) => item.id === listingId);
  const offers = new Map((listing?.offers || []).map((offer) => [offer.id, offer]));
  return store.slots
    .filter((slot) => slot.listing_id === listingId)
    .map((slot) => {
      const offer = offers.get(slot.offer_id);
      return {
        ...slot,
        offer_name: offer?.name || "",
        starts_at: offer?.starts_at || "",
        ends_at: offer?.ends_at || "",
        price_ars: offer?.price_ars ?? null,
      };
    })
    .sort((a, b) => a.slot_date.localeCompare(b.slot_date) || String(a.starts_at).localeCompare(String(b.starts_at)));
}

export function toggleSlot(store, ownerId, listingId, slotDate, offerId, open) {
  const listing = venueOwned(store, ownerId, listingId);
  const offer = (listing.offers || []).find((item) => item.id === offerId);
  if (!offer) throw new Error("Ese horario no está en el aviso");
  const today = isoDay(new Date());
  const max = isoDay(addDays(180));
  if (slotDate < today || slotDate > max) throw new Error("La fecha tiene que estar entre hoy y los próximos 6 meses");
  const existing = store.slots.find((slot) => slot.listing_id === listingId && slot.slot_date === slotDate && slot.offer_id === offerId);
  if (open) {
    if (existing) return existing;
    const slot = { id: crypto.randomUUID(), listing_id: listingId, slot_date: slotDate, offer_id: offerId, status: "open" };
    store.slots.push(slot);
    return slot;
  }
  if (!existing) return null;
  if (existing.status !== "open" || store.requests.some((item) => item.slot_id === existing.id && item.status !== "rejected")) {
    throw new Error("Ese turno ya está tomado o en consulta");
  }
  store.slots = store.slots.filter((slot) => slot !== existing);
  return null;
}

export function requestBooking(store, input) {
  const slot = store.slots.find((item) => item.id === input.slotId);
  if (!slot || slot.status !== "open") throw new Error("Ese turno ya está tomado o en consulta");
  const listing = store.listings.find((item) => item.id === slot.listing_id);
  if (!listing || !listing.booking_enabled || !isVenue(listing.type) || listing.status !== "active" || new Date(listing.expires_at) <= new Date()) {
    throw new Error("El turnero no está activo en este aviso");
  }
  if (store.requests.some((item) => item.slot_id === slot.id && (item.status === "pending" || item.status === "confirmed"))) {
    throw new Error("Ese turno ya está tomado o en consulta");
  }
  const name = String(input.name || "").trim();
  if (name.length < 2) throw new Error("Escribí tu nombre");
  const whatsapp = normalizeWhatsapp(input.whatsapp);
  if (!isWhatsapp(whatsapp)) throw new Error(WHATSAPP_ERROR);
  const guests = Number(input.guests);
  if (!Number.isInteger(guests) || guests < 1 || guests > listing.capacity) {
    throw new Error("La cantidad de personas no entra en la capacidad del lugar");
  }
  const note = String(input.note || "").trim().slice(0, 400);
  const request = {
    id: crypto.randomUUID(),
    slot_id: slot.id,
    listing_id: listing.id,
    requester_name: name,
    requester_whatsapp: whatsapp,
    guests,
    note,
    status: "pending",
    created_at: new Date().toISOString(),
  };
  store.requests.push(request);
  slot.status = "held";
  return request;
}

export function setBookingStatus(store, actorId, requestId, status) {
  const request = store.requests.find((item) => item.id === requestId);
  if (!request) throw new Error("No encontramos ese pedido");
  const listing = store.listings.find((item) => item.id === request.listing_id);
  const actor = findProfile(store, actorId);
  if (!listing || !actor || (listing.owner_id !== actorId && !actor.is_admin)) throw new Error("No autorizado");
  const slot = store.slots.find((item) => item.id === request.slot_id);
  if (status === "confirmed") {
    if (request.status !== "pending") throw new Error("Ese pedido ya fue resuelto");
    if (store.requests.some((item) => item.slot_id === request.slot_id && item.status === "confirmed")) {
      throw new Error("Ese turno ya tiene una reserva confirmada");
    }
    request.status = "confirmed";
    if (slot) slot.status = "confirmed";
    for (const other of store.requests) {
      if (other.slot_id === request.slot_id && other.id !== request.id && other.status === "pending") other.status = "rejected";
    }
  } else if (status === "rejected") {
    if (request.status !== "pending") throw new Error("Ese pedido ya fue resuelto");
    request.status = "rejected";
    const busy = store.requests.some((item) => item.slot_id === request.slot_id && (item.status === "pending" || item.status === "confirmed"));
    if (slot && !busy) slot.status = "open";
  } else {
    throw new Error("Estado inválido");
  }
  return request;
}

export function myBookingRequests(store, ownerId) {
  const mine = new Set(store.listings.filter((item) => item.owner_id === ownerId).map((item) => item.id));
  return store.requests
    .filter((item) => mine.has(item.listing_id))
    .map((item) => decorateRequest(store, item))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

function offerLabel(listing, slot) {
  const offer = (listing?.offers || []).find((item) => item.id === slot?.offer_id);
  if (!offer) return "";
  return `${offer.name} · ${hoursLabel(offer.starts_at, offer.ends_at)}`;
}

export function getSeek(store, id) {
  const seek = store.seeks.find((item) => item.id === id && item.status !== "deleted");
  if (!seek) return null;
  return hydrateSeek(store, seek);
}

function decorateRequest(store, request) {
  const slot = store.slots.find((item) => item.id === request.slot_id);
  const listing = store.listings.find((item) => item.id === request.listing_id);
  return {
    ...request,
    slot_date: slot?.slot_date || "",
    shift: offerLabel(listing, slot),
    listing_title: listing?.title || "",
  };
}


function sortByFeaturedDate(a, b) {
  const featured = Number(b.featured) - Number(a.featured);
  if (featured) return featured;
  return new Date(b.created_at) - new Date(a.created_at);
}

/** Datos públicos de un anunciante: nombre y cantidades, sin email. */
export function getAdvertiser(store, ownerId, { isAdmin = false } = {}) {
  const person = findProfile(store, ownerId);
  if (!person) return null;
  const listingCount = store.listings.filter((item) => item.owner_id === ownerId && isPublicListing(item)).length;
  const seekCount = store.seeks.filter((item) => (
    item.owner_id === ownerId
    && item.status === "active"
    && new Date(item.expires_at) > new Date()
  )).length;
  const hasPrivate = isAdmin && store.listings.some((item) => item.owner_id === ownerId && item.status !== "deleted");
  if (!isAdmin && listingCount === 0 && seekCount === 0 && !hasPrivate) return null;
  if (!listingCount && !seekCount && !hasPrivate) return null;
  return {
    id: person.id,
    full_name: person.full_name || "",
    listing_count: listingCount,
    seek_count: seekCount,
  };
}

export function advertiserListings(store, ownerId, { includePrivate = false } = {}) {
  return store.listings
    .filter((item) => item.owner_id === ownerId && item.status !== "deleted")
    .filter((item) => includePrivate || isPublicListing(item))
    .map((item) => hydrateListing(store, item))
    .sort(sortByFeaturedDate);
}

export function advertiserSeeks(store, ownerId) {
  return store.seeks
    .filter((item) => (
      item.owner_id === ownerId
      && item.status === "active"
      && new Date(item.expires_at) > new Date()
    ))
    .map((item) => hydrateSeek(store, item))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

export function adminListings(store) {
  return store.listings
    .filter((item) => item.status !== "deleted")
    .map((item) => {
      const reports = store.reports.filter((report) => report.listing_id === item.id);
      const open = reports.filter((report) => !report.resolved_at);
      return { ...hydrateListing(store, item), report_count: open.length, reports: open };
    })
    .sort((a, b) => Number(b.status === "hidden") - Number(a.status === "hidden") || b.report_count - a.report_count);
}

export function adminRestore(store, listingId) {
  const listing = store.listings.find((item) => item.id === listingId);
  if (!listing) throw new Error("Ese aviso no está");
  listing.status = "active";
  listing.hidden_reason = null;
  if (new Date(listing.expires_at) <= new Date()) listing.expires_at = plusDaysISO(60);
  return hydrateListing(store, listing);
}

export function adminRemove(store, listingId) {
  const listing = store.listings.find((item) => item.id === listingId);
  if (!listing) throw new Error("Ese aviso no está");
  listing.status = "deleted";
}

export function adminSetFlags(store, listingId, flags) {
  const listing = store.listings.find((item) => item.id === listingId);
  if (!listing) throw new Error("Ese aviso no está");
  if (flags.featured != null) listing.featured = Boolean(flags.featured);
  if (flags.booking_enabled != null) {
    if (flags.booking_enabled && !isVenue(listing.type)) {
      throw new Error("El turnero solo aplica a quinchos, salones y puestos");
    }
    listing.booking_enabled = Boolean(flags.booking_enabled);
  }
  return hydrateListing(store, listing);
}

export function subscriptionFor(store, userId) {
  return pickSubscription((store.subscriptions || []).filter((row) => row.user_id === userId));
}

export function cancelSubscription(store, userId) {
  const sub = subscriptionFor(store, userId);
  if (!sub || sub.status !== "authorized") throw new Error("No tenés una suscripción para cancelar.");
  sub.status = "cancelled";
  sub.cancelled_at = new Date().toISOString();
  return sub;
}

/** Destacar un aviso propio. El tope sale del plan, igual que en la base. */
export function setFeatured(store, ownerId, listingId, on) {
  const listing = store.listings.find((item) => item.id === listingId && item.owner_id === ownerId);
  if (!listing) throw new Error("No autorizado");
  if (!on) {
    listing.featured = false;
    return hydrateListing(store, listing);
  }
  const person = findProfile(store, ownerId);
  const slots = PLANS[planId(person.plan)].featuredSlots;
  if (!(listing.status === "active" && new Date(listing.expires_at) > new Date())) {
    throw new Error("Solo se pueden destacar avisos activos");
  }
  if (slots < 1) throw new Error("Los avisos destacados son del plan Pro");
  const others = store.listings.filter((item) => item.owner_id === ownerId && item.id !== listingId);
  if (featuredCount(others) >= slots) {
    throw new Error(`Ya usaste tus ${slots} destacados. Sacale el destacado a uno para destacar otro.`);
  }
  listing.featured = true;
  return hydrateListing(store, listing);
}

// ---------------------------------------------------------------------------
// Botón de arrepentimiento (modo ejemplo: no se guarda ni se manda nada)
// ---------------------------------------------------------------------------

export function addRegret(store, fields, userId = null) {
  const clean = normalizeRegret(fields);
  const row = {
    id: crypto.randomUUID(),
    code: regretCode(store.regrets.length + 1),
    full_name: clean.name,
    contact_email: clean.email,
    account_email: clean.account,
    reason: clean.reason,
    user_id: userId,
    created_at: new Date().toISOString(),
    resolved_at: null,
  };
  store.regrets.push(row);
  return row.code;
}

export function adminRegrets(store) {
  return [...store.regrets].sort((a, b) => Number(!!a.resolved_at) - Number(!!b.resolved_at) || new Date(b.created_at) - new Date(a.created_at));
}

export function adminResolveRegret(store, id) {
  const row = store.regrets.find((item) => item.id === id);
  if (!row) throw new Error("Ese pedido no está");
  row.resolved_at = new Date().toISOString();
  return row;
}

// ---------------------------------------------------------------------------
// Reportes y sugerencias (modo ejemplo: no se guarda en la base ni se manda mail)
// ---------------------------------------------------------------------------

export function addFeedback(store, fields, userId = null) {
  const clean = normalizeFeedback(fields);
  store.feedback = store.feedback || [];
  const row = {
    id: crypto.randomUUID(),
    kind: clean.kind,
    message: clean.message,
    contact_email: clean.email || null,
    route: clean.route,
    user_agent: clean.userAgent,
    user_id: userId,
    created_at: new Date().toISOString(),
    resolved_at: null,
  };
  store.feedback.push(row);
  return true;
}

export function adminFeedback(store) {
  return [...(store.feedback || [])].sort((a, b) => Number(!!a.resolved_at) - Number(!!b.resolved_at) || new Date(b.created_at) - new Date(a.created_at));
}

export function adminResolveFeedback(store, id) {
  const row = (store.feedback || []).find((item) => item.id === id);
  if (!row) throw new Error("Ese mensaje no está");
  row.resolved_at = new Date().toISOString();
  return row;
}

// ---------------------------------------------------------------------------
// Código de regalo
// ---------------------------------------------------------------------------

export function promoGrantFor(store, userId) {
  return store.promoGrants.find((item) => item.user_id === userId) || null;
}

export function redeemCode(store, userId, email, code) {
  const profile = findProfile(store, userId);
  const paidBefore = (store.subscriptions || []).some((row) => row.user_id === userId && row.status !== "pending");
  const grant = redeemInMemory({ codes: store.promoCodes, grants: store.promoGrants, profile, email, code, paidBefore });
  const pro = PLANS.pro;
  profile.plan = "pro";
  profile.max_listings = pro.maxListings;
  profile.booking_enabled = true;
  return grant;
}

// ---------------------------------------------------------------------------
// Reseñas (mismas reglas que migration-resenas.sql)
// ---------------------------------------------------------------------------

function reviewView(store, review) {
  const author = findProfile(store, review.author_id);
  const listing = store.listings.find((item) => item.id === review.listing_id);
  return { ...review, owner_id: listing?.owner_id || null, author_name: shortName(author?.full_name) };
}

export function listReviews(store, listingId) {
  return visibleReviews(store, listingId)
    .map((item) => reviewView(store, item))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

export function myReview(store, userId, listingId) {
  const found = (store.reviews || []).find((item) => item.listing_id === listingId && item.author_id === userId && item.status !== "deleted");
  return found ? reviewView(store, found) : null;
}

export function addReview(store, userId, listingId, input) {
  if (!userId) throw new Error("Entrá con tu cuenta para dejar una reseña");
  const { rating, comment } = validateReview(input);
  const listing = store.listings.find((item) => item.id === listingId);
  if (!listing || !["active", "rented"].includes(listing.status)) throw new Error("Ese aviso no está disponible");
  if (listing.owner_id === userId) throw new Error("No podés dejar una reseña en tu propio aviso");
  const person = findProfile(store, userId);
  if (!person?.full_name || person.full_name.trim().length < 2) throw new Error("Completá tu nombre en «Yo» antes de dejar una reseña");
  if (myReview(store, userId, listingId)) throw new Error("Ya dejaste una reseña en este aviso");
  const review = {
    id: crypto.randomUUID(), listing_id: listingId, author_id: userId, rating, comment, reply: null, replied_at: null,
    status: "visible", hidden_reason: null, created_at: new Date().toISOString(),
  };
  store.reviews.push(review);
  return reviewView(store, review);
}

export function replyReview(store, userId, reviewId, text) {
  const review = (store.reviews || []).find((item) => item.id === reviewId);
  const listing = review && store.listings.find((item) => item.id === review.listing_id);
  if (!review || !listing || listing.owner_id !== userId) throw new Error("No autorizado");
  if (review.reply) throw new Error("Ya contestaste esta reseña");
  review.reply = validateReply(text);
  review.replied_at = new Date().toISOString();
  return reviewView(store, review);
}

export function deleteReview(store, userId, reviewId) {
  const review = (store.reviews || []).find((item) => item.id === reviewId);
  if (!review || review.author_id !== userId) throw new Error("No autorizado");
  review.status = "deleted";
}

export function addReviewReport(store, reviewId, visitorId, reason, details, { reporterId = null } = {}) {
  assertReportReason(reason);
  if (!canReportAgain(store.reports, visitorId)) throw new Error("Llegaste al límite de denuncias por hoy. Probá mañana.");
  const review = (store.reviews || []).find((item) => item.id === reviewId && item.status !== "deleted");
  if (!review) throw new Error("Esa reseña no está");
  if (reporterId && review.author_id === reporterId) throw new Error("No se pudo denunciar esta reseña. Si es tuya, la podés borrar.");
  const dup = store.reports.some((item) => item.review_id === reviewId && (item.visitor_id === visitorId || (reporterId && item.reporter_id === reporterId)));
  if (dup) throw new Error("Ya denunciaste esta reseña. Gracias.");
  store.reports.push({
    id: crypto.randomUUID(), listing_id: null, seek_id: null, review_id: reviewId, visitor_id: visitorId,
    reporter_id: reporterId || null, reason, details: clipReportDetails(details), created_at: new Date().toISOString(),
    resolved_at: null, resolved_by: null,
  });
  const counted = new Set(store.reports
    .filter((item) => item.review_id === reviewId && !item.resolved_at && item.reporter_id && item.reporter_id !== review.author_id)
    .map((item) => item.reporter_id)).size;
  if (counted >= 3 && review.status === "visible") {
    review.status = "hidden";
    review.hidden_reason = "reports";
  }
}

/** Para moderación: reseñas ocultas o con denuncias abiertas. */
export function adminReviews(store) {
  return (store.reviews || [])
    .filter((item) => item.status !== "deleted")
    .map((item) => {
      const open = store.reports.filter((report) => report.review_id === item.id && !report.resolved_at);
      const listing = store.listings.find((row) => row.id === item.listing_id);
      return { ...reviewView(store, item), author_full_name: findProfile(store, item.author_id)?.full_name || "", listing_title: listing?.title || "", report_count: open.length, reports: open };
    })
    .filter((item) => item.status === "hidden" || item.report_count > 0)
    .sort((a, b) => Number(b.status === "hidden") - Number(a.status === "hidden") || b.report_count - a.report_count);
}

export function adminSetReviewStatus(store, reviewId, status) {
  const review = (store.reviews || []).find((item) => item.id === reviewId);
  if (!review) throw new Error("Esa reseña no está");
  if (!["visible", "hidden", "deleted"].includes(status)) throw new Error("Estado inválido");
  review.status = status;
  review.hidden_reason = status === "hidden" ? "admin" : null;
}

// ---------------------------------------------------------------------------
// Respuestas guardadas (Pro, hasta 5)
// ---------------------------------------------------------------------------

export function listSavedReplies(store, userId) {
  return (store.savedReplies || [])
    .filter((item) => item.owner_id === userId)
    .sort((a, b) => a.sort_order - b.sort_order || new Date(a.created_at) - new Date(b.created_at));
}

export function saveSavedReply(store, userId, { id, title, body }) {
  const person = findProfile(store, userId);
  if (!hasFeature(person, "savedReplies")) throw new Error("Las respuestas guardadas vienen con el plan Pro");
  const clean = validateSavedReply({ title, body });
  if (id) {
    const row = store.savedReplies.find((item) => item.id === id && item.owner_id === userId);
    if (!row) throw new Error("Esa respuesta no está");
    Object.assign(row, clean);
    return row;
  }
  const mine = listSavedReplies(store, userId);
  if (mine.length >= MAX_SAVED_REPLIES) throw new Error(`Podés guardar hasta ${MAX_SAVED_REPLIES} respuestas. Borrá o editá una.`);
  const row = { id: crypto.randomUUID(), owner_id: userId, ...clean, sort_order: mine.length, created_at: new Date().toISOString() };
  store.savedReplies.push(row);
  return row;
}

export function deleteSavedReply(store, userId, id) {
  const index = store.savedReplies.findIndex((item) => item.id === id && item.owner_id === userId);
  if (index < 0) throw new Error("Esa respuesta no está");
  store.savedReplies.splice(index, 1);
}

export function validateSavedReply({ title, body }) {
  const t = String(title || "").trim();
  const b = String(body || "").trim();
  if (!t) throw new Error("Poné un título corto, por ejemplo «Precio y seña»");
  if (t.length > 40) throw new Error("El título va hasta 40 letras");
  if (!b) throw new Error("Escribí el mensaje");
  if (b.length > 1000) throw new Error("El mensaje va hasta 1000 letras");
  return { title: t, body: b };
}
