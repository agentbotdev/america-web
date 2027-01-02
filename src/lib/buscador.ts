// ═══════════════════════════════════════════════════════════════════════════════════════════
// MOTOR DE BÚSQUEDA DE PROPIEDADES — EL MISMO EN EL CRM Y EN LA WEB (16/11)
//
// ⚠️ ESPEJO EXACTO: CRM `utils/buscador.ts` ⇄ web `src/lib/buscador.ts`. Es el MISMO archivo
// copiado tal cual (solo importa `./lugares`, que también es espejo). Si cambiás uno, copiá el otro:
// la prueba pruebas/buscador.test.ts del CRM avisa si la copia quedó distinta.
//
// POR QUÉ UNO SOLO: Nacho (16/11) "tiene que haber el mejor buscador posible y unificado…
// errores de ortografía también… que esté en los dos el mejor". Hasta hoy el CRM buscaba con
// una función SQL (solo texto: "casa 3 dormitorios" daba 0) y la web con otro intérprete en el
// navegador (entendía tipo y ambientes pero no las abreviaturas ni los errores de tipeo). La
// misma frase daba resultados distintos según dónde la escribieras.
//
// CÓMO FUNCIONA, en orden:
//   1. Corrige errores de tipeo palabra por palabra contra el vocabulario REAL del catálogo
//      (barrios, calles, ciudades, títulos) más el del rubro (tipos, operaciones, comodidades):
//      "departamneto en moreon" → "departamento en moreno". Distancia de edición con
//      transposiciones y una versión fonética del castellano (b/v, s/z/c, ll/y, h muda).
//   2. Interpreta la frase: operación, tipo, ambientes, dormitorios, baños, cocheras, precio
//      ("hasta 100 mil dólares", "entre 50 y 80 mil") y comodidades ("con pileta", "sin
//      expensas" no: "sin pileta" sí excluye).
//   3. Lo que sobra es texto libre: cada palabra tiene que aparecer como comienzo de palabra en
//      título, dirección, barrio, zona, ciudad, código o etiquetas, con abreviaturas
//      ("gral" = general, "av" = avenida).
//   4. Si no hay nada exacto, prueba en la descripción, y si tampoco, muestra las que cumplen la
//      mayoría de las palabras — avisando que son parecidas, nunca como si fueran exactas.
//   5. Ordena por relevancia: coincidir en barrio/ciudad o en el título pesa más que coincidir
//      en una etiqueta; el código exacto va primero.
//
// Deliberadamente SIN IA ni servicios externos: el catálogo son cientos de fichas y la frase es
// corta; todo corre en el navegador en milisegundos y no cuesta nada por búsqueda.
// ═══════════════════════════════════════════════════════════════════════════════════════════

import { ALIAS_LUGARES, LUGARES_CONOCIDOS, REGIONES } from "./lugares";

// Rango de marcas diacríticas (U+0300–U+036F) armado con códigos: escrito como literal se
// rompe al copiar el archivo entre editores, y `\p{M}` exige ES2018 (la web compila a ES2017).
const DIACRITICOS = new RegExp("[" + String.fromCharCode(0x300) + "-" + String.fromCharCode(0x36f) + "]", "g");

/** Quita tildes y pasa a minúsculas, para comparar sin sorpresas. */
export function normalizar(s: string | null | undefined): string {
  return (s ?? "").normalize("NFD").replace(DIACRITICOS, "").toLowerCase().trim();
}

/**
 * Texto listo para buscar: sin tildes ni signos, espacios simples. Los separadores de miles se
 * juntan ("14.500" → "14500") para que una altura o un precio se encuentren escritos de las
 * dos formas.
 */
export function textoBuscable(s: string | null | undefined): string {
  return normalizar(s)
    .replace(/(\d)[.,](?=\d{3}(\D|$))/g, "$1")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// ─── Vocabulario del rubro ─────────────────────────────────────────────────────────────────

/**
 * Tipos que entiende el buscador. `valor`: nombre que se muestra (y viaja en la URL de la web).
 * `incluye`: tipos de la base que también cuentan (un lote es un terreno; un monoambiente es un
 * departamento). `enTitulo`: se reconoce también por el título (la inmo carga dúplex y PH como
 * "Departamento" o "Casa" con "DUPLEX" en el título).
 */
export const TIPOS: { valor: string; alias: string[]; incluye?: string[]; enTitulo?: RegExp }[] = [
  { valor: "Departamento", alias: ["departamento", "departamentos", "depto", "deptos", "dpto", "dptos", "depa", "dto"], incluye: ["monoambiente", "piso entero", "semipiso"] },
  // 24/11: tipos nuevos del CRM (pedido de América). Son departamentos: buscar "departamento"
  // los incluye. "piso" solo no es alias: "3er piso" no es un piso entero.
  { valor: "Piso entero", alias: [] },
  { valor: "Semipiso", alias: ["semipiso", "semipisos"] },
  // "chalet" NO es alias de Casa (16/11): buscar "chalet" devolvía TODAS las casas. Al revés sí:
  // un chalet es una casa, así que buscar "casa" los incluye.
  { valor: "Casa", alias: ["casa", "casas", "vivienda", "viviendas"], incluye: ["chalet"] },
  { valor: "Chalet", alias: ["chalet", "chalets"], enTitulo: /\bchalet\b/ },
  { valor: "Dúplex", alias: ["duplex", "duplexs", "duplexes", "triplex"], incluye: ["duplex"], enTitulo: /\b(duplex|triplex)\b/ },
  { valor: "PH", alias: ["ph"], enTitulo: /\bph\b/ },
  { valor: "Terreno", alias: ["terreno", "terrenos", "lote", "lotes", "loteo", "fraccion", "fracciones", "parcela", "parcelas"], incluye: ["lote"] },
  // Por título también: "CASA CON LOCAL AL FRENTE" es una opción para quien busca un local.
  { valor: "Local", alias: ["local", "locales", "comercio", "negocio"], enTitulo: /\blocal(es)?\b/ },
  { valor: "Oficina", alias: ["oficina", "oficinas", "consultorio"] },
  { valor: "Galpón", alias: ["galpon", "galpones", "deposito", "nave"] },
  // "CASA QUINTA" se carga como Casa y muchos monoambientes como Departamento: título.
  { valor: "Quinta", alias: ["quinta", "quintas"], enTitulo: /\bquintas?\b/ },
  { valor: "Campo", alias: ["campo", "campos", "chacra", "hectareas"] },
  { valor: "Cochera", alias: ["cochera", "cocheras", "garage", "garaje"] },
  { valor: "Monoambiente", alias: ["monoambiente", "monoambientes", "mono"], enTitulo: /\bmonoambientes?\b/ },
  { valor: "Edificio Comercial", alias: [] },
];

export const OPERACIONES: { valor: string; alias: string[] }[] = [
  { valor: "venta", alias: ["venta", "ventas", "vender", "comprar", "compra", "vendo", "vende"] },
  { valor: "alquiler", alias: ["alquiler", "alquileres", "alquilar", "alquilo", "alquila", "renta", "rentar"] },
];

/** Comodidades: si la frase nombra una, la propiedad la tiene que tener (etiquetas, título o descripción). */
export const COMODIDADES: { clave: string; alias: string[] }[] = [
  { clave: "pileta", alias: ["pileta", "piletas", "piscina", "pile"] },
  { clave: "quincho", alias: ["quincho"] },
  { clave: "parrilla", alias: ["parrilla", "parrillero", "asador"] },
  { clave: "patio", alias: ["patio"] },
  { clave: "jardin", alias: ["jardin"] },
  { clave: "balcon", alias: ["balcon", "balcones"] },
  { clave: "terraza", alias: ["terraza"] },
  { clave: "galeria", alias: ["galeria"] },
  { clave: "lavadero", alias: ["lavadero"] },
  { clave: "baulera", alias: ["baulera"] },
  { clave: "ascensor", alias: ["ascensor"] },
  { clave: "gimnasio", alias: ["gimnasio", "gym"] },
  { clave: "sum", alias: ["sum"] },
  { clave: "seguridad", alias: ["seguridad", "vigilancia"] },
  { clave: "alarma", alias: ["alarma"] },
  { clave: "aire", alias: ["aire", "split"] },
  { clave: "calefaccion", alias: ["calefaccion", "radiante", "estufa"] },
  { clave: "amoblado", alias: ["amoblado", "amoblada", "amueblado", "amueblada"] },
  { clave: "mascotas", alias: ["mascota", "mascotas"] },
  { clave: "credito", alias: ["credito", "hipotecario"] },
  { clave: "estrenar", alias: ["estrenar"] },
  { clave: "escritura", alias: ["escritura", "escriturable"] },
  { clave: "financiado", alias: ["financiado", "financiada", "financiacion", "financia", "cuotas"] },
  { clave: "permuta", alias: ["permuta", "permuto", "permutar"] },
  { clave: "luminoso", alias: ["luminoso", "luminosa"] },
  { clave: "gas", alias: ["gas"] },
  { clave: "cloaca", alias: ["cloaca", "cloacas"] },
  { clave: "pavimento", alias: ["pavimento", "asfalto"] },
  { clave: "esquina", alias: ["esquina"] },
  { clave: "country", alias: ["country", "countries"] },
];

/** Palabras de unión que no aportan al filtro y sólo ensucian el texto libre. */
const VACIAS = new Set([
  "en", "de", "del", "la", "el", "los", "las", "un", "una", "por", "para", "con", "y", "o", "a", "al",
  "busco", "buscando", "quiero", "necesito", "zona", "calle", "que", "tenga", "tiene", "apto", "apta",
  "acondicionado", "natural", "barrio", "nro", "numero", "propiedad", "propiedades", "inmueble",
  // 02/01/2027: cómo escribe la gente. Ninguna describe una propiedad, y antes eran obligatorias:
  // "busco lotes disponibles en moreno" daba 5 de 12.
  "buscar", "busca", "buscamos", "quisiera", "queremos", "queria", "necesitamos", "me", "mi", "nos", "interesa",
  "interesan", "tenes", "tienen", "hay", "algun", "alguna", "algo", "ver", "info", "hola", "es", "sea", "que",
  "este", "esten", "esta", "solo", "disponible", "disponibles", "barato", "barata", "baratos", "baratas",
  "economico", "economica", "economicos", "economicas", "lindo", "linda", "ubicado", "ubicada", "dentro", "cerca",
  "partido", "localidad", "ciudad", "provincia", "pcia", "hectareas", "hectarea", "ha", "has", "se", "su",
]);

/** "lote en moreno buenos aires": decir la provincia no achica nada, casi todo está ahí. */
const PROVINCIA_DICHA = ["provincia de buenos aires", "pcia de buenos aires", "buenos aires", "bs as", "bsas", "argentina"];

/**
 * Abreviaturas de calles y nombres: LA MISMA LISTA que tenía la función SQL del CRM
 * (public.buscar_propiedades_catalogo). "gral rodriguez" encontraba 5 en la web y 12 en el CRM.
 */
const ABREVIATURAS: [corta: string, larga: string][] = [
  ["av", "avenida"], ["avda", "avenida"], ["avd", "avenida"],
  ["pje", "pasaje"], ["psje", "pasaje"],
  ["gral", "general"], ["grl", "general"],
  ["cnel", "coronel"], ["crnel", "coronel"],
  ["cap", "capitan"], ["tte", "teniente"],
  ["dr", "doctor"], ["dra", "doctora"],
  ["pres", "presidente"], ["pdte", "presidente"], ["pte", "presidente"],
  ["bv", "bulevar"], ["blvd", "bulevar"], ["bvar", "bulevar"],
  ["sta", "santa"], ["sto", "santo"], ["sn", "san"],
  ["gdor", "gobernador"], ["ing", "ingeniero"], ["alte", "almirante"],
  ["diag", "diagonal"], ["cno", "camino"], ["esq", "esquina"], ["prof", "profesor"],
];

const PALABRAS_AMB = new Set(["amb", "ambiente", "ambientes"]);
const PALABRAS_DORM = new Set(["dorm", "dorms", "dormitorio", "dormitorios", "habitacion", "habitaciones", "hab", "cuarto", "cuartos"]);
const PALABRAS_BANO = new Set(["bano", "banos"]);
const PALABRAS_COCHERA = new Set(["cochera", "cocheras", "garage", "garaje", "estacionamiento"]);
const NUMEROS_PALABRA: Record<string, number> = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 };
const PRECIO_HASTA = new Set(["hasta", "maximo", "max", "tope", "menos"]);
const PRECIO_DESDE = new Set(["desde", "minimo", "min", "mas"]);
const MONEDA_USD = new Set(["usd", "us", "dolares", "dolar", "verdes", "u"]);
const MONEDA_ARS = new Set(["pesos", "peso", "ars"]);
/** Palabras de precio que, si no armaron un precio, tampoco son texto a buscar ("hasta 3 amb"). */
const NO_SON_TEXTO = new Set<string>([...PRECIO_HASTA, ...PRECIO_DESDE, "entre", "mil", "sin", "y"]);

