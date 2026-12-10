import { useQuery } from "@tanstack/react-query";
import type {
  ContenidoDecalogo,
  ContenidoEquipo,
  ContenidoGlobal,
  ContenidoIdentidad,
  ContenidoInicio,
  ContenidoMercados,
  ContenidoPublicoResponse,
  ContenidoQueGestionamos,
  ContenidoQuienesSomos,
  ContenidoSeccion,
} from "@/types/api";

/**
 * Valores de respaldo del contenido editable.
 *
 * Se usan mientras carga la API, si la API falla, o para cualquier campo que nunca
 * se haya guardado desde el panel. Así el sitio nunca queda en blanco.
 * Un campo vacío ("") significa "no mostrar".
 *
 * Datos verificados: correo (pantalla de mantenimiento) y WhatsApp (botón flotante).
 * El horario es el que mostraba la página de Contactos: pendiente de confirmar con el cliente.
 */
export const CONTENIDO_GLOBAL_DEFAULT: ContenidoGlobal = {
  razon_social: "",
  nit: "",
  email: "contacto@gcallssas.com",
  telefono: "",
  telefono_secundario: "",
  whatsapp: "573208693786",
  direccion: "",
  ciudad: "",
  horario: "Lunes a viernes: 8:00 a. m. - 6:00 p. m.\nSábados: 9:00 a. m. - 1:00 p. m.\nDomingos: cerrado",
  linkedin: "",
  facebook: "",
  instagram: "",
};

/**
 * Página de inicio: textos originales del sitio. Las tarjetas de especialidades
 * enlazan a servicios del catálogo por su slug.
 */
export const CONTENIDO_INICIO_DEFAULT: ContenidoInicio = {
  hero_imagen: "",
  hero_antetitulo: "G-Calls S.A.S",
  hero_titulo: "Gestión Sostenible",
  hero_titulo_destacado: "Para el Futuro",
  hero_descripcion:
    "Expertos en cadena de abastecimiento, gestión ambiental, seguridad, salud ocupacional y responsabilidad social empresarial.",
  hero_boton_principal: "Conozca Más",
  hero_boton_secundario: "Contáctenos",
  especialidades_titulo: "Nuestras",
  especialidades_destacado: "Especialidades",
  especialidades_descripcion:
    "Soluciones integrales para transformar su empresa hacia la sostenibilidad y excelencia operacional.",
  especialidades: [
    {
      titulo: "Supply Chain Management",
      descripcion:
        "Soluciones integrales de clase mundial en la gestión estratégica de la cadena de abastecimiento, generando valor a nuestros clientes.",
      icono: "TrendingUp",
      servicio: "supply-chain-management",
    },
    {
      titulo: "Gestión Ambiental; Seguridad Industrial y Salud Ocupacional",
      descripcion:
        "Consultoría estratégica en servicios ambientales, seguridad industrial y salud ocupacional con soluciones completas y ejecutables.",
      icono: "Leaf",
      servicio: "gestion-ambiental-sostenibilidad",
    },
    {
      titulo: "Gestión del Talento Humano y Relaciones Industriales",
      descripcion:
        "Servicios integrales en la gestión del talento humano y relaciones industriales aplicando las mejores prácticas para su organización.",
      icono: "Users",
      servicio: "gestion-talento-humano",
    },
    {
      titulo: "Gestión Social y Responsabilidad Social Empresarial",
      descripcion:
        "Soluciones estratégicas en gestión social y RSE, acompañando a las organizaciones en sus áreas de influencia y partes interesadas.",
      icono: "Heart",
      servicio: "gestion-social-rse",
    },
    {
      titulo: "Gestión y Asesoría Legal en las líneas de Servicio Ofrecidas",
      descripcion:
        "Asesoría y orientación legal con calidad, ética y eficiencia en las líneas de servicio que ofrecemos siendo socialmente responsables.",
      icono: "Scale",
      servicio: "asesoria-legal",
    },
  ],
  cta_titulo: "¿Listo para Transformar su Empresa?",
  cta_descripcion:
    "Descubra cómo nuestras soluciones pueden impulsar la sostenibilidad y eficiencia de su organización.",
  cta_boton: "Solicite una Consulta",
};

