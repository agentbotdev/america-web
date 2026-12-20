"use client";

import { useState } from "react";
import { BellRing, CheckCircle2, Info } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { AGENCIA } from "@/data/agencia";
import { cn } from "@/lib/utils";
import { mensajeAviso, waLink } from "@/lib/whatsapp";

// I25 v1 — "AVISAME CUANDO ENTRE ALGO ASÍ" (rediseño 2.6).
// Banda del listado cuando hay pocos o ningún resultado. v2 (loop 2.7): guarda la búsqueda con la
// RPC pública `crear_busqueda_web` (consentimiento obligatorio, honeypot, límite en la base) y, de
// yapa, deja el botón de WhatsApp con la búsqueda armada.

const AMBIENTES = ["Indistinto", "1", "2", "3", "4 o más"] as const;

/** "hasta USD 120.000" / "$ 85000000" -> { max, moneda }. Sin número legible, max = null. */
function leerPresupuesto(texto: string): { max: number | null; moneda: "USD" | "ARS" } {
  const t = texto.toLowerCase();
  const moneda = /\$|peso|ars/.test(t) && !/usd|u\$s|d[oó]lar/.test(t) ? "ARS" : "USD";
  // "1,5 millones" / "2 palos": el separador es decimal y se multiplica por un millón.
  const mill = t.match(/(\d+(?:[.,]\d{1,3})?)\s*(?:mill[oó]n(?:es)?|palos?)\b/);
  if (mill) {
    const n = Number(mill[1].replace(",", ".")) * 1e6;
    return { max: n > 0 && n <= 1e9 ? Math.round(n) : null, moneda };
  }
  const m = t.replace(/\./g, "").replace(/,/g, ".").match(/\d+(\.\d+)?/);
  if (!m) return { max: null, moneda };
  let n = Number(m[0]);
  const conMil = /\bmil\b|\d\s*k\b/.test(t);
  if (conMil && n < 10000) n *= 1000;
  // "120" a secas no es un precio de propiedad: mejor buscar sin tope que filtrar mal.
  if (!conMil && n < 1000) return { max: null, moneda };
  return { max: n > 0 && n <= 1e9 ? Math.round(n) : null, moneda };
}

const ERRORES: Record<string, string> = {
  consentimiento: "Marcá la casilla para que podamos escribirte.",
  nombre: "Dejanos tu nombre.",
  whatsapp: "Revisá el WhatsApp: tiene que tener entre 8 y 15 números.",
  operacion: "Elegí si buscás para comprar o para alquilar.",
  presupuesto: "Revisá el presupuesto.",
  limite: "Hay muchas solicitudes en este momento. Probá de nuevo en un rato.",
};

const campo =
  "h-11 w-full rounded-[13px] bg-white/85 px-3.5 text-base text-foreground shadow-[inset_0_0_0_1px_rgba(40,20,16,0.12)] outline-none transition placeholder:text-muted-foreground/80 focus:shadow-[inset_0_0_0_2px_var(--brand)] md:text-sm";
const etiqueta = "mb-2 block text-[11px] font-black uppercase tracking-widest text-muted-foreground";

