"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getImageProps } from "next/image";
import { Search, ShieldCheck, ChevronDown } from "lucide-react";
import { AGENCIA } from "@/data/agencia";

// HERO "EL BUSCADOR ES EL CARTEL" (concepto decidido con Nacho el 08/10).
//
// Arriba de todo hay una foto de un cartel de América Cardozo clavado frente a una
// casa, con el logo arriba y el cuerpo VACÍO: el buscador va impreso ahí, en HTML real.
// Al scrollear, el hero queda fijo (estilo Apple) y corre UN video que arranca en esa
// misma foto: el cartel se desclava, se achica hasta ser un llavero, la llave abre la
// puerta y la cámara entra a un living de piso blanco. Abajo, ese piso se funde con el
// fondo de la página, que sigue en blanco.
//
// El video se generó en Flow (Omni, 4 s) con la foto del cartel como PRIMER cuadro y el
// living como ÚLTIMO, así que el paso de la foto al video no se nota: el primer cuadro
// del video ES la foto (comprobado pegando mitad y mitad, 08/10). Reemplaza al "match
// cut" anterior (zoom al logo del cartel + fundido con el logo de un llavero).

/**
 * Lo que hace falta saber de cada encuadre para calzar el HTML encima de la foto.
 * Las medidas son fracciones de la foto (0 a 1), medidas sobre los archivos generados
 * en Flow el 08/10.
 */
interface Encuadre {
  ancho: number;
  alto: number;
  cartel: string;
  /**
   * La misma foto en miniatura (~200 bytes, viaja dentro del HTML): es lo que se ve, ya
   * borroso, mientras baja la foto de verdad. Sin esto se veían los velos oscuros del título
   * sobre un fondo liso antes que la foto (Nacho, 09/10: "cargan antes las sombras").
   */
  borrador: string;
  video: string;
  /** Borde de arriba del cartel: el título va por encima. */
  techo: number;
  /** El cuerpo vacío del cartel, donde va el buscador. */
  cuerpo: { x: number; y: number; w: number; h: number };
}

const HORIZONTAL: Encuadre = {
  ancho: 2752,
  alto: 1536,
  cartel: "/hero/cartel-horizontal.webp",
  borrador:
    "data:image/webp;base64,UklGRsYAAABXRUJQVlA4ILoAAAAQBQCdASocABAAPt1cpkyopSOiMAgBEBuJagCdL1AagA48wNUdAHHFI7SfynbIw3qAAP4F/3Q4O+V6wGv3NaqrmuUyC4KPqzHkOyV8bV12caV5qZsNhsmtFmL2WbD8x+D++3J4mmjXnkyB2gcadXUJsSawE+wifO+kzX/L55qddN1/ON9hdG783e8u4mLZA5+IMLFhddHPYObY3D75H5joAK4egxOEooQhQXS6f+m9/8OHScPhBpQAAAA=",
  video: "/hero/recorrido-horizontal-2.mp4",
  techo: 0.361,
  cuerpo: { x: 0.301, y: 0.575, w: 0.4, h: 0.251 },
};

const VERTICAL: Encuadre = {
  ancho: 1536,
  alto: 2752,
  cartel: "/hero/cartel-vertical.webp",
  borrador:
    "data:image/webp;base64,UklGRqwAAABXRUJQVlA4IKAAAACwBACdASoQAB0APt1apkyopSOiMAgBEBuJbACdL1A4QMY2SIuUZEn9nzCeOvIAAP7qj+NTSLNw6A2DOeC6BiH4bepyzEDbDB8hrYFB2LnrmSJk/ZxfDNk4SXc+8Wxx2hl2For+zqvP6xc5Q1CzYfGBmZQCfodwiYVjjR6ytlRfdfTqOvfYTmV3lDCG2AjFzNAw7V15TI42oJEkKMr1swAA",
  video: "/hero/recorrido-vertical-2.mp4",
  techo: 0.334,
  cuerpo: { x: 0.09, y: 0.525, w: 0.83, h: 0.318 },
};