/**
 * Identidad: vacío en todos los campos = se usan los logos e imágenes originales del
 * sitio (src/assets y public/favicon.png, public/og-image.jpg).
 */
export const CONTENIDO_IDENTIDAD_DEFAULT: ContenidoIdentidad = {
  logo: "",
  logo_pie: "",
  favicon: "",
  compartir: "",
};

/**
 * Nuestro Equipo: textos originales de la página. Sin personas de respaldo: las que
 * había eran de ejemplo (no reales), así que la cuadrícula queda oculta hasta que el
 * cliente agregue a su equipo desde el panel.
 */
export const CONTENIDO_EQUIPO_DEFAULT: ContenidoEquipo = {
  encabezado_antetitulo: "Nuestro Equipo",
  encabezado_titulo: "Expertos en Gestión",
  encabezado_destacado: "Sostenible",
  encabezado_descripcion:
    "Un equipo multidisciplinario con amplia experiencia en sostenibilidad, gestión ambiental y responsabilidad social empresarial. Unidos por un objetivo común: transformar empresas hacia un futuro más sostenible.",
  miembros: [],
  valores_titulo: "Nuestros Valores",
  valores_descripcion: "Los pilares que guían nuestro trabajo diario",
  valores: [
    { icono: "Award", titulo: "Excelencia", descripcion: "Nos comprometemos con los más altos estándares de calidad en cada proyecto" },
    { icono: "Target", titulo: "Resultados", descripcion: "Enfocados en generar impacto real y medible en cada organización" },
    { icono: "Heart", titulo: "Compromiso", descripcion: "Apasionados por la sostenibilidad y el futuro del planeta" },
  ],
  cta_titulo: "¿Listo para Trabajar con Nosotros?",
  cta_descripcion: "Contáctanos y descubre cómo podemos ayudar a tu empresa a alcanzar sus objetivos de sostenibilidad",
  cta_boton: "Contáctanos Ahora",
};

/**
 * Quiénes Somos: textos originales de la página (misión, visión, valor y método).
 * Los pasos se numeran en el sitio, por eso el título no lleva número ni dos puntos.
 */
export const CONTENIDO_QUIENES_SOMOS_DEFAULT: ContenidoQuienesSomos = {
  encabezado_titulo: "¿Transformamos su negocio?",
  encabezado_descripcion:
    "Combinamos experiencia sectorial, analítica avanzada e inteligencia artificial para diseñar e implementar soluciones a la medida que optimizan el desempeño, fortalecen la competitividad y generan resultados tangibles y sostenibles.",
  mision_titulo: "Nuestra Misión",
  mision:
    "Impulsamos la transformación sostenible de organizaciones de múltiples industrias, generando valor tangible mediante soluciones integrales en cadena de abastecimiento y gestión ambiental, laboral y legal, apalancadas en analítica avanzada, inteligencia artificial e innovación, para optimizar el desempeño, fortalecer la competitividad y asegurar un crecimiento responsable.",
  vision_titulo: "Nuestra Visión",
  vision:
    "Ser la firma líder en Colombia y América Latina en transformación sostenible y gestión integral del negocio, reconocida por integrar inteligencia artificial, analítica y mejores prácticas de clase mundial, para generar impacto medible y relaciones de largo plazo.",
  valor_titulo: "Cómo generamos valor",
  valor:
    "• Entendemos su negocio y sus retos\n• Analizamos datos con IA para identificar oportunidades\n• Diseñamos soluciones a la medida\n• Implementamos con foco en resultados\n• Aseguramos mejora continua",
  metodo_titulo: "Cómo lo hacemos",
  pasos: [
    {
      titulo: "Entendimiento estratégico",
      descripcion:
        "Analizamos a profundidad el negocio, su contexto y sus desafíos para identificar oportunidades reales de mejora y generación de valor.",
    },
    {
      titulo: "Diagnóstico basado en datos",
      descripcion:
        "Utilizamos analítica avanzada e inteligencia artificial para evaluar procesos, identificar riesgos y descubrir oportunidades de optimización.",
    },
    {
      titulo: "Diseño de soluciones a la medida",
      descripcion:
        "Estructuramos soluciones integrales alineadas con la estrategia del cliente, incorporando mejores prácticas de clase mundial.",
    },
    {
      titulo: "Implementación con impacto",
      descripcion: "Acompañamos la ejecución asegurando adopción, eficiencia operativa y resultados medibles.",
    },
    {
      titulo: "Seguimiento y mejora continua",
      descripcion: "Monitoreamos indicadores, ajustamos estrategias y garantizamos sostenibilidad en el tiempo.",
    },
  ],
};

