import zlib from 'zlib';

export interface LocalTextExtractionStats {
  streamCount: number;
  textStreamCount: number;
  cmapEntries?: number;
  rawChars: number;
  lineCount: number;
  printableRatio: number;
}

export interface LocalTextExtractionResult {
  fileKind: 'pdf' | 'csv' | 'txt' | 'image';
  text: string | null;
  reason?: 'image_binary' | 'no_selectable_text' | 'encrypted_pdf' | 'low_printable_ratio';
  stats?: LocalTextExtractionStats;
}

const MAX_EXTRACTED_CHARS = 120_000;
const MIN_MEANINGFUL_CHARS = 30;

function isPdfDelimiterOrWs(ch: string | undefined): boolean {
  if (!ch) return true;
  return /[\s()<>[\]{}/%]/.test(ch);
}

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

function hexToUtf16String(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  if (clean.length === 0) return '';
  const padded = clean.length % 2 === 1 ? `0${clean}` : clean;
  if (padded.length <= 4) {
    return String.fromCodePoint(parseInt(padded, 16));
  }
  let out = '';
  for (let i = 0; i + 3 < padded.length; i += 4) {
    out += String.fromCharCode(parseInt(padded.slice(i, i + 4), 16));
  }
  return out;
}

/**
 * Parses PDF /ToUnicode CMap tables (`beginbfchar` and `beginbfrange`) so
 * Identity-H TrueType subset glyph codes decode cleanly to Unicode characters.
 */
function parseToUnicodeCMap(streamText: string, cmap: Map<string, string>): void {
  // 1. beginbfchar ... endbfchar
  const bfCharBlocks = streamText.match(/beginbfchar([\s\S]*?)endbfchar/g) ?? [];
  for (const block of bfCharBlocks) {
    const pairs = block.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g);
    for (const m of pairs) {
      const src = m[1].toUpperCase();
      const dst = hexToUtf16String(m[2]);
      if (dst) cmap.set(src, dst);
    }
  }

  // 2. beginbfrange ... endbfrange
  const bfRangeBlocks = streamText.match(/beginbfrange([\s\S]*?)endbfrange/g) ?? [];
  for (const block of bfRangeBlocks) {
    // Array form: <start> <end> [<dst1> <dst2> ...]
    const arrayRanges = block.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*\[([^\]]+)\]/g);
    for (const m of arrayRanges) {
      const start = parseInt(m[1], 16);
      const end = parseInt(m[2], 16);
      const hexLen = m[1].length;
      const dsts = Array.from(m[3].matchAll(/<([0-9a-fA-F]+)>/g), (d) => d[1]);
      const count = Math.min(256, Math.max(0, end - start + 1), dsts.length);
      for (let k = 0; k < count; k++) {
        const srcHex = (start + k).toString(16).toUpperCase().padStart(hexLen, '0');
        const dst = hexToUtf16String(dsts[k]);
        if (dst) cmap.set(srcHex, dst);
      }
    }

    // Scalar form: <start> <end> <dstStart>
    const scalarRanges = block.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g);
    for (const m of scalarRanges) {
      const start = parseInt(m[1], 16);
      const end = parseInt(m[2], 16);
      const dstStart = parseInt(m[3], 16);
      const hexLen = m[1].length;
      const count = Math.min(256, Math.max(0, end - start + 1));
      for (let k = 0; k < count; k++) {
        const srcHex = (start + k).toString(16).toUpperCase().padStart(hexLen, '0');
        cmap.set(srcHex, String.fromCodePoint(dstStart + k));
      }
    }
  }
}

function decodePdfHexString(hex: string, cmap?: Map<string, string>): string {
  const clean = hex.replace(/\s+/g, '').toUpperCase();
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

  // If CMap is available and raw bytes contain non-printable glyph IDs (Identity-H), map via CMap
  const hasControlBytes = bytes.some((b) => b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d);
  if (cmap && cmap.size > 0 && hasControlBytes) {
    // Try 4-hex-digit (2-byte CID) chunks first
    if (padded.length % 4 === 0) {
      let mapped = '';
      let hits = 0;
      for (let i = 0; i < padded.length; i += 4) {
        const code = padded.slice(i, i + 4);
        const ch = cmap.get(code);
        if (ch !== undefined) {
          mapped += ch;
          hits++;
        }
      }
      if (hits > 0) return mapped;
    }
    // Fallback to 2-hex-digit chunks
    let mapped2 = '';
    let hits2 = 0;
    for (let i = 0; i < padded.length; i += 2) {
      const code = padded.slice(i, i + 2);
      const ch = cmap.get(code);
      if (ch !== undefined) {
        mapped2 += ch;
        hits2++;
      }
    }
    if (hits2 > 0) return mapped2;
  }

  return bytes.toString('latin1');
}

