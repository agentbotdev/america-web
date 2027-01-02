// ═══════════════════════════════════════════════════════════════════════════════════════════
// SUGERENCIAS MIENTRAS SE ESCRIBE — EL MISMO EN EL CRM Y EN LA WEB (02/01/2027)
//
// ⚠️ ESPEJO EXACTO: CRM `utils/completar.ts` ⇄ web `src/lib/completar.ts` (como buscador.ts).
//
// Nacho: "si el buscador te puede ir sugiriendo cosas mientras escribís, joya, es esto mucho mejor…
// de la web, del CRM, de todo". Termina la palabra a medio escribir ("casa en cas" → "casa en
// Castelar") y, con la frase ya clara, ofrece el paso que sigue ("… con pileta", "… en venta").
//
// DOS REGLAS:
//   1. Nunca sugiere algo que dé cero, y el número que muestra es el de la lista: cada sugerencia se
//      cuenta con `buscarEn`, el mismo motor que después muestra los resultados.
//   2. Todo corre acá, sobre el catálogo que ya está en memoria: sin servidor ni IA, a la primera tecla.
// ═══════════════════════════════════════════════════════════════════════════════════════════

import {
  buscarEn, busquedaVacia, canonico, COMODIDADES, enTitulo, esDelTipo, fonetica, interpretarBusqueda,
  NO_ES_LUGAR, NOMBRE_COMODIDAD, normalizar, OPERACIONES, opcionesUnicas, textoBuscable, TIPOS,
  type BusquedaInterpretada, type DatosBuscables, type Vocabulario,
} from "./buscador";
import { LUGARES_CONOCIDOS } from "./lugares";

export type ClaseSugerencia = "lugar" | "tipo" | "operacion" | "comodidad" | "ambientes" | "precio" | "correccion";

export interface Completado {
  /** La frase entera, lista para quedar en el campo. */
  frase: string;
  /** Lo que se suma a lo escrito ("telar"), para mostrarlo distinto. Vacío si la frase cambia de orden. */
  agrega: string;
  clase: ClaseSugerencia;
  /** Cuántas propiedades da esa frase. */
  cantidad: number;
}

interface LugarConStock { clave: string; nombre: string; n: number; palabras: string[]; suena: string }

/** El catálogo preparado para sugerir. Se arma una vez por catálogo. */
export interface IndiceSugerencias {
  datos: DatosBuscables[];
  vocabulario: Vocabulario;
  lugares: LugarConStock[];
  filas: number[];
  memoria: Map<string, number>;
}

/**
 * `nombres`: barrios y ciudades tal como están cargados, para mostrar "Costa Atlántica" y no "Costa
 * Atlantica" (lo buscable no lleva tildes).
 */
export function crearIndice(datos: DatosBuscables[], vocabulario: Vocabulario, nombres: (string | null | undefined)[] = []): IndiceSugerencias {
  const lindos = new Map(opcionesUnicas(nombres).filter((x) => x !== x.toUpperCase()).map((x) => [canonico(x), x]));
  const cuenta = new Map<string, number>();
  for (const d of datos) {
    const propios = new Set([d.barrioBuscable, d.zonaBuscable, d.ciudadBuscable].filter((x): x is string => !!x && x.length > 2 && !NO_ES_LUGAR.test(x)));
    propios.forEach((k) => cuenta.set(k, (cuenta.get(k) ?? 0) + 1));
  }
  const conocidos = new Map(LUGARES_CONOCIDOS.map(([nombre]) => [canonico(nombre), nombre]));
  const lugares = Array.from(cuenta.entries())
    .map(([clave, n]) => ({
      clave, n, nombre: conocidos.get(clave) ?? lindos.get(clave) ?? enTitulo(clave),
      palabras: clave.split(" ").filter((w) => w.length > 2), suena: fonetica(clave),
    }))
    .sort((a, b) => b.n - a.n);
  return { datos, vocabulario, lugares, filas: datos.map((_, i) => i), memoria: new Map() };
}

const resultados = (ind: IndiceSugerencias, frase: string | BusquedaInterpretada): number[] => {
  const r = buscarEn(ind.filas, frase, (i) => ind.datos[i], ind.vocabulario);
  // "parecidas" o "se llama así la calle" no es lo que la frase promete.
  return r.nivel === "exacto" || r.nivel === "descripcion" ? r.items : [];
};