/** Decálogo: textos originales. El sitio numera los principios (1., 2., 3.…). */
export const CONTENIDO_DECALOGO_DEFAULT: ContenidoDecalogo = {
  encabezado_titulo: "Así trabajamos con nuestros",
  encabezado_destacado: "clientes",
  encabezado_descripcion: "",
  principios: [
    { titulo: "Resultados medibles", descripcion: "Usamos datos e inteligencia artificial para generar impacto tangible." },
    { titulo: "Decisiones basadas en datos", descripcion: "Transformamos información en ventajas competitivas." },
    { titulo: "Innovación aplicada", descripcion: "Incorporamos IA y tecnologías emergentes en soluciones prácticas." },
    { titulo: "Cercanía estratégica", descripcion: "Trabajamos como aliados del negocio." },
    { titulo: "Excelencia operativa", descripcion: "Rigor técnico en cada entrega." },
    { titulo: "Sostenibilidad integral", descripcion: "Impacto ambiental, social y económico." },
    { titulo: "Ética y transparencia", descripcion: "Uso responsable de datos y tecnología." },
    { titulo: "Talento aumentado", descripcion: "Combinamos experiencia humana con capacidades de IA." },
    { titulo: "Mejora continua", descripcion: "Evolucionamos con aprendizaje constante." },
  ],
  boton_ver_todos: "Ver Todos los Principios",
  propuesta_titulo: "Propuesta de Valor",
  propuesta_texto:
    "Integramos experiencia consultiva con inteligencia artificial y analítica avanzada para diseñar e implementar soluciones que optimizan la cadena de abastecimiento, fortalecen la gestión integral del negocio y generan resultados medibles en eficiencia, cumplimiento y sostenibilidad.",
};

/** Nuestros Mercados: textos originales (sectores con su ícono, experiencia y recuadros). */
export const CONTENIDO_MERCADOS_DEFAULT: ContenidoMercados = {
  encabezado_titulo: "Industrias que Atendemos",
  encabezado_descripcion:
    "Trabajamos con organizaciones de sectores estratégicos, aportando soluciones especializadas que combinan experiencia, analítica e inteligencia artificial para optimizar su desempeño. Nuestra misión es impulsar la sostenibilidad y la responsabilidad corporativa en cada industria que servimos.",
  sectores: [
    { icono: "Droplets", titulo: "Oil & Gas", descripcion: "Optimización de operaciones, abastecimiento y cumplimiento regulatorio." },
    { icono: "Zap", titulo: "Energía", descripcion: "Eficiencia operativa, sostenibilidad y gestión de activos." },
    { icono: "Pickaxe", titulo: "Minería", descripcion: "Optimización de la cadena de suministro y gestión ambiental." },
    { icono: "Leaf", titulo: "Medio Ambiente y Sostenibilidad", descripcion: "Estrategias ESG, cumplimiento y gestión de impacto." },
    { icono: "Waves", titulo: "Agua y Saneamiento", descripcion: "Eficiencia operativa y gestión sostenible de recursos." },
    { icono: "Truck", titulo: "Transporte y Logística", descripcion: "Optimización de redes, costos y niveles de servicio." },
    { icono: "Building2", titulo: "Infraestructura", descripcion: "Gestión integral de proyectos y riesgos." },
    { icono: "Plane", titulo: "Aeropuertos", descripcion: "Eficiencia operativa, cumplimiento y experiencia del usuario." },
  ],
  capacidades_titulo: "Experiencia",
  capacidades_destacado: "Multisectorial",
  capacidades_descripcion:
    "Nuestra experiencia en diversos sectores nos permite ofrecer perspectivas únicas y soluciones innovadoras adaptadas a cada industria.",
  capacidades: [
    {
      titulo: "Alcance Nacional",
      texto:
        "Operamos en todo el país, brindando servicios de calidad con presencia local y estándares internacionales en cada proyecto que emprendemos.",
    },
    {
      titulo: "Proyección Internacional",
      texto:
        "Contamos con alianzas estratégicas internacionales que nos permiten incorporar las mejores prácticas globales en nuestras soluciones locales.",
    },
  ],
};

