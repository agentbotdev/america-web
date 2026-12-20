"use client";

import { useEffect, useState } from "react";
import { CalendarCheck, Building2, Home, Info } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { createClient } from "@/lib/supabase/client";
import { AGENCIA } from "@/data/agencia";
import { cn } from "@/lib/utils";
import { mensajeVisita, waLink, type DatosVisita } from "@/lib/whatsapp";

// I19 v1 — "QUIERO VISITARLA" (rediseño 2.6).
// Un botón en la ficha que abre un tarjetero (en el celular sube desde abajo): el
// visitante elige dónde quiere la visita, deja su nombre y un día/franja preferida, y
// al enviar se abre WhatsApp con el mensaje armado. NO escribe en la base: la versión
// que guarda las solicitudes en el CRM es una migración propuesta, aparte.

const LUGARES = [
  { value: "En la inmobiliaria", icon: Building2, ayuda: "Nos encontramos en la oficina" },
  { value: "En la propiedad", icon: Home, ayuda: "Te esperamos en el inmueble" },
] as const;

const FRANJAS = ["Mañana", "Tarde", "Cualquier horario"] as const;

const campo =
  "h-11 w-full rounded-[13px] bg-white/80 px-3.5 text-base text-foreground shadow-[inset_0_0_0_1px_rgba(40,20,16,0.12)] outline-none transition placeholder:text-muted-foreground/80 focus:shadow-[inset_0_0_0_2px_var(--brand)] md:text-sm";

/** "2026-12-24" -> "24/12/2026" (sin pasar por Date: evita corrimientos de zona horaria). */
function formatearDia(iso: string) {
  const [a, m, d] = iso.split("-");
  return a && m && d ? `${d}/${m}/${a}` : "";
}

/** Fila de la RPC pública `franjas_visita_web`. */
type Franja = { fecha: string; desde: string; hasta: string };

// Mientras la base no tenga la función (propuesta sin aplicar), PostgREST responde 404 / PGRST202: no se
// vuelve a pedir en esta visita a la página (antes, un pedido fallido por cada apertura y por cada botón).
// Lo que ya se pidió por propiedad tampoco se repite al reabrir.
let franjasSinFuncion = false;
const franjasPedidas = new Map<string, Franja[]>();

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const hh = (t: string) => {
  const [h, m] = t.split(":");
  return m && m !== "00" ? `${Number(h)}:${m}` : `${Number(h)}`;
};
/** "2026-12-24" + 10:00 a 13:00 -> "Jueves 24 · 10 a 13 h" (sin Date con zona: usa mediodía UTC). */
function etiquetaFranja(f: Franja) {
  const [a, m, d] = f.fecha.split("-").map(Number);
  const dia = DIAS[new Date(Date.UTC(a, m - 1, d, 12)).getUTCDay()];
  return `${dia[0].toUpperCase()}${dia.slice(1)} ${d} · ${hh(f.desde)} a ${hh(f.hasta)} h`;
}

