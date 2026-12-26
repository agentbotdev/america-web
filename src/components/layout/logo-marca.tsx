import { cn } from "@/lib/utils";

// El logo va como fondo CSS y no como <img>: así cuál se ve (el de siempre o el de fiestas) lo
// decide el CSS antes de pintar, el navegador baja solo ése y React no se entera. El tamaño lo
// pone quien lo usa; ver globals.css, "LOGO DE FIESTAS".
export function LogoMarca({
  variante,
  className,
  nombre,
}: {
  variante: "isotipo" | "completo";
  className?: string;
  /** Texto accesible. Sin él, el logo es decorativo. */
  nombre?: string;
}) {
  return (
    <span
      data-logo={variante}
      role={nombre ? "img" : undefined}
      aria-label={nombre}
      aria-hidden={nombre ? undefined : true}
      className={cn("block shrink-0 bg-contain bg-center bg-no-repeat", className)}
    />
  );
}