/** ¿Qué Gestionamos?: textos originales. Los servicios incluidos van uno por línea. */
export const CONTENIDO_QUE_GESTIONAMOS_DEFAULT: ContenidoQueGestionamos = {
  encabezado_titulo: "¿Qué Gestionamos?",
  encabezado_descripcion:
    "Ofrecemos servicios integrales en seis áreas clave para transformar su organización hacia la sostenibilidad y la excelencia operacional.",
  servicios: [
    {
      icono: "TrendingUp",
      titulo: "Gestión de Cadena de Abastecimiento",
      descripcion:
        "Optimización integral de procesos logísticos, planificación estratégica, reducción de costos operativos y mejora de la eficiencia en toda la cadena de valor.",
      items:
        "Diseño y optimización de redes logísticas\nGestión de inventarios y almacenes\nPlanificación de la demanda y suministro\nImplementación de tecnologías de trazabilidad",
    },
    {
      icono: "Leaf",
      titulo: "Gestión Ambiental",
      descripcion:
        "Desarrollo e implementación de sistemas de gestión ambiental, evaluación de impactos, programas de reducción de huella de carbono y economía circular.",
      items:
        "Estudios de impacto ambiental\nCertificaciones ISO 14001\nGestión de residuos y economía circular\nProgramas de eficiencia energética",
    },
    {
      icono: "Shield",
      titulo: "Seguridad Industrial",
      descripcion:
        "Implementación de sistemas de gestión de seguridad, identificación de riesgos, planes de prevención y cumplimiento de normativas de seguridad laboral.",
      items:
        "Evaluación de riesgos operacionales\nDiseño de protocolos de seguridad\nAuditorías de seguridad industrial\nPlanes de emergencia y contingencia",
    },
    {
      icono: "Heart",
      titulo: "Salud Ocupacional",
      descripcion:
        "Programas integrales de salud laboral, prevención de enfermedades ocupacionales, vigilancia epidemiológica y promoción del bienestar en el trabajo.",
      items:
        "Exámenes médicos ocupacionales\nProgramas de vigilancia epidemiológica\nEvaluación de riesgos ergonómicos\nPromoción de estilos de vida saludable",
    },
    {
      icono: "Users",
      titulo: "Responsabilidad Social Empresarial",
      descripcion:
        "Desarrollo de estrategias de RSE, programas de relacionamiento comunitario, voluntariado corporativo y medición de impacto social.",
      items:
        "Diseño de programas de RSE\nRelacionamiento con stakeholders\nMedición de impacto social\nReportes de sostenibilidad",
    },
    {
      icono: "FileCheck",
      titulo: "Consultoría y Auditoría",
      descripcion:
        "Servicios especializados de consultoría estratégica, auditorías de cumplimiento, diagnósticos organizacionales y planes de mejora continua.",
      items:
        "Auditorías de sistemas de gestión\nDiagnósticos organizacionales\nPlanes de mejora continua\nCapacitación y formación",
    },
  ],
  items_titulo: "Servicios Incluidos:",
  metodologia_titulo: "Nuestra",
  metodologia_destacado: "Metodología",
  metodologia_descripcion:
    "Aplicamos un enfoque sistemático y personalizado en cada proyecto, asegurando resultados medibles y sostenibles en el tiempo.",
  metodologia: [{ titulo: "Diagnóstico" }, { titulo: "Planificación" }, { titulo: "Implementación" }, { titulo: "Seguimiento" }],
};

