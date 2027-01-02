"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { SearchX, Search, X, SlidersHorizontal, ChevronDown, Home, Building2, LandPlot, KeyRound } from "lucide-react";
import { useMediaQuery } from "@/lib/use-client-hooks";
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from "@/components/ui/select";
import PropertyCard from "@/components/propiedades/property-card";
import { labelOperacion } from "@/lib/format";
import {
  buscarEn,
  busquedaVacia,
  crearVocabulario,
  datosBuscables,
  describirBusqueda,
  esDelTipo,
  interpretarBusqueda,
  normalizar,
  sugerir,
  type BusquedaInterpretada,
  type DatosBuscables,
  type NivelBusqueda,
  type Sugerencias,
  type Vocabulario,
} from "@/lib/buscador";
import { crearIndice } from "@/lib/completar";
import { BuscadorVivo } from "@/components/ui/buscador-vivo";
import type { Propiedad } from "@/types";

// Catálogo de propiedades: filtrado + orden 100% en memoria (instantáneo, sin
// tocar el server). El server pasa los filtros del URL como estado inicial
// (deep-links sin flash) y, a partir de ahí, todo es client-side. La barra del
// navegador se sincroniza con history.replaceState (no hay viaje al server).
//
// RENDER: tandas con botón "Ver más" EXPLÍCITO (antes era scroll infinito).
// El scroll infinito seguía cargando solo mientras bajabas: en el celular
// terminabas con decenas de cards montadas, la página no terminaba nunca y al
// pie no se llegaba. Con un botón, las tandas las pide el usuario.
// La tanda se resetea al cambiar cualquier filtro/orden → siempre arrancás
// desde arriba con resultados frescos.

// Menos cards por tanda en el celular que en escritorio: en mobile la grilla es
// de UNA columna, así que 9 cards son 9 pantallazos de scroll. En escritorio son
// 3 columnas → 9 entran en tres filas prolijas.
const PASO_MOBILE = 6;
const PASO_DESKTOP = 9;

const OPERACIONES = [
  { value: "venta", label: "En venta" },
  { value: "alquiler", label: "En alquiler" },
];
// Ambientes (16/11): el CRM lo tiene como filtro (mínimo) y la web solo lo entendía si se
// escribía "3 ambientes" en el buscador. Mismo criterio que el CRM: "2+" = 2 o más.
const AMBIENTES = [
  { value: "1", label: "1+ amb." },
  { value: "2", label: "2+ amb." },
  { value: "3", label: "3+ amb." },
  { value: "4", label: "4+ amb." },
];
const DORMITORIOS = [
  { value: "1", label: "1+ dorm." },
  { value: "2", label: "2+ dorm." },
  { value: "3", label: "3+ dorm." },
  { value: "4", label: "4+ dorm." },
];
const BANOS = [
  { value: "1", label: "1+ baño" },
  { value: "2", label: "2+ baños" },
  { value: "3", label: "3+ baños" },
];
const SUPERFICIES = [
  { value: "50", label: "50 m² o más" },
  { value: "80", label: "80 m² o más" },
  { value: "120", label: "120 m² o más" },
  { value: "200", label: "200 m² o más" },
];
const ORDENES = [
  { value: "destacadas", label: "Destacadas" },
  { value: "precio_asc", label: "Menor precio" },
  { value: "precio_desc", label: "Mayor precio" },
  { value: "nuevas", label: "Más nuevas" },
  { value: "superficie_desc", label: "Mayor superficie" },
];

type Filters = {
  q: string;
  operacion: string;
  tipo: string;
  barrio: string;
  ambientes: string;
  dormitorios: string;
  banos: string;
  precio_min: string;
  precio_max: string;
  /** Moneda del rango de precio: "USD" o "ARS" (no se mezclan dólares con pesos). */
  moneda: string;
  superficie_min: string;
  orden: string;
};

export const FILTROS_VACIOS: Filters = {
  q: "",
  operacion: "all",
  tipo: "all",
  barrio: "all",
  ambientes: "all",
  dormitorios: "all",
  banos: "all",
  precio_min: "",
  precio_max: "",
  moneda: "USD",
  superficie_min: "all",
  orden: "destacadas",
};

export type CatalogoFilters = Filters;

// Búsquedas sugeridas (cards de un toque). Los valores de `tipo` matchean el
// stock real (tipo_propiedad exacto); si un tipo saliera del stock, el filtro
// da 0 resultados y el usuario lo quita con el chip — sin romper nada.
const SUGERIDOS: { label: string; icon: typeof Home; parcial: Partial<Filters> }[] = [
  { label: "Casas en venta", icon: Home, parcial: { tipo: "Casa", operacion: "venta" } },
  { label: "Casas en alquiler", icon: KeyRound, parcial: { tipo: "Casa", operacion: "alquiler" } },
  { label: "Departamentos", icon: Building2, parcial: { tipo: "Departamento", operacion: "all" } },
  { label: "Terrenos", icon: LandPlot, parcial: { tipo: "Terreno", operacion: "all" } },
];