/** Todas las palabras del rubro: nunca se "corrigen" y son candidatas fuertes de corrección. */
const DOMINIO = new Set<string>([
  ...TIPOS.flatMap((t) => t.alias),
  ...OPERACIONES.flatMap((o) => o.alias),
  ...COMODIDADES.flatMap((c) => c.alias),
  ...ABREVIATURAS.flatMap(([c, l]) => [c, l]),
  ...PALABRAS_AMB, ...PALABRAS_DORM, ...PALABRAS_BANO, ...PALABRAS_COCHERA,
  ...Object.keys(NUMEROS_PALABRA),
  ...PRECIO_HASTA, ...PRECIO_DESDE, ...MONEDA_USD, ...MONEDA_ARS,
  "mil", "millon", "millones", "entre", "sin", "con",
]);

/**
 * Memoria de lo que se calcula por palabra. Las sugerencias cuentan una docena de frases por tecla
 * sobre todo el catálogo, y armar la misma expresión miles de veces era lo que más tardaba.
 */
function recordar<V>(memoria: Map<string, V>, clave: string, valor: V) {
  if (memoria.size > 4000) memoria.clear();
  memoria.set(clave, valor);
}

const equivalentesDe = new Map<string, string[]>();
/** Las otras formas de escribir una palabra ("gral" → general, grl; "general" → gral, grl). */
function equivalentes(palabra: string): string[] {
  const ya = equivalentesDe.get(palabra);
  if (ya) return ya;
  const largas = new Set(ABREVIATURAS.filter(([c, l]) => c === palabra || l === palabra).map(([, l]) => l));
  const out = new Set<string>();
  for (const [c, l] of ABREVIATURAS) if (largas.has(l)) { out.add(c); out.add(l); }
  out.delete(palabra);
  const lista = Array.from(out);
  recordar(equivalentesDe, palabra, lista);
  return lista;
}

const LARGA = new Map(ABREVIATURAS);
/** Un nombre de lugar listo para comparar: sin tildes ni signos y con las abreviaturas abiertas. */
export const canonico = (s: string | null | undefined): string =>
  textoBuscable(s).split(" ").map((w) => LARGA.get(w) ?? w).join(" ");

/** "villa rosa" está en "villa rosa pilar", pero "merlo" no está en "merlos". */
const contieneFrase = (texto: string | undefined, frase: string): boolean =>
  !!texto && (" " + texto + " ").includes(" " + frase + " ");

const comienzosDe = new Map<string, string[]>();
/** La palabra (o una equivalente) aparece como COMIENZO de palabra en el texto. */
function empiezaPalabra(palabra: string, texto: string | undefined): boolean {
  if (!texto) return false;
  let formas = comienzosDe.get(palabra);
  if (!formas) { formas = [palabra, ...equivalentes(palabra)].map((p) => " " + p); recordar(comienzosDe, palabra, formas); }
  for (const f of formas) if (texto.startsWith(f.slice(1)) || texto.includes(f)) return true;
  return false;
}

/** La palabra aparece ENTERA (no solo como comienzo): pesa más en el orden. */
function palabraEntera(palabra: string, texto: string | undefined): boolean {
  if (!texto) return false;
  return [palabra, ...equivalentes(palabra)].some((p) => contieneFrase(texto, p));
}

// ─── Corrección de errores de tipeo ────────────────────────────────────────────────────────

/** Versión "como suena" en castellano rioplatense: b/v, s/z/c, ll/y/i, h muda, qu/k/c. */
export function fonetica(p: string): string {
  return p
    .replace(/x/g, "ks")
    .replace(/ch/g, "x")
    .replace(/h/g, "")
    .replace(/qu/g, "k")
    .replace(/c([aou])/g, "k$1")
    .replace(/c([ei])/g, "s$1")
    .replace(/z/g, "s")
    .replace(/v/g, "b")
    .replace(/w/g, "u")
    .replace(/ll/g, "i")
    .replace(/y/g, "i")
    .replace(/g([ei])/g, "j$1")
    .replace(/(.)\1+/g, "$1");
}

