// ═══════════════════════════════════════════════════════════════════════════════════════════
// LUGARES QUE EL BUSCADOR CONOCE AUNQUE NO HAYA NADA CARGADO AHÍ (02/01/2027)
//
// ⚠️ ESPEJO EXACTO: CRM `utils/lugares.ts` ⇄ web `src/lib/lugares.ts`. Lo usa buscador.ts.
//
// POR QUÉ: "lote en San Miguel" se corregía a "manuel" y "lote en Morón" mostraba los 35 lotes del
// país, porque el buscador solo sabía de los lugares con propiedades cargadas. Con esta lista sabe
// que Morón es un lugar y a cuántos kilómetros queda lo más parecido.
//
// Nombres y coordenadas: Georef, el servicio oficial de datos.gob.ar (partidos y localidades del
// Gran Buenos Aires, alrededores y la costa, barrios de la Ciudad) más algunas ciudades del país.
// Dos decimales de grado (1 km): alcanza para decir "a 4 km".
// ═══════════════════════════════════════════════════════════════════════════════════════════

const DATOS =
  "Abasto,-34.99,-58.09;Acasusso,-34.48,-58.5;Adolfo Alsina,-37.2,-63.06;Adolfo Gonzales Chaves,-38.03,-60.1;Adrogué,-34." +
  "8,-58.39;Aeropuerto Internacional Ezeiza,-34.79,-58.52;Agronomía,-34.59,-58.49;Aguas Verdes,-36.64,-56.69;Alberti,-35." +
  "03,-60.28;Aldo Bonzi,-34.71,-58.52;Alejandro Korn,-34.98,-58.38;Alejandro Petión,-34.98,-58.67;Almagro,-34.61,-58.42;A" +
  "lmirante Brown,-34.8,-58.38;Altamirano,-35.36,-58.15;América Unida,-34.88,-58.42;Ángel Etcheverry,-35.02,-58.08;Antoni" +
  "o Carboni,-35.2,-59.35;Arana,-35,-57.89;Área de Promoción El Triángulo,-34.46,-58.71;Área Reserva Cinturón Ecológico,-" +
  "34.68,-58.31;Arrecifes,-34.07,-60.11;Arroyo de la Cruz,-34.33,-59.11;Arturo Seguí,-34.89,-58.13;Atlántida,-37.85,-57.5" +
  "1;Avellaneda,-34.66,-58.36;Ayacucho,-37.15,-58.49;Azcuénaga,-34.37,-59.38;Azul,-36.78,-59.86;Bahía Blanca,-38.72,-62.2" +
  "7;Balcarce,-37.85,-58.26;Balneario Sauce Grande,-38.99,-61.21;Balvanera,-34.61,-58.4;Banco Provincia,-34.87,-57.85;Ban" +
  "field,-34.74,-58.39;Baradero,-33.81,-59.5;Bariloche,-41.13,-71.31;Barracas,-34.64,-58.37;Batán,-38.01,-57.71;Béccar,-3" +
  "4.46,-58.53;Belén de Escobar,-34.35,-58.79;Belgrano,-34.56,-58.46;Bella Vista,-34.57,-58.68;Benavídez,-34.41,-58.69;Be" +
  "nito Juárez,-37.67,-59.8;Berazategui,-34.76,-58.21;Berazategui Oeste,-34.78,-58.24;Berisso,-34.87,-57.88;Bernal,-34.71" +
  ",-58.28;Bernal Oeste,-34.73,-58.32;Billinghurst,-34.58,-58.57;Boca,-34.63,-58.36;Boedo,-34.63,-58.42;Bolívar,-36.3,-61" +
  ".15;Bosque Real,-34.59,-58.91;Bosques,-34.82,-58.23;Boulogne Sur Mer,-34.51,-58.57;Bragado,-35.12,-60.49;Brandsen,-35." +
  "22,-58.18;Burzaco,-34.83,-58.39;Caballito,-34.62,-58.44;Camet,-37.94,-57.55;Camet Norte,-37.82,-57.49;Campana,-34.14,-" +
  "58.88;Campo de Mayo,-34.56,-58.65;Canning,-34.86,-58.5;Cañuelas,-35.05,-58.76;Capitán Sarmiento,-34.17,-59.79;Carapach" +
  "ay,-34.53,-58.53;Cariló,-37.17,-56.9;Carlos Casares,-35.62,-61.37;Carlos Keen,-34.49,-59.22;Carlos Spegazzini,-34.91,-" +
  "58.59;Carlos Tejedor,-35.39,-62.42;Carlos Tomás Sourigues,-34.81,-58.22;Carmen de Areco,-34.38,-59.82;Caseros,-34.61,-" +
  "58.56;Castelar,-34.65,-58.65;Castelli,-36.09,-57.81;Chacabuco,-34.64,-60.47;Chacarita,-34.59,-58.45;Chapadmalal,-38.17" +
  ",-57.64;Chascomús,-35.57,-58.01;Chivilcoy,-34.9,-60.02;Churruca,-34.56,-58.62;City Bell,-34.87,-58.05;Ciudad de Buenos" +
  " Aires,-34.61,-58.37;Ciudad del Libertador General San Martín,-34.58,-58.54;Ciudad Evita,-34.72,-58.53;Ciudad Jardín E" +
  "l Libertador,-34.54,-58.59;Ciudad Jardín Lomas del Palomar,-34.6,-58.59;Ciudadela,-34.64,-58.54;Claraz,-37.89,-59.29;C" +
  "laypole,-34.8,-58.34;Coghlan,-34.56,-58.47;Colegiales,-34.58,-58.45;Colinas Verdes,-37.89,-57.82;Colón,-32.22,-58.14;C" +
  "omandante Nicanor Otamendi,-38.11,-57.84;Concordia,-31.39,-58.02;Constitución,-34.63,-58.39;Córdoba,-31.42,-64.18;Coro" +
  "nel Brandsen,-35.17,-58.24;Coronel de Marina Leonardo Rosales,-38.85,-61.84;Coronel Dorrego,-38.72,-61.29;Coronel Prin" +
  "gles,-37.99,-61.35;Coronel Suárez,-37.46,-61.93;Coronel Vidal,-37.45,-57.73;Corrientes,-27.47,-58.83;Cortines,-34.56,-" +
  "59.2;Costa Bonita,-38.56,-58.63;Crucesita,-34.67,-58.36;Cuartel V,-34.55,-58.81;Cucullú,-34.44,-59.36;Daireaux,-36.6,-" +
  "61.75;De la Canal,-37.13,-59.11;Del Viso,-34.48,-58.8;Dique Luján,-34.36,-58.69;Dock Sud,-34.65,-58.34;Dolores,-36.32," +
  "-57.68;Domselaar,-35.07,-58.29;Don Bosco,-34.7,-58.3;Don Orione,-34.82,-58.34;Don Torcuato Este,-34.49,-58.62;Don Torc" +
  "uato Oeste,-34.5,-58.63;Duggan,-34.21,-59.64;El Bolsón,-41.96,-71.53;El Carmen Este,-34.93,-57.89;El Carmen Oeste,-34." +
  "94,-57.88;El Casal,-37.83,-57.62;El Cazador,-34.31,-58.76;El Coyunco,-37.91,-57.75;El Jagüel,-34.83,-58.49;El Libertad" +
  "or,-34.56,-58.61;El Marquesado,-38.23,-57.75;El Palomar,-34.61,-58.6;El Pato,-34.88,-58.17;El Remanso,-34.39,-59.08;El" +
  " Retiro,-34.95,-57.99;El Taladro,-35.07,-58.87;El Talar,-34.46,-58.66;El Trapiche,-33.11,-66.06;El Tropezón,-34.95,-58" +
  ".27;Elvira,-35.24,-59.49;Ensenada,-34.86,-57.91;Escalada,-34.16,-59.11;Escobar,-34.35,-58.79;Estación Camet,-37.89,-57" +
  ".61;Estación Chapadmalal,-38.04,-57.71;Estanislao Severo Zeballos,-34.81,-58.24;Esteban Echeverría,-34.82,-58.47;Exalt" +
  "ación de la Cruz,-34.3,-59.16;Ezeiza,-34.85,-58.52;Ezpeleta,-34.75,-58.23;Ezpeleta Oeste,-34.76,-58.26;Fátima,-34.43,-" +
  "58.99;Florencio Varela,-34.8,-58.28;Florentino Ameghino,-34.85,-62.47;Flores,-34.63,-58.46;Floresta,-34.63,-58.48;Flor" +
  "ianópolis,-27.6,-48.55;Florida,-34.53,-58.49;Florida Oeste,-34.54,-58.52;Francisco Álvarez,-34.63,-58.86;Franklin,-34." +
  "61,-59.63;Frente Mar,-37.86,-57.51;Gambier,-34.94,-57.98;Gardey,-37.28,-59.36;Garín,-34.42,-58.74;General Alvarado,-38" +
  ".2,-58.07;General Alvear,-36.02,-60.01;General Arenales,-34.3,-61.31;General Belgrano,-35.77,-58.5;General Guido,-36.6" +
  "4,-57.79;General Hornos,-34.89,-58.92;General Juan Madariaga,-37,-57.14;General La Madrid,-37.25,-61.26;General Las He" +
  "ras,-34.93,-58.95;General Lavalle,-36.41,-56.94;General Pacheco,-34.45,-58.63;General Paz,-35.47,-58.39;General Pinto," +
  "-34.76,-61.89;General Pirán,-37.28,-57.77;General Pueyrredón,-37.97,-57.74;General Rodríguez,-34.61,-58.95;General San" +
  " Martín,-34.58,-58.54;General Viamonte,-35,-61.05;General Villegas,-35.03,-63.02;Gerli,-34.68,-58.37;Glew,-34.89,-58.3" +
  "8;Gobernador Castro,-33.66,-59.87;Gobernador Julio A. Costa,-34.81,-58.3;Gobernador Udaondo,-35.3,-58.6;Gómez,-35.07,-" +
  "58.17;González Catán,-34.77,-58.64;Gowland,-34.65,-59.35;Grand Bourg,-34.49,-58.73;Gregorio de Laferrere,-34.75,-58.59" +
  ";Gualeguaychú,-33.01,-58.52;Guaminí,-37.01,-62.42;Guernica,-34.92,-58.38;Guillermo Enrique Hudson,-34.79,-58.15;Haedo," +
  "-34.64,-58.59;Hipólito Yrigoyen,-36.26,-61.66;Hurlingham,-34.59,-58.64;Ingeniero Adolfo Sourdeaux,-34.5,-58.66;Ingenie" +
  "ro Juan Allan,-34.87,-58.2;Ingeniero Maschwitz,-34.39,-58.74;Ingeniero Pablo Nogués,-34.49,-58.71;Irineo Portela,-33.9" +
  "8,-59.67;Isidro Casanova,-34.71,-58.59;Isla Santiago,-34.85,-57.89;Ituzaingó,-34.66,-58.67;Ituzaingó Centro,-34.65,-58" +
  ".67;Ituzaingó Sur,-34.66,-58.67;Jeppener,-35.28,-58.2;Joaquín Gorina,-34.91,-58.04;Jorge Born,-34.7,-59.32;José C. Paz" +
  ",-34.52,-58.76;José Hernández,-34.9,-58.01;José Ingenieros,-34.62,-58.54;José Juan Almeyra,-34.92,-59.54;José María Ez" +
  "eiza,-34.85,-58.52;José Mármol,-34.79,-58.37;José Melchor Romero,-34.95,-58.04;Juan María Gutiérrez,-34.83,-58.18;Juan" +
  " N. Fernández,-38.01,-59.26;Junín,-34.59,-60.95;La Armonía,-37.77,-57.63;La Baliza,-37.77,-57.45;La Caleta,-37.78,-57." +
  "46;La Capilla,-34.93,-58.26;La Choza,-34.78,-59.11;La Costa,-36.7,-56.72;La Cumbre,-34.92,-58;La Gloria,-37.93,-57.78;" +
  "La Lonja,-34.45,-58.85;La Lucila,-34.5,-58.49;La Matanza,-34.68,-58.56;La Plata,-34.92,-57.95;La Reja,-34.64,-58.83;La" +
  " Tablada,-34.69,-58.53;La Unión,-34.88,-58.54;Lago Puelo,-42.06,-71.6;Laguna de Lobos,-35.27,-59.14;Lanús,-34.71,-58.3" +
  "9;Lanús Este,-34.71,-58.37;Lanús Oeste,-34.7,-58.4;Laprida,-37.54,-60.8;Las Casuarinas,-34.56,-59.18;Las Flores,-36.01" +
  ",-59.1;Las Golondrinas,-35,-58.13;Las Malvinas,-34.93,-58;Las Marianas,-35.05,-59.51;Las Praderas,-34.52,-59.09;Las Qu" +
  "intas,-34.93,-58.02;Las Toninas,-36.49,-56.7;Leandro N. Alem,-34.52,-61.39;Lezama,-35.85,-57.89;Lezica y Torrezuri,-34" +
  ".59,-59.06;Libertad,-34.7,-58.69;Lima,-34.04,-59.2;Lincoln,-34.87,-61.53;Liniers,-34.64,-58.52;Lisandro de la Torre y " +
  "Santa Marta,-34.91,-58.71;Lisandro Olmos,-35,-58.05;Llavallol,-34.79,-58.43;Lobería,-38.16,-58.78;Lobos,-35.19,-59.1;L" +
  "oma Hermosa,-34.57,-58.6;Loma Verde,-34.33,-58.85;Lomas de Zamora,-34.76,-58.4;Lomas del Mirador,-34.67,-58.53;Longcha" +
  "mps,-34.86,-58.39;Los Bosquecitos,-35.1,-58.18;Los Cachorros,-34.42,-58.79;Los Cardales,-34.31,-58.98;Los Hornos,-34.9" +
  "6,-57.98;Los Pioneros,-34.25,-58.96;Los Polvorines,-34.5,-58.69;Los Talas,-34.91,-57.78;Lucila del Mar,-36.66,-56.68;L" +
  "uis Guillón,-34.8,-58.45;Luján,-34.57,-59.11;Magdalena,-35.08,-57.52;Maipú,-36.86,-57.88;Malvinas Argentinas,-34.49,-5" +
  "8.7;Manuel B. Gonnet,-34.88,-58.01;Manzanares,-34.45,-59.01;Manzone,-34.51,-58.86;Maquinista F. Savio Este,-34.4,-58.7" +
  "8;Maquinista F. Savio Oeste,-34.41,-58.78;Mar Azul,-37.34,-57.03;Mar Chiquita,-37.75,-57.43;Mar de Ajó,-36.73,-56.68;M" +
  "ar de Ajó - San Bernardo,-36.7,-56.68;Mar de Ajó Norte,-36.72,-56.68;Mar de Cobo,-37.78,-57.45;Mar de las Pampas,-37.3" +
  "3,-57.02;Mar del Plata,-38.01,-57.54;Mar del Sur,-38.34,-57.99;Mar del Tuyú,-36.57,-56.69;Marcos Paz,-34.78,-58.84;Mar" +
  "ía Ignacia,-37.4,-59.51;Mariano Acosta,-34.72,-58.8;Martín Coronado,-34.58,-58.6;Martínez,-34.49,-58.5;Mataderos,-34.6" +
  "6,-58.5;Matheu,-34.39,-58.83;Mechongué,-38.15,-58.23;Mendoza,-32.89,-68.84;Mercedes,-34.65,-59.43;Merlo,-34.67,-58.73;" +
  "Ministro Rivadavia,-34.84,-58.36;Miramar,-38.27,-57.84;Monserrat,-34.61,-58.38;Monte,-35.51,-58.77;Monte Castro,-34.62" +
  ",-58.51;Monte Chingolo,-34.73,-58.35;Monte Grande,-34.82,-58.47;Monte Hermoso,-38.99,-61.29;Montevideo,-34.9,-56.16;Mo" +
  "rabo,-34.56,-58.94;Moreno,-34.65,-58.79;Morón,-34.65,-58.62;Munro,-34.53,-58.53;Muñiz,-34.55,-58.7;Navarro,-35.01,-59." +
  "28;Necochea,-38.57,-58.73;Necochea - Quequén,-38.55,-58.74;Neuquén,-38.95,-68.06;Nicanor Olivera,-38.28,-59.2;Nueva Po" +
  "mpeya,-34.65,-58.42;Nuñez,-34.55,-58.46;Obligado,-33.6,-59.82;Olavarría,-36.89,-60.32;Oliden,-35.18,-57.95;Olivera,-34" +
  ".63,-59.26;Olivos,-34.51,-58.48;Open Door,-34.49,-59.08;Ostende,-37.13,-56.87;Pablo Podestá,-34.58,-58.61;Palermo,-34." +
  "58,-58.42;Parada Orlando,-34.33,-59.08;Parada Robles,-34.37,-59.12;Parada Robles - Pavón,-34.38,-59.12;Paraná,-31.73,-" +
  "60.53;Parque Avellaneda,-34.65,-58.48;Parque Chacabuco,-34.64,-58.44;Parque Chas,-34.58,-58.48;Parque General San Mart" +
  "ín,-34.57,-58.59;Parque Las Acacias,-35.1,-58.28;Parque Patricios,-34.64,-58.41;Paso del Rey,-34.65,-58.76;Patagones,-" +
  "40.2,-62.85;Paternal,-34.6,-58.47;Pavón,-34.39,-59.03;Pehuajó,-35.81,-61.9;Pellegrini,-36.27,-63.16;Pereyra,-34.84,-58" +
  ".09;Pergamino,-33.89,-60.57;Pila,-36,-58.14;Pilar,-34.46,-58.91;Pinamar,-37.11,-56.86;Piñeyro,-34.67,-58.39;Plátanos,-" +
  "34.78,-58.17;Playa Dorada,-37.87,-57.52;Plomer,-34.79,-59.03;Pontevedra,-34.75,-58.7;Posadas,-27.37,-55.9;Potrero de l" +
  "os Funes,-33.22,-66.23;Presidente Derqui,-34.49,-58.84;Presidente Perón,-34.92,-58.38;Puán,-37.55,-62.77;Pueblo Doyle," +
  "-33.9,-59.82;Puerto Madero,-34.61,-58.36;Puerto Madryn,-42.77,-65.04;Punta del Este,-34.95,-54.93;Punta Indio,-35.27,-" +
  "57.25;Punta Lara,-34.81,-57.98;Punta Mogotes,-38.07,-57.55;Quequén,-38.57,-58.71;Quilmes,-34.72,-58.25;Quilmes Oeste,-" +
  "34.75,-58.3;Rafael Calzada,-34.8,-58.36;Rafael Castillo,-34.71,-58.63;Ramallo,-33.49,-60;Ramón Santamarina,-38.45,-59." +
  "33;Ramos Mejía,-34.65,-58.56;Ranelagh,-34.79,-58.2;Rauch,-36.77,-59.09;Recoleta,-34.59,-58.4;Remedios de Escalada,-34." +
  "57,-58.62;Remedios de Escalada de San Martín,-34.73,-58.4;Resistencia,-27.45,-58.99;Retiro,-34.59,-58.38;Ricardo Rojas" +
  ",-34.46,-58.68;Rincón de Milberg,-34.41,-58.6;Ringuelet,-34.88,-57.99;Río Tala,-33.77,-59.64;Rivadavia,-35.58,-63.09;R" +
  "oberto de Vicenzo,-34.43,-58.77;Rojas,-34.2,-60.73;Roque Pérez,-35.4,-59.33;Rosario,-32.95,-60.64;Rufino de Elizalde,-" +
  "34.96,-57.95;Saavedra,-37.76,-62.35;Sáenz Peña,-34.6,-58.53;Saladillo,-35.68,-59.7;Salliqueló,-36.75,-62.96;Salta,-24." +
  "79,-65.41;Salto,-34.29,-60.25;Salvador María,-35.3,-59.17;Samborombón,-35.22,-58.28;San Andrés de Giles,-34.44,-59.45;" +
  "San Antonio de Areco,-34.24,-59.47;San Antonio de Padua,-34.66,-58.7;San Bernardo,-36.69,-56.68;San Cayetano,-38.35,-5" +
  "9.61;San Clemente del Tuyú,-36.35,-56.73;San Cristóbal,-34.62,-58.4;San Fernando,-34.44,-58.56;San Francisco Solano,-3" +
  "4.79,-58.32;San Isidro,-34.47,-58.51;San José,-34.76,-58.34;San Juan Bautista,-34.81,-58.28;San Justo,-34.68,-58.56;Sa" +
  "n Luis,-33.3,-66.34;San Martín de los Andes,-40.16,-71.35;San Miguel,-34.54,-58.71;San Nicolás,-34.6,-58.38;San Pedro," +
  "-33.68,-59.66;San Rafael,-34.62,-68.33;San Telmo,-34.62,-58.37;San Vicente,-35.03,-58.42;Santa Clara del Mar,-37.84,-5" +
  "7.5;Santa Coloma,-34.06,-59.56;Santa Elena,-37.86,-57.52;Santa Fe,-31.63,-60.7;Santa Lucía,-33.88,-59.87;Santa Paula,-" +
  "37.93,-57.68;Santa Rosa,-34.96,-58.73;Santa Teresa,-34.44,-58.75;Santa Teresita,-36.54,-56.69;Santa Teresita - Mar del" +
  " Tuyú,-36.58,-56.69;Santos Lugares,-34.6,-58.54;Sarandí,-34.68,-58.35;Sierra de los Padres,-37.95,-57.78;Solís,-34.3,-" +
  "59.32;Suipacha,-34.77,-59.69;Tandil,-37.33,-59.14;Tapalqué,-36.36,-60.03;Tapiales,-34.7,-58.51;Temperley,-34.77,-58.39" +
  ";Tigre,-34.42,-58.58;Tolosa,-34.89,-57.97;Tordillo,-36.39,-57.27;Tornquist,-38.1,-62.22;Torres,-34.43,-59.13;Tortuguit" +
  "as,-34.49,-58.78;Transradio,-34.88,-58.08;Trenque Lauquen,-35.97,-62.73;Tres Arroyos,-38.38,-60.28;Tres de Febrero,-34" +
  ".6,-58.56;Tres Lomas,-36.46,-62.86;Tristán Suárez,-34.89,-58.57;Troncos del Talar,-34.45,-58.61;Trujui,-34.59,-58.76;T" +
  "ucumán,-26.81,-65.22;Turdera,-34.79,-58.41;Universitario,-34.9,-57.92;Uribelarrea,-35.12,-58.89;Va.María Irene de los " +
  "Remedios Escalada,-34.56,-58.59;Va.Marqués Alejandro María de Aguado,-34.56,-58.54;Valentín Alsina,-34.67,-58.41;Valer" +
  "ia del Mar,-37.15,-56.88;Vélez Sarsfield,-34.63,-58.49;Versalles,-34.63,-58.52;Vicente Casares,-34.97,-58.65;Vicente L" +
  "ópez,-34.53,-58.47;Victoria,-34.45,-58.54;Villa Adelina,-34.52,-58.55;Villa Alsina,-33.91,-59.39;Villa Argüello,-34.91" +
  ",-57.92;Villa Astolfi,-34.49,-58.88;Villa Ayacucho,-34.59,-58.55;Villa Ballester,-34.55,-58.56;Villa Bernardo Monteagu" +
  "do,-34.59,-58.54;Villa Bosch,-34.59,-58.57;Villa Brown,-34.87,-58.28;Villa Carlos Paz,-31.42,-64.5;Villa Catela,-34.89" +
  ",-57.95;Villa Centenario,-34.73,-58.43;Villa Chacabuco,-34.58,-58.53;Villa Coronel José M. Zapiola,-34.56,-58.58;Villa" +
  " Crespo,-34.6,-58.44;Villa de Mayo,-34.51,-58.68;Villa de Merlo,-32.34,-65.01;Villa del Parque,-34.61,-58.49;Villa Dev" +
  "oto,-34.6,-58.51;Villa Dolores,-34.88,-57.87;Villa Domínico,-34.69,-58.33;Villa Eduardo Madero,-34.69,-58.49;Villa Eli" +
  "sa,-34.85,-58.09;Villa Elvira,-34.94,-57.92;Villa España,-34.78,-58.2;Villa Espil,-34.51,-59.34;Villa Fiorito,-34.71,-" +
  "58.44;Villa Flandria Norte,-34.57,-59.18;Villa Flandria Sur,-34.6,-59.18;Villa Garibaldi,-35,-57.86;Villa General Anto" +
  "nio J. de Sucre,-34.55,-58.57;Villa General Eugenio Necochea,-34.51,-58.58;Villa General José Tomás Guido,-34.55,-58.5" +
  "7;Villa General Juan G. Las Heras,-34.56,-58.56;Villa General Mitre,-34.61,-58.47;Villa Gesell,-37.26,-56.97;Villa Gob" +
  "ernador Udadondo,-34.62,-58.7;Villa Godoy Cruz,-34.54,-58.58;Villa Granaderos de San Martín,-34.55,-58.53;Villa Gregor" +
  "ia Matorras,-34.54,-58.55;Villa Independencia,-34.88,-57.86;Villa José León Suárez,-34.53,-58.58;Villa Juan Martín de " +
  "Pueyrredón,-34.57,-58.56;Villa La Angostura,-40.76,-71.64;Villa La Florida,-34.77,-58.29;Villa Lía,-34.12,-59.43;Villa" +
  " Libertad,-34.58,-58.56;Villa Lugano,-34.68,-58.48;Villa Luro,-34.64,-58.5;Villa Luzuriaga,-34.66,-58.58;Villa Lynch,-" +
  "34.59,-58.52;Villa Maipú,-34.57,-58.52;Villa Martelli,-34.55,-58.51;Villa Moll,-35.08,-59.65;Villa Montoro,-34.96,-57." +
  "9;Villa Nueva,-34.9,-57.91;Villa Ortúzar,-34.58,-58.47;Villa Parque Girado,-35.63,-58.01;Villa Parque Presidente Figue" +
  "roa Alcorta,-34.59,-58.53;Villa Parque San Lorenzo,-34.56,-58.53;Villa Parque Sicardi,-34.99,-57.86;Villa Porteña,-34." +
  "89,-57.9;Villa Progreso,-34.92,-57.9;Villa Pueyrredón,-34.58,-58.5;Villa Raffo,-34.61,-58.53;Villa Real,-34.62,-58.53;" +
  "Villa Riachuelo,-34.69,-58.47;Villa Rosa,-34.42,-58.87;Villa Ruiz,-34.43,-59.26;Villa San Andrés,-34.57,-58.54;Villa S" +
  "an Carlos,-34.88,-57.87;Villa San Luis,-34.86,-58.27;Villa Santa Rita,-34.62,-58.48;Villa Santa Rosa,-34.84,-58.28;Vil" +
  "la Santos Tesei,-34.62,-58.64;Villa Sarmiento,-34.63,-58.57;Villa Soldati,-34.66,-58.44;Villa Urquiza,-34.57,-58.49;Vi" +
  "lla Vatteone,-34.83,-58.27;Villa Yapeyú,-34.57,-58.55;Villa Zula,-34.88,-57.84;Villarino,-39.13,-62.72;Virrey del Pino" +
  ",-34.84,-58.65;Virreyes,-34.45,-58.55;Vivoratá,-37.66,-57.67;Wilde,-34.7,-58.32;William C. Morris,-34.58,-58.66;Zárate" +
  ",-34.1,-59.03;Zelaya,-34.37,-58.87";

