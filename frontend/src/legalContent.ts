/**
 * Textos legales. Cada sección es un párrafo. PENDIENTE: reemplazar por el
 * contenido oficial que entrega el equipo de SOLVITY.
 */
export const LEGAL_PAGES = {
  terminos: {
    title: 'Términos y condiciones',
    paragraphs: ['[Contenido pendiente: los Términos y condiciones de SOLVITY serán publicados aquí.]'],
  },
  privacidad: {
    title: 'Política de tratamiento de datos personales',
    paragraphs: [
      '[Contenido pendiente: la Política de tratamiento de datos personales (Ley 1581 de 2012) de SOLVITY será publicada aquí.]',
    ],
  },
} as const;

export type LegalPageId = keyof typeof LEGAL_PAGES;