function contar(ind: IndiceSugerencias, frase: string): number {
  const k = normalizar(frase);
  const ya = ind.memoria.get(k);
  if (ya != null) return ya;
  const n = resultados(ind, frase).length;
  if (ind.memoria.size > 3000) ind.memoria.clear();
  ind.memoria.set(k, n);
  return n;
}

const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const UNION_LUGAR = /(^|\s)(en|por|cerca de|zona|barrio|y)$/i;
/** Lo que queda colgando al final y no dice nada todavía: "casa en", "casa con", "casa hasta". */
const COLGADAS = /(\s+(en|con|y|de|del|la|el|para|hasta|desde|un|una|que|apto|por|sin))+$/i;

/** Las comodidades que más se piden, en el orden en que conviene ofrecerlas. */
const PARA_SUMAR = ["pileta", "credito", "financiado", "quincho", "parrilla", "patio", "jardin", "permuta", "estrenar", "balcon", "terraza", "esquina", "country", "escritura"];

const nombreTipo = (valor: string) => (valor === "PH" ? "PH" : minuscula(valor));
/** "Casa" → "casas", "Local" → "locales", "PH" → "PH". */
const enPlural = (valor: string) => {
  const s = nombreTipo(valor);
  if (s === "PH") return s;
  if (/[aeiouáéíóú]$/.test(s)) return s + "s";
  return s.endsWith("x") ? s : s.replace(/ón$/, "on") + "es";
};

const redondo = (n: number) => {
  const paso = n < 20_000 ? 1_000 : n < 100_000 ? 10_000 : n < 1_000_000 ? 50_000 : 500_000;
  return Math.ceil(n / paso) * paso;
};

const MEDIO = "\u0000";

/**
 * Las sugerencias para lo que se lleva escrito, de la más probable a la menos. Con menos de dos
 * letras no hay nada que adivinar: para eso están `populares` y lo que la persona buscó antes.
 */