/** Combina lo guardado con el respaldo, campo por campo (texto o listas). */
export function combinarConRespaldo<T extends object>(
  respaldo: T,
  datos: Partial<T> | undefined
): T {
  const resultado = { ...respaldo };
  if (!datos) return resultado;
  for (const clave of Object.keys(respaldo) as (keyof T)[]) {
    const valor = datos[clave];
    const esLista = Array.isArray(respaldo[clave]);
    if ((!esLista && typeof valor === "string") || (esLista && Array.isArray(valor))) {
      resultado[clave] = valor as T[keyof T];
    }
  }
  return resultado;
}

async function obtenerContenido<T>(seccion: ContenidoSeccion): Promise<Partial<T>> {
  const respuesta = await fetch(`/api/contenidos.php?seccion=${seccion}`);
  if (!respuesta.ok) {
    throw new Error(`No se pudo cargar el contenido (${respuesta.status}).`);
  }
  const json = (await respuesta.json()) as ContenidoPublicoResponse<T>;
  if (!json.success || !json.data) {
    throw new Error(json.message || "Respuesta inválida del servidor.");
  }
  return json.data.datos;
}

/** Clave de caché compartida entre el sitio público y el panel (para invalidar al guardar). */
export const claveContenido = (seccion: ContenidoSeccion) => ["contenido", seccion] as const;

/**
 * Contenido editable de una sección para el sitio público.
 * Siempre devuelve un objeto completo: si la API falla o falta un campo, usa el respaldo.
 */
export function useContenido<T extends object>(seccion: ContenidoSeccion, respaldo: T): T {
  const { data } = useQuery({
    queryKey: claveContenido(seccion),
    queryFn: () => obtenerContenido<T>(seccion),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  return combinarConRespaldo(respaldo, data);
}

/** Datos de contacto, horario, redes y WhatsApp. */
export const useContenidoGlobal = (): ContenidoGlobal =>
  useContenido("global", CONTENIDO_GLOBAL_DEFAULT);

/** Banner, especialidades y llamada final de la página de inicio. */
export const useContenidoInicio = (): ContenidoInicio =>
  useContenido("inicio", CONTENIDO_INICIO_DEFAULT);

/** Página Nuestro Equipo. */
export const useContenidoEquipo = (): ContenidoEquipo =>
  useContenido("equipo", CONTENIDO_EQUIPO_DEFAULT);

/** Página Quiénes Somos. */
export const useContenidoQuienesSomos = (): ContenidoQuienesSomos =>
  useContenido("quienes_somos", CONTENIDO_QUIENES_SOMOS_DEFAULT);

/** Página Decálogo. */
export const useContenidoDecalogo = (): ContenidoDecalogo =>
  useContenido("decalogo", CONTENIDO_DECALOGO_DEFAULT);

/** Página Nuestros Mercados. */
export const useContenidoMercados = (): ContenidoMercados =>
  useContenido("mercados", CONTENIDO_MERCADOS_DEFAULT);

/** Página ¿Qué Gestionamos? */
export const useContenidoQueGestionamos = (): ContenidoQueGestionamos =>
  useContenido("que_gestionamos", CONTENIDO_QUE_GESTIONAMOS_DEFAULT);

/** Logos e imágenes de marca. */
export const useContenidoIdentidad = (): ContenidoIdentidad =>
  useContenido("identidad", CONTENIDO_IDENTIDAD_DEFAULT);

// ── Utilidades de presentación ───────────────────────────────────────────────

/** Separa un texto multilínea en renglones no vacíos. */
export const lineas = (texto: string): string[] =>
  texto
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

/** Enlace tel: con solo dígitos y "+". */
export const enlaceTelefono = (telefono: string): string =>
  `tel:${telefono.replace(/(ext\.?|extensión).*$/i, "").replace(/[^\d+]/g, "")}`;

/** Enlace de WhatsApp a partir de los dígitos guardados. */
export const enlaceWhatsapp = (numero: string): string => `https://wa.me/${numero}`;

/** Dirección y ciudad en una sola línea. */
export const ubicacion = (c: Pick<ContenidoGlobal, "direccion" | "ciudad">): string =>
  [c.direccion, c.ciudad].filter(Boolean).join(", ");

/** Búsqueda de la dirección en Google Maps. */
export const enlaceMapa = (texto: string): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(texto)}`;
