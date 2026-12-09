import zlib from 'zlib';

export interface LocalTextExtractionResult {
  fileKind: 'pdf' | 'csv' | 'txt' | 'image';
  text: string | null;
  reason?: 'image_binary' | 'no_selectable_text' | 'encrypted_pdf';
}

const MAX_EXTRACTED_CHARS = 120_000;
const MIN_MEANINGFUL_CHARS = 30;

function decodePdfLiteralString(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[++i];
      if (next === 'n') out += '\n';
      else if (next === 'r') out += '\r';
      else if (next === 't') out += '\t';
      else if (next === 'b') out += '\b';
      else if (next === 'f') out += '\f';
      else if (next === '(' || next === ')' || next === '\\') out += next;
      else if (/[0-7]/.test(next)) {
        // Octal character escape (up to 3 octal digits, common for French accents in Latin-1 PDFs)
        let oct = next;
        while (oct.length < 3 && i + 1 < raw.length && /[0-7]/.test(raw[i + 1])) {
          oct += raw[++i];
        }
        out += String.fromCharCode(parseInt(oct, 8));
      } else {
        out += next;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function decodePdfHexString(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  if (clean.length < 2) return '';
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  const bytes = Buffer.from(padded, 'hex');
  // UTF-16BE BOM: FE FF
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return out;
  }
  return bytes.toString('latin1');
}

function extractTextFromPdfContentStream(content: string): string {
  const lines: string[] = [];
  let currentLine = '';

  const flushLine = () => {
    const trimmed = currentLine.replace(/\s+/g, ' ').trim();
    if (trimmed) lines.push(trimmed);
    currentLine = '';
  };

  // Walk BT ... ET text blocks
  let cursor = 0;
  while (cursor < content.length) {
    const btIdx = content.indexOf('BT', cursor);
    if (btIdx === -1) break;
    const etIdx = content.indexOf('ET', btIdx + 2);
    if (etIdx === -1) break;

    const block = content.slice(btIdx + 2, etIdx);
    cursor = etIdx + 2;

    let i = 0;
    while (i < block.length) {
      const ch = block[i];
      if (ch === '(') {
        // Parse balanced PDF literal string (...)
        let depth = 1;
        let j = i + 1;
        while (j < block.length && depth > 0) {
          if (block[j] === '\\') {
            j += 2;
            continue;
          }
          if (block[j] === '(') depth++;
          else if (block[j] === ')') depth--;
          j++;
        }
        const inner = block.slice(i + 1, j - 1);
        currentLine += decodePdfLiteralString(inner);
        i = j;
        continue;
      }

      if (ch === '<' && block[i + 1] !== '<') {
        const end = block.indexOf('>', i + 1);
        if (end !== -1) {
          const hex = block.slice(i + 1, end);
          if (/^[0-9a-fA-F\s]+$/.test(hex)) {
            currentLine += decodePdfHexString(hex);
          }
          i = end + 1;
          continue;
        }
      }

      // Line positioning operators (Td, TD, T*, Tm, ') trigger line breaks
      if (
        (ch === 'T' && (block[i + 1] === 'd' || block[i + 1] === 'D' || block[i + 1] === '*' || block[i + 1] === 'm')) ||
        ch === "'"
      ) {
        if (currentLine.trim()) {
          flushLine();
        }
        i += ch === "'" ? 1 : 2;
        continue;
      }

      i++;
    }
    flushLine();
  }

  return lines.join('\n');
}

/**
 * Lightweight, zero-dependency PDF text-layer extractor.
 * Decompresses FlateDecode streams via Node's built-in `zlib` and parses PDF text
 * operators (Tj/TJ/Td). Returns `null` for scanned/image-only or encrypted PDFs so
 * the caller escalates seamlessly to Tier 2 multimodal LLM extraction.
 */
export function extractTextFromPdfBuffer(buffer: Buffer): {
  text: string | null;
  reason?: 'no_selectable_text' | 'encrypted_pdf';
} {
  const latin = buffer.toString('latin1');
  if (latin.includes('/Encrypt')) {
    return { text: null, reason: 'encrypted_pdf' };
  }

  const collected: string[] = [];
  let pos = 0;

  while (pos < buffer.length) {
    const streamIdx = latin.indexOf('stream', pos);
    if (streamIdx === -1) break;

    const dictStart = Math.max(0, streamIdx - 400);
    const dictSlice = latin.slice(dictStart, streamIdx);

    let dataStart = streamIdx + 'stream'.length;
    if (buffer[dataStart] === 0x0d && buffer[dataStart + 1] === 0x0a) dataStart += 2;
    else if (buffer[dataStart] === 0x0a || buffer[dataStart] === 0x0d) dataStart += 1;

    const endStreamIdx = latin.indexOf('endstream', dataStart);
    if (endStreamIdx === -1) break;

    let dataEnd = endStreamIdx;
    if (dataEnd > dataStart && buffer[dataEnd - 1] === 0x0a) dataEnd--;
    if (dataEnd > dataStart && buffer[dataEnd - 1] === 0x0d) dataEnd--;

    pos = endStreamIdx + 'endstream'.length;

    // Skip embedded raster image streams (/Subtype /Image)
    if (/\/Subtype\s*\/Image/.test(dictSlice)) {
      continue;
    }

    const rawSlice = buffer.subarray(dataStart, dataEnd);
    let streamText = '';

    if (dictSlice.includes('/FlateDecode')) {
      try {
        streamText = zlib.inflateSync(rawSlice).toString('latin1');
      } catch {
        try {
          streamText = zlib.inflateRawSync(rawSlice).toString('latin1');
        } catch {
          continue;
        }
      }
    } else if (!dictSlice.includes('/Filter')) {
      streamText = rawSlice.toString('latin1');
    } else {
      continue;
    }

    if (streamText.includes('BT') && streamText.includes('ET')) {
      const extracted = extractTextFromPdfContentStream(streamText);
      if (extracted) {
        collected.push(extracted);
      }
    }

    if (collected.join('\n').length >= MAX_EXTRACTED_CHARS) {
      break;
    }
  }

  const combined = collected.join('\n').slice(0, MAX_EXTRACTED_CHARS).trim();
  const printableAlnum = (combined.match(/[a-zA-Z0-9\u00C0-\u024F]/g) ?? []).length;

  // Reject empty or garbled custom-CID-font output so Tier 2 multimodal LLM takes over
  if (combined.length < MIN_MEANINGFUL_CHARS || printableAlnum / Math.max(1, combined.length) < 0.35) {
    return { text: null, reason: 'no_selectable_text' };
  }

  return { text: combined };
}

/**
 * Tier 0 local text extractor operating strictly in memory.
 */
export function extractLocalTextFromUpload(
  buffer: Buffer,
  mimeType: string
): LocalTextExtractionResult {
  if (mimeType === 'text/csv') {
    const text = buffer.toString('utf8').slice(0, MAX_EXTRACTED_CHARS).trim();
    return { fileKind: 'csv', text: text.length >= 10 ? text : null };
  }

  if (mimeType === 'text/plain') {
    const text = buffer.toString('utf8').slice(0, MAX_EXTRACTED_CHARS).trim();
    return { fileKind: 'txt', text: text.length >= 10 ? text : null };
  }

  if (mimeType === 'application/pdf') {
    const res = extractTextFromPdfBuffer(buffer);
    return { fileKind: 'pdf', text: res.text, reason: res.reason };
  }

  return { fileKind: 'image', text: null, reason: 'image_binary' };
}
