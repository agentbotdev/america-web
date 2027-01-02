import type { Metadata } from "next";
import { getPropiedades } from "@/lib/supabase/queries";
import { CatalogoBrowser } from "@/components/propiedades/catalogo-browser";
import { comodidadesEnTexto, opcionesUnicas, tiposDelStock } from "@/lib/buscador";

// ISR REAL: el catálogo se regenera cada 120s y se sirve del CDN.
// OJO — acá NO se lee `searchParams`: leerlo volvía la ruta DINÁMICA (un
// render en el servidor por CADA visita: cache MISS + 2-3 queries a Supabase,
// ~1-2s de TTFB medidos). Los filtros de la URL (deep-links del hero) los
// aplica el cliente tras el mount, dentro de CatalogoBrowser.
export const revalidate = 120;

export const metadata: Metadata = {
  // SIN "— América Cardozo": el layout ya lo agrega vía `title.template`.
  // Antes rendereaba la marca dos veces y el título superaba largamente los
  // ~60 caracteres que Google muestra, cortando lo importante.
  title: "Propiedades en venta y alquiler en Argentina",
  description:
    "Casas, departamentos, PH, terrenos y locales en venta y alquiler en todo el país. Filtrá por operación, tipo, zona, dormitorios y precio, y consultá por WhatsApp al instante con América Cardozo.",
  alternates: { canonical: "/propiedades" },
  openGraph: {
    title: "Propiedades en venta y alquiler en Argentina — América Cardozo",
    description:
      "Casas, departamentos, PH, terrenos y locales en venta y alquiler en todo el país. Encontrá tu próxima propiedad y consultá al instante por WhatsApp.",
    url: "/propiedades",
    type: "website",
  },
};

export default async function PropiedadesPage() {
  const todas = await getPropiedades();

  // Listas de filtros derivadas del stock real (orden alfabético).
  // Sin duplicados por mayúsculas/tildes ("Departamento"/"departamento", "PASO DEL REY"/
  // "Paso del Rey") y con Dúplex aunque esté cargado como Departamento (reclamo 24/10).
  const tipos = tiposDelStock(todas);
  const barrios = opcionesUnicas(todas.map((p) => p.barrio));

  // PAYLOAD LIVIANO: CatalogoBrowser es client component, así que TODO lo que
  // recibe viaja serializado en el HTML. Las descripciones completas eran ~70KB
  // que la card no muestra (la búsqueda libre ahora matchea sobre los tags, que
  // encima son datos estructurados: "pileta", "quincho"). El thumbnail de la
  // portada tampoco se usa cuando hay `url`. La ficha sigue trayendo todo.
  const livianas = todas.map((p) => ({
    ...p,
    descripcion: "",
    // Sin la descripción, "casa con pileta" daba menos acá que en la home: viajan solo las
    // comodidades que nombra (unas palabras, no el texto entero).
    comodidades_texto: comodidadesEnTexto(p.descripcion) || undefined,
    location_full: undefined,
    fotos: p.fotos.map((f) => (f.url ? { ...f, thumbnail: undefined } : f)),
  }));

  return (
    <>
      {/* HEADER COMPACTO (pedido del cliente): título → buscador → props.
          Sin subtítulo ni columnas — el buscador completo arranca de una. */}
      <div className="mx-auto max-w-7xl px-4 pb-2 pt-8 sm:px-6 lg:px-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">Catálogo · Todo el país</p>
        <h1 className="mt-2 text-4xl font-semibold sm:text-5xl">
          Encontrá tu próximo inmueble
        </h1>
      </div>
      <div className="mx-auto max-w-7xl px-4 pb-10 pt-5 sm:px-6 lg:px-8">
        <CatalogoBrowser propiedades={livianas} tipos={tipos} barrios={barrios} />
      </div>
    </>
  );
}