export function VisitaBoton({
  datos,
  className,
}: {
  datos: DatosVisita;
  className?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [lugar, setLugar] = useState<string>(LUGARES[0].value);
  const [nombre, setNombre] = useState("");
  const [dia, setDia] = useState("");
  const [franja, setFranja] = useState<string>(FRANJAS[2]);
  const [intento, setIntento] = useState(false);
  // Franjas reales (I19 v2). null = sin datos (RPC inexistente, con error o vacía): se usa el
  // formulario de siempre (día libre + Mañana/Tarde).
  const [franjas, setFranjas] = useState<Franja[] | null>(null);
  const [elegida, setElegida] = useState<number | null>(null);

  useEffect(() => {
    if (!abierto || !datos.tokkoId || franjas || franjasSinFuncion) return;
    const guardadas = franjasPedidas.get(datos.tokkoId);
    if (guardadas) {
      if (guardadas.length) setFranjas(guardadas);
      return;
    }
    let vivo = true;
    const tokkoId = datos.tokkoId;
    (async () => {
      try {
        const { data, error } = await createClient().rpc("franjas_visita_web", {
          p_tokko_id: tokkoId,
          p_dias: 7,
        });
        if (error) {
          if (error.code === "PGRST202" || error.code === "42883") franjasSinFuncion = true;
          return;
        }
        if (!Array.isArray(data)) return;
        const ok = (data as Franja[]).filter((x) => x && /^\d{4}-\d{2}-\d{2}$/.test(x.fecha) && x.desde && x.hasta);
        franjasPedidas.set(tokkoId, ok);
        if (vivo && ok.length) setFranjas(ok);
      } catch {
        /* sin franjas: queda el formulario de siempre */
      }
    })();
    return () => {
      vivo = false;
    };
  }, [abierto, datos.tokkoId, franjas]);

  const nombreOk = nombre.trim().length >= 2;

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIntento(true);
    if (!nombreOk) return;
    const fr = franjas && elegida != null ? franjas[elegida] : null;
    const mensaje = mensajeVisita(AGENCIA, datos, {
      nombre: nombre.trim(),
      lugar,
      dia: fr ? formatearDia(fr.fecha) : formatearDia(dia),
      franja: fr ? `${hh(fr.desde)} a ${hh(fr.hasta)} h` : franja,
    });
    window.open(waLink(AGENCIA.whatsapp, mensaje), "_blank", "noopener,noreferrer");
    setAbierto(false);
  };

  // Hoy en formato yyyy-mm-dd (hora local) para no ofrecer días pasados.
  const hoy = (() => {
    const t = new Date();
    const mm = String(t.getMonth() + 1).padStart(2, "0");
    const dd = String(t.getDate()).padStart(2, "0");
    return `${t.getFullYear()}-${mm}-${dd}`;
  })();

  return (
    <Sheet open={abierto} onOpenChange={setAbierto}>
      <SheetTrigger
        className={cn(
          "liquido inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-[13px] bg-brand px-5 py-2 text-sm font-semibold text-brand-foreground transition active:scale-[0.98]",
          className,
        )}
      >
        <CalendarCheck className="size-4" aria-hidden />
        Quiero visitarla
      </SheetTrigger>

      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92dvh] gap-0 overflow-y-auto rounded-t-[28px] border-0 bg-[#fffdfb] p-0 shadow-[0_-24px_60px_-20px_rgba(80,20,10,0.35)] md:max-w-md"
      >
        <SheetHeader className="px-5 pb-2 pt-6">
          <span className="mb-2 flex size-11 items-center justify-center rounded-[13px] bg-brand/10 text-brand">
            <CalendarCheck className="size-5" aria-hidden />
          </span>
          <SheetTitle className="text-xl font-semibold tracking-[-0.03em]">Quiero visitarla</SheetTitle>
          <SheetDescription className="line-clamp-2">{datos.titulo}</SheetDescription>
        </SheetHeader>

        <form onSubmit={enviar} className="flex flex-col gap-5 px-5 pb-6 pt-3" noValidate>
          <fieldset>
            <legend className="mb-2 text-[11px] font-black uppercase tracking-widest text-muted-foreground">
              Dónde querés la visita
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {LUGARES.map((l) => {
                const activo = lugar === l.value;
                return (
                  <label
                    key={l.value}
                    className={cn(
                      "flex min-h-[72px] cursor-pointer flex-col items-start gap-1 rounded-[16px] p-3 transition",
                      activo
                        ? "bg-brand/[0.06] shadow-[inset_0_0_0_2px_var(--brand)]"
                        : "bg-white/80 shadow-[inset_0_0_0_1px_rgba(40,20,16,0.12)] hover:bg-white",
                    )}
                  >
                    <input
                      type="radio"
                      name="lugar"
                      value={l.value}
                      checked={activo}
                      onChange={() => setLugar(l.value)}
                      className="sr-only"
                    />
                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                      <l.icon className={cn("size-4", activo ? "text-brand" : "text-muted-foreground")} aria-hidden />
                      {l.value}
                    </span>
                    <span className="text-xs leading-snug text-muted-foreground">{l.ayuda}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <label className="block">
            <span className="mb-2 block text-[11px] font-black uppercase tracking-widest text-muted-foreground">
              Tu nombre
            </span>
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
                Dejanos tu nombre para que el asesor sepa con quién coordinar.
              </span>
            )}
          </label>

          {franjas ? (
            <fieldset>
              <legend className="mb-2 text-[11px] font-black uppercase tracking-widest text-muted-foreground">
                Cuándo podés
              </legend>
              <div className="flex flex-col gap-2">
                {franjas.map((f, i) => {
                  const activa = elegida === i;
                  return (
                    <button
                      key={`${f.fecha}-${f.desde}`}
                      type="button"
                      aria-pressed={activa}
                      onClick={() => setElegida(activa ? null : i)}
                      className={cn(
                        "min-h-11 rounded-[13px] px-4 text-left text-sm font-semibold transition",
                        activa
                          ? "bg-foreground text-background"
                          : "bg-white/80 text-foreground shadow-[inset_0_0_0_1px_rgba(40,20,16,0.12)] hover:bg-white",
                      )}
                    >
                      {etiquetaFranja(f)}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ) : (
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-[11px] font-black uppercase tracking-widest text-muted-foreground">
                Día preferido
              </span>
              <input
                type="date"
                value={dia}
                min={hoy}
                onChange={(e) => setDia(e.target.value)}
                className={campo}
              />
            </label>
            <fieldset>
              <legend className="mb-2 text-[11px] font-black uppercase tracking-widest text-muted-foreground">
                Franja
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {FRANJAS.map((f) => {
                  const activa = franja === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={activa}
                      onClick={() => setFranja(f)}
                      className={cn(
                        "min-h-11 rounded-[10px] px-3 text-xs font-semibold transition",
                        activa
                          ? "bg-foreground text-background"
                          : "bg-white/80 text-muted-foreground shadow-[inset_0_0_0_1px_rgba(40,20,16,0.12)] hover:text-foreground",
                      )}
                    >
                      {f}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>
          )}

          <p className="flex items-start gap-2 rounded-[16px] bg-black/[0.035] px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0 text-brand-text" aria-hidden />
            <span>
              <strong className="font-semibold text-foreground">La visita queda sujeta a que el asesor la confirme.</strong>{" "}
              Al enviar se abre WhatsApp con tu pedido armado; no se guarda nada en la web.
            </span>
          </p>

          <button
            type="submit"
            className="liquido inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-[13px] bg-brand px-5 text-sm font-semibold text-brand-foreground transition active:scale-[0.98]"
          >
            Enviar por WhatsApp
          </button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
