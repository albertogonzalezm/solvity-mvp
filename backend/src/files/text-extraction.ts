import * as XLSX from 'xlsx';
// pdf-parse no trae tipos ESM-friendly del todo; se importa como función directa.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfParse = require('pdf-parse');

/**
 * Content-Type por extensión soportada. Un solo lugar para que la carga de
 * documentos (que sube el archivo original a Spaces) y la traducción de
 * documentos (que arma un archivo nuevo en el mismo formato) no se
 * desincronicen sobre qué extensión mapea a qué MIME type.
 */
export const CONTENT_TYPES: Record<string, string> = {
  txt: 'text/plain',
  csv: 'text/csv',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  pdf: 'application/pdf',
};

/**
 * Marca cada hoja de un .xlsx/.xls al extraer su texto. La traducción
 * (translation/workbook-rebuild.ts) reconstruye el archivo separando el
 * texto YA TRADUCIDO por este mismo marcador, así que `sheetMarker` (para
 * escribirlo) y `SHEET_MARKER_PATTERN` (para reconocerlo) están definidos
 * juntos a propósito — no hay dos lugares con el mismo formato escrito a
 * mano que se puedan desincronizar.
 */
export function sheetMarker(sheetName: string): string {
  return `--- Hoja: ${sheetName} ---`;
}

/** Reconoce una línea `sheetMarker(...)` en el texto traducido. Grupo 1 = nombre de la hoja. */
export const SHEET_MARKER_PATTERN = /^--- Hoja: (.+) ---$/gm;

export async function extractText(buffer: Buffer, extension: string): Promise<string> {
  switch (extension) {
    case 'txt':
    case 'csv':
      return buffer.toString('utf-8');

    case 'xlsx':
    case 'xls': {
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      return workbook.SheetNames.map((sheetName) => {
        const sheet = workbook.Sheets[sheetName];
        const csv = XLSX.utils.sheet_to_csv(sheet);
        return `${sheetMarker(sheetName)}\n${csv}`;
      }).join('\n\n');
    }

    case 'pdf': {
      const data = await pdfParse(buffer);
      return data.text as string;
    }

    default:
      throw new Error(`Extensión no soportada: ${extension}`);
  }
}
