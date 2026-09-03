import * as XLSX from 'xlsx';
import { SHEET_MARKER_PATTERN } from '../files/text-extraction';

/**
 * Reconstruye un .xlsx/.xls a partir del texto traducido de un documento que
 * originalmente era una hoja de cálculo. `text-extraction.ts` había aplanado
 * cada hoja a CSV con un marcador (`sheetMarker`) antes del bloque de esa
 * hoja; acá se hace el camino inverso: se buscan esos marcadores en el texto
 * YA TRADUCIDO y cada bloque de CSV se vuelve a convertir en una hoja real.
 *
 * `XLSX.read(csv, { type: 'string' })` es el mismo parser de CSV que usa
 * la librería para escribir con `sheet_to_csv` — por eso el ida y vuelta es
 * consistente incluso con celdas que traen comas o comillas dentro
 * (verificado: "Bogotá, Colombia" y comillas escapadas sobreviven el
 * ciclo completo sin corromperse).
 *
 * Limitación conocida: el formato original (colores, fórmulas, fuentes) ya
 * se pierde en la extracción — esto solo reconstruye texto y estructura de
 * filas/columnas, que es lo único que sobrevivió hasta este punto.
 */
export function rebuildWorkbook(translatedText: string, bookType: 'xlsx' | 'xls'): Buffer {
  const sheets = splitIntoSheets(translatedText);
  const workbook = XLSX.utils.book_new();

  for (const { name, csv } of sheets) {
    const parsed = XLSX.read(csv, { type: 'string' });
    const sheet = parsed.Sheets[parsed.SheetNames[0]];
    XLSX.utils.book_append_sheet(workbook, sheet, sanitizeSheetName(name));
  }

  return XLSX.write(workbook, { type: 'buffer', bookType }) as Buffer;
}

interface SheetBlock {
  name: string;
  csv: string;
}

/**
 * Busca líneas "--- Hoja: <nombre> ---" en el texto traducido y agrupa todo
 * lo que viene después de cada una (hasta la siguiente, o el final) como el
 * CSV de esa hoja. Si el modelo no conservó ningún marcador — el prompt se
 * lo pide explícitamente, pero un LLM no lo garantiza al 100% — cae a tratar
 * el texto completo como una sola hoja, para no romper la traducción entera
 * por un detalle de formato.
 */
function splitIntoSheets(text: string): SheetBlock[] {
  // El patrón tiene la bandera 'g': cada matchAll necesita su propia
  // instancia (RegExp con /g/ guarda posición entre usos), por eso se clona.
  const markerPattern = new RegExp(SHEET_MARKER_PATTERN);
  const matches = [...text.matchAll(markerPattern)];

  if (matches.length === 0) {
    return [{ name: 'Hoja1', csv: text }];
  }

  const sheets: SheetBlock[] = [];
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    const name = match[1].trim();
    const contentStart = match.index! + match[0].length;
    const contentEnd = i + 1 < matches.length ? matches[i + 1].index! : text.length;
    const csv = text.slice(contentStart, contentEnd).trim();
    sheets.push({ name: name || `Hoja${i + 1}`, csv });
  }
  return sheets;
}

/**
 * Excel no acepta nombres de hoja de más de 31 caracteres ni con : \ / ? * [ ].
 * El nombre original ya era válido (venía de un .xlsx real); esto es una red
 * de seguridad por si el modelo lo alteró al "traducirlo".
 */
function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[:\\/?*[\]]/g, '').trim();
  const truncated = cleaned.slice(0, 31);
  return truncated || 'Hoja';
}
