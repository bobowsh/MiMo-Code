import { Effect } from "effect"
import { AppFileSystem } from "@mimo-ai/shared/filesystem"
import iconv from "iconv-lite"

const BOM_CODE = 0xfeff
const BOM = String.fromCharCode(BOM_CODE)

export type SupportedEncoding = "utf8" | "utf16le" | "utf16be" | "gbk" | "gb18030"

const ENCODING_BOM: Record<SupportedEncoding, Uint8Array | null> = {
  utf8: new Uint8Array([0xef, 0xbb, 0xbf]),
  utf16le: new Uint8Array([0xff, 0xfe]),
  utf16be: new Uint8Array([0xfe, 0xff]),
  gbk: null,
  gb18030: null,
}

export function normalizeEncoding(encoding: string): SupportedEncoding {
  const lower = encoding.toLowerCase().replace(/-/g, "")
  if (lower === "utf8") return "utf8"
  if (lower === "utf16le") return "utf16le"
  if (lower === "utf16be") return "utf16be"
  if (lower === "gbk") return "gbk"
  if (lower === "gb18030") return "gb18030"
  return "utf8"
}

export function split(text: string) {
  if (text.charCodeAt(0) !== BOM_CODE) return { bom: false, text }
  return { bom: true, text: text.slice(1) }
}

export function join(text: string, bom: boolean) {
  const stripped = split(text).text
  if (!bom) return stripped
  return BOM + stripped
}

export interface EncodingResult {
  text: string
  encoding: SupportedEncoding
  bom: boolean
  fallback?: { reason: "decode-failed"; fromEncoding: SupportedEncoding; message: string }
}

export class WriteEncodingError extends Error {
  readonly _tag = "WriteEncodingError"
  constructor(
    readonly encoding: SupportedEncoding,
    message: string,
  ) {
    super(`Failed to encode file with ${encoding}: ${message}`)
  }
}

function detectBom(buffer: Uint8Array): { encoding: SupportedEncoding; bomLength: number } | null {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return { encoding: "utf8", bomLength: 3 }
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return { encoding: "utf16le", bomLength: 2 }
  }
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    return { encoding: "utf16be", bomLength: 2 }
  }
  return null
}

function isValidUtf8(buffer: Uint8Array): boolean {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(buffer)
    return true
  } catch {
    return false
  }
}

export function looksLikeUtf8(buffer: Uint8Array): boolean {
  return detectBom(buffer) === null && isValidUtf8(buffer)
}

export function detectEncoding(buffer: Uint8Array): SupportedEncoding {
  const bom = detectBom(buffer)
  if (bom) return bom.encoding
  if (isValidUtf8(buffer)) return "utf8"
  if (iconv.encodingExists("gbk")) return "gbk"
  if (iconv.encodingExists("gb18030")) return "gb18030"
  return "utf8"
}

export function decodeWithEncoding(buffer: Uint8Array): string {
  const encoding = detectEncoding(buffer)
  if (encoding === "utf8") {
    return new TextDecoder("utf-8", { ignoreBOM: true }).decode(buffer)
  }
  return iconv.decode(Buffer.from(buffer), encoding, { stripBOM: true })
}

export function decodeWithSpecificEncoding(buffer: Uint8Array, encoding: SupportedEncoding): string {
  if (encoding === "utf8") {
    return new TextDecoder("utf-8", { ignoreBOM: true }).decode(buffer)
  }
  return iconv.decode(Buffer.from(buffer), encoding, { stripBOM: true })
}

type TryDecodeResult = { ok: true; text: string } | { ok: false; reason: "decode-failed"; message: string }

function tryDecode(buffer: Uint8Array, encoding: SupportedEncoding): TryDecodeResult {
  try {
    if (encoding === "utf8") {
      const decoded = new TextDecoder("utf-8", { fatal: true }).decode(buffer)
      return { ok: true, text: split(decoded).text }
    }
    const text = iconv.decode(Buffer.from(buffer), encoding, { stripBOM: true })
    const reencoded = Buffer.from(iconv.encode(text, encoding))
    const bomBytes = ENCODING_BOM[encoding]
    const bodyStart = bomBytes && buffer.length >= bomBytes.length && bytesStartWith(buffer, bomBytes)
      ? bomBytes.length
      : 0
    if (Buffer.compare(reencoded, Buffer.from(buffer.subarray(bodyStart))) !== 0) {
      throw new Error(`round-trip mismatch for ${encoding}`)
    }
    return { ok: true, text }
  } catch (e) {
    return { ok: false, reason: "decode-failed", message: e instanceof Error ? e.message : String(e) }
  }
}

