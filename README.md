# Lavalle Alquila

Avisos de alquiler entre vecinos de Lavalle, Mendoza: casas, departamentos, locales, terrenos, quinchos, salones y puestos. Se consulta por WhatsApp. Está en línea en [lavallealquila.com.ar](https://lavallealquila.com.ar/). El sitio es estático y se publica en GitHub Pages. Los datos viven en el plan gratis de Supabase.

Si todavía no pegaste las claves, la app abre en **modo ejemplo** con avisos ficticios marcados como tales. Sirve para recorrerla antes de crear el proyecto.

## En tu computadora

```bash
npm install
npm run dev
```

Abrí http://127.0.0.1:5173 . `npm test` corre las reglas (límite de avisos, denuncias, turnero, polígono) y `npm run build` deja el sitio en `dist/`.

## Para publicarlo de verdad

Está todo en [SETUP.md](SETUP.md): proyecto gratis de Supabase, SQL, login por email y GitHub Pages.

## Qué incluye

- Listado, filtros y mapa (Leaflet + OpenStreetMap).
- Publicar desde el teléfono, con fotos achicadas antes de subirlas y el pin dentro de Lavalle.
- Un aviso activo por cuenta gratis. El tope está en la base, no solo en la pantalla.
- A los 60 días vence. Quien publicó lo renueva con un clic.
- Las denuncias las revisa el equipo, que puede ocultar un aviso. Hay una vista de moderación.
- «Busco alquiler», con el mismo vencimiento.
- Para eventos (quinchos, salones y puestos), con calendario de turnos. El aviso es gratis; el turnero es un extra que se prende con un flag (`booking_enabled` / `plan`) y todavía no se cobra.

## Marca

Los archivos del logo están en `public/brand/` (marca, versión horizontal, en una línea y apilada; claras y oscuras; los textos ya están pasados a trazos). Los íconos de la app (`favicon.ico`, `favicon.svg`, `favicon-16.png`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`) y `og-image.png` están en `public/`.

- Paleta: Naranja `#FC6F20`, Crema adobe `#FEE8D0`, Papel `#FFF8F0`, Carbón `#323232`, Arena `#EBD4B8`, Mostaza `#D9A51E` (destacado), Ladrillo `#9E2B25` (alertas), Naranja profundo `#C34B0B` (texto), Verde `#1F7A44` (solo WhatsApp).
- Tipografías: Bricolage Grotesque (títulos) e Instrument Sans (texto), ambas con licencia SIL Open Font License, servidas desde el propio sitio.
- La silueta del departamento de Lavalle del logo se armó con datos de © OpenStreetMap contributors, licencia ODbL (https://www.openstreetmap.org/copyright).
- Las fotos de los avisos de ejemplo (`public/demo/fotos/`, en WebP de hasta 1200 px) son de [Pexels](https://www.pexels.com/license/): se pueden usar gratis, también comercialmente, sin atribución obligatoria. Solo se ven en el modo ejemplo; los avisos reales llevan las fotos de cada dueño. Conviene reemplazarlas por fotos reales de Lavalle cuando las haya. Origen:
  - `vinedo-riego.webp`: https://www.pexels.com/photo/14515698/
  - `camino-rural.webp`: https://www.pexels.com/photo/13300938/ (camino rural en Argentina)
  - `casa-antigua.webp`: https://www.pexels.com/photo/23856752/
  - `asado-mendoza.webp`: https://www.pexels.com/photo/9292084/ (asado en Mendoza)
  - `depto-moderno.webp`: https://www.pexels.com/photo/7587828/
  - `casa-patio`, `casa-araujo`, `depto`, `local`, `terreno`, `quincho-1..3`: las mismas fotos de Pexels de las muestras de diseño (`public/muestras/img/`).