function extractTextFromPdfContentStream(content: string, cmap?: Map<string, string>): string {
  const lines: string[] = [];
  let currentLine = '';
  let inTextObject = false;
  let inArray = false;

  const flushLine = () => {
    const trimmed = currentLine.replace(/\s+/g, ' ').trim();
    if (trimmed) lines.push(trimmed);
    currentLine = '';
  };

  let i = 0;
  const len = content.length;

  while (i < len) {
    const ch = content[i];

    // Skip PDF comments (% ... \n)
    if (ch === '%') {
      const nl = content.indexOf('\n', i + 1);
      i = nl === -1 ? len : nl + 1;
      continue;
    }

    // Parse balanced PDF literal string (...) — never misinterpret "ET" inside words like "(NET)" or "(PROPRIETE)"
    if (ch === '(') {
      let depth = 1;
      let j = i + 1;
      while (j < len && depth > 0) {
        if (content[j] === '\\') {
          j += 2;
          continue;
        }
        if (content[j] === '(') depth++;
        else if (content[j] === ')') depth--;
        j++;
      }
      if (inTextObject) {
        const inner = content.slice(i + 1, j - 1);
        currentLine += decodePdfLiteralString(inner);
      }
      i = j;
      continue;
    }

    // Parse hex string <...> (skip dictionary delimiters << and >>)
    if (ch === '<' && content[i + 1] !== '<') {
      const end = content.indexOf('>', i + 1);
      if (end !== -1) {
        if (inTextObject) {
          const hex = content.slice(i + 1, end);
          if (/^[0-9a-fA-F\s]+$/.test(hex)) {
            currentLine += decodePdfHexString(hex, cmap);
          }
        }
        i = end + 1;
        continue;
      }
    }

    if (ch === '[') {
      inArray = true;
      i++;
      continue;
    }
    if (ch === ']') {
      inArray = false;
      i++;
      continue;
    }

    // Inside TJ arrays, large negative kerning offsets (e.g. -250) encode word spaces
    if (inTextObject && inArray && ch === '-' && /[0-9]/.test(content[i + 1] ?? '')) {
      let j = i + 1;
      while (j < len && /[0-9.]/.test(content[j])) j++;
      const kerning = parseFloat(content.slice(i, j));
      if (Number.isFinite(kerning) && kerning <= -120 && currentLine && !currentLine.endsWith(' ')) {
        currentLine += ' ';
      }
      i = j;
      continue;
    }

    // Check standalone PDF operators (BT, ET, Td, TD, T*, Tm, ')
    const prevCh = i > 0 ? content[i - 1] : undefined;
    if (isPdfDelimiterOrWs(prevCh)) {
      if (ch === 'B' && content[i + 1] === 'T' && isPdfDelimiterOrWs(content[i + 2])) {
        inTextObject = true;
        i += 2;
        continue;
      }
      if (ch === 'E' && content[i + 1] === 'T' && isPdfDelimiterOrWs(content[i + 2])) {
        if (inTextObject) {
          flushLine();
        }
        inTextObject = false;
        inArray = false;
        i += 2;
        continue;
      }
      if (
        inTextObject &&
        ch === 'T' &&
        (content[i + 1] === 'd' ||
          content[i + 1] === 'D' ||
          content[i + 1] === '*' ||
          content[i + 1] === 'm') &&
        isPdfDelimiterOrWs(content[i + 2])
      ) {
        if (currentLine.trim()) {
          flushLine();
        }
        i += 2;
        continue;
      }
      if (inTextObject && ch === "'" && isPdfDelimiterOrWs(content[i + 1])) {
        if (currentLine.trim()) {
          flushLine();
        }
        i += 1;
        continue;
      }
    }

    i++;
  }

  flushLine();
  return lines.join('\n');
}

