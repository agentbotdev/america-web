"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Banknote, BedDouble, Clock, Home, MapPin, Search, Sparkles, Tag, WandSparkles } from "lucide-react";
import { completar, populares, type ClaseSugerencia, type Completado, type IndiceSugerencias } from "@/lib/completar";

// EL BUSCADOR SUGIERE MIENTRAS SE ESCRIBE (Nacho, 02/01/2027: "si el buscador te puede ir
// sugiriendo cosas mientras escribís, joya… de la web, del CRM, de todo"). Es la misma pieza que
// usa el CRM: completa la frase ("casa en cas" → "casa en Castelar"), dice cuántas hay y ofrece cómo
// seguir. Nunca sugiere algo que dé cero. Con el campo vacío: lo último que buscó esta persona y lo
// que más hay. Todo sale del catálogo que ya está en la página: no espera a ningún servidor.
//
// Se monta DENTRO del contenedor `relative` del campo y no toca el campo: escucha las flechas,
// Enter, Tab y Escape sobre ese contenedor.

const ICONO: Record<ClaseSugerencia, typeof MapPin> = {
  lugar: MapPin, tipo: Home, operacion: Tag, comodidad: Sparkles, ambientes: BedDouble, precio: Banknote, correccion: WandSparkles,
};

const CLAVE = "ac:busquedas";
const leer = (): string[] => {
  try {
    const x: unknown = JSON.parse(window.localStorage.getItem(CLAVE) ?? "[]");
    return Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : [];
  } catch { return []; }
};
/** Guarda lo buscado en este equipo (no viaja a ningún lado). */
export function recordarBusqueda(frase: string) {
  const f = frase.replace(/\s+/g, " ").trim();
  if (f.length < 3 || f.length > 80) return;
  const bajo = f.toLowerCase();
  try { window.localStorage.setItem(CLAVE, JSON.stringify([f, ...leer().filter((x) => !bajo.startsWith(x.toLowerCase()))].slice(0, 6))); } catch { /* sin lugar: no se recuerda */ }
}

interface Fantasma { texto: string; left: number; top: number; height: number; maxWidth: number; font: string; tab: boolean }
let lienzo: CanvasRenderingContext2D | null = null;