export function completar(ind: IndiceSugerencias, consulta: string, tope = 6): Completado[] {
  const escrito = consulta.replace(/\s+/g, " ").replace(/^ /, "");
  if (textoBuscable(escrito).length < 2) return [];
  const termina = escrito.endsWith(" ");
  const base = escrito.trim();
  const llano = normalizar(escrito);
  const vistas = new Set<string>([normalizar(base)]);

  const armar = (fraseLibre: string, clase: ClaseSugerencia): Completado | null => {
    let frase = fraseLibre.replace(/\s+/g, " ").trim();
    const k = normalizar(frase);
    if (vistas.has(k)) return null;
    const cantidad = contar(ind, frase);
    if (!cantidad) return null;
    vistas.add(k);
    // Lo ya escrito queda como lo escribió la persona; solo se suma lo que falta.
    const sigue = k.startsWith(llano) && k.length > llano.length;
    if (sigue) frase = escrito + frase.slice(escrito.length);
    return { frase, agrega: sigue ? frase.slice(escrito.length) : "", clase, cantidad };
  };

  // ── 1. Terminar la palabra que se está escribiendo ──────────────────────────────────────
  const terminadas: (Completado & { orden: number })[] = [];
  const sumar = (frase: string, clase: ClaseSugerencia, orden: number) => {
    const c = armar(frase, clase);
    if (c) terminadas.push({ ...c, orden });
  };
  const palabras = base.split(" ");
  if (!termina) {
    for (let largo = Math.min(4, palabras.length); largo >= 1; largo--) {
      const pedazo = canonico(palabras.slice(-largo).join(" "));
      const antes = palabras.slice(0, -largo).join(" ");
      if (pedazo.length < (largo > 1 || !antes ? 2 : 1)) continue;
      const previa = interpretarBusqueda(antes, ind.vocabulario);
      // "casa con p" pide una comodidad y "hasta 1" un precio: ahí no va un lugar ni un tipo.
      const pideCosa = /(^|\s)(con|sin|apto|acepta)$/i.test(antes);
      const pideMonto = /(^|\s)(hasta|desde|menos de|mas de|más de|entre|usd|\$)$/i.test(antes);
      const habia = terminadas.length;
      const union = (con: RegExp, palabra: string) => (!antes || con.test(antes) ? " " : ` ${palabra} `);

      // Lugares: por el comienzo del nombre, por el comienzo de una de sus palabras ("rey" → Paso del
      // Rey) y por cómo suena ("kastel" → Castelar). Con un lugar ya dicho, otro no suma.
      if (!previa.lugares?.length && !pideCosa && !pideMonto) {
        const exacto = ind.vocabulario.lugares.has(pedazo);
        const suena = pedazo.length >= 4 ? fonetica(pedazo) : MEDIO;
        let puestos = 0;
        for (const l of ind.lugares) {
          if (puestos >= 5) break;
          if (l.clave === pedazo) continue;
          const orden = l.clave.startsWith(pedazo) ? 0 : pedazo.length >= 3 && l.palabras.some((w) => w.startsWith(pedazo)) ? 1 : l.suena.startsWith(suena) ? 2 : -1;
          // "moreno" ya es un lugar: "Centro Moreno" no es lo que está escribiendo.
          if (orden < 0 || (exacto && orden > 0)) continue;
          sumar(`${antes}${union(UNION_LUGAR, "en")}${l.nombre}`, "lugar", orden);
          puestos++;
        }
      }
      if (largo > 1) {
        // "paso d" ya es Paso del Rey: no seguir con la "d" suelta (departamento).
        if (terminadas.length > habia) break;
        continue;
      }

      if (!previa.tipo && !pideCosa && !pideMonto) {
        for (const t of TIPOS) {
          const alias = t.alias.find((a) => a.startsWith(pedazo));
          // "casa" ya está completo: "casas" no suma nada.
          if (!alias || t.alias.includes(pedazo)) continue;
          sumar(`${antes} ${alias === normalizar(t.valor) ? nombreTipo(t.valor) : alias}`, "tipo", 0);
        }
      }
      if (!previa.operacion && !pideCosa && !pideMonto) {
        for (const o of OPERACIONES) {
          if (o.valor.startsWith(pedazo) && o.valor !== pedazo) sumar(`${antes}${union(/(^|\s)en$/i, "en")}${o.valor}`, "operacion", 0);
        }
      }
      if (pedazo.length >= (pideCosa ? 1 : 3) && !pideMonto) {
        for (const c of COMODIDADES) {
          const alias = c.alias.find((a) => a.startsWith(pedazo));
          if (!alias || c.alias.includes(pedazo)) continue;
          const sin = /(^|\s)sin$/i.test(antes);
          const nombre = sin ? c.alias[0] : NOMBRE_COMODIDAD[c.clave] ?? `con ${c.alias[0]}`;
          sumar(`${antes.replace(/(^|\s)(con|apto|a|en|acepta)$/i, sin ? "$&" : "")} ${nombre}`, "comodidad", (pideCosa ? 0 : 1) + (PARA_SUMAR.includes(c.clave) ? 0 : 0.5));
        }
      }
      if (/^[1-6]$/.test(pedazo) && antes && !pideMonto) {
        if (!previa.dormitorios) sumar(`${antes} ${pedazo} dormitorio${pedazo === "1" ? "" : "s"}`, "ambientes", 0);
        if (!previa.ambientes) sumar(`${antes} ${pedazo} ambiente${pedazo === "1" ? "" : "s"}`, "ambientes", 0);
      } else if (/^\d{2,3}$/.test(pedazo) && /(hasta|menos de)$/i.test(antes)) {
        sumar(`${antes} ${pedazo} mil dólares`, "precio", 0);
      }
      // La palabra está mal escrita: la frase como se entendió.
      const entendida = interpretarBusqueda(base, ind.vocabulario);
      if (entendida.correcciones.length && !terminadas.length) {
        const arreglos = new Map(entendida.correcciones.map((c) => [c.de, c.a]));
        const lugar = (w: string) => ind.vocabulario.lugares.get(w)?.nombre ?? w;
        sumar(palabras.map((w) => { const a = arreglos.get(textoBuscable(w)); return a ? lugar(a) : w; }).join(" "), "correccion", -1);
      }
    }
  }
  // A igual cantidad, la más corta: "Castelar" antes que "Castelar Sur".
  terminadas.sort((a, b) => a.orden - b.orden || b.cantidad - a.cantidad || a.frase.length - b.frase.length);

  // ── 2. Lo que sigue: cómo achicar lo que ya se entendió ─────────────────────────────────
  // Con la última palabra a medio escribir, lo que sigue se ofrece sobre la frase ya terminada.
  const ultima = textoBuscable(palabras[palabras.length - 1]);
  const aMedias = !termina && interpretarBusqueda(base, ind.vocabulario).texto.split(" ").includes(ultima);
  const pie = terminadas.length && (aMedias || terminadas[0].clase === "correccion") ? terminadas[0].frase : base;
  const limpio = pie.replace(COLGADAS, "").trim();
  const entendido = interpretarBusqueda(limpio, ind.vocabulario);
  const siguen: Completado[] = [];
  const colgada = (pie.slice(limpio.length).trim().split(" ").pop() ?? "").toLowerCase();
  if (limpio && !busquedaVacia(entendido) && terminadas.length < tope) {
    const filas = resultados(ind, entendido);
    const total = filas.length;
    if (total > 1) {
      const grupos: Partial<Record<ClaseSugerencia, Completado[]>> = {};
      const poner = (frase: string, clase: ClaseSugerencia, max: number) => {
        const g = (grupos[clase] ??= []);
        if (g.length >= max) return;
        const c = armar(frase, clase);
        // Si no achica nada, no ayuda a elegir.
        const achica = clase === "comodidad" || clase === "ambientes" ? c && c.cantidad <= total * 0.9 : c && c.cantidad < total;
        if (c && (achica || clase === "tipo")) g.push(c);
      };
      const muestra = filas.map((i) => ind.datos[i]);
      const unico = entendido.lugares?.length === 1 ? entendido.lugares[0] : null;
      // "moreno" solo → "Casas en Moreno", con el nombre bien escrito.
      const conNombre = unico?.claves.includes(canonico(limpio)) ? unico.nombre : limpio;
      const masVeces = (cuales: Map<string, number>) => Array.from(cuales.entries()).sort((a, b) => b[1] - a[1]).map(([k]) => k);

      if (!entendido.lugares?.length && !entendido.calle && !entendido.texto) {
        const aca = new Map<string, number>();
        for (const l of ind.lugares) {
          const n = muestra.filter((d) => d.barrioBuscable === l.clave || d.zonaBuscable === l.clave || d.ciudadBuscable === l.clave).length;
          if (n) aca.set(l.nombre, n);
        }
        for (const nombre of masVeces(aca).slice(0, 6)) poner(`${limpio} en ${nombre}`, "lugar", 4);
      }
      if (!entendido.tipo && !entendido.texto) {
        const aca = new Map<string, number>();
        for (const t of TIPOS) {
          const n = muestra.filter((d) => esDelTipo(t.valor, d)).length;
          if (n) aca.set(t.valor, n);
        }
        const suelta = /^(en|con|hasta|desde|\d)/i.test(limpio) || !entendido.lugares?.length ? "" : "en ";
        const empieza = entendido.operacion && !/^en /i.test(limpio) && OPERACIONES.some((o) => o.alias.includes(textoBuscable(limpio.split(" ")[0]))) ? "en " : suelta;
        for (const t of masVeces(aca).slice(0, 5)) {
          const plural = enPlural(t);
          poner(`${plural.charAt(0).toUpperCase()}${plural.slice(1)} ${empieza}${conNombre}`, "tipo", 3);
        }
      }
      if (!entendido.operacion) {
        for (const o of OPERACIONES) {
          const n = muestra.filter((d) => d.operacion === o.valor).length;
          if (n && n < total) poner(`${limpio} en ${o.valor}`, "operacion", 2);
        }
      }
      for (const c of PARA_SUMAR) {
        if (entendido.comodidades?.includes(c) || entendido.sinComodidades?.includes(c)) continue;
        const def = COMODIDADES.find((x) => x.clave === c);
        if (def) poner(`${limpio} ${NOMBRE_COMODIDAD[c] ?? `con ${def.alias[0]}`}`, "comodidad", 4);
      }
      if (!entendido.dormitorios && !entendido.ambientes && entendido.tipo && !["Terreno", "Campo", "Cochera", "Monoambiente", "Galpón", "Local", "Oficina"].includes(entendido.tipo)) {
        const aca = new Map<string, number>();
        for (const d of muestra) if (d.dormitorios >= 2) aca.set(String(d.dormitorios), (aca.get(String(d.dormitorios)) ?? 0) + 1);
        for (const n of masVeces(aca)) poner(`${limpio} ${n} dormitorios`, "ambientes", 2);
      }
      if (entendido.precioMax == null && entendido.precioMin == null) {
        const dolares = muestra.filter((d) => d.precioBuscable && d.monedaBuscable === "usd").map((d) => d.precioBuscable!).sort((a, b) => a - b);
        const pesos = muestra.filter((d) => d.precioBuscable && d.monedaBuscable === "ars").map((d) => d.precioBuscable!).sort((a, b) => a - b);
        const enUsd = dolares.length >= pesos.length;
        const lista = enUsd ? dolares : pesos;
        if (lista.length >= 4) {
          for (const q of [0.35, 0.65]) {
            const monto = redondo(lista[Math.floor(q * (lista.length - 1))]).toLocaleString("es-AR");
            poner(`${limpio} hasta ${enUsd ? `USD ${monto}` : `${monto} pesos`}`, "precio", 2);
          }
        }
      }
      // Lo que dejó colgado manda ("casa con" → comodidades; "casa hasta" → precio).
      const orden: ClaseSugerencia[] = /^(con|sin|apto)$/.test(colgada) ? ["comodidad"]
        : /^(hasta|desde)$/.test(colgada) ? ["precio"]
          : colgada === "en" ? ["lugar", "operacion"]
            : ["tipo", "lugar", "operacion", "comodidad", "ambientes", "precio"];
      // Uno de cada clase por vuelta: seis lugares seguidos no dejan ver que también se puede pedir pileta.
      const primero = orden[0] === "tipo" && !grupos.tipo?.length ? grupos.lugar?.splice(0, 1) ?? [] : [];
      siguen.push(...primero);
      for (let vuelta = 0; vuelta < 4; vuelta++) for (const c of orden) { const x = grupos[c]?.[vuelta]; if (x) siguen.push(x); }
    }
  }
  return [...terminadas.map(({ orden: _orden, ...c }) => c), ...siguen].slice(0, tope);
}