/**
 * Lightweight, zero-dependency PDF text-layer extractor.
 * Decompresses FlateDecode streams via Node's built-in `zlib`, parses `/ToUnicode`
 * CMaps (`beginbfchar`/`beginbfrange`), and extracts PDF text operators (`Tj`/`TJ`/`Td`).
 * Returns `null` for scanned/image-only or encrypted PDFs so the caller escalates
 * seamlessly to Tier 2 multimodal LLM extraction.
 */
export function extractTextFromPdfBuffer(buffer: Buffer): {
  text: string | null;
  reason?: 'no_selectable_text' | 'encrypted_pdf' | 'low_printable_ratio';
  stats: LocalTextExtractionStats;
} {
  const latin = buffer.toString('latin1');
  if (latin.includes('/Encrypt')) {
    return {
      text: null,
      reason: 'encrypted_pdf',
      stats: { streamCount: 0, textStreamCount: 0, cmapEntries: 0, rawChars: 0, lineCount: 0, printableRatio: 0 },
    };
  }

  const decompressedTextStreams: string[] = [];
  const cmap = new Map<string, string>();
  let streamCount = 0;
  let pos = 0;

  while (pos < buffer.length) {
    const streamIdx = latin.indexOf('stream', pos);
    if (streamIdx === -1) break;

    const dictStart = Math.max(0, streamIdx - 500);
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
    streamCount++;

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

    if (streamText.includes('beginbfchar') || streamText.includes('beginbfrange')) {
      parseToUnicodeCMap(streamText, cmap);
    }

    if (streamText.includes('BT') && streamText.includes('ET')) {
      decompressedTextStreams.push(streamText);
    }
  }

  const collected: string[] = [];
  for (const streamText of decompressedTextStreams) {
    const extracted = extractTextFromPdfContentStream(streamText, cmap);
    if (extracted) {
      collected.push(extracted);
    }
    if (collected.join('\n').length >= MAX_EXTRACTED_CHARS) {
      break;
    }
  }

  const combined = collected.join('\n').slice(0, MAX_EXTRACTED_CHARS).trim();
  const printableAlnum = (combined.match(/[a-zA-Z0-9\u00C0-\u024F]/g) ?? []).length;
  const printableRatio = Math.round((printableAlnum / Math.max(1, combined.length)) * 100) / 100;
  const lineCount = combined ? combined.split(/\r?\n/).filter((l) => l.trim()).length : 0;
  const stats: LocalTextExtractionStats = {
    streamCount,
    textStreamCount: decompressedTextStreams.length,
    cmapEntries: cmap.size,
    rawChars: combined.length,
    lineCount,
    printableRatio,
  };

  // Reject empty or garbled custom-CID-font output so Tier 2 multimodal LLM takes over
  if (combined.length < MIN_MEANINGFUL_CHARS) {
    return { text: null, reason: 'no_selectable_text', stats };
  }
  if (printableRatio < 0.35) {
    return { text: null, reason: 'low_printable_ratio', stats };
  }

  return { text: combined, stats };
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
    const lines = text ? text.split(/\r?\n/).filter((l) => l.trim()).length : 0;
    return {
      fileKind: 'csv',
      text: text.length >= 10 ? text : null,
      stats: { streamCount: 1, textStreamCount: 1, rawChars: text.length, lineCount: lines, printableRatio: 1 },
    };
  }

  if (mimeType === 'text/plain') {
    const text = buffer.toString('utf8').slice(0, MAX_EXTRACTED_CHARS).trim();
    const lines = text ? text.split(/\r?\n/).filter((l) => l.trim()).length : 0;
    return {
      fileKind: 'txt',
      text: text.length >= 10 ? text : null,
      stats: { streamCount: 1, textStreamCount: 1, rawChars: text.length, lineCount: lines, printableRatio: 1 },
    };
  }

  if (mimeType === 'application/pdf') {
    const res = extractTextFromPdfBuffer(buffer);
    return { fileKind: 'pdf', text: res.text, reason: res.reason, stats: res.stats };
  }

  return { fileKind: 'image', text: null, reason: 'image_binary' };
}
