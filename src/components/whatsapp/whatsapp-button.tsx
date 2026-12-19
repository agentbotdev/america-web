import { cn } from "@/lib/utils";
import { waLink } from "@/lib/whatsapp";

// Botón/ enlace a WhatsApp con mensaje precargado. Reutilizable en todos lados:
// cards, ficha, header, flotante. Server-compatible (es un <a>).

function WhatsappGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M.057 24l1.687-6.163a11.867 11.867 0 01-1.587-5.946C.16 5.335 5.495 0 12.05 0a11.817 11.817 0 018.413 3.488 11.824 11.824 0 013.48 8.414c-.003 6.557-5.338 11.892-11.893 11.892a11.9 11.9 0 01-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884a9.86 9.86 0 001.51 5.26l-.999 3.648 3.978-1.04zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
    </svg>
  );
}

interface WhatsappButtonProps {
  numero: string;
  mensaje: string;
  label?: string;
  variant?: "solid" | "outline" | "ghost";
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
  className?: string;
}

export function WhatsappButton({
  numero,
  mensaje,
  label = "Consultar por WhatsApp",
  variant = "solid",
  size = "md",
  fullWidth,
  className,
}: WhatsappButtonProps) {
  // El CTA de WhatsApp es la acción más importante del sitio: es por donde entra
  // el lead. El cliente marcó que en el celular se veía "muy finito" de altura.
  // `md` sube de 44px a 52px y `lg` de 52 a 56. No es sólo estética: un botón
  // más alto es más difícil de errar con el pulgar, y éste es EL botón que no
  // se puede errar. `sm` queda igual — se usa en la barra del header, donde
  // convive con otros controles y crecer descolocaría la fila.
  // `min-h` y no `h` fija: en anchos intermedios el label largo baja a dos
  // líneas y con altura fija el texto se salía del botón (visto en la ficha
  // a ~800px). Con min-h el botón crece lo que haga falta.
  const sizes = {
    sm: "min-h-9 px-3 py-1.5 text-sm gap-1.5",
    md: "min-h-13 px-5 py-2 text-sm gap-2",
    lg: "min-h-14 px-7 py-2.5 text-base gap-2.5",
  };
  const variants = {
    solid:
      "bg-whatsapp text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_10px_22px_-12px_rgba(20,166,79,0.6)] hover:brightness-95",
    outline:
      "border border-whatsapp/40 bg-white/50 text-whatsapp hover:bg-whatsapp/10",
    ghost: "text-whatsapp hover:bg-whatsapp/10",
  };
  return (
    <a
      href={waLink(numero, mensaje)}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        // `rounded-md` (≈5px): rectangular con canto suave — el lenguaje sobrio
        // del restyling 2026-09. La pastilla redonda era parte del look "app".
        "inline-flex items-center justify-center rounded-md font-semibold transition-all active:scale-[0.98]",
        sizes[size],
        variants[variant],
        fullWidth && "w-full",
        className,
      )}
    >
      <WhatsappGlyph className={size === "lg" ? "size-5" : "size-4"} />
      {label}
    </a>
  );
}