// Pantallas más angostas que 4:5 usan el encuadre vertical. Con el horizontal el cartel
// ocupa el 40% del ancho de la imagen y en una pantalla así queda recortado. La MISMA
// consulta elige la foto (<source media>), el video (JS) y las medidas (CSS): si no
// coincidieran, el buscador quedaría corrido del cartel.
const MEDIA_VERTICAL = "(max-aspect-ratio: 4/5)";

// Qué parte del recorrido ocupa cada tramo (0 = el hero recién se fija, 1 = se suelta).
const FASES = {
  /** Título y buscador se desvanecen. */
  textos: [0.01, 0.1],
  /** La foto le pasa la posta al video (muestran lo mismo: el cambio no se ve). */
  cruce: [0.01, 0.05],
  /** El video corre de punta a punta. */
  video: [0.03, 0.92],
  /**
   * El borde de abajo del hero se funde con el fondo de la página. Tiene que estar puesto
   * ANTES de que el hero empiece a subir: apenas sube, su borde de abajo queda a la vista, y
   * sin el degradé se veía el video "cortado" contra el blanco (Nacho, 09/10). Antes
   * aparecía recién al final del video, cuando el hero todavía no se movía.
   */
  blanco: [0.08, 0.11],
  /**
   * El hero sube de a poco mientras corre el video (ver SUBIDA). Arranca recién cuando el
   * título y el buscador ya se fueron: así el degradé de abajo no lava el buscador mientras
   * se desvanece.
   */
  subida: [0.1, 1],
} as const;
// Cuánto del alto del hero sube mientras corre el video: al final se ve el 67,5% de abajo
// (Nacho, 09/10: con el hero quieto "parece que te congelás ahí"; que se vaya yendo da
// sensación de scroll). La sección también tiene un margen negativo de lo MISMO, así la
// siguiente sección arranca justo donde termina el hero ya subido y no queda un hueco.
const SUBIDA = 0.325;
const MARGEN_SECCION = `-${SUBIDA * 100}lvh`;
// Qué fracción de la distancia al punto pedido se recorre en cada repintado.
const SUAVIZADO = 0.2;

const tramo = (p: number, [desde, hasta]: readonly [number, number]) =>
  Math.min(1, Math.max(0, (p - desde) / (hasta - desde)));
const suave = (t: number) => t * t * (3 - 2 * t);

const OPERACIONES = [
  { value: "venta", label: "Venta" },
  { value: "alquiler", label: "Alquiler" },
  { value: "all", label: "Todas" },
] as const;