/** [nombre como se muestra, latitud, longitud]. */
export const LUGARES_CONOCIDOS: [string, number, number][] = DATOS.split(";").map((f) => {
  const [nombre, lat, lng] = f.split(",");
  return [nombre, Number(lat), Number(lng)];
});

/** Cómo le dice la gente → cómo se llama. Las dos partes ya normalizadas (sin tildes ni signos). */
export const ALIAS_LUGARES: Record<string, string> = {
  caba: "capital federal", capital: "capital federal", "capitan federal": "capital federal",
  "ciudad autonoma de buenos aires": "capital federal", "ciudad de buenos aires": "capital federal",
  rodriguez: "general rodriguez", derqui: "presidente derqui", alvarez: "francisco alvarez",
  "alvarez moreno": "francisco alvarez", leloir: "parque leloir", udaondo: "villa udaondo",
  luzuriaga: "villa luzuriaga", ramos: "ramos mejia", reja: "la reja", "paso rey": "paso del rey",
  mardel: "mar del plata", mdq: "mar del plata", mdp: "mar del plata", gesell: "villa gesell",
  varela: "florencio varela", jcp: "jose c paz", malvinas: "malvinas argentinas",
  "san martin buenos aires": "general san martin", "carlos paz": "villa carlos paz", floripa: "florianopolis",
  valeria: "valeria del mar", brasil: "santa catarina",
};