/** Con el campo vacío: lo que más hay, para arrancar con un toque. */
export function populares(ind: IndiceSugerencias, tope = 6): Completado[] {
  const combos = new Map<string, number>();
  for (const d of ind.datos) {
    const t = TIPOS.find((x) => normalizar(x.valor) === d.tipo);
    const clave = d.ciudadBuscable && !NO_ES_LUGAR.test(d.ciudadBuscable) ? d.ciudadBuscable : d.barrioBuscable;
    if (!t || !clave || NO_ES_LUGAR.test(clave) || (d.operacion !== "venta" && d.operacion !== "alquiler")) continue;
    const nombre = ind.vocabulario.lugares.get(clave)?.nombre ?? enTitulo(clave);
    const plural = enPlural(t.valor);
    const k = `${plural.charAt(0).toUpperCase()}${plural.slice(1)} en ${d.operacion} en ${nombre}`;
    combos.set(k, (combos.get(k) ?? 0) + 1);
  }
  const salida: Completado[] = [];
  const porTipo = new Map<string, number>();
  for (const [frase] of Array.from(combos.entries()).sort((a, b) => b[1] - a[1])) {
    if (salida.length >= tope) break;
    const tipo = frase.split(" en ").slice(0, 2).join(" en ");
    if ((porTipo.get(tipo) ?? 0) >= 2) continue;
    const cantidad = contar(ind, frase);
    if (cantidad < 2) continue;
    porTipo.set(tipo, (porTipo.get(tipo) ?? 0) + 1);
    salida.push({ frase, agrega: "", clase: "tipo", cantidad });
  }
  return salida;
}
