// LOGO DE FIESTAS. Se vuelve solo al de siempre en esta fecha: 3 de enero de 2027 a las
// 00:00 de Argentina. Es el ÚNICO lugar donde está.
const FIN_LOGO_FIESTAS = Date.parse("2027-01-03T03:00:00Z");

// Corre en el <head>, antes del primer pintado. Decide el navegador y no el servidor porque las
// páginas quedan cacheadas: un HTML generado antes del corte se sigue viendo después.
// El resto es CSS (globals.css, "LOGO DE FIESTAS").
export const SCRIPT_LOGO_FIESTAS = `if(Date.now()<${FIN_LOGO_FIESTAS})document.documentElement.setAttribute("data-fiestas","")`;