/** Zonas: "casa en zona oeste", "algo en la costa". Partidos ya normalizados. */
export const REGIONES: { nombre: string; alias: string[]; partidos: string[] }[] = [
  { nombre: "Zona Oeste", alias: ["zona oeste", "gba oeste", "gran buenos aires oeste"],
    partidos: ["moreno", "merlo", "moron", "ituzaingo", "hurlingham", "tres de febrero", "la matanza", "ramos mejia", "general rodriguez", "marcos paz", "lujan"] },
  { nombre: "Zona Norte", alias: ["zona norte", "gba norte", "gran buenos aires norte"],
    partidos: ["pilar", "presidente derqui", "escobar", "tigre", "san fernando", "san isidro", "vicente lopez", "san miguel", "jose c paz", "malvinas argentinas", "general san martin", "exaltacion de la cruz", "campana", "zarate"] },
  { nombre: "Zona Sur", alias: ["zona sur", "gba sur", "gran buenos aires sur"],
    partidos: ["avellaneda", "lanus", "lomas de zamora", "quilmes", "berazategui", "florencio varela", "almirante brown", "esteban echeverria", "ezeiza", "canuelas", "san vicente", "presidente peron", "la plata", "berisso", "ensenada"] },
  { nombre: "la costa", alias: ["costa atlantica", "la costa", "costa", "la playa", "playa"],
    partidos: ["costa atlantica", "de la costa", "la costa", "las toninas", "san clemente del tuyu", "pinamar", "villa gesell", "mar chiquita", "mar del plata", "general pueyrredon", "general alvarado", "miramar", "necochea", "monte hermoso"] },
];