function bytesStartWith(buffer: Uint8Array, prefix: Uint8Array): boolean {
  for (let i = 0; i < prefix.length; i++) {
    if (buffer[i] !== prefix[i]) return false
  }
  return true
}

export const readFile = Effect.fn("Bom.readFile")(function* (fs: AppFileSystem.Interface, filePath: string) {
  return split(new TextDecoder("utf-8", { ignoreBOM: true }).decode(yield* fs.readFile(filePath)))
})

export const readFileWithEncoding = Effect.fn("Bom.readFileWithEncoding")(function* (
  fs: AppFileSystem.Interface,
  filePath: string,
) {
  const buffer = yield* fs.readFile(filePath)
  const encoding = detectEncoding(buffer)
  const hasBom = detectBom(buffer) !== null
  const primary = tryDecode(buffer, encoding)
  if (primary.ok) {
    const result: EncodingResult = { text: primary.text, encoding, bom: hasBom }
    return result
  }

  const fallbackText = new TextDecoder("utf-8", { ignoreBOM: true }).decode(buffer)
  yield* Effect.logWarning("Bom.readFileWithEncoding fallback").pipe(
    Effect.annotateLogs({ filePath, encoding, reason: primary.reason, message: primary.message }),
  )
  const fallback: EncodingResult = {
    text: fallbackText,
    encoding: "utf8",
    bom: hasBom,
    fallback: { reason: "decode-failed", fromEncoding: encoding, message: primary.message },
  }
  return fallback
})

export const syncFile = Effect.fn("Bom.syncFile")(function* (
  fs: AppFileSystem.Interface,
  filePath: string,
  bom: boolean,
) {
  const current = yield* readFile(fs, filePath)
  if (current.bom === bom) return current.text
  yield* fs.writeWithDirs(filePath, join(current.text, bom))
  return current.text
})

function encodeText(text: string, encoding: SupportedEncoding): Uint8Array {
  const bytes = encoding === "utf8"
    ? new TextEncoder().encode(text)
    : new Uint8Array(iconv.encode(text, encoding))
  const redecoded = encoding === "utf8"
    ? new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    : iconv.decode(Buffer.from(bytes), encoding, { stripBOM: true })
  if (redecoded !== text) {
    throw new Error(`text contains characters that cannot be encoded as ${encoding}`)
  }
  return bytes
}

function encodeTextWithBom(text: string, encoding: SupportedEncoding, bom: boolean): Uint8Array {
  const bytes = encodeText(text, encoding)
  const bomBytes = ENCODING_BOM[encoding]
  if (!bom || !bomBytes) return bytes
  const result = new Uint8Array(bomBytes.length + bytes.length)
  result.set(bomBytes)
  result.set(bytes, bomBytes.length)
  return result
}

export const writeFileWithEncoding = Effect.fn("Bom.writeFileWithEncoding")(function* (
  fs: AppFileSystem.Interface,
  filePath: string,
  text: string,
  options: { encoding: SupportedEncoding; bom?: boolean },
) {
  const wantBom = options.bom ?? false
  const bytes = yield* Effect.try({
    try: () => encodeTextWithBom(text, options.encoding, wantBom),
    catch: (e) => new WriteEncodingError(options.encoding, e instanceof Error ? e.message : String(e)),
  })
  yield* fs.writeWithDirs(filePath, bytes)
  return { ok: true as const, encoding: options.encoding, bom: wantBom && ENCODING_BOM[options.encoding] !== null }
})

export const syncFileWithEncoding = Effect.fn("Bom.syncFileWithEncoding")(function* (
  fs: AppFileSystem.Interface,
  filePath: string,
  options: { encoding: SupportedEncoding; bom: boolean },
) {
  const current = yield* readFileWithEncoding(fs, filePath)
  if (current.encoding === options.encoding && current.bom === options.bom) return current.text
  yield* writeFileWithEncoding(fs, filePath, current.text, {
    encoding: options.encoding,
    bom: options.bom,
  })
  return current.text
})
