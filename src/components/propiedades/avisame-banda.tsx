"use client";

import { useState } from "react";
import { BellRing, Info } from "lucide-react";
import { AGENCIA } from "@/data/agencia";
import { cn } from "@/lib/utils";
import { mensajeAviso, waLink } from "@/lib/whatsapp";

// I25 v1 — "AVISAME CUANDO ENTRE ALGO ASÍ" (rediseño 2.6).
// Banda del listado cuando hay pocos o ningún resultado: pide zona, presupuesto,
// ambientes y nombre, y abre WhatsApp con la búsqueda armada. NO escribe en la base:
// la versión que guarda la búsqueda y avisa sola es una migración propuesta, aparte.

const AMBIENTES = ["Indistinto", "1", "2", "3", "4 o más"] as const;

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
}: {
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

  const zonaOk = zona.trim().length >= 2;
  const nombreOk = nombre.trim().length >= 2;

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIntento(true);
    if (!zonaOk || !nombreOk) return;
    const mensaje = mensajeAviso(AGENCIA, {
      zona: zona.trim(),
      presupuesto: presupuesto.trim(),
      ambientes: ambientes === "Indistinto" ? "" : ambientes,
      nombre: nombre.trim(),
      contexto,
    });
    window.open(waLink(AGENCIA.whatsapp, mensaje), "_blank", "noopener,noreferrer");
  };

  return (
    <section
      aria-labelledby="avisame-titulo"
      className={cn(
        "rounded-[28px] bg-white/72 p-5 shadow-[inset_0_0_0_1px_rgba(40,20,16,0.07),0_14px_30px_-18px_rgba(80,20,10,0.12)] sm:p-7",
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

      <form onSubmit={enviar} noValidate className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_0.8fr_1fr_auto] lg:items-start">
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

        <button
          type="submit"
          className="liquido inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[13px] bg-brand px-6 text-sm font-semibold text-brand-foreground transition active:scale-[0.98] sm:col-span-2 lg:col-span-1 lg:mt-[1.625rem]"
        >
          Avisame
        </button>
      </form>

      <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Se abre WhatsApp con tu búsqueda armada. No se guarda nada en la web.
      </p>
    </section>
  );
}