function superficieDe(p: Propiedad): number {
  return p.superficie_total ?? p.superficie_cubierta ?? p.metros_cubiertos ?? 0;
}

// Parseo tolerante de los inputs numéricos de precio (vacío / no-número → null).
function numOrNull(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

// Formatea miles para los chips de precio: 150000 → "150.000".
const milesFmt = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

// Filtra + ordena EN MEMORIA (instantáneo, sin tocar el servidor).
// `index` preserva el orden original del server (updated_at desc) para "Más nuevas".
interface Filtrado {
  items: Propiedad[];
  /** Qué tan exacta fue la búsqueda libre (ver NivelBusqueda en lib/buscador). */
  nivel: NivelBusqueda;
  busqueda: BusquedaInterpretada | null;
}

/** La frase, sin las partes que se eligieron a mano en los desplegables (esas mandan). */
function sinLoElegido(b: BusquedaInterpretada, f: Filters): BusquedaInterpretada {
  return {
    ...b,
    operacion: f.operacion !== "all" ? undefined : b.operacion,
    tipo: f.tipo !== "all" ? undefined : b.tipo,
    lugares: f.barrio !== "all" ? undefined : b.lugares,
    ambientes: f.ambientes !== "all" ? undefined : b.ambientes,
    dormitorios: f.dormitorios !== "all" ? undefined : b.dormitorios,
    banos: f.banos !== "all" ? undefined : b.banos,
  };
}

/** Lo que pide la persona en total (frase + desplegables), para sugerir cuando no hay. */
function pedidoCompleto(f: Filters, vocabulario: Vocabulario): BusquedaInterpretada {
  const b = sinLoElegido(interpretarBusqueda(f.q, vocabulario), f);
  const lugar = f.barrio !== "all" ? interpretarBusqueda(f.barrio, vocabulario).lugares : b.lugares;
  return {
    ...b,
    operacion: f.operacion !== "all" ? f.operacion : b.operacion,
    tipo: f.tipo !== "all" ? f.tipo : b.tipo,
    lugares: lugar,
  };
}

function filtrar(
  items: Propiedad[],
  f: Filters,
  datosDe: (p: Propiedad) => DatosBuscables,
  vocabulario: Vocabulario,
): Filtrado {
  const indexed = items.map((p, index) => ({ p, index }));
  let r = indexed;

  // Búsqueda libre: el MISMO motor que el CRM y la home (16/11, lib/buscador.ts): corrige
  // errores de tipeo con el vocabulario del stock, entiende tipo, operación, lugar, ambientes,
  // precio y comodidades ("casa con pileta hasta 120 mil"), y ordena por relevancia.
  // Un desplegable tocado le gana a la frase: "lote en moreno" + Tipo: Casa son casas en Moreno.
  let nivel: NivelBusqueda = "todo";
  let busqueda: BusquedaInterpretada | null = null;
  const relevancia = new Map<Propiedad, number>();
  if (f.q.trim()) {
    const res = buscarEn(r, sinLoElegido(interpretarBusqueda(f.q, vocabulario), f), ({ p }) => datosDe(p), vocabulario);
    nivel = res.nivel;
    busqueda = res.interpretacion;
    r = res.items;
    r.forEach(({ p }, i) => relevancia.set(p, i));
  }
  if (f.operacion !== "all") r = r.filter(({ p }) => p.tipo_operacion === f.operacion);
  // Tipo y zona sin distinguir mayúsculas ni tildes: en la base conviven "Departamento" y
  // "departamento", "Paso del Rey" y "PASO DEL REY". Dúplex mira también el título.
  if (f.tipo !== "all") r = r.filter(({ p }) => esDelTipo(f.tipo, datosDe(p)));
  if (f.barrio !== "all") r = r.filter(({ p }) => normalizar(p.barrio) === normalizar(f.barrio));

  if (f.ambientes !== "all") {
    const min = Number(f.ambientes);
    if (Number.isFinite(min)) r = r.filter(({ p }) => (p.ambientes ?? 0) >= min);
  }
  if (f.dormitorios !== "all") {
    const min = Number(f.dormitorios);
    if (Number.isFinite(min)) r = r.filter(({ p }) => (p.dormitorios ?? 0) >= min);
  }
  if (f.banos !== "all") {
    const min = Number(f.banos);
    if (Number.isFinite(min)) r = r.filter(({ p }) => (p.banos ?? 0) >= min);
  }

  // Rango de precio EN UNA MONEDA (reclamo 24/10): antes se comparaba el número pelado y
  // "hasta 150.000" dejaba pasar alquileres de $120.000 junto a casas de USD 150.000. Con
  // un rango cargado solo quedan las de esa moneda; las "Consultar" (precio oculto o sin
  // cargar) no se descartan nunca por precio.
  const pMin = numOrNull(f.precio_min);
  const pMax = numOrNull(f.precio_max);
  if (pMin != null || pMax != null) {
    r = r.filter(({ p }) => {
      if (p.precio == null || !p.precio_visible) return true;
      if ((p.moneda ?? "USD") !== f.moneda) return false;
      return (pMin == null || p.precio >= pMin) && (pMax == null || p.precio <= pMax);
    });
  }

  if (f.superficie_min !== "all") {
    const min = Number(f.superficie_min);
    if (Number.isFinite(min)) r = r.filter(({ p }) => superficieDe(p) >= min);
  }

  const sorted = [...r].sort((a, b) => {
    switch (f.orden) {
      case "precio_asc":
        return (a.p.precio ?? Infinity) - (b.p.precio ?? Infinity);
      case "precio_desc":
        return (b.p.precio ?? -Infinity) - (a.p.precio ?? -Infinity);
      case "superficie_desc":
        return superficieDe(b.p) - superficieDe(a.p);
      case "nuevas":
        return a.index - b.index; // orden original del server (updated_at desc)
      default: // destacadas — o, si hay búsqueda con texto, lo más relevante primero
        if (busqueda && (busqueda.texto || busqueda.lugares || busqueda.superficie != null))
          return (relevancia.get(a.p) ?? 0) - (relevancia.get(b.p) ?? 0);
        return Number(b.p.destacada_web) - Number(a.p.destacada_web) || a.index - b.index;
    }
  });

  return { items: sorted.map(({ p }) => p), nivel, busqueda };
}

function explicarCatalogo(s: Sugerencias<Propiedad>, b: BusquedaInterpretada): string {
  const lugar = b.lugares?.map((l) => l.nombre).join(" y ") ?? "";
  if (s.motivo === "cerca") return `Lo más cercano está a ${Math.max(1, Math.round(s.km ?? 0))} km de ${lugar}. Te lo dejamos acá abajo.`;
  if (s.motivo === "menos-detalles") return `Abajo, lo que sí tenemos en ${lugar}, aunque no cumpla todo.`;
  if (s.motivo === "mismo-lugar") return `Abajo, otras propiedades en ${lugar}.`;
  return "Abajo te dejamos opciones en otras zonas.";
}

/** Cuántas sugeridas se muestran cuando no hay resultados. */
const SUGERIDAS_SIN_RESULTADOS = 6;

export function CatalogoBrowser({
  propiedades,
  tipos,
  barrios,
  initial = FILTROS_VACIOS,
}: {
  propiedades: Propiedad[];
  tipos: string[];
  barrios: string[];
  initial?: Filters;
}) {
  const [f, setF] = useState<Filters>(initial);
  // Panel de filtros colapsable en mobile (en desktop siempre visible).
  const [filtrosOpen, setFiltrosOpen] = useState(false);
  // Cuántas tandas EXTRA pidió el usuario con "Ver más". El total visible se
  // DERIVA de esto y del paso, no se guarda: así el paso puede cambiar al rotar
  // el teléfono (mobile ↔ desktop) sin quedar desincronizado con el estado.
  const [tandasExtra, setTandasExtra] = useState(0);
  const esDesktop = useMediaQuery("(min-width: 640px)");
  const paso = esDesktop ? PASO_DESKTOP : PASO_MOBILE;

  const sync = useCallback((next: Filters) => {
    const p = new URLSearchParams();
    if (next.q) p.set("q", next.q);
    if (next.operacion !== "all") p.set("operacion", next.operacion);
    if (next.tipo !== "all") p.set("tipo", next.tipo);
    if (next.barrio !== "all") p.set("barrio", next.barrio);
    if (next.ambientes !== "all") p.set("ambientes", next.ambientes);
    if (next.dormitorios !== "all") p.set("dormitorios", next.dormitorios);
    if (next.banos !== "all") p.set("banos", next.banos);
    if (next.precio_min) p.set("precio_min", next.precio_min);
    if (next.precio_max) p.set("precio_max", next.precio_max);
    if ((next.precio_min || next.precio_max) && next.moneda !== "USD") p.set("moneda", next.moneda);
    if (next.superficie_min !== "all") p.set("superficie_min", next.superficie_min);
    if (next.orden !== "destacadas") p.set("orden", next.orden);
    const qs = p.toString();
    // Actualiza la barra del navegador SIN viaje al server (instantáneo).
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, []);

  // Lo buscable de cada propiedad se calcula UNA vez por catálogo, y el vocabulario para
  // corregir errores de tipeo sale de esos mismos datos (barrios, calles, títulos reales).
  const datos = useMemo(() => new Map(propiedades.map((p) => [p, datosBuscables(p)])), [propiedades]);
  const vocabulario = useMemo(() => crearVocabulario(Array.from(datos.values())), [datos]);
  const indice = useMemo(
    () => crearIndice(Array.from(datos.values()), vocabulario, propiedades.flatMap((p) => [p.barrio, p.zona, p.ciudad])),
    [datos, vocabulario, propiedades],
  );

  const set = useCallback((key: keyof Filters, value: string) => {
    // Updater PURO: nada de side effects acá. Antes llamaba a sync() adentro
    // y eso corre DURANTE el render — Next parchea history.replaceState para
    // sincronizar su Router, así que explotaba con "Cannot update Router while
    // rendering CatalogoBrowser" (y en StrictMode disparaba doble).
    if (key !== "q") {
      setF((prev) => ({ ...prev, [key]: value }));
      return;
    }
    // Una frase nueva suelta los desplegables que ella misma nombra: después de "lote en moreno",
    // escribir "casa en merlo" daba 0 porque Tipo seguía en Terreno (visto el 02/01/2027).
    const b = interpretarBusqueda(value, vocabulario);
    setF((prev) => ({
      ...prev,
      q: value,
      operacion: b.operacion ? "all" : prev.operacion,
      tipo: b.tipo ? "all" : prev.tipo,
      barrio: b.lugares?.length ? "all" : prev.barrio,
      ambientes: b.ambientes ? "all" : prev.ambientes,
      dormitorios: b.dormitorios ? "all" : prev.dormitorios,
      banos: b.banos ? "all" : prev.banos,
    }));
  }, [vocabulario]);

  const limpiar = useCallback(() => {
    setF(FILTROS_VACIOS);
  }, []);

  // Varios campos DE UNA (sugeridos tipo "Casas en venta"): un solo setState
  // con updater puro — dos set() seguidos también andarían, pero esto es un
  // commit solo y la URL se sincroniza una única vez.
  const setVarios = useCallback((parcial: Partial<Filters>) => {
    setF((prev) => ({ ...prev, ...parcial }));
  }, []);

  // La URL se sincroniza DESPUÉS del commit, cuando los filtros ya cambiaron.
  // Salteamos el primer render: el estado inicial YA viene de la URL (deep-link)
  // y reescribirla en el mount pisaría params ajenos (por ej. UTM).
  const primeraVez = useRef(true);
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    sync(f);
  }, [f, sync]);

  // DEEP-LINKS SIN SERVIDOR: la página ahora es ESTÁTICA (se sirve del CDN,
  // sin leer searchParams — leerlos la volvía dinámica y cada visita pagaba
  // un render en el server). Los filtros de la URL (form del hero, links
  // compartidos) se aplican acá, una sola vez tras el mount.
  // La frase `q` queda ENTERA en la caja (02/01/2027). Antes se repartía en los desplegables
  // ("lote en moreno" → Tipo: Terreno + "moreno") y la búsqueda siguiente arrastraba lo que la
  // persona nunca había tocado. Lo que se entendió se muestra arriba de los resultados.
  const urlAplicada = useRef(false);
  useEffect(() => {
    if (urlAplicada.current) return;
    urlAplicada.current = true;
    const sp = new URLSearchParams(window.location.search);
    if ([...sp.keys()].length === 0) return;
    // Un parámetro vacío (`tipo=`) es "sin filtro", no "igual a nada": el form del
    // hero los mandaba así y el catálogo quedaba en cero resultados (08/10).
    const param = (clave: string) => sp.get(clave)?.trim() || null;
    setF((prev) => ({
      ...prev,
      q: param("q") ?? prev.q,
      operacion: param("operacion") ?? prev.operacion,
      tipo: param("tipo") ?? prev.tipo,
      barrio: param("barrio") ?? prev.barrio,
      ambientes: param("ambientes") ?? prev.ambientes,
      dormitorios: param("dormitorios") ?? prev.dormitorios,
      banos: param("banos") ?? prev.banos,
      precio_min: param("precio_min") ?? prev.precio_min,
      precio_max: param("precio_max") ?? prev.precio_max,
      moneda: param("moneda") === "ARS" ? "ARS" : prev.moneda,
      superficie_min: param("superficie_min") ?? prev.superficie_min,
      orden: param("orden") ?? prev.orden,
    }));
  }, []);

  const filtrado = useMemo(
    () => filtrar(propiedades, f, (p) => datos.get(p) ?? datosBuscables(p), vocabulario),
    [propiedades, f, datos, vocabulario],
  );
  const items = filtrado.items;

  // Sin resultados: lo más parecido, diciendo qué es (mismo criterio que la caja de la home).
  const sugeridas = useMemo(
    () => (items.length ? null : sugerir(propiedades, pedidoCompleto(f, vocabulario), (p) => datos.get(p) ?? datosBuscables(p))),
    [items.length, propiedades, f, datos, vocabulario],
  );

  // Al cambiar el resultado del filtrado, reseteamos la tanda visible: el usuario
  // siempre ve la "primera página" de su nueva búsqueda desde arriba.
  //
  // Se ajusta DURANTE el render comparando con los items previos, no con un
  // effect. Es el patrón que documenta React para "resetear estado cuando
  // cambia una entrada" (react.dev/learn/you-might-not-need-an-effect):
  // React detecta el setState en render, descarta el render en curso y vuelve
  // a renderizar de inmediato SIN pintar el intermedio.
  // Con el effect anterior el usuario veía un frame con la lista nueva y el
  // scroll/paginado viejo antes de que el effect corrigiera.
  const [itemsPrevios, setItemsPrevios] = useState(items);
  if (items !== itemsPrevios) {
    setItemsPrevios(items);
    setTandasExtra(0);
  }

  // Total visible DERIVADO: primera tanda + las que el usuario haya pedido.
  const visibles = Math.min(paso * (1 + tandasExtra), items.length);
  const mostrados = useMemo(() => items.slice(0, visibles), [items, visibles]);
  const hayMas = visibles < items.length;
  const restantes = items.length - visibles;

  const hasFilters =
    f.q !== "" ||
    f.operacion !== "all" ||
    f.tipo !== "all" ||
    f.barrio !== "all" ||
    f.ambientes !== "all" ||
    f.dormitorios !== "all" ||
    f.banos !== "all" ||
    f.precio_min !== "" ||
    f.precio_max !== "" ||
    f.superficie_min !== "all" ||
    f.orden !== "destacadas";

  // Cantidad de filtros que REDUCEN el set (para el badge del botón mobile).
  const activosCount =
    (f.q ? 1 : 0) +
    (f.operacion !== "all" ? 1 : 0) +
    (f.tipo !== "all" ? 1 : 0) +
    (f.barrio !== "all" ? 1 : 0) +
    (f.ambientes !== "all" ? 1 : 0) +
    (f.dormitorios !== "all" ? 1 : 0) +
    (f.banos !== "all" ? 1 : 0) +
    (f.precio_min || f.precio_max ? 1 : 0) +
    (f.superficie_min !== "all" ? 1 : 0);

  // Chips de filtros ACTIVOS: label legible + cómo se resetea cada uno.
  // El orden no entra como chip (no "restringe" resultados, solo los reordena).
  const chips = useMemo(() => {
    const out: { key: string; label: string; clear: () => void }[] = [];
    if (f.q) out.push({ key: "q", label: `"${f.q}"`, clear: () => set("q", "") });
    if (f.operacion !== "all")
      out.push({ key: "operacion", label: labelOperacion(f.operacion as "venta" | "alquiler"), clear: () => set("operacion", "all") });
    if (f.tipo !== "all") out.push({ key: "tipo", label: f.tipo, clear: () => set("tipo", "all") });
    if (f.barrio !== "all") out.push({ key: "barrio", label: f.barrio, clear: () => set("barrio", "all") });
    if (f.ambientes !== "all")
      out.push({ key: "ambientes", label: AMBIENTES.find((a) => a.value === f.ambientes)?.label ?? `${f.ambientes}+ amb.`, clear: () => set("ambientes", "all") });
    if (f.dormitorios !== "all")
      out.push({ key: "dormitorios", label: DORMITORIOS.find((d) => d.value === f.dormitorios)?.label ?? f.dormitorios, clear: () => set("dormitorios", "all") });
    if (f.banos !== "all")
      out.push({ key: "banos", label: BANOS.find((b) => b.value === f.banos)?.label ?? f.banos, clear: () => set("banos", "all") });
    if (f.precio_min || f.precio_max) {
      const min = numOrNull(f.precio_min);
      const max = numOrNull(f.precio_max);
      const label =
        min != null && max != null
          ? `${milesFmt.format(min)} – ${milesFmt.format(max)}`
          : min != null
            ? `Desde ${milesFmt.format(min)}`
            : `Hasta ${milesFmt.format(max ?? 0)}`;
      const signo = f.moneda === "ARS" ? "$" : "USD";
      out.push({
        key: "precio",
        label: `${signo} ${label}`,
        clear: () => setF((prev) => { const next = { ...prev, precio_min: "", precio_max: "" }; sync(next); return next; }),
      });
    }
    if (f.superficie_min !== "all")
      out.push({ key: "superficie_min", label: SUPERFICIES.find((s) => s.value === f.superficie_min)?.label ?? f.superficie_min, clear: () => set("superficie_min", "all") });
    return out;
  }, [f, set, sync]);

  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-3">
        <p className="text-muted-foreground">
          <span className="font-semibold text-foreground">{items.length}</span>{" "}
          {items.length === 1 ? "propiedad" : "propiedades"}
          {/* "según tu búsqueda" solo si hay filtros que REDUCEN el set. */}
          {activosCount > 0 ? " según tu búsqueda" : " disponibles"}
          {/* Lo que entendió el motor y lo que corrigió: si escribiste "moreon", que se vea que
              se buscó "moreno" y no parezca magia (ni error). */}
          {filtrado.busqueda && !busquedaVacia(filtrado.busqueda) && filtrado.nivel !== "aproximado" && filtrado.nivel !== "mencion" && (
            <span className="block text-sm">Entendimos: {describirBusqueda(filtrado.busqueda).join(" · ")}</span>
          )}
          {filtrado.nivel === "mencion" && filtrado.busqueda && (
            <span className="block text-sm">
              No tenemos nada en {filtrado.busqueda.lugares?.map((l) => l.nombre).join(" y ")}, pero sí con ese nombre en la calle o el título.
            </span>
          )}
          {filtrado.busqueda && filtrado.busqueda.correcciones.length > 0 && (
            <span className="block text-sm">
              Buscamos {filtrado.busqueda.correcciones.map((c) => `“${c.a}”`).join(", ")} (escribiste{" "}
              {filtrado.busqueda.correcciones.map((c) => `“${c.de}”`).join(", ")}).
            </span>
          )}
          {filtrado.nivel === "aproximado" && filtrado.busqueda && (
            <span className="block text-sm">
              {filtrado.busqueda.lugares?.length
                ? `Son las de ${filtrado.busqueda.lugares.map((l) => l.nombre).join(" y ")}: “${filtrado.busqueda.texto}” no figura en todas las fichas.`
                : `No hay ninguna que cumpla todo (${describirBusqueda(filtrado.busqueda).join(" · ")}): estas cumplen la mayoría.`}
            </span>
          )}
        </p>

        {/* Toggle de filtros: solo en mobile/tablet (en lg+ los filtros viven siempre abiertos). */}
        {/* Botón de filtros mobile — pasa a ser un CTA de verdad.
            Era un chip discreto de 32px de alto sobre fondo claro: en el celular
            no se leía como "acá filtrás" y el catálogo parecía una lista sin
            controles. Ahora tiene el rojo de marca cuando hay filtros activos,
            44px de alto y dice qué hace. */}
        <button
          type="button"
          onClick={() => setFiltrosOpen((o) => !o)}
          aria-expanded={filtrosOpen}
          aria-controls="panel-filtros"
          className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors lg:hidden ${
            activosCount > 0
              ? "border border-brand bg-brand text-brand-foreground"
              : "border border-brand/45 bg-white/60 text-brand-text hover:border-brand"
          }`}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          {filtrosOpen ? "Ocultar filtros" : "Filtrar"}
          {activosCount > 0 && (
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-brand-foreground text-xs font-bold text-brand">
              {activosCount}
            </span>
          )}
        </button>
      </div>

      {/* Filtros (instantáneos). En mobile se colapsan; en lg+ siempre visibles. */}
      {/* `grid-cols-2` en mobile: los selects de una columna dejaban el panel
          larguísimo y había que scrollear dentro del panel para ver los últimos
          filtros. De a dos entra todo de un vistazo. El buscador y el orden
          ocupan la fila completa (`col-span-2`, más abajo). */}
      <div
        id="panel-filtros"
        className={`${filtrosOpen ? "grid" : "hidden"} grid-cols-2 gap-2.5 rounded-lg border border-border bg-card p-3 sm:gap-3 lg:flex lg:flex-wrap lg:items-center`}
      >
        {/* El buscador ocupa la fila entera en mobile: es el filtro que más se
            usa y de media columna no entraba el placeholder. */}
        <div className="relative col-span-2 flex items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 lg:col-span-1 lg:min-w-56 lg:flex-1">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={f.q}
            onChange={(e) => set("q", e.target.value)}
            placeholder="Casa con pileta en Castelar, una calle, un código"
            aria-label="Buscar en el catálogo"
            autoComplete="off"
            className="h-11 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm lg:h-9"
          />
          <BuscadorVivo query={f.q} indice={indice} onElegir={(frase) => set("q", frase)} className="lg:min-w-[380px]" />
        </div>

        <Select value={f.operacion} onValueChange={(v) => set("operacion", String(v))}>
          <SelectTrigger className="h-11 lg:h-9 w-full lg:w-36"><SelectValue>{(v) => (!v || v === "all" ? "Operación" : labelOperacion(v as "venta" | "alquiler"))}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Venta y alquiler</SelectItem>
            {OPERACIONES.map((o) => (<SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>))}
          </SelectContent>
        </Select>

        <Select value={f.tipo} onValueChange={(v) => set("tipo", String(v))}>
          <SelectTrigger className="h-11 lg:h-9 w-full lg:w-40"><SelectValue>{(v) => (!v || v === "all" ? "Tipo" : String(v))}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los tipos</SelectItem>
            {tipos.map((t) => (<SelectItem key={t} value={t}>{t}</SelectItem>))}
          </SelectContent>
        </Select>

        <Select value={f.barrio} onValueChange={(v) => set("barrio", String(v))}>
          <SelectTrigger className="h-11 lg:h-9 w-full lg:w-44"><SelectValue>{(v) => (!v || v === "all" ? "Zona / Barrio" : String(v))}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las zonas</SelectItem>
            {barrios.map((b) => (<SelectItem key={b} value={b}>{b}</SelectItem>))}
          </SelectContent>
        </Select>

        <Select value={f.ambientes} onValueChange={(v) => set("ambientes", String(v))}>
          <SelectTrigger className="h-11 lg:h-9 w-full lg:w-32"><SelectValue>{(v) => (!v || v === "all" ? "Amb." : AMBIENTES.find((a) => a.value === v)?.label ?? `${v}+ amb.`)}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Ambientes</SelectItem>
            {AMBIENTES.map((a) => (<SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>))}
          </SelectContent>
        </Select>

        <Select value={f.dormitorios} onValueChange={(v) => set("dormitorios", String(v))}>
          <SelectTrigger className="h-11 lg:h-9 w-full lg:w-32"><SelectValue>{(v) => (!v || v === "all" ? "Dorm." : DORMITORIOS.find((d) => d.value === v)?.label ?? "Dorm.")}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Dormitorios</SelectItem>
            {DORMITORIOS.map((d) => (<SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>))}
          </SelectContent>
        </Select>

        <Select value={f.banos} onValueChange={(v) => set("banos", String(v))}>
          <SelectTrigger className="h-11 lg:h-9 w-full lg:w-32"><SelectValue>{(v) => (!v || v === "all" ? "Baños" : BANOS.find((b) => b.value === v)?.label ?? "Baños")}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Baños</SelectItem>
            {BANOS.map((b) => (<SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>))}
          </SelectContent>
        </Select>

        {/* Rango de precio (min – max). Inputs numéricos: filtran solo a las
            propiedades con precio visible (las "Consultar" no se descartan). */}
        <div className="col-span-2 flex items-center gap-1.5 lg:col-span-1">
          <select
            value={f.moneda}
            onChange={(e) => set("moneda", e.target.value)}
            aria-label="Moneda del precio"
            className="h-11 shrink-0 rounded-lg border border-input bg-transparent px-2 text-sm font-medium outline-none focus-visible:border-ring lg:h-9"
          >
            <option value="USD">USD</option>
            <option value="ARS">$ (pesos)</option>
          </select>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={f.precio_min}
            onChange={(e) => set("precio_min", e.target.value)}
            placeholder="Precio mín."
            aria-label="Precio mínimo"
            className="h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring lg:h-9 lg:w-28"
          />
          <span className="text-muted-foreground" aria-hidden="true">–</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={f.precio_max}
            onChange={(e) => set("precio_max", e.target.value)}
            placeholder="Precio máx."
            aria-label="Precio máximo"
            className="h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring lg:h-9 lg:w-28"
          />
        </div>

        <Select value={f.superficie_min} onValueChange={(v) => set("superficie_min", String(v))}>
          <SelectTrigger className="h-11 lg:h-9 w-full lg:w-36"><SelectValue>{(v) => (!v || v === "all" ? "Superficie" : SUPERFICIES.find((s) => s.value === v)?.label ?? "Superficie")}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Cualquier superficie</SelectItem>
            {SUPERFICIES.map((s) => (<SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>))}
          </SelectContent>
        </Select>

        <Select value={f.orden} onValueChange={(v) => set("orden", String(v))}>
          <SelectTrigger className="h-11 lg:h-9 w-full lg:w-40"><SelectValue>{(v) => ORDENES.find((o) => o.value === v)?.label ?? "Orden"}</SelectValue></SelectTrigger>
          <SelectContent>
            {ORDENES.map((o) => (<SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>))}
          </SelectContent>
        </Select>

        {hasFilters && (
          <button
            type="button"
            onClick={limpiar}
            aria-label="Limpiar todos los filtros"
            className="inline-flex h-9 items-center justify-center gap-1 rounded-lg px-3 text-sm font-medium text-brand-text transition-colors hover:bg-brand/10"
          >
            <X className="size-4" aria-hidden="true" /> Limpiar
          </button>
        )}
      </div>

      {/* BÚSQUEDAS SUGERIDAS en cards (pedido del cliente, como la web
          original): un toque y el filtro queda aplicado al instante. */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">Sugeridos:</span>
        {SUGERIDOS.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => setVarios(s.parcial)}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground shadow-sm transition hover:border-brand/60 hover:text-brand-text"
          >
            <s.icon className="size-3.5 text-brand" aria-hidden="true" />
            {s.label}
          </button>
        ))}
      </div>

      {/* Chips de filtros activos: cada uno se quita individualmente. */}
      {chips.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Filtros activos:</span>
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={c.clear}
              aria-label={`Quitar filtro ${c.label}`}
              className="inline-flex items-center gap-1 rounded-sm border border-brand/30 bg-brand/10 px-3 py-1 text-xs font-medium text-brand-text transition-colors hover:bg-brand/20"
            >
              {c.label}
              <X className="size-3" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      {/* Grid (instantáneo, sin recargar) */}
      {items.length === 0 ? (
        <>
        <div className={`${sugeridas?.items.length ? "mt-8 py-10" : "mt-16 py-16"} flex flex-col items-center gap-4 rounded-lg border border-dashed border-border bg-muted/50 px-6 text-center`}>
          <span className="flex size-16 items-center justify-center rounded-full bg-brand/10 text-brand">
            <SearchX className="size-8" aria-hidden="true" />
          </span>
          <div className="space-y-1.5">
            <p className="text-lg font-semibold">No encontramos propiedades con esos filtros</p>
            <p className="mx-auto max-w-sm text-sm text-muted-foreground">
              {sugeridas?.items.length
                ? explicarCatalogo(sugeridas, pedidoCompleto(f, vocabulario))
                : "Probá ampliando la búsqueda o limpiando los filtros para ver todo el stock disponible."}
            </p>
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={limpiar}
              className="inline-flex h-10 items-center gap-1.5 rounded-md bg-brand px-5 text-sm font-medium text-brand-foreground transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <X className="size-4" aria-hidden="true" /> Limpiar filtros
            </button>
          )}
        </div>
        {sugeridas && sugeridas.items.length > 0 && (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {sugeridas.items.slice(0, SUGERIDAS_SIN_RESULTADOS).map((p) => (
              <div key={p.id} className="h-full">
                <PropertyCard propiedad={p} />
              </div>
            ))}
          </div>
        )}
        </>
      ) : (
        <>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {mostrados.map((p) => (
              <div key={p.id} className="h-full">
                <PropertyCard propiedad={p} />
              </div>
            ))}
          </div>

          {/* VER MÁS explícito. Muestra cuántas quedan: sin ese número el
              usuario no sabe si faltan 3 o 130, y decide a ciegas si seguir. */}
          {hayMas ? (
            <div className="mt-10 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setTandasExtra((t) => t + 1)}
                className="inline-flex h-13 items-center gap-2 rounded-md bg-brand px-8 text-sm font-semibold text-brand-foreground transition hover:brightness-110 active:scale-[0.98]"
              >
                Ver más propiedades
                <ChevronDown className="size-4" aria-hidden="true" />
              </button>
              <p className="text-xs text-muted-foreground" aria-live="polite">
                Mostrando {visibles} de {items.length} · quedan {restantes}
              </p>
            </div>
          ) : (
            items.length > paso && (
              <p className="mt-10 text-center text-sm text-muted-foreground" aria-live="polite">
                Viste las {items.length} propiedades. ¿No encontraste lo que buscás?{" "}
                <span className="font-medium text-foreground">Escribinos por WhatsApp</span> y te
                conseguimos la propiedad ideal.
              </p>
            )
          )}
        </>
      )}
    </>
  );
}

export default CatalogoBrowser;