export function BuscadorVivo({ query, indice, onElegir, total, onVerTodas, className = "" }: {
  query: string;
  indice: IndiceSugerencias;
  onElegir: (frase: string) => void;
  /** Cuántas da lo escrito ahora, para el renglón de abajo. */
  total?: number;
  onVerTodas?: () => void;
  className?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [elegido, setElegido] = useState(-1);
  const [fantasma, setFantasma] = useState<Fantasma | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  const idLista = useId();
  const escrita = query.trim();
  const campo = useCallback(() => caja.current?.parentElement?.querySelector<HTMLInputElement>("input") ?? null, []);

  const recientes = useMemo(() => (abierto && !escrita ? leer().slice(0, 3) : []), [abierto, escrita]);
  const sugeridas = useMemo<Completado[]>(
    () => (!abierto ? [] : escrita ? completar(indice, query, 6) : populares(indice, 5)),
    [abierto, escrita, query, indice],
  );
  const filas = useMemo(() => [...recientes.map((frase) => ({ frase, c: null })), ...sugeridas.map((c) => ({ frase: c.frase, c }))], [recientes, sugeridas]);
  const verTodas = !!escrita && !!onVerTodas && !!total;
  const visible = abierto && (filas.length > 0 || verTodas);
  const n = filas.length + (verTodas ? 1 : 0);

  const [previa, setPrevia] = useState(escrita);
  if (previa !== escrita) { setPrevia(escrita); setElegido(-1); }

  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) { primera.current = false; return; }
    if (document.activeElement === campo()) setAbierto(true);
  }, [query, campo]);

  const tomar = useCallback((i: number) => {
    if (i < filas.length) { recordarBusqueda(filas[i].frase); onElegir(filas[i].frase); campo()?.focus({ preventScroll: true }); }
    else { recordarBusqueda(escrita); setAbierto(false); onVerTodas?.(); }
  }, [filas, onElegir, onVerTodas, escrita, campo]);

  const adelanto = !abierto || !escrita ? null : elegido >= 0 ? (filas[elegido]?.c?.agrega ? filas[elegido].c : null) : sugeridas.find((c) => c.agrega) ?? null;
  const vivo = useRef({ visible, n, elegido, adelanto, tomar, onElegir });
  useEffect(() => { vivo.current = { visible, n, elegido, adelanto, tomar, onElegir }; });

  useEffect(() => {
    const ancla = caja.current?.parentElement;
    if (!ancla) return;
    const esCampo = (t: EventTarget | null) => t instanceof HTMLInputElement && ancla.contains(t);
    const alTeclear = (e: KeyboardEvent) => {
      if (!esCampo(e.target) || e.isComposing) return;
      const v = vivo.current;
      const frenar = () => { e.preventDefault(); e.stopPropagation(); };
      if (e.key === "Escape") { if (v.visible) { frenar(); setAbierto(false); } return; }
      if (e.key === "ArrowDown" && !v.visible) { setAbierto(true); return; }
      if (!v.visible) return;
      const el = e.target as HTMLInputElement;
      const alFinal = el.selectionStart === el.value.length && el.selectionEnd === el.value.length;
      if (v.adelanto && ((e.key === "Tab" && !e.shiftKey) || (e.key === "ArrowRight" && alFinal))) { frenar(); v.onElegir(v.adelanto.frase); return; }
      if (e.key === "Tab") { setAbierto(false); return; }
      if (e.key === "ArrowDown") { frenar(); setElegido((i) => (i + 1) % v.n); }
      else if (e.key === "ArrowUp") { frenar(); setElegido((i) => (i <= 0 ? v.n - 1 : i - 1)); }
      else if (e.key === "Enter") { if (v.elegido >= 0) { frenar(); v.tomar(v.elegido); } else { recordarBusqueda(el.value); setAbierto(false); } }
    };
    const alApretar = (e: PointerEvent) => {
      if (esCampo(e.target)) setAbierto(true);
      else if (!ancla.contains(e.target as Node)) setAbierto(false);
    };
    const alSalir = (e: FocusEvent) => { if (esCampo(e.target) && e.relatedTarget && !ancla.contains(e.relatedTarget as Node)) setAbierto(false); };
    ancla.addEventListener("keydown", alTeclear, true);
    ancla.addEventListener("focusout", alSalir);
    document.addEventListener("pointerdown", alApretar);
    return () => {
      ancla.removeEventListener("keydown", alTeclear, true);
      ancla.removeEventListener("focusout", alSalir);
      document.removeEventListener("pointerdown", alApretar);
    };
  }, []);

  useEffect(() => {
    const el = campo();
    if (!el) return;
    el.setAttribute("role", "combobox");
    el.setAttribute("aria-autocomplete", "list");
    el.setAttribute("aria-expanded", String(visible));
    if (visible) el.setAttribute("aria-controls", idLista); else el.removeAttribute("aria-controls");
    if (visible && elegido >= 0) el.setAttribute("aria-activedescendant", `${idLista}-${elegido}`); else el.removeAttribute("aria-activedescendant");
  }, [campo, visible, elegido, idLista]);

  // Lo que falta, en gris, pegado a lo escrito: se mide con la misma letra del campo.
  const falta = adelanto?.agrega ?? "";
  useLayoutEffect(() => {
    const el = campo();
    const ancla = caja.current?.parentElement;
    if (!falta || !el || !ancla || document.activeElement !== el) { setFantasma(null); return; }
    const s = getComputedStyle(el);
    lienzo ??= document.createElement("canvas").getContext("2d");
    if (!lienzo) return;
    const font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    lienzo.font = font;
    const a = ancla.getBoundingClientRect();
    const c = el.getBoundingClientRect();
    const inicio = parseFloat(s.paddingLeft) + parseFloat(s.borderLeftWidth);
    const ancho = lienzo.measureText(el.value).width;
    const maxWidth = c.width - inicio - ancho - 22; // la cruz de borrar del navegador
    if (maxWidth < 14 || el.scrollWidth > el.clientWidth + 1) { setFantasma(null); return; }
    setFantasma({
      texto: falta, left: c.left - a.left - ancla.clientLeft + inicio + ancho, top: c.top - a.top - ancla.clientTop, height: c.height, maxWidth, font,
      tab: maxWidth - lienzo.measureText(falta).width > 46 && window.matchMedia("(pointer: fine)").matches,
    });
  }, [falta, query, campo]);

  return (
    <>
      {fantasma && (
        <span
          aria-hidden
          className="pointer-events-none absolute z-[2] flex items-center gap-2 overflow-hidden whitespace-pre text-muted-foreground/70"
          style={{ left: fantasma.left, top: fantasma.top, height: fantasma.height, maxWidth: fantasma.maxWidth, font: fantasma.font }}
        >
          {fantasma.texto}
          {fantasma.tab && <span className="h-[18px] shrink-0 rounded-md bg-foreground/[0.06] px-1.5 text-[11px] leading-[18px] text-muted-foreground">Tab</span>}
        </span>
      )}
      <div ref={caja} className={`absolute inset-x-0 top-full z-40 text-left ${visible ? "" : "pointer-events-none"} ${className}`}>
        {visible && (
          <div
            id={idLista}
            role="listbox"
            aria-label="Sugerencias"
            onMouseDown={(e) => e.preventDefault()}
            className="mt-2 max-h-[min(420px,56dvh)] overflow-y-auto overscroll-contain rounded-[22px] bg-white p-2 shadow-[0_30px_70px_-30px_rgba(70,20,10,0.55),0_0_0_1px_rgba(60,45,20,0.07)]"
          >
            {filas.map((f, i) => {
              const Icono = f.c ? ICONO[f.c.clase] : Clock;
              const c = f.c;
              return (
                <button
                  key={`${c ? "s" : "r"}${f.frase}`}
                  type="button"
                  id={`${idLista}-${i}`}
                  role="option"
                  aria-selected={elegido === i}
                  tabIndex={-1}
                  onMouseMove={() => { if (elegido !== i) setElegido(i); }}
                  onClick={() => tomar(i)}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-2xl px-2.5 text-left text-[15px] transition-colors ${elegido === i ? "bg-foreground/[0.05]" : ""}`}
                >
                  <span className={`grid size-8 shrink-0 place-items-center rounded-[11px] transition-colors ${elegido === i ? "bg-brand text-brand-foreground" : "bg-foreground/[0.045] text-foreground/65"}`}><Icono className="size-4" aria-hidden /></span>
                  <span className="min-w-0 flex-1 truncate">
                    {c?.agrega
                      ? <><span className="text-muted-foreground">{c.frase.slice(0, c.frase.length - c.agrega.length)}</span><span className="font-semibold text-foreground">{c.agrega}</span></>
                      : <span className={c ? "font-semibold text-foreground" : "text-foreground"}>{f.frase}</span>}
                  </span>
                  {c && <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{c.cantidad}</span>}
                </button>
              );
            })}
            {verTodas && (
              <button
                type="button"
                id={`${idLista}-${filas.length}`}
                role="option"
                aria-selected={elegido === filas.length}
                tabIndex={-1}
                onMouseMove={() => { if (elegido !== filas.length) setElegido(filas.length); }}
                onClick={() => tomar(filas.length)}
                className={`flex min-h-11 w-full items-center gap-3 rounded-2xl px-2.5 text-left text-[15px] font-semibold text-brand-text ${elegido === filas.length ? "bg-foreground/[0.05]" : ""}`}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-[11px] bg-foreground/[0.045]"><Search className="size-4" aria-hidden /></span>
                {total === 1 ? "Ver la que encontramos" : `Ver las ${total} propiedades`}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