/** Distancia de edición con transposiciones (Damerau, versión OSA). Corta apenas supera `max`. */
export function distancia(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = a.length, m = b.length;
  let prev2: number[] = [];
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur = [i];
    let minFila = i;
    for (let j = 1; j <= m; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + costo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      if (v < minFila) minFila = v;
    }
    if (minFila > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[m];
}

/** Palabras conocidas del catálogo con su peso (cuántas veces aparecen). Ver `crearVocabulario`. */
export interface Vocabulario {
  palabras: Map<string, number>;
  fonetica: Map<string, string>;
  /** Lugares que se reconocen en la frase, por nombre completo ("paso del rey"). */
  lugares: Map<string, LugarConocido>;
}

interface LugarConocido {
  nombre: string;
  lat?: number;
  lng?: number;
}

/** Un lugar nombrado en la búsqueda. */
export interface LugarPedido {
  /** Cómo se muestra: "Morón", "Zona Oeste". */
  nombre: string;
  /** Las formas en que puede estar cargado ("san martin", "general san martin"). */
  claves: string[];
  /** Zonas: los partidos que abarcan. */
  partidos?: string[];
  lat?: number;
  lng?: number;
}

/** No son un lugar por sí solos aunque estén cargados como barrio. */
export const NO_ES_LUGAR = /^(centro|microcentro|norte|sur|este|oeste|buenos aires|argentina|gba|otros?|zona .*|g b a.*|ruta.*|km.*|barrio|casco .*)$|\d/;
/** Después de estas, lo que sigue es una calle: "calle moreno", "av san martin". */
const ANTES_DE_CALLE = new Set(["calle", "avenida", "pasaje", "diagonal", "bulevar", "camino", "esquina", "ruta"]);
/** Si al número le sigue una de estas, no es la altura de una calle. */
const NO_ES_ALTURA = new Set(["m2", "mil", "millon", "millones", ...Array.from(MONEDA_USD), ...Array.from(MONEDA_ARS)]);

/**
 * Arma el vocabulario de corrección a partir del catálogo cargado. Se llama UNA vez por catálogo
 * (memoizado) y se pasa a `interpretarBusqueda`. Sin vocabulario, igual se corrigen las palabras
 * del rubro (tipos, operaciones, comodidades).
 */
export function crearVocabulario(
  datos: Pick<DatosBuscables, "texto" | "extra" | "barrioBuscable" | "ciudadBuscable" | "provinciaBuscable" | "lat" | "lng">[],
): Vocabulario {
  const palabras = new Map<string, number>();
  const sumar = (texto: string | undefined, peso: number) => {
    for (const w of (texto ?? "").split(" ")) {
      if (w.length < 3 || /\d/.test(w)) continue;
      palabras.set(w, (palabras.get(w) ?? 0) + peso);
    }
  };
  for (const d of datos) {
    sumar(d.texto, 3);
    sumar(d.extra, 1);
  }
  for (const w of Array.from(DOMINIO)) palabras.set(w, (palabras.get(w) ?? 0) + 1000);

  // Lugares: los conocidos (con o sin stock) y los que aparecen cargados en las propiedades.
  const lugares = new Map<string, LugarConocido>();
  for (const [nombre, lat, lng] of LUGARES_CONOCIDOS) {
    const k = canonico(nombre);
    lugares.set(k, { nombre, lat, lng });
    sumar(k, 1);
  }
  const sumarLugar = (nombre: string | undefined, d: { lat?: number; lng?: number }) => {
    if (!nombre || nombre.length < 3 || NO_ES_LUGAR.test(nombre)) return;
    // "barrio parque leloir" también se busca como "parque leloir".
    for (const k of [nombre, nombre.replace(/^barrio /, "")]) {
      if (k.length < 3 || NO_ES_LUGAR.test(k) || lugares.has(k)) continue;
      lugares.set(k, { nombre: enTitulo(k), lat: d.lat, lng: d.lng });
    }
  };
  for (const d of datos) {
    sumarLugar(d.barrioBuscable, d);
    sumarLugar(d.ciudadBuscable, d);
    if (d.provinciaBuscable) sumarLugar(d.provinciaBuscable, {});
  }
  const fon = new Map<string, string>();
  palabras.forEach((_, w) => fon.set(w, fonetica(w)));
  return { palabras, fonetica: fon, lugares };
}

/** "villa udaondo" → "Villa Udaondo" (las palabras de unión quedan en minúscula). */
export function enTitulo(s: string): string {
  return s.split(" ").map((w, i) => (i > 0 && /^(de|del|la|las|los|el|y)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
}

interface LugarEnFrase { desde: number; hasta: number; lugar?: LugarPedido; calle?: string }

/**
 * Los lugares nombrados en la frase, por NOMBRE COMPLETO y quedándose con el más largo ("castelar
 * sur" antes que "castelar"). Con una altura al lado es una calle: "moreno 2269" no es Moreno.
 */
function lugaresEnFrase(palabras: string[], voc: Vocabulario): LugarEnFrase[] {
  const abiertas = palabras.map((p) => LARGA.get(p) ?? p);
  const encontrados: LugarEnFrase[] = [];
  for (let i = 0; i < palabras.length; i++) {
    for (let largo = Math.min(6, palabras.length - i); largo >= 1; largo--) {
      const clave = abiertas.slice(i, i + largo).join(" ");
      const region = REGIONES.find((x) => x.alias.includes(clave));
      const destino = ALIAS_LUGARES[clave] ?? (clave === "san martin" ? "general san martin" : undefined);
      const conocido = voc.lugares.get(clave) ?? (destino ? voc.lugares.get(destino) : undefined);
      if (!region && !conocido && !destino) continue;
      // "campo" o "quinta" solas son un tipo de propiedad, no un lugar.
      if (largo === 1 && DOMINIO.has(clave)) continue;
      const fin = i + largo;
      const conAltura = /^\d{2,5}$/.test(palabras[fin] ?? "") && !NO_ES_ALTURA.has(palabras[fin + 1] ?? "")
        && !PALABRAS_AMB.has(palabras[fin + 1] ?? "") && !PALABRAS_DORM.has(palabras[fin + 1] ?? "");
      if (!region && (conAltura || ANTES_DE_CALLE.has(abiertas[i - 1] ?? ""))) {
        encontrados.push({ desde: i, hasta: fin - 1, calle: clave });
        i = fin - 1;
        break;
      }
      const claves = Array.from(new Set([clave, destino].filter((k): k is string => !!k)));
      const punto = (destino ? voc.lugares.get(destino) : undefined) ?? conocido;
      encontrados.push({
        desde: i,
        hasta: fin - 1,
        lugar: region
          ? { nombre: region.nombre, claves: region.alias, partidos: region.partidos }
          : { nombre: punto?.nombre ?? enTitulo(destino ?? clave), claves, lat: punto?.lat, lng: punto?.lng },
      });
      i = fin - 1;
      break;
    }
  }
  return encontrados;
}

/**
 * Palabras castellanas / apellidos y topónimos de Córdoba que son válidos tal cual aunque ninguna
 * propiedad las tenga hoy en el catálogo. Nunca se corrigen.
 * CAUSA del bug "castillo" → "casullo" (20/12/2026, visto en la web; este archivo es su espejo):
 * "castillo" no estaba en el vocabulario (se arma solo con lo que hay cargado) y "casullo" sí; están a
 * 2 ediciones y el tope de corrección para palabras de 6+ letras es 2, así que se "corregía" una
 * palabra bien escrita.
 */
const PALABRAS_VALIDAS = new Set<string>([
  "castillo", "castilla", "castro", "castelli", "castellanos", "castagnino",
]);

let vocabularioDelRubro: Vocabulario | null = null;
const vocabularioMinimo = () => (vocabularioDelRubro ??= crearVocabulario([]));

/**
 * Corrección de UNA palabra. `null` = está bien escrita (o no hay nada parecido). Las de una o
 * dos letras y los números no se corrigen: "ph", "av", "689" son demasiado ambiguos.
 */
function corregirPalabra(palabra: string, voc: Vocabulario): string | null {
  let hechas = corregidas.get(voc);
  if (!hechas) corregidas.set(voc, (hechas = new Map()));
  const ya = hechas.get(palabra);
  if (ya !== undefined) return ya;
  const c = corregirSinMemoria(palabra, voc);
  recordar(hechas, palabra, c);
  return c;
}
const corregidas = new WeakMap<Vocabulario, Map<string, string | null>>();

function corregirSinMemoria(palabra: string, voc: Vocabulario): string | null {
  if (palabra.length < 3 || /\d/.test(palabra)) return null;
  if (voc.palabras.has(palabra)) return null;
  if (equivalentes(palabra).length) return null;
  if (PALABRAS_VALIDAS.has(palabra)) return null;
  // Las de unión están bien escritas: "busco" se corregía a "busca" y pasaba a ser obligatoria.
  if (VACIAS.has(palabra) || NO_SON_TEXTO.has(palabra)) return null;
  // Comienzo de una palabra conocida ("castel" → castelar): es una búsqueda a medio escribir,
  // no un error.
  let esComienzo = false;
  voc.palabras.forEach((_, w) => { if (!esComienzo && w.length > palabra.length && w.startsWith(palabra)) esComienzo = true; });
  if (esComienzo) return null;

  // Tres letras: solo si SUENA igual a una palabra del catálogo ("rei" → rey) o está a un error
  // de una del rubro ("csa" → casa). Con más libertad, "sur" o "san" se volverían otra cosa.
  const corta = palabra.length === 3;
  const max = palabra.length <= 5 ? 1 : 2;
  const fon = fonetica(palabra);
  let mejor: string | null = null;
  let mejorD = Infinity;
  let mejorPeso = -1;
  voc.palabras.forEach((peso, w) => {
    if (Math.abs(w.length - palabra.length) > max + 1) return;
    // Suena igual ("lusuriaga" / "luzuriaga") cuenta casi como idéntica.
    const d = voc.fonetica.get(w) === fon ? 0.5 : distancia(palabra, w, max);
    if (d > max) return;
    // Dos ediciones de las que cambian el largo (una letra distinta MÁS una de sobra/faltante) no
    // son un error de tipeo típico: son otra palabra ("castillo"/"casullo"). Un tipeo así se
    // corrige solo si suena igual (d = 0.5, ya resuelto arriba).
    if (d >= 2 && w.length !== palabra.length) return;
    if (corta && d >= 1 && !DOMINIO.has(w)) return;
    // La primera letra rara vez se equivoca: a igual distancia, gana la que empieza igual.
    const ajuste = w[0] === palabra[0] ? 0 : 0.25;
    const total = d + ajuste;
    if (total < mejorD || (total === mejorD && peso > mejorPeso)) {
      mejor = w;
      mejorD = total;
      mejorPeso = peso;
    }
  });
  return mejor;
}

// ─── Interpretación de la frase ────────────────────────────────────────────────────────────

export interface BusquedaInterpretada {
  /** "venta" | "alquiler" | undefined si no se mencionó. */
  operacion?: string;
  /** Uno de los `valor` de TIPOS (o un tipo del stock elegido en un filtro). */
  tipo?: string;
  /** Mínimos: "3 ambientes" → 3. */
  ambientes?: number;
  dormitorios?: number;
  banos?: number;
  cocheras?: number;
  /** Precio pedido en la frase ("hasta 100 mil dólares"). Sin moneda dicha, se infiere. */
  precioMin?: number;
  precioMax?: number;
  moneda?: "usd" | "ars";
  /** Claves de COMODIDADES que la propiedad tiene que tener / no tener ("sin pileta"). */
  comodidades?: string[];
  sinComodidades?: string[];
  /** Metros pedidos. "300 m2" es ALREDEDOR de 300 (`superficie`); "más de 300 m2", un mínimo. */
  superficie?: number;
  superficieMin?: number;
  superficieMax?: number;
  /** Lugares nombrados. La propiedad tiene que QUEDAR ahí: que la calle se llame igual no alcanza. */
  lugares?: LugarPedido[];
  /** "calle moreno", "moreno 2269": el nombre es de la calle, no de la localidad. */
  calle?: string;
  /** Lo que sobró: se busca palabra por palabra (dirección, código, nombre de un barrio cerrado…). */
  texto: string;
  /** Palabras corregidas, para mostrar "buscando «moreno»" cuando se escribió "moreon". */
  correcciones: { de: string; a: string }[];
}

const numero = (p: string | undefined): number | null => {
  if (!p) return null;
  if (/^\d+(\.\d+)?$/.test(p)) return Number(p);
  if (/^\d+k$/.test(p)) return Number(p.slice(0, -1)) * 1000;
  return NUMEROS_PALABRA[p] ?? null;
};

/**
 * Interpreta una frase de búsqueda libre.
 *
 * @example
 *   interpretarBusqueda("casa en venta")                → { operacion:"venta", tipo:"Casa", texto:"" }
 *   interpretarBusqueda("depto alquiler moreno")        → { operacion:"alquiler", tipo:"Departamento", lugares:[Moreno] }
 *   interpretarBusqueda("casa con pileta hasta 120 mil") → { tipo:"Casa", comodidades:["pileta"], precioMax:120000 }
 *   interpretarBusqueda("departamneto en moreon", voc)   → { tipo:"Departamento", lugares:[Moreno], correcciones:[…] }
 */
export function interpretarBusqueda(consulta: string, vocabulario?: Vocabulario): BusquedaInterpretada {
  const voc = vocabulario ?? vocabularioMinimo();
  // Antes de limpiar signos: monedas escritas con símbolos y montos con decimales.
  const previo = normalizar(consulta)
    .replace(/u\$s|us\$|u\$d|usd/g, " usd ")
    .replace(/\$/g, " pesos ")
    // Metros: "300 m²", "300 mts", "300 metros cuadrados", "10x30" y "2 hectáreas" → "N m2".
    .replace(/(\d{1,3})\s*[x×]\s*(\d{1,3})(?:\s*(?:m2|m²|mts?|metros?|m))?(?![\da-z])/g, (_, a, b) => ` ${Number(a) * Number(b)} m2 `)
    .replace(/(\d[\d.]*)(?:,\d{1,2})?\s*(?:m²|mts²|(?:mts?\.?|metros?|m)\s*(?:cuadrados|cuadrado|cuad|2)?)(?![\da-z])/g, "$1 m2 ")
    .replace(/(\d+)(?:[.,](\d))?\s*(?:hectareas?|has?)(?![\da-z])/g, (_, e, d) => ` ${Math.round(Number(e + "." + (d ?? 0)) * 10000)} m2 hectareas `)
    .replace(/(\d+)[.,](\d+)\s*(millon|millones)\b/g, (_, e, d) => String(Math.round(Number(e + "." + d) * 1e6)))
    .replace(/(\d)(amb|dorm|hab|banos?)\b/g, "$1 $2");
  const limpio = textoBuscable(previo);
  const vacia: BusquedaInterpretada = { texto: "", correcciones: [] };
  if (!limpio) return vacia;

  const correcciones: { de: string; a: string }[] = [];
  const escritas = limpio.split(" ");
  // Un lugar bien escrito no se corrige palabra por palabra: "san miguel" se volvía "san manuel".
  const intocables = new Set<number>();
  for (const l of lugaresEnFrase(escritas, voc)) for (let k = l.desde; k <= l.hasta; k++) intocables.add(k);
  const palabras = escritas.map((p, i) => {
    const c = intocables.has(i) ? null : corregirPalabra(p, voc);
    if (c) { correcciones.push({ de: p, a: c }); return c; }
    return p;
  });

  const r: BusquedaInterpretada = { ...vacia, correcciones };
  const usadas = new Set<number>();        // pasaron a un filtro
  const comodidades = new Set<string>();
  const sinComodidades = new Set<string>();

  const monto = (i: number): { valor: number; hasta: number } | null => {
    const n = numero(palabras[i]);
    if (n == null) return null;
    let valor = n;
    let hasta = i;
    if (palabras[i + 1] === "mil") { valor *= 1000; hasta = i + 1; }
    else if (palabras[i + 1] === "millon" || palabras[i + 1] === "millones") { valor *= 1e6; hasta = i + 1; }
    return { valor, hasta };
  };
  const marcar = (desde: number, hasta: number) => { for (let k = desde; k <= hasta; k++) usadas.add(k); };
  /** "hasta USD 60.000", "hasta de $ 400 mil": dónde arranca el monto, salteando "de" y la moneda. */
  const montoTras = (i: number): { valor: number; hasta: number; desde: number } | null => {
    let k = i;
    let moneda: "usd" | "ars" | undefined;
    while (k < i + 3 && (palabras[k] === "de" || MONEDA_USD.has(palabras[k]) || MONEDA_ARS.has(palabras[k]) || (palabras[k] === "s" && moneda))) {
      if (palabras[k] !== "de" && palabras[k] !== "s") moneda = MONEDA_USD.has(palabras[k]) ? "usd" : "ars";
      k++;
    }
    const m = monto(k);
    if (m && moneda) r.moneda = moneda;
    return m && { ...m, desde: k };
  };

  // LUGARES primero, antes de que "villa", "campo" o "san" se lean como otra cosa.
  const lugares = lugaresEnFrase(palabras, voc);
  for (const l of lugares) {
    marcar(l.desde, l.hasta);
    const { lugar, calle } = l;
    if (calle) { r.calle = calle; if (ANTES_DE_CALLE.has(LARGA.get(palabras[l.desde - 1] ?? "") ?? palabras[l.desde - 1] ?? "")) marcar(l.desde - 1, l.desde - 1); }
    else if (lugar && !r.lugares?.some((x) => x.nombre === lugar.nombre)) r.lugares = [...(r.lugares ?? []), lugar];
  }
  // "moreno, buenos aires": la provincia dicha al final no agrega nada. Como calle, sí.
  for (let i = 0; i < palabras.length; i++) {
    const dicha = PROVINCIA_DICHA.find((x) => palabras.slice(i, i + x.split(" ").length).join(" ") === x);
    if (!dicha || usadas.has(i) || ANTES_DE_CALLE.has(LARGA.get(palabras[i - 1] ?? "") ?? palabras[i - 1] ?? "")) continue;
    const fin = i + dicha.split(" ").length;
    if (!/^\d{2,5}$/.test(palabras[fin] ?? "")) marcar(i, fin - 1);
  }

  // METROS antes que el precio: "hasta 2000 m2" no es un precio.
  for (let i = 0; i < palabras.length; i++) {
    if (palabras[i] !== "m2" || usadas.has(i)) continue;
    const n = Number(palabras[i - 1]);
    if (!Number.isFinite(n) || n <= 0 || usadas.has(i - 1)) { marcar(i, i); continue; }
    const antes = palabras[i - 2] === "de" ? palabras[i - 3] : palabras[i - 2];
    const inicio = palabras[i - 2] === "de" && (PRECIO_HASTA.has(antes) || PRECIO_DESDE.has(antes)) ? i - 3 : i - 2;
    // "a 300 metros de la estación" es una distancia.
    if (palabras[i - 2] === "a") { marcar(i - 2, i); continue; }
    if (palabras[i - 2] === "y" && /^\d+$/.test(palabras[i - 3] ?? "") && palabras[i - 4] === "entre") {
      r.superficieMin = Number(palabras[i - 3]); r.superficieMax = n; marcar(i - 4, i); continue;
    }
    if (PRECIO_HASTA.has(antes)) { r.superficieMax = n; marcar(inicio, i); }
    else if (PRECIO_DESDE.has(antes)) { r.superficieMin = n; marcar(inicio, i); }
    else if (r.superficie != null) {
      // "415 m2 750 m2": de uno a otro.
      r.superficieMin = Math.min(r.superficie, n); r.superficieMax = Math.max(r.superficie, n);
      r.superficie = undefined; marcar(i - 1, i);
    } else if (r.superficieMin == null && r.superficieMax == null) { r.superficie = n; marcar(i - 1, i); }
    else marcar(i - 1, i);
  }

  for (let i = 0; i < palabras.length; i++) {
    if (usadas.has(i)) continue;
    const p = palabras[i];
    const sig = palabras[i + 1];

    // Moneda suelta ("dólares", "usd", "pesos").
    if (MONEDA_USD.has(p) && (p !== "u" && p !== "us" || sig === "s" || /\d/.test(palabras[i - 1] ?? "") || /\d/.test(sig ?? ""))) {
      r.moneda = "usd"; marcar(i, sig === "s" ? i + 1 : i); continue;
    }
    if (MONEDA_ARS.has(p)) { r.moneda = "ars"; marcar(i, i); continue; }

    // Precio: "hasta 100 mil", "menos de 80000", "desde 50 mil", "entre 50 y 80 mil".
    if (p === "entre") {
      const a = montoTras(i + 1);
      const y = a && palabras[a.hasta + 1] === "y" ? montoTras(a.hasta + 2) : null;
      if (a && y) {
        // "entre 50 y 80 mil": el "mil" del segundo vale para los dos.
        const min = a.valor < 1000 && y.valor >= 1000 && palabras[a.hasta] !== "mil" ? a.valor * (y.valor / numero(palabras[y.desde])!) : a.valor;
        r.precioMin = min;
        r.precioMax = y.valor;
        marcar(i, y.hasta);
        continue;
      }
    }
    if (PRECIO_HASTA.has(p) || PRECIO_DESDE.has(p)) {
      const m = montoTras(i + 1);
      if (m && (m.valor >= 1000 || palabras[m.hasta] === "mil" || /k$/.test(palabras[m.desde]))) {
        if (PRECIO_HASTA.has(p)) r.precioMax = m.valor; else r.precioMin = m.valor;
        marcar(i, m.hasta);
        continue;
      }
    }

    // "3 ambientes", "2 dorm", "dos baños", "2 cocheras": el número va con la palabra que sigue.
    const n = numero(p);
    if (n != null && sig && n <= 20) {
      if (PALABRAS_AMB.has(sig) && r.ambientes == null) { r.ambientes = n; marcar(i, i + 1); continue; }
      if (PALABRAS_DORM.has(sig) && r.dormitorios == null) { r.dormitorios = n; marcar(i, i + 1); continue; }
      if (PALABRAS_BANO.has(sig) && r.banos == null) { r.banos = n; marcar(i, i + 1); continue; }
      if (PALABRAS_COCHERA.has(sig) && r.cocheras == null) { r.cocheras = n; marcar(i, i + 1); continue; }
    }
    // Monto suelto con "mil"/"usd" ("casa 100 mil dólares"): se toma como tope.
    if (n != null && (sig === "mil" || sig === "millones" || sig === "millon" || /k$/.test(p))) {
      const m = monto(i)!;
      if (r.precioMax == null) { r.precioMax = m.valor; marcar(i, m.hasta); continue; }
    }

    // "con cochera" / "casa … cochera" → que tenga cochera; "cochera" sola → el tipo Cochera.
    if (PALABRAS_COCHERA.has(p)) {
      if (palabras[i - 1] === "con" || palabras[i - 1] === "sin" || r.tipo) {
        if (palabras[i - 1] === "sin") r.cocheras = 0; else r.cocheras = r.cocheras ?? 1;
        marcar(i, i);
        continue;
      }
    }

    if (!r.operacion) {
      const op = OPERACIONES.find((o) => o.alias.includes(p));
      if (op) { r.operacion = op.valor; marcar(i, i); continue; }
    }
    if (!r.tipo) {
      const t = TIPOS.find((x) => x.alias.includes(p));
      if (t) {
        // "casa quinta" es una quinta; "casa de campo" no se toca (hay casas así cargadas como Casa).
        const quinta = t.valor === "Casa" && /^quintas?$/.test(sig ?? "");
        r.tipo = quinta ? "Quinta" : t.valor;
        marcar(i, quinta ? i + 1 : i);
        continue;
      }
    }

    const com = COMODIDADES.find((c) => c.alias.includes(p));
    if (com) {
      if (palabras[i - 1] === "sin") sinComodidades.add(com.clave); else comodidades.add(com.clave);
      marcar(i, i);
      continue;
    }
  }

  if (comodidades.size) r.comodidades = Array.from(comodidades);
  if (sinComodidades.size) r.sinComodidades = Array.from(sinComodidades);
  // Sin moneda dicha: un alquiler se piensa en pesos y una compra en dólares.
  if ((r.precioMin != null || r.precioMax != null) && !r.moneda) r.moneda = r.operacion === "alquiler" ? "ars" : "usd";

  r.texto = palabras.filter((p, i) => !usadas.has(i) && !VACIAS.has(p) && !NO_SON_TEXTO.has(p)).join(" ").trim();
  return r;
}

/** ¿La frase pide algo? (vacía = mostrar todo). */
export function busquedaVacia(b: BusquedaInterpretada): boolean {
  return !b.operacion && !b.tipo && !b.texto && !b.ambientes && !b.dormitorios && !b.banos
    && b.cocheras == null && b.precioMin == null && b.precioMax == null
    && b.superficie == null && b.superficieMin == null && b.superficieMax == null && !b.lugares?.length && !b.calle
    && !b.comodidades?.length && !b.sinComodidades?.length;
}

// ─── Lo buscable de cada propiedad ─────────────────────────────────────────────────────────

/**
 * Lo mínimo de una propiedad para decidir si coincide con una búsqueda. La web lo arma en el
 * servidor para cada pin del mapa (sin descripción, para no inflar la página) y el navegador
 * para las propiedades completas; el CRM, para todo su catálogo.
 */
export interface DatosBuscables {
  /**
   * tokko_id normalizado: buscar el código exacto lo trae primero. Ni `id` ni `precio` ni
   * `moneda` a propósito: los pines del mapa ya usan esos nombres (con otro formato) y el
   * spread `{ ...pin, ...datosBuscables(p) }` los pisaría.
   */
  codigo?: string;
  /** tipo_propiedad normalizado ("departamento"). */
  tipo: string;
  operacion: string;
  ambientes: number;
  dormitorios: number;
  banos?: number;
  cocheras?: number;
  precioBuscable?: number | null;
  /** "usd" | "ars". */
  monedaBuscable?: string;
  /** Título, dirección, barrio, zona, ciudad, ubicación, código y etiquetas, normalizados. */
  texto: string;
  /**
   * Solo el título: para reconocer el tipo por título (Dúplex, Quinta…). NO se llama `titulo`
   * a propósito: los pines del mapa hacen `{ titulo, ...datosBuscables(p) }` y lo pisaría.
   */
  tituloBuscable: string;
  /** Barrio, zona, ciudad y ubicación: coincidir acá pesa más en el orden. */
  ubicacionBuscable?: string;
  /** Dónde QUEDA, por separado: la localidad exacta va antes que el resto del partido. */
  barrioBuscable?: string;
  /** Solo si dice algo distinto del barrio (barrio "Moreno", zona "La Reja"). */
  zonaBuscable?: string;
  ciudadBuscable?: string;
  /** La calle, sin la localidad que a veces va atrás de la coma. */
  direccionBuscable?: string;
  /** Vacía para Buenos Aires: casi todo está ahí y no distingue nada. */
  provinciaBuscable?: string;
  lat?: number;
  lng?: number;
  /** Metros del lote o totales, y cubiertos. Sin dato, no se descarta por metros. */
  superficieBuscable?: number;
  cubiertaBuscable?: number;
  /** Comodidades que solo nombra la descripción (la web no la baja entera al catálogo). */
  comodidadesTexto?: string;
  /** Descripción: solo se mira si no hay nada exacto en lo de arriba. */
  extra?: string;
}

const monedaNormal = (m: string | null | undefined): string | undefined => {
  const t = normalizar(m);
  if (!t) return undefined;
  return /us|dol|u\$/.test(t) ? "usd" : "ars";
};

export function datosBuscables(
  p: {
    tokko_id?: string;
    titulo?: string | null;
    tipo_propiedad?: string | null;
    tipo_operacion?: string | null;
    ambientes?: number | null;
    dormitorios?: number | null;
    banos?: number | null;
    cocheras?: number | null;
    precio?: number | null;
    moneda?: string | null;
    precio_venta?: number | null;
    precio_alquiler?: number | null;
    moneda_venta?: string | null;
    moneda_alquiler?: string | null;
    direccion_publica?: string | null;
    barrio?: string | null;
    zona?: string | null;
    ciudad?: string | null;
    location_short?: string | null;
    reference_code?: string | null;
    /** Web: precio oculto ("Consultar") no se usa para filtrar por precio. */
    precio_visible?: boolean | null;
    tags?: string[] | null;
    descripcion?: string | null;
    provincia?: string | null;
    coordenadas_lat?: number | string | null;
    coordenadas_lng?: number | string | null;
    superficie_total?: number | string | null;
    superficie_cubierta?: number | string | null;
    metros_cubiertos?: number | string | null;
    /** Web: ver `comodidadesEnTexto`. */
    comodidades_texto?: string | null;
  },
  opciones: { sinDescripcion?: boolean } = {},
): DatosBuscables {
  const operacion = normalizar(p.tipo_operacion);
  const esAlquiler = operacion.includes("alquiler");
  const precio = p.precio ?? (esAlquiler ? p.precio_alquiler : p.precio_venta) ?? null;
  const moneda = p.moneda ?? (esAlquiler ? p.moneda_alquiler : p.moneda_venta) ?? null;
  // "G.B.A. Zona Oeste | Moron | Castelar": los separadores se vuelven espacios.
  const ubicacion = textoBuscable([p.barrio, p.zona, p.ciudad, p.location_short].filter(Boolean).join(" "));
  const num = (v: number | string | null | undefined): number | undefined => {
    const n = Number(v);
    return v != null && v !== "" && Number.isFinite(n) && n !== 0 ? n : undefined;
  };
  // "Trujui (Cruce Castelar)" queda en Trujui; "Centro (Capital Federal)", en Capital Federal.
  const lugar = (s: string | null | undefined): string => {
    const afuera = canonico((s ?? "").replace(/\(.*\)/, " "));
    return afuera && !NO_ES_LUGAR.test(afuera) ? afuera : canonico(s);
  };
  const provincia = canonico(p.provincia);
  const barrio = lugar(p.barrio) || lugar(p.zona);
  const zona = lugar(p.zona);
  return {
    codigo: p.tokko_id ? normalizar(p.tokko_id) : undefined,
    tipo: normalizar(p.tipo_propiedad),
    operacion: esAlquiler ? "alquiler" : operacion.includes("venta") ? "venta" : operacion,
    ambientes: p.ambientes ?? 0,
    dormitorios: p.dormitorios ?? 0,
    banos: p.banos ?? 0,
    cocheras: p.cocheras ?? 0,
    precioBuscable: precio != null && Number(precio) > 0 && p.precio_visible !== false ? Number(precio) : null,
    monedaBuscable: monedaNormal(moneda),
    tituloBuscable: textoBuscable(p.titulo),
    ubicacionBuscable: ubicacion,
    barrioBuscable: barrio || undefined,
    zonaBuscable: zona && zona !== barrio && !NO_ES_LUGAR.test(zona) ? zona : undefined,
    direccionBuscable: canonico((p.direccion_publica ?? "").split(",")[0]) || undefined,
    ciudadBuscable: lugar(p.ciudad) || undefined,
    provinciaBuscable: provincia && provincia !== "buenos aires" ? provincia : undefined,
    lat: num(p.coordenadas_lat),
    lng: num(p.coordenadas_lng),
    superficieBuscable: num(p.superficie_total),
    cubiertaBuscable: num(p.superficie_cubierta) ?? num(p.metros_cubiertos),
    comodidadesTexto: p.comodidades_texto || undefined,
    texto: textoBuscable(
      // Sin tokko_id: los manuales son "manual-<uuid>" y buscar "manual" los traía a todos. El
      // código exacto se compara aparte (`id`).
      [p.titulo, p.direccion_publica, p.barrio, p.zona, p.ciudad, p.location_short, p.reference_code, ...(p.tags ?? [])]
        .filter(Boolean)
        .join(" "),
    ),
    extra: opciones.sinDescripcion ? undefined : textoBuscable(p.descripcion) || undefined,
  };
}

/**
 * Las comodidades que nombra una descripción ("pileta quincho"). La web lo calcula en el servidor:
 * el catálogo no baja las descripciones (~70 KB) y por eso "casa con pileta" daba un número en la
 * home y otro en el catálogo.
 */
export function comodidadesEnTexto(descripcion: string | null | undefined): string {
  const t = textoBuscable(descripcion);
  if (!t) return "";
  return COMODIDADES.filter((c) => c.alias.some((a) => empiezaPalabra(a, t))).map((c) => c.clave).join(" ");
}

// ─── Coincidencia y orden ──────────────────────────────────────────────────────────────────

const tipoDef = (pedido: string) => TIPOS.find((t) => normalizar(t.valor) === pedido);

/**
 * ¿La propiedad es del tipo pedido? Sin mayúsculas ni tildes; un tipo incluye a sus variantes
 * (Terreno ⊃ lote, Casa ⊃ chalet, Departamento ⊃ monoambiente) y Dúplex/PH/Quinta se reconocen
 * también por el título.
 */
export function esDelTipo(tipoPedido: string, d: Pick<DatosBuscables, "tipo" | "tituloBuscable"> & { ambientes?: number }): boolean {
  const pedido = normalizar(tipoPedido);
  if (d.tipo === pedido) return true;
  const def = tipoDef(pedido);
  if (!def) return false;
  if (def.incluye?.includes(d.tipo)) return true;
  if (def.enTitulo && def.enTitulo.test(d.tituloBuscable)) return true;
  // Monoambiente cargado como Departamento de 1 ambiente.
  return pedido === "monoambiente" && d.tipo === "departamento" && d.ambientes === 1;
}

const tieneComodidad = (clave: string, d: DatosBuscables, conDescripcion: boolean): boolean => {
  const c = COMODIDADES.find((x) => x.clave === clave);
  if (!c) return false;
  if (conDescripcion && contieneFrase(d.comodidadesTexto, clave)) return true;
  return c.alias.some((a) => empiezaPalabra(a, d.texto) || (conDescripcion && empiezaPalabra(a, d.extra)));
};

const NO_ES_DONDE_QUEDA = / (?:permuta|sobre|cerca|minutos|cuadras|calle|av|avenida) /;

/**
 * ¿La propiedad queda en ese lugar? 3: es la localidad exacta · 2: una parte ("castelar sur" para
 * "castelar") · 1: el partido, la zona o la provincia · 0: no.
 */
function enLugar(l: LugarPedido, d: DatosBuscables): number {
  if (l.partidos) {
    const ciudad = d.ciudadBuscable ?? "";
    return l.partidos.some((p) => ciudad === p || d.barrioBuscable === p) || l.claves.some((k) => contieneFrase(d.barrioBuscable, k)) ? 1 : 0;
  }
  let mejor = 0;
  for (const k of l.claves) {
    if (d.barrioBuscable === k || (!d.barrioBuscable && d.ciudadBuscable === k)) return 3;
    if (contieneFrase(d.barrioBuscable, k) || contieneFrase(d.zonaBuscable, k)) mejor = Math.max(mejor, 2);
    else if (contieneFrase(d.ciudadBuscable, k) || contieneFrase(d.provinciaBuscable, k)) mejor = Math.max(mejor, 1);
    // El título cuenta: hay fichas de La Reja cargadas con barrio "Moreno". Menos lo que viene
    // después de "acepta permuta por…", "sobre…" o "cerca de…", que no es donde queda.
    else if (contieneFrase(canonico(d.tituloBuscable.split(NO_ES_DONDE_QUEDA)[0]), k)) mejor = Math.max(mejor, 1);
    // Los barrios de la Ciudad están cargados como "ciudad" ("Palermo", "Nuñez").
    else if (k === "capital federal" && d.provinciaBuscable === k) mejor = Math.max(mejor, 1);
  }
  return mejor;
}

/** De los resultados, cuántos quedan en la localidad pedida y no en otra del mismo partido. */
export function cuantasEnLaLocalidad(b: BusquedaInterpretada, datos: DatosBuscables[]): number {
  const l = b.lugares?.length === 1 ? b.lugares[0] : null;
  return l && !l.partidos ? datos.filter((d) => enLugar(l, d) >= 2).length : datos.length;
}

/** Todos los lugares pedidos ("paso del rey moreno") o, si no hay ninguna así, cualquiera ("moreno y merlo"). */
const cumpleLugares = (b: BusquedaInterpretada, d: DatosBuscables, cualquiera = false): boolean =>
  !b.lugares?.length || (cualquiera ? b.lugares.some((l) => enLugar(l, d) > 0) : b.lugares.every((l) => enLugar(l, d) > 0));

/** Margen de "300 m2": quien lo escribe quiere algo parecido, no un campo. */
const CERCA_MIN = 0.75;
const CERCA_MAX = 1.35;
function cumpleMetros(b: BusquedaInterpretada, d: DatosBuscables): boolean {
  const min = b.superficie != null ? b.superficie * CERCA_MIN : b.superficieMin;
  const max = b.superficie != null ? b.superficie * CERCA_MAX : b.superficieMax;
  if (min == null && max == null) return true;
  const medidas = [d.superficieBuscable, d.cubiertaBuscable].filter((x): x is number => x != null && x > 0);
  return !medidas.length || medidas.some((m) => (min == null || m >= min) && (max == null || m <= max));
}

/** Lo estructurado de la búsqueda (operación, tipo, números, precio, comodidades). */
function cumpleEstructura(b: BusquedaInterpretada, d: DatosBuscables): boolean {
  if (b.operacion && d.operacion !== b.operacion) return false;
  if (b.tipo && !esDelTipo(b.tipo, d)) return false;
  if (b.ambientes && d.ambientes < b.ambientes) return false;
  if (b.dormitorios && d.dormitorios < b.dormitorios) return false;
  if (b.banos && (d.banos ?? 0) < b.banos) return false;
  if (b.cocheras != null) {
    const tiene = (d.cocheras ?? 0) > 0 || tieneComodidad("cochera", d, false) || /(^| )(cochera|garage|garaje)/.test(d.texto);
    if (b.cocheras === 0 ? tiene : !tiene || ((d.cocheras ?? 0) > 0 && (d.cocheras ?? 0) < b.cocheras)) return false;
  }
  // Precio: una propiedad sin precio (consultar) no se descarta nunca por precio; una con precio
  // en otra moneda, sí (USD 150.000 y $150.000 no son lo mismo).
  if ((b.precioMin != null || b.precioMax != null) && d.precioBuscable != null) {
    if (b.moneda && d.monedaBuscable && d.monedaBuscable !== b.moneda) return false;
    if (b.precioMin != null && d.precioBuscable < b.precioMin) return false;
    if (b.precioMax != null && d.precioBuscable > b.precioMax) return false;
  }
  if (!cumpleMetros(b, d)) return false;
  for (const c of b.comodidades ?? []) if (!tieneComodidad(c, d, true)) return false;
  for (const c of b.sinComodidades ?? []) if (tieneComodidad(c, d, false)) return false;
  return true;
}

const palabrasLibres = (b: BusquedaInterpretada) => b.texto.split(" ").filter(Boolean);

/** Una palabra libre coincide con la propiedad (código exacto, o comienzo de palabra). */
function coincidePalabra(w: string, d: DatosBuscables, conDescripcion: boolean): boolean {
  if (d.codigo && (d.codigo === w || (w.length >= 6 && d.codigo.startsWith(w)))) return true;
  if (empiezaPalabra(w, d.texto)) return true;
  return conDescripcion && empiezaPalabra(w, d.extra);
}

/** ¿La propiedad cumple la búsqueda? Tiene que quedar en el lugar pedido y nombrar cada palabra libre. */
export function coincideBusqueda(b: BusquedaInterpretada, d: DatosBuscables, conDescripcion = false, cualquierLugar = false): boolean {
  if (!cumpleEstructura(b, d) || !cumpleLugares(b, d, cualquierLugar)) return false;
  if (b.calle && !contieneFrase(d.direccionBuscable, b.calle)) return false;
  return palabrasLibres(b).every((w) => coincidePalabra(w, d, conDescripcion));
}

/** Relevancia de una propiedad para la búsqueda: más alto, más arriba. */
export function puntaje(b: BusquedaInterpretada, d: DatosBuscables): number {
  let s = 0;
  for (const w of palabrasLibres(b)) {
    if (d.codigo === w) s += 50;
    if (palabraEntera(w, d.ubicacionBuscable)) s += 6;
    else if (empiezaPalabra(w, d.ubicacionBuscable)) s += 4;
    if (palabraEntera(w, d.tituloBuscable)) s += 4;
    else if (empiezaPalabra(w, d.tituloBuscable)) s += 3;
    if (empiezaPalabra(w, d.texto)) s += 1;
    else if (empiezaPalabra(w, d.extra)) s += 0.5;
  }
  // La localidad exacta primero: "lote en moreno" arrancaba por Paso del Rey.
  for (const l of b.lugares ?? []) s += [0, 6, 14, 20][enLugar(l, d)];
  if (b.superficie != null) {
    const medidas = [d.superficieBuscable, d.cubiertaBuscable].filter((x): x is number => x != null && x > 0);
    s += medidas.length ? 4 * (1 - Math.min(1, Math.min(...medidas.map((m) => Math.abs(m - b.superficie!))) / b.superficie)) : -2;
  }
  if (b.tipo && d.tipo === normalizar(b.tipo)) s += 1;
  // "2 ambientes" es un MÍNIMO (igual que los filtros), pero las que tienen exactamente eso van
  // primero: quien escribe "depto 2 ambientes" casi siempre quiere 2.
  if (b.ambientes && d.ambientes === b.ambientes) s += 3;
  if (b.dormitorios && d.dormitorios === b.dormitorios) s += 3;
  return s;
}

export type NivelBusqueda = "todo" | "exacto" | "descripcion" | "mencion" | "aproximado" | "nada";

export interface ResultadoBusqueda<T> {
  items: T[];
  interpretacion: BusquedaInterpretada;
  /**
   * exacto: todo coincide · descripcion: alguna palabra está solo en la descripción ·
   * mencion: no hay nada EN ese lugar, pero sí con ese nombre en la calle o el título ·
   * aproximado: ninguna cumple todo, son las que cumplen la mayoría (DECIRLO en pantalla) ·
   * nada: sin resultados · todo: búsqueda vacía.
   */
  nivel: NivelBusqueda;
}

/**
 * Busca en una lista y la devuelve ordenada por relevancia (a igual relevancia, en el orden en
 * que vino: el que llama decide si eso es "más nuevas primero").
 */
export function buscarEn<T>(
  items: T[],
  consulta: string | BusquedaInterpretada,
  aDatos: (item: T) => DatosBuscables,
  vocabulario?: Vocabulario,
): ResultadoBusqueda<T> {
  const b = typeof consulta === "string" ? interpretarBusqueda(consulta, vocabulario) : consulta;
  if (busquedaVacia(b)) return { items, interpretacion: b, nivel: "todo" };
  const filas = items.map((item, i) => ({ item, i, d: aDatos(item) }));
  const ordenar = (lista: typeof filas, extra?: (f: (typeof filas)[number]) => number) =>
    lista
      .map((f) => ({ ...f, s: puntaje(b, f.d) + (extra ? extra(f) * 100 : 0) }))
      .sort((x, y) => y.s - x.s || x.i - y.i)
      .map((f) => f.item);

  const palabras = palabrasLibres(b);
  const conLugar = !!b.lugares?.length;
  // Dos lugares: primero lo que está en los dos ("paso del rey, moreno"); si no hay, en cualquiera.
  for (const cualquiera of (b.lugares?.length ?? 0) > 1 ? [false, true] : [false]) {
    const exactos = filas.filter((f) => coincideBusqueda(b, f.d, false, cualquiera));
    if (exactos.length) return { items: ordenar(exactos), interpretacion: b, nivel: "exacto" };
    if (palabras.length) {
      const conDescripcion = filas.filter((f) => coincideBusqueda(b, f.d, true, cualquiera));
      if (conDescripcion.length) return { items: ordenar(conDescripcion), interpretacion: b, nivel: "descripcion" };
    }
  }
  // "belgrano": no hay nada en Belgrano, pero sí en la calle Belgrano.
  if (conLugar && b.lugares!.every((l) => !l.partidos)) {
    const nombradas = filas.filter((f) => cumpleEstructura(b, f.d)
      && b.lugares!.every((l) => l.claves.some((k) => contieneFrase(f.d.texto, k)))
      && palabras.every((w) => coincidePalabra(w, f.d, true)));
    if (nombradas.length) return { items: ordenar(nombradas), interpretacion: b, nivel: "mencion" };
  }
  // Las que cumplen la mayoría de las palabras. El lugar nunca se afloja acá: para eso está `sugerir`.
  if (palabras.length >= 2 || (conLugar && palabras.length)) {
    const minimo = conLugar ? 0 : Math.ceil(palabras.length / 2);
    const cuantas = (f: (typeof filas)[number]) => palabras.filter((w) => coincidePalabra(w, f.d, true)).length;
    const parecidas = filas.filter((f) => cumpleEstructura(b, f.d) && cumpleLugares(b, f.d, true) && cuantas(f) >= minimo);
    if (parecidas.length) return { items: ordenar(parecidas, cuantas), interpretacion: b, nivel: "aproximado" };
  }
  return { items: [], interpretacion: b, nivel: "nada" };
}

// ─── Cuando no hay: lo más parecido, dicho con todas las letras ────────────────────────────

/** Kilómetros entre dos puntos (esfera; de sobra para "a 4 km"). */
export function kilometros(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
}

export interface Sugerencias<T> {
  items: T[];
  /**
   * menos-detalles: mismo lugar y tipo, sin el resto de lo pedido · cerca: mismo tipo, a `km` como
   * mucho · mismo-lugar: otra cosa en ese lugar · otras-zonas: mismo tipo, lejos o sin saber dónde ·
   * ninguna: no hay nada parecido.
   */
  motivo: "menos-detalles" | "cerca" | "mismo-lugar" | "otras-zonas" | "ninguna";
  /** A cuántos km está la más cercana (solo en "cerca"). */
  km?: number;
}

const CERCA_KM = 15;
const LEJOS_KM = 40;
const TOPE_CERCA = 12;

/**
 * Qué mostrar cuando la búsqueda no dio nada. NUNCA "todo lo de ese tipo en el país": así "lote en
 * Morón" mostraba los 35 lotes y parecía que el buscador no filtraba (reclamo de Máximo, 01/2027).
 * Primero el mismo lugar con menos exigencias, después lo de ese tipo que esté cerca, después otra
 * cosa en el mismo lugar. Lo de otras zonas solo si no quedó otra, y se dice.
 */
export function sugerir<T>(items: T[], b: BusquedaInterpretada, aDatos: (item: T) => DatosBuscables): Sugerencias<T> {
  const filas = items.map((item) => ({ item, d: aDatos(item) }));
  const con = (x: Partial<BusquedaInterpretada>): BusquedaInterpretada => ({ texto: "", correcciones: [], ...x });
  const buscar = (x: BusquedaInterpretada) => filas.filter((f) => coincideBusqueda(x, f.d, true, true));
  const { operacion, tipo, lugares } = b;

  if (lugares?.length) {
    const igual = buscar(con({ operacion, tipo, lugares }));
    if (igual.length) return { items: igual.map((f) => f.item), motivo: "menos-detalles" };
    const puntos = lugares.filter((l): l is LugarPedido & { lat: number; lng: number } => l.lat != null && l.lng != null);
    const porDistancia = (max: number) => buscar(con({ operacion, tipo }))
      .map((f) => ({ ...f, km: f.d.lat == null || f.d.lng == null ? Infinity : Math.min(...puntos.map((p) => kilometros(p, { lat: f.d.lat!, lng: f.d.lng! }))) }))
      .filter((f) => f.km <= max)
      .sort((x, y) => x.km - y.km)
      .slice(0, TOPE_CERCA);
    for (const max of tipo && puntos.length ? [CERCA_KM] : []) {
      const cerca = porDistancia(max);
      if (cerca.length) return { items: cerca.map((f) => f.item), motivo: "cerca", km: cerca[0].km };
    }
    const ahi = buscar(con({ operacion, lugares }));
    if (ahi.length) return { items: ahi.map((f) => f.item), motivo: "mismo-lugar" };
    if (puntos.length) {
      const masLejos = porDistancia(LEJOS_KM);
      if (masLejos.length) return { items: masLejos.map((f) => f.item), motivo: "cerca", km: masLejos[0].km };
    }
  }
  if (operacion || tipo) {
    const otras = buscar(con({ operacion, tipo }));
    if (otras.length) return { items: otras.map((f) => f.item), motivo: "otras-zonas" };
    const sinOperacion = tipo ? buscar(con({ tipo })) : [];
    if (sinOperacion.length) return { items: sinOperacion.map((f) => f.item), motivo: "otras-zonas" };
  }
  return { items: [], motivo: "ninguna" };
}

export const NOMBRE_COMODIDAD: Record<string, string> = {
  credito: "apto crédito", estrenar: "a estrenar", aire: "con aire acondicionado", mascotas: "apto mascotas",
  financiado: "con financiación", escritura: "con escritura", permuta: "acepta permuta", gas: "con gas natural",
  country: "en country", esquina: "en esquina", jardin: "con jardín", balcon: "con balcón", galeria: "con galería",
  calefaccion: "con calefacción", amoblado: "amoblado", luminoso: "luminoso", sum: "con SUM",
};

/** "Buscando: departamento · alquiler · 3+ amb. · moreno" — para mostrar qué se entendió. */
export function describirBusqueda(b: BusquedaInterpretada): string[] {
  const fmt = (n: number) => n.toLocaleString("es-AR");
  const partes: string[] = [];
  if (b.tipo) partes.push(b.tipo);
  if (b.operacion) partes.push(b.operacion === "venta" ? "Venta" : "Alquiler");
  for (const l of b.lugares ?? []) partes.push(l.nombre);
  if (b.ambientes) partes.push(`${b.ambientes}+ amb.`);
  if (b.dormitorios) partes.push(`${b.dormitorios}+ dorm.`);
  if (b.banos) partes.push(`${b.banos}+ baños`);
  if (b.cocheras === 0) partes.push("sin cochera");
  else if (b.cocheras) partes.push(b.cocheras > 1 ? `${b.cocheras}+ cocheras` : "con cochera");
  const mon = b.moneda === "ars" ? "$" : "USD";
  if (b.precioMin != null && b.precioMax != null) partes.push(`${mon} ${fmt(b.precioMin)} a ${fmt(b.precioMax)}`);
  else if (b.precioMax != null) partes.push(`hasta ${mon} ${fmt(b.precioMax)}`);
  else if (b.precioMin != null) partes.push(`desde ${mon} ${fmt(b.precioMin)}`);
  if (b.superficie != null) partes.push(`cerca de ${fmt(b.superficie)} m²`);
  else if (b.superficieMin != null && b.superficieMax != null) partes.push(`${fmt(b.superficieMin)} a ${fmt(b.superficieMax)} m²`);
  else if (b.superficieMin != null) partes.push(`desde ${fmt(b.superficieMin)} m²`);
  else if (b.superficieMax != null) partes.push(`hasta ${fmt(b.superficieMax)} m²`);
  for (const c of b.comodidades ?? []) partes.push(NOMBRE_COMODIDAD[c] ?? `con ${c}`);
  for (const c of b.sinComodidades ?? []) partes.push(`sin ${c}`);
  if (b.calle) partes.push(`calle ${enTitulo(b.calle)}`);
  if (b.texto) partes.push(`"${b.texto}"`);
  return partes;
}

// ─── Opciones de filtros a partir del stock ────────────────────────────────────────────────

/**
 * Opciones de un filtro (tipo, barrio) a partir del stock, sin duplicados por mayúsculas o
 * tildes: "Departamento" y "departamento" son UNA opción. Se muestra la variante más usada
 * que no esté toda en mayúsculas.
 */
export function opcionesUnicas(valores: (string | null | undefined)[]): string[] {
  const grupos = new Map<string, Map<string, number>>();
  for (const v of valores) {
    const limpio = (v ?? "").replace(/\s+/g, " ").trim();
    if (!limpio) continue;
    const k = normalizar(limpio);
    const variantes = grupos.get(k) ?? new Map<string, number>();
    variantes.set(limpio, (variantes.get(limpio) ?? 0) + 1);
    grupos.set(k, variantes);
  }
  const elegir = (variantes: Map<string, number>) =>
    Array.from(variantes.entries()).sort(
      ([a, na], [b, nb]) =>
        Number(a === a.toUpperCase() && a !== a.toLowerCase()) -
          Number(b === b.toUpperCase() && b !== b.toLowerCase()) ||
        nb - na ||
        Number(a[0] !== a[0].toUpperCase()) - Number(b[0] !== b[0].toUpperCase()),
    )[0][0];
  return Array.from(grupos.values()).map(elegir).sort((a, b) => a.localeCompare(b, "es"));
}

/**
 * Tipos para los filtros: los del stock (sin duplicados) más los que se reconocen por
 * título (Dúplex, Chalet…) si hay alguno así, aunque esté cargado con otro tipo.
 */
export function tiposDelStock(props: { titulo?: string | null; tipo_propiedad?: string | null }[]): string[] {
  const tipos = opcionesUnicas(props.map((p) => p.tipo_propiedad));
  for (const t of TIPOS) {
    if (!t.enTitulo || tipos.some((x) => normalizar(x) === normalizar(t.valor))) continue;
    const re = t.enTitulo;
    if (props.some((p) => re.test(textoBuscable(p.titulo)))) tipos.push(t.valor);
  }
  return tipos.sort((a, b) => a.localeCompare(b, "es"));
}