function SelectPanel({
  name, aria, placeholder, opciones,
}: {
  name: string;
  aria: string;
  placeholder: string;
  opciones: string[];
}) {
  // Select NATIVO estilizado: cero JS, funciona igual en iOS/Android, y el
  // form lo serializa solo. El chevron propio tapa la flecha del sistema.
  return (
    <label className="relative block">
      <span className="sr-only">{aria}</span>
      <select
        name={name}
        defaultValue=""
        aria-label={aria}
        className="h-11 w-full appearance-none rounded-[13px] border-0 bg-white/90 pl-3.5 pr-9 text-sm text-foreground shadow-[inset_0_0_0_1px_rgba(40,20,16,0.12)] outline-none transition focus:shadow-[inset_0_0_0_2px_var(--brand)]"
      >
        <option value="">{placeholder}</option>
        {opciones.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
    </label>
  );
}

/** Las medidas de los dos encuadres como variables de CSS (globals.css elige cuál usar). */
function variablesEncuadre(): React.CSSProperties {
  const vars: Record<string, number | string> = {};
  for (const [prefijo, e] of [["h", HORIZONTAL], ["v", VERTICAL]] as const) {
    vars[`--${prefijo}-borrador`] = `url("${e.borrador}")`;
    vars[`--${prefijo}-ar`] = e.ancho / e.alto;
    vars[`--${prefijo}-techo`] = e.techo;
    vars[`--${prefijo}-cuerpo-x`] = e.cuerpo.x;
    vars[`--${prefijo}-cuerpo-y`] = e.cuerpo.y;
    vars[`--${prefijo}-cuerpo-w`] = e.cuerpo.w;
    vars[`--${prefijo}-cuerpo-h`] = e.cuerpo.h;
  }
  return vars as React.CSSProperties;
}

export function Hero({ tipos = [], ciudades = [] }: { tipos?: string[]; ciudades?: string[] }) {
  const a = AGENCIA;
  const router = useRouter();
  const [operacion, setOperacion] = useState<string>("venta");
  const seccionRef = useRef<HTMLElement>(null);
  const fijoRef = useRef<HTMLDivElement>(null);
  const recorridoRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const tituloRef = useRef<HTMLDivElement>(null);
  const buscadorRef = useRef<HTMLDivElement>(null);
  const blancoRef = useRef<HTMLDivElement>(null);

  // Foto distinta según la pantalla ("art direction"): el navegador baja UNA sola.
  const comun = { alt: "", sizes: "100vw", quality: 80 };
  const {
    props: { srcSet: srcSetVertical },
  } = getImageProps({ ...comun, src: VERTICAL.cartel, width: VERTICAL.ancho, height: VERTICAL.alto });
  const { props: imgHorizontal } = getImageProps({
    ...comun,
    src: HORIZONTAL.cartel,
    width: HORIZONTAL.ancho,
    height: HORIZONTAL.alto,
    // Es lo primero que se pinta (LCP). `preload` no sirve con dos fotos: haría bajar las dos.
    fetchPriority: "high",
    loading: "eager",
  });

  // Los selects sin elegir NO viajan: con `tipo=` vacío el catálogo filtraba por "tipo
  // igual a nada" y el buscador del cartel devolvía cero propiedades (Nacho, 08/10:
  // "hay que hacer funcional la card"). El form igual tiene action/method: sin JS, anda.
  const buscar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const params = new URLSearchParams();
    for (const [clave, valor] of new FormData(e.currentTarget)) {
      if (typeof valor === "string" && valor.trim()) params.set(clave, valor.trim());
    }
    const consulta = params.toString();
    router.push(consulta ? `/propiedades?${consulta}` : "/propiedades");
  };

  // TODO LO QUE PASA AL SCROLLEAR sale de un único número, el progreso del recorrido
  // (0 a 1). Se aplica escribiendo estilos directo en el DOM, sin pasar por React:
  // son 60 cambios por segundo.
  //
  // - El video se carga desde acá y no con atributos en el HTML: así se baja UNO solo
  //   (el del encuadre de esta pantalla) y nada para quien activó el ahorro de datos.
  // - `prefers-reduced-motion` NO se usa como corte a propósito: en Windows lo prende
  //   el ajuste de rendimiento "mostrar animaciones" (apagado), no solo una elección de
  //   accesibilidad. Medido el 06/10: con ese corte el video no se veía nunca.
  // - Los videos están codificados con un cuadro clave cada 4 cuadros: saltar a
  //   cualquier momento es instantáneo. Con la codificación normal (1 cuadro clave en
  //   8 s, medido) cada salto decodificaba desde el principio y se trababa.
  useEffect(() => {
    const seccion = seccionRef.current;
    const fijo = fijoRef.current;
    const recorridoEl = recorridoRef.current;
    const video = videoRef.current;
    const titulo = tituloRef.current;
    const buscador = buscadorRef.current;
    const blanco = blancoRef.current;
    if (!seccion || !fijo || !recorridoEl || !video || !titulo || !buscador || !blanco) return;

    const consulta = window.matchMedia(MEDIA_VERTICAL);
    let encuadre = consulta.matches ? VERTICAL : HORIZONTAL;
    let objetivo = 0;
    let mostrado = 0;
    let cuadro = 0;
    // ¿El video ya tiene su primer cuadro? Una vez que sí, queda en true aunque después
    // `readyState` baje: baja a 1 CADA VEZ que se salta a otro momento (o sea, en cada
    // scroll), y mirarlo en cada repintado apagaba el video unos milisegundos y dejaba ver
    // la foto del cartel de abajo (Nacho, 09/10: "el cartel titila y reaparece"; medido:
    // 19 apagones en un scroll de prueba). Solo vuelve a false al cargar otro video.
    let primerCuadro = false;
    // Alto del bloque fijo: se mide al cambiar el tamaño, no en cada repintado.
    let altoFijo = fijo.offsetHeight;

    const aplicar = (p: number) => {
      // Título y buscador se van apenas se empieza a bajar.
      const visibles = 1 - suave(tramo(p, FASES.textos));
      titulo.style.opacity = String(visibles);
      buscador.style.opacity = String(visibles);
      // Invisible y todavía enfocable con Tab sería una trampa: se apaga del todo.
      buscador.inert = visibles < 0.05;
      // El video tapa la foto recién cuando tiene su primer cuadro: si el scroll llega
      // antes, se sigue viendo la foto (que es ese mismo cuadro) y no un hueco.
      video.style.opacity = primerCuadro ? String(tramo(p, FASES.cruce)) : "0";
      blanco.style.opacity = String(suave(tramo(p, FASES.blanco)));
      // Lineal y no en curva: acompaña al scroll parejo, como si la página siguiera bajando.
      const subida = tramo(p, FASES.subida);
      // Redondeado a PÍXELES FÍSICOS de la pantalla. El video se dibuja en una capa aparte
      // del degradé: con un desplazamiento fraccionario cada capa redondeaba su borde de
      // abajo distinto y el video asomaba un renglón por debajo del degradé — una línea
      // finita, oscura donde el video es oscuro (Nacho, 09/10: "una paredcita").
      const dpr = window.devicePixelRatio || 1;
      const desplazamiento = Math.round(altoFijo * SUBIDA * subida * dpr) / dpr;
      fijo.style.transform = subida > 0 ? `translate3d(0, ${-desplazamiento}px, 0)` : "";
      // Al subir, el borde de abajo cae en medio píxel y en ese renglón (antialiasing) se
      // colaba el fondo beige de carga del bloque: una línea finita entre el video y la
      // página (Nacho, 09/10: "una paredcita"). Subiendo, la foto ya cargó hace rato: el
      // fondo pasa a transparente y abajo queda el blanco de la página.
      fijo.style.backgroundColor = subida > 0 ? "transparent" : "";
    };

    const ahorroDeDatos = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    // Sin video (ahorro de datos, o el archivo no cargó) no hay nada que contar al
    // scrollear: se saca el recorrido y queda el cartel quieto con el buscador.
    const sinVideo = () => {
      recorridoEl.style.height = "0px";
      // Sin recorrido el hero no sube: tampoco tiene que adelantarse la sección siguiente.
      seccion.style.marginBottom = "0px";
      objetivo = mostrado = 0;
      aplicar(0);
    };
    if (ahorroDeDatos) {
      sinVideo();
      return;
    }

    const ponerFuente = (fuente: string) => {
      video.src = fuente;
      video.muted = true;
      video.preload = "auto";
      video.load();
      // iOS no decodifica el primer cuadro solo con `preload`: hace falta darle play
      // (permitido sin tocar la pantalla porque está mudo) y pausarlo enseguida.
      video.play().then(() => video.pause()).catch(() => {});
    };

    // El video se baja ENTERO una sola vez y se reproduce desde la memoria del teléfono.
    // Dándole la URL directo, cada salto del scroll le pedía un pedacito al servidor: en
    // producción, en el celular, el video iba a los tirones y se veía "lento" (Nacho, 09/10;
    // en local no pasaba porque el servidor está en la misma máquina). Mientras baja se ve
    // la foto del cartel, que es su primer cuadro. Si el pedido falla, va directo como antes.
    let urlEnMemoria: string | null = null;
    let pedidoVideo: AbortController | null = null;
    const cargarVideo = () => {
      recorridoEl.style.height = "";
      seccion.style.marginBottom = MARGEN_SECCION;
      primerCuadro = false;
      video.style.opacity = "0";
      pedidoVideo?.abort();
      const pedido = new AbortController();
      pedidoVideo = pedido;
      const url = encuadre.video;
      fetch(url, { signal: pedido.signal })
        .then((r) => {
          if (!r.ok) throw new Error(`video ${r.status}`);
          return r.blob();
        })
        .then((archivo) => {
          if (pedido.signal.aborted) return;
          if (urlEnMemoria) URL.revokeObjectURL(urlEnMemoria);
          urlEnMemoria = URL.createObjectURL(archivo);
          ponerFuente(urlEnMemoria);
        })
        .catch(() => {
          if (!pedido.signal.aborted) ponerFuente(url);
        });
    };

    const medir = () => {
      altoFijo = fijo.offsetHeight;
      const alturaHeader = document.querySelector<HTMLElement>("[data-site-header]")?.offsetHeight ?? 0;
      seccion.style.setProperty("--hero-header", `${alturaHeader}px`);
    };

    const leerScroll = () => {
      const recorrido = recorridoEl.offsetHeight;
      if (recorrido <= 0) {
        objetivo = 0;
        return;
      }
      // El hero se fija en el borde de arriba (el header va encima, transparente).
      const avance = -seccion.getBoundingClientRect().top;
      objetivo = Math.min(1, Math.max(0, avance / recorrido));
    };

    // Cada cuadro de pantalla se acerca un poco al punto que pide el scroll: así todo
    // se desliza en vez de saltar cuando la rueda del mouse va de a pasos.
    const animar = () => {
      cuadro = 0;
      mostrado += (objetivo - mostrado) * SUAVIZADO;
      if (Math.abs(objetivo - mostrado) < 0.0005) mostrado = objetivo;
      aplicar(mostrado);

      let videoAtrasado = false;
      const duracion = video.duration;
      if (video.readyState >= HTMLMediaElement.HAVE_METADATA && Number.isFinite(duracion) && duracion > 0) {
        const momento = tramo(mostrado, FASES.video) * (duracion - 0.05);
        // Mientras el navegador está buscando un cuadro no se le pide otro: se
        // amontonarían los saltos y el video quedaría atrasado respecto del scroll.
        if (!video.seeking && Math.abs(video.currentTime - momento) > 0.001) {
          if (!video.paused) video.pause();
          video.currentTime = momento;
        }
        videoAtrasado = Math.abs(video.currentTime - momento) > 0.001;
      }
      if (mostrado !== objetivo || videoAtrasado) cuadro = requestAnimationFrame(animar);
    };

    const alScrollear = () => {
      leerScroll();
      if (!cuadro) cuadro = requestAnimationFrame(animar);
    };
    const alCambiarTamano = () => {
      medir();
      alScrollear();
    };
    // Girar el celular o achicar la ventana puede cambiar de encuadre: otro video.
    const alCambiarEncuadre = () => {
      encuadre = consulta.matches ? VERTICAL : HORIZONTAL;
      cargarVideo();
      alCambiarTamano();
    };

    video.addEventListener("error", sinVideo);
    video.addEventListener("loadedmetadata", alScrollear);
    // Recién con el primer cuadro el video puede tapar la foto (ver `aplicar`).
    const alTenerPrimerCuadro = () => {
      primerCuadro = true;
      alScrollear();
    };
    video.addEventListener("loadeddata", alTenerPrimerCuadro);
    consulta.addEventListener("change", alCambiarEncuadre);
    const observador = new ResizeObserver(alCambiarTamano);
    observador.observe(fijo);
    window.addEventListener("scroll", alScrollear, { passive: true });
    window.addEventListener("resize", alCambiarTamano);
    cargarVideo();
    alCambiarTamano();
    return () => {
      observador.disconnect();
      video.removeEventListener("error", sinVideo);
      video.removeEventListener("loadedmetadata", alScrollear);
      video.removeEventListener("loadeddata", alTenerPrimerCuadro);
      consulta.removeEventListener("change", alCambiarEncuadre);
      window.removeEventListener("scroll", alScrollear);
      window.removeEventListener("resize", alCambiarTamano);
      cancelAnimationFrame(cuadro);
      pedidoVideo?.abort();
      if (urlEnMemoria) URL.revokeObjectURL(urlEnMemoria);
    };
  }, []);

  return (
    // Sin `overflow-hidden` acá: un ancestro con overflow distinto de visible
    // rompe el `sticky` del hero. El recorte va en el bloque fijo.
    // `data-hero`: el header lo mira para saber cuándo dejar de ser transparente.
    // El margen negativo de abajo es el de SUBIDA: la sección siguiente se adelanta lo mismo
    // que sube el hero al final del video.
    <section ref={seccionRef} data-hero className="pointer-events-none relative" style={{ marginBottom: MARGEN_SECCION }}>
      <div
        ref={fijoRef}
        // `data-hero-fijo`: el header mira dónde está ESTE bloque (que sube con el video),
        // no la sección entera, para saber cuándo dejar de ser transparente.
        data-hero-fijo
        className="hero-fijo pointer-events-none sticky overflow-hidden bg-[#a8916b]"
        // El fondo es el color promedio de las fotos del cartel: es lo que se ve hasta que
        // la foto carga, y con un fondo oscuro el cambio a la foto (muy luminosa) se notaba.
        style={{
          top: 0,
          // Pantalla completa, de borde a borde: el header va ENCIMA, transparente (la
          // "barra blanca" que había arriba del hero se sacó a pedido de Nacho, 08/10).
          // `lvh` y no `svh`: en el celular, cuando la barra del navegador se esconde al
          // scrollear, con `svh` quedaba una franja vacía abajo del hero. Con `lvh` lo que
          // queda tapado al principio es el pie del cartel (pasto y postes), no el buscador.
          height: "100lvh",
        }}
      >
        <div className="hero-capas" style={variablesEncuadre()}>
          <div className="hero-escena">
            <picture>
              <source media={MEDIA_VERTICAL} srcSet={srcSetVertical} sizes="100vw" />
              {/* <img> a mano y no next/image: next/image no maneja <picture> (dos fotos
                  según la pantalla). getImageProps arma igual el srcset optimizado. */}
              <img {...imgHorizontal} alt="" className="absolute inset-0 size-full object-cover" />
            </picture>

            {/* VIDEO: arranca invisible y aparece sobre la foto, que es su primer cuadro. */}
            <video
              ref={videoRef}
              muted
              playsInline
              preload="none"
              disablePictureInPicture
              aria-hidden
              tabIndex={-1}
              className="absolute inset-0 size-full object-cover opacity-0 will-change-[opacity]"
            />

            {/* BUSCADOR "impreso" en el cuerpo del cartel, por encima del video. */}
            <div ref={buscadorRef} className="hero-cuerpo pointer-events-auto">
              <form
                action="/propiedades"
                method="get"
                onSubmit={buscar}
                className="hero-in hero-buscador flex size-full flex-col justify-center gap-2 p-[4%] text-left"
                style={{ "--i": 2 } as React.CSSProperties}
              >
                <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.2em] text-foreground">
                  Encontrá tu propiedad
                </p>
                <div role="tablist" aria-label="Tipo de operación" className="flex flex-wrap gap-1.5">
                  {OPERACIONES.map((op) => {
                    const activa = operacion === op.value;
                    return (
                      <button
                        key={op.value}
                        type="button"
                        role="tab"
                        aria-selected={activa}
                        onClick={() => setOperacion(op.value)}
                        className={
                          // `before:`: caja de 36px, área de toque de 44px.
                          "relative h-9 rounded-[13px] border px-4 text-sm font-semibold transition before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] " +
                          (activa
                            ? "liquido border-transparent bg-brand text-brand-foreground"
                            : "border-foreground/10 bg-white/85 text-muted-foreground hover:border-brand/40 hover:text-foreground")
                        }
                      >
                        {op.label}
                      </button>
                    );
                  })}
                </div>
                {operacion !== "all" && <input type="hidden" name="operacion" value={operacion} />}

                <div className="grid grid-cols-2 gap-2 @md:grid-cols-[1fr_1fr_auto]">
                  {/* "Inmueble" y no "Tipo de propiedad": en el celular el select mide media
                      tarjeta y el texto largo quedaba cortado ("Tipo de propie"). */}
                  <SelectPanel name="tipo" aria="Tipo de inmueble" placeholder="Inmueble" opciones={tipos} />
                  {/* La ubicación viaja como `q`: el catálogo interpreta la frase y
                      matchea barrio/ciudad — mismo camino que el buscador libre. */}
                  <SelectPanel name="q" aria="Ubicación" placeholder="Ubicación" opciones={ciudades} />
                  <button
                    type="submit"
                    className="liquido col-span-2 inline-flex h-11 items-center justify-center gap-2 rounded-[13px] bg-brand px-7 text-sm font-bold uppercase tracking-wide text-brand-foreground transition hover:brightness-110 active:scale-[0.98] @md:col-span-1"
                  >
                    <Search className="size-4" aria-hidden />
                    Buscar
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* PISO BLANCO: el borde de abajo del hero se funde con el fondo de la página, que
              sigue debajo. Bajo y DENSO (Nacho, 09/10: primero 45% de alto, después 30%, y
              las dos veces pidió más bajo y menos invasivo): la parte de abajo es blanco
              sólido y el resto cae en curva, no en línea recta, para que no se note dónde
              empieza. La línea que se veía en el borde no era el degradé: ver el fondo del
              bloque fijo en `aplicar`. */}
          <div
            ref={blancoRef}
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[22%] opacity-0"
            style={{
              background: `linear-gradient(to top,
                var(--background) 0%,
                var(--background) 30%,
                color-mix(in oklch, var(--background) 80%, transparent) 46%,
                color-mix(in oklch, var(--background) 52%, transparent) 61%,
                color-mix(in oklch, var(--background) 25%, transparent) 76%,
                color-mix(in oklch, var(--background) 8%, transparent) 89%,
                transparent 100%)`,
            }}
          />

          {/* Velo fijo arriba: el menú (blanco, transparente) se lee sobre la foto y sobre
              el video en todo el recorrido. */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[calc(var(--hero-header,64px)+4rem)] bg-gradient-to-b from-black/45 to-transparent" />

          {/* TÍTULO: en la franja de arriba del cartel (casa y cielo), con un velo oscuro
              para que se lea. Se va junto con el buscador. Deja libre el alto del header. */}
          <div ref={tituloRef} className="hero-titulo pointer-events-none">
            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/35 to-transparent" />
            {/* Centrado entre el header y el techo del cartel, no pegado al cartel (Nacho,
                09/10: "un poco más arriba"). En pantallas bajas, donde no sobra lugar, queda
                igual que antes: el centrado solo reparte el espacio que sobra. */}
            <div className="relative flex h-full flex-col items-center justify-center px-4 pb-[2cqh] pt-[var(--hero-header,64px)] text-center">
              <span
                className="hero-in hero-ojo inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-white/85 [text-shadow:0_1px_8px_rgb(0_0_0/0.7)]"
                style={{ "--i": 0 } as React.CSSProperties}
              >
                <ShieldCheck className="size-3.5 text-accent-warm" />
                <span className="text-white">+{a.anios_experiencia} años</span>
                <span aria-hidden className="text-accent-warm">·</span>
                Operamos en todo el país
              </span>
              {/* Con mucha sombra (Nacho, 08/10): dos sombras, una corta que marca el borde
                  de la letra y una larga y difusa que la despega del cielo, que es claro.
                  En minúscula normal (09/10: se probó todo en mayúsculas y pidió volver).
                  Rediseño 2.6: 56px de tope y 30px en el celular (8cqw a 375px), Sora
                  semibold con tracking -0.045em. */}
              <h1
                className="hero-in mt-3 text-balance text-[min(3.5rem,6.5cqh,8cqw)] font-semibold leading-[1.04] tracking-[-0.045em] text-white [text-shadow:0_2px_3px_rgb(0_0_0/0.55),0_6px_28px_rgb(0_0_0/0.65)]"
                style={{ "--i": 1 } as React.CSSProperties}
              >
                Tu próxima propiedad
                <br />
                te está esperando
              </h1>
            </div>
          </div>
        </div>
      </div>

      {/* RECORRIDO: mientras se scrollea este espacio vacío el hero queda fijo arriba y
          corre el video. Lo que tarda la animación lo define ESTE alto, no lo que dura el
          video (el video avanza con el scroll): para hacerla más ágil, se achica acá. */}
      {/* `pointer-events-none`: la sección siguiente se adelanta con un margen negativo y este
          espacio quedaba ENCIMA del buscador de "Nuestras propiedades": se comía los clicks y
          el buscador "no andaba" (Nacho, 20/10). Es solo alto para scrollear, no recibe nada. */}
      <div ref={recorridoRef} aria-hidden className="pointer-events-none h-[90svh]" />
    </section>
  );
}
