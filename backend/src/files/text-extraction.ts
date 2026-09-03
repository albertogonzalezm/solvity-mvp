import * as XLSX from 'xlsx';
// pdf-parse no trae tipos ESM-friendly del todo; se importa como función directa.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfParse = require('pdf-parse');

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
        return `--- Hoja: ${sheetName} ---\n${csv}`;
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