export function AvisameBanda({
  zonaInicial = "",
  presupuestoInicial = "",
  ambientesInicial = "",
  contexto,
  sinResultados,
  className,
  operacionInicial = "",
  tipoInicial = "",
}: {
  /** "venta" | "alquiler" si el visitante ya lo eligió en el catálogo. */
  operacionInicial?: string;
  /** Tipo de propiedad elegido en el catálogo ("Casa", "Departamento"...). */
  tipoInicial?: string;
  /** Lo que el visitante ya filtró, para no hacerle escribir dos veces. */
  zonaInicial?: string;
  presupuestoInicial?: string;
  ambientesInicial?: string;
  /** Ej. "Casa en venta": va en el mensaje, no en el formulario. */
  contexto?: string;
  /** `true` = cero resultados (cambia el título). */
  sinResultados?: boolean;
  className?: string;
}) {
  const [zona, setZona] = useState(zonaInicial);
  const [presupuesto, setPresupuesto] = useState(presupuestoInicial);
  const [ambientes, setAmbientes] = useState<string>(
    AMBIENTES.find((a) => a.startsWith(ambientesInicial) && ambientesInicial) ?? AMBIENTES[0],
  );
  const [nombre, setNombre] = useState("");
  const [intento, setIntento] = useState(false);
  const [operacion, setOperacion] = useState(operacionInicial === "alquiler" ? "alquiler" : "venta");
  const [whatsapp, setWhatsapp] = useState("");
  const [consiente, setConsiente] = useState(false);
  const [trampa, setTrampa] = useState(""); // honeypot: un humano no lo ve ni lo completa
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState("");
  const [guardado, setGuardado] = useState(false);

  const waDigitos = whatsapp.replace(/\D/g, "");
  const waOk = waDigitos.length >= 8 && waDigitos.length <= 15;
  const zonaOk = zona.trim().length >= 2;
  const nombreOk = nombre.trim().length >= 2;

  const mensajeWa = () =>
    mensajeAviso(AGENCIA, {
      zona: zona.trim(),
      presupuesto: presupuesto.trim(),
      ambientes: ambientes === "Indistinto" ? "" : ambientes,
      nombre: nombre.trim(),
      contexto,
    });

  const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIntento(true);
    setErrorEnvio("");
    if (!zonaOk || !nombreOk || !waOk || !consiente) return;
    // Honeypot lleno = bot: no se manda nada y se muestra éxito igual.
    if (trampa.trim()) {
      setGuardado(true);
      return;
    }
    const { max, moneda } = leerPresupuesto(presupuesto);
    const q = new URLSearchParams(window.location.search);
    setEnviando(true);
    try {
      const { data, error } = await createClient().rpc("crear_busqueda_web", {
        p_nombre: nombre.trim(),
        p_whatsapp: whatsapp.trim(),
        p_operacion: operacion,
        p_tipos: tipoInicial ? [tipoInicial] : [],
        p_zonas: [zona.trim()],
        p_presupuesto_max: max,
        p_moneda: max != null ? moneda : null,
        p_ambientes_min: ambientes === "Indistinto" ? null : Number.parseInt(ambientes, 10),
        p_consentimiento: consiente,
        p_web: "", // el campo trampa de la función va vacío; el honeypot real es el de arriba
        p_utm_source: q.get("utm_source"),
        p_utm_campaign: q.get("utm_campaign"),
      });
      const r = data as { ok?: boolean; error?: string } | null;
      if (error || !r) {
        setErrorEnvio("No pudimos guardar tu búsqueda. Probá de nuevo o escribinos por WhatsApp.");
      } else if (r.ok) {
        setGuardado(true);
      } else {
        setErrorEnvio(ERRORES[r.error ?? ""] ?? "No pudimos guardar tu búsqueda. Probá de nuevo.");
      }
    } catch {
      setErrorEnvio("No pudimos guardar tu búsqueda. Probá de nuevo o escribinos por WhatsApp.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section
      aria-labelledby="avisame-titulo"
      className={cn(
        "relative overflow-hidden rounded-[28px] bg-white/72 p-5 shadow-[inset_0_0_0_1px_rgba(40,20,16,0.07),0_14px_30px_-18px_rgba(80,20,10,0.12)] sm:p-7",
        className,
      )}
    >
      <div className="flex items-start gap-3.5">
        <span className="liquido flex size-11 shrink-0 items-center justify-center rounded-[13px] bg-brand text-white">
          <BellRing className="size-5" aria-hidden />
        </span>
        <div>
          <h2 id="avisame-titulo" className="text-[22px] font-semibold leading-tight sm:text-2xl">
            Avisame cuando entre algo así
          </h2>
          <p className="mt-1 text-[15px] text-muted-foreground">
            {sinResultados
              ? "Hoy no tenemos lo que buscás. Contanos qué necesitás y un asesor te escribe apenas entre algo parecido."
              : "Hay pocas opciones con tu búsqueda. Contanos qué necesitás y te escribimos si entra algo parecido."}
          </p>
        </div>
      </div>

      {guardado ? (
        <div role="status" className="mt-5 flex flex-col gap-4 rounded-[20px] bg-brand/[0.06] p-5">
          <p className="flex items-start gap-2.5 text-base font-semibold">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
            Listo, te avisamos por WhatsApp cuando entre algo así.
          </p>
          <a
            href={waLink(AGENCIA.whatsapp, mensajeWa())}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center justify-center rounded-[13px] bg-white px-5 text-sm font-semibold shadow-[inset_0_0_0_1px_rgba(40,20,16,0.12)]"
          >
            Prefiero hablar ya con un asesor
          </a>
        </div>
      ) : (
      <form onSubmit={enviar} noValidate className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_0.8fr_1fr_auto] lg:items-start">
        {/* Campo trampa (honeypot): invisible para personas, los bots lo completan. */}
        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Web
            <input type="text" tabIndex={-1} autoComplete="off" value={trampa} onChange={(e) => setTrampa(e.target.value)} />
          </label>
        </div>
        <label className="block">
          <span className={etiqueta}>Operación</span>
          <select value={operacion} onChange={(e) => setOperacion(e.target.value)} className={cn(campo, "appearance-none")}>
            <option value="venta">Comprar</option>
            <option value="alquiler">Alquilar</option>
          </select>
        </label>

        <label className="block">
          <span className={etiqueta}>Zona</span>
          <input
            type="text"
            value={zona}
            onChange={(e) => setZona(e.target.value)}
            placeholder="Barrio o ciudad"
            aria-invalid={intento && !zonaOk}
            className={cn(campo, intento && !zonaOk && "shadow-[inset_0_0_0_2px_var(--destructive)]")}
          />
          {intento && !zonaOk && (
            <span role="alert" className="mt-1.5 block text-xs font-medium text-destructive">
              Decinos en qué zona.
            </span>
          )}
        </label>

        <label className="block">
          <span className={etiqueta}>Presupuesto</span>
          <input
            type="text"
            value={presupuesto}
            onChange={(e) => setPresupuesto(e.target.value)}
            placeholder="Ej: hasta USD 120.000"
            className={campo}
          />
        </label>

        <label className="block">
          <span className={etiqueta}>Ambientes</span>
          <select value={ambientes} onChange={(e) => setAmbientes(e.target.value)} className={cn(campo, "appearance-none")}>
            {AMBIENTES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className={etiqueta}>Tu nombre</span>
          <input
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Cómo te llamás"
            autoComplete="given-name"
            aria-invalid={intento && !nombreOk}
            className={cn(campo, intento && !nombreOk && "shadow-[inset_0_0_0_2px_var(--destructive)]")}
          />
          {intento && !nombreOk && (
            <span role="alert" className="mt-1.5 block text-xs font-medium text-destructive">
              Dejanos tu nombre.
            </span>
          )}
        </label>

        <label className="block">
          <span className={etiqueta}>Tu WhatsApp</span>
          <input
            type="tel"
            inputMode="tel"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="Ej: 351 555 1234"
            autoComplete="tel"
            aria-invalid={intento && !waOk}
            className={cn(campo, intento && !waOk && "shadow-[inset_0_0_0_2px_var(--destructive)]")}
          />
          {intento && !waOk && (
            <span role="alert" className="mt-1.5 block text-xs font-medium text-destructive">
              Dejanos un WhatsApp válido.
            </span>
          )}
        </label>

        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-snug sm:col-span-2 lg:col-span-5">
          <input
            type="checkbox"
            checked={consiente}
            onChange={(e) => setConsiente(e.target.checked)}
            aria-invalid={intento && !consiente}
            className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]"
          />
          <span>
            Acepto que me escriban por WhatsApp cuando entre algo así.
            {intento && !consiente && (
              <span role="alert" className="mt-1 block text-xs font-medium text-destructive">
                Necesitamos tu OK para escribirte.
              </span>
            )}
          </span>
        </label>

        {errorEnvio && (
          <p role="alert" className="text-sm font-medium text-destructive sm:col-span-2 lg:col-span-5">
            {errorEnvio}
          </p>
        )}

        <button
          type="submit"
          disabled={enviando}
          className="liquido inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[13px] bg-brand px-6 text-sm font-semibold text-brand-foreground transition active:scale-[0.98] disabled:opacity-60 sm:col-span-2 lg:col-span-5"
        >
          {enviando ? "Guardando..." : "Avisame"}
        </button>
      </form>
      )}

      <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Guardamos tu búsqueda y tu WhatsApp solo para avisarte cuando entre algo parecido. Si ya no querés avisos, escribinos por WhatsApp y la damos de baja.
      </p>
    </section>
  );
}
