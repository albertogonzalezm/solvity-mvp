/**
 * Parte un texto largo en fragmentos que quepan cómodamente en una sola
 * llamada al modelo. Corta preferentemente en límites de párrafo para no
 * romper frases a la mitad (una frase cortada se traduce peor).
 */
export function splitIntoChunks(text: string, maxChars: number): string[] {
  const chunks: string[] = [];
  let current = '';

  const flush = () => {
    if (current) chunks.push(current);
    current = '';
  };

  for (const piece of splitIntoPieces(text, maxChars)) {
    // +2 por el '\n\n' que se agrega al unir
    if (current && current.length + piece.length + 2 > maxChars) flush();
    current = current ? `${current}\n\n${piece}` : piece;
  }
  flush();

  return chunks;
}

/**
 * Devuelve los párrafos del texto, garantizando que ninguno supere maxChars.
 * Los párrafos gigantes (típico de PDFs sin saltos de línea limpios) se
 * parten primero por líneas y, en último caso, por caracteres.
 */
function splitIntoPieces(text: string, maxChars: number): string[] {
  const pieces: string[] = [];

  for (const paragraph of text.split(/\n{2,}/)) {
    const trimmed = paragraph.trim();
    if (!trimmed) continue;

    if (trimmed.length <= maxChars) {
      pieces.push(trimmed);
      continue;
    }

    let buffer = '';
    for (const line of trimmed.split('\n')) {
      for (const part of hardSplit(line, maxChars)) {
        if (buffer && buffer.length + part.length + 1 > maxChars) {
          pieces.push(buffer);
          buffer = part;
        } else {
          buffer = buffer ? `${buffer}\n${part}` : part;
        }
      }
    }
    if (buffer) pieces.push(buffer);
  }

  return pieces;
}

/** Último recurso: una sola línea más larga que el máximo permitido. */
function hardSplit(line: string, maxChars: number): string[] {
  if (line.length <= maxChars) return [line];

  const parts: string[] = [];
  for (let i = 0; i < line.length; i += maxChars) {
    parts.push(line.slice(i, i + maxChars));
  }
  return parts;
}
