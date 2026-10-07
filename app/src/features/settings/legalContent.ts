/**
 * Contenido de Política de privacidad y Términos de uso, como DATOS (fecha + secciones) en un solo archivo: fácil
 * de editar y de traducir. SON BORRADORES: un asesor legal debe revisarlos antes de publicar la app en una tienda
 * (ver docs/legal-pendiente.md). El marcador {{contacto}} se sustituye por el correo de soporte configurado.
 */
export interface LegalSection {
  heading: string;
  paragraphs: readonly string[];
}

export interface LegalDocument {
  title: string;
  /** "Última actualización" legible. */
  updated: string;
  intro: string;
  sections: readonly LegalSection[];
}

export const CONTACT_PLACEHOLDER = '{{contacto}}';

export const PRIVACY_POLICY: LegalDocument = {
  title: 'Política de privacidad',
  updated: '7 de octubre de 2026',
  intro:
    'Pigxel es una app de finanzas personales. Esta política explica qué información guardamos, para qué la usamos y qué control tienes sobre ella.',
  sections: [
    {
      heading: 'Qué información guardamos',
      paragraphs: [
        'Guardamos solo lo que tú registras en la app: tu nombre, tu nombre de usuario, tu correo electrónico y, si lo agregas, tu teléfono.',
        'También guardamos tus cuentas, categorías, movimientos (ingresos y gastos), suscripciones, objetivos de ahorro y tus ajustes (moneda, límite, notificaciones, apariencia e idioma).',
      ],
    },
    {
      heading: 'Para qué la usamos',
      paragraphs: [
        'Usamos tu información únicamente para mostrarte tus saldos, tu actividad y tus avisos, y para que puedas iniciar sesión y recuperar tu contraseña.',
        'No usamos tus datos para publicidad ni para crear perfiles de consumo.',
      ],
    },
    {
      heading: 'Dónde se almacena',
      paragraphs: [
        'Tus datos se almacenan en Supabase, un servicio de base de datos en la nube. Cada fila está protegida a nivel de usuario (RLS): solo tu cuenta puede leer y modificar tu información.',
        'Los avisos de suscripciones y objetivos se programan en tu propio dispositivo; no enviamos notificaciones desde un servidor.',
      ],
    },
    {
      heading: 'Con quién la compartimos',
      paragraphs: [
        'Pigxel no vende ni comparte tus datos con terceros. Solo el proveedor de infraestructura que aloja la base de datos procesa la información, bajo las medidas de seguridad descritas arriba.',
      ],
    },
    {
      heading: 'Lo que Pigxel no hace',
      paragraphs: [
        'Pigxel no mueve dinero real: no se conecta a bancos ni realiza transferencias o pagos. Los saldos son registros que tú llevas.',
        'Pigxel no convierte monedas: cambiar la moneda solo cambia el símbolo que ves.',
      ],
    },
    {
      heading: 'Tus derechos',
      paragraphs: [
        'Puedes consultar y corregir tu información en cualquier momento desde la app.',
        'Puedes descargar tus movimientos en un archivo de Excel desde Ajustes › Privacidad › Descargar movimientos.',
        'Puedes eliminar tu cuenta y todos tus datos desde Ajustes › Privacidad › Eliminar cuenta. Esta acción no se puede deshacer.',
      ],
    },
    {
      heading: 'Conservación',
      paragraphs: [
        'Conservamos tu información mientras tu cuenta exista. Al eliminarla, tus datos se borran de nuestra base de datos.',
      ],
    },
    {
      heading: 'Cambios a esta política',
      paragraphs: [
        'Si actualizamos esta política, cambiaremos la fecha de "Última actualización". Te recomendamos revisarla de vez en cuando.',
      ],
    },
    {
      heading: 'Contacto',
      paragraphs: [`Si tienes preguntas sobre tu privacidad, escríbenos a ${CONTACT_PLACEHOLDER}.`],
    },
  ],
};

export const TERMS_OF_USE: LegalDocument = {
  title: 'Términos de uso',
  updated: '7 de octubre de 2026',
  intro:
    'Al usar Pigxel aceptas estos términos. Léelos con calma: son cortos y están escritos para ser claros.',
  sections: [
    {
      heading: 'Uso personal',
      paragraphs: [
        'Pigxel es una herramienta de uso personal para llevar el control de tus ingresos, gastos, suscripciones y objetivos de ahorro. No está pensada para uso comercial ni para administrar dinero de terceros.',
      ],
    },
    {
      heading: 'Tu cuenta',
      paragraphs: [
        'Eres responsable de mantener la confidencialidad de tu contraseña y de la actividad que ocurra en tu cuenta.',
        'Debes proporcionar un correo válido y mantener tu información actualizada.',
      ],
    },
    {
      heading: 'Exactitud de lo que registras',
      paragraphs: [
        'Pigxel muestra la información que tú ingresas. Eres responsable de que tus cuentas, movimientos y montos sean correctos.',
        'Los saldos de Pigxel son registros personales y pueden no coincidir con los de tu banco.',
      ],
    },
    {
      heading: 'No es asesoría financiera',
      paragraphs: [
        'La información de la app (como la simulación de Consultar o los avisos del límite) es solo orientativa. No constituye asesoría financiera, contable, legal ni de inversión. Tus decisiones económicas son tuyas.',
      ],
    },
    {
      heading: 'Sin movimientos reales de dinero',
      paragraphs: [
        'Pigxel no realiza pagos, cobros ni transferencias. Una suscripción nunca se cobra sola: la app solo te avisa y tú registras el pago.',
      ],
    },
    {
      heading: 'Disponibilidad del servicio',
      paragraphs: [
        'Ofrecemos Pigxel "tal cual" y según disponibilidad. Podemos modificar, suspender o interrumpir funciones, y no garantizamos que el servicio esté libre de errores o interrupciones.',
        'Haz copias de tu información cuando la necesites: puedes descargar tus movimientos en Excel.',
      ],
    },
    {
      heading: 'Limitación de responsabilidad',
      paragraphs: [
        'En la medida permitida por la ley, Pigxel no será responsable por pérdidas derivadas del uso de la app o de la imposibilidad de usarla, incluidas decisiones tomadas con base en la información mostrada.',
      ],
    },
    {
      heading: 'Eliminar tu cuenta',
      paragraphs: [
        'Puedes eliminar tu cuenta y tus datos en cualquier momento desde Ajustes › Privacidad. Podemos suspender cuentas que se usen de forma abusiva.',
      ],
    },
    {
      heading: 'Cambios a los términos',
      paragraphs: [
        'Podemos actualizar estos términos. Cuando lo hagamos, cambiaremos la fecha de "Última actualización". Si sigues usando la app después de un cambio, aceptas los nuevos términos.',
      ],
    },
    {
      heading: 'Ley aplicable',
      paragraphs: ['Estos términos se rigen por las leyes de [país o jurisdicción por definir].'],
    },
    {
      heading: 'Contacto',
      paragraphs: [
        `Para cualquier consulta sobre estos términos, escríbenos a ${CONTACT_PLACEHOLDER}.`,
      ],
    },
  ],
};

/** Reemplaza el marcador de contacto; sin correo configurado usa un texto neutro. */
export function withContact(text: string, email: string | undefined): string {
  return text.replaceAll(CONTACT_PLACEHOLDER, email?.trim() || 'el correo de soporte de la app');
}
