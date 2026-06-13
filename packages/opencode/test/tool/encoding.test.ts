import { describe, expect, test } from "bun:test"
import path from "path"
import fsp from "fs/promises"
import { Effect, Layer } from "effect"
import iconv from "iconv-lite"
import * as Bom from "../../src/util/bom"
import { AppFileSystem } from "@mimo-ai/shared/filesystem"
import { testEffect } from "../lib/effect"
import { provideTmpdirInstance } from "../fixture/fixture"
import * as CrossSpawnSpawner from "../../src/effect/cross-spawn-spawner"

const it = testEffect(Layer.mergeAll(AppFileSystem.defaultLayer, CrossSpawnSpawner.defaultLayer))

const gbkEncode = (text: string) => iconv.encode(text, "gbk")

describe("Bom.detectEncoding", () => {
  test("detects UTF-8 BOM", () => {
    const buffer = new Uint8Array([0xef, 0xbb, 0xbf, 0x61, 0x62, 0x63])
    expect(Bom.detectEncoding(buffer)).toBe("utf8")
  })

  test("detects UTF-8 without BOM", () => {
    const buffer = new TextEncoder().encode("Hello, 世界")
    expect(Bom.detectEncoding(buffer)).toBe("utf8")
  })

  test("detects GBK encoding", () => {
    const buffer = gbkEncode("中文测试")
    expect(Bom.detectEncoding(buffer)).toBe("gbk")
  })

  test("detects GBK multi-byte characters", () => {
    const buffer = gbkEncode("中文注释测试")
    expect(Bom.detectEncoding(buffer)).toBe("gbk")
  })
})

describe("Bom.normalizeEncoding", () => {
  test("normalizes utf8 aliases", () => {
    expect(Bom.normalizeEncoding("utf8")).toBe("utf8")
    expect(Bom.normalizeEncoding("utf-8")).toBe("utf8")
    expect(Bom.normalizeEncoding("UTF-8")).toBe("utf8")
    expect(Bom.normalizeEncoding("UTF8")).toBe("utf8")
  })
  test("normalizes utf16le and utf16be", () => {
    expect(Bom.normalizeEncoding("utf16le")).toBe("utf16le")
    expect(Bom.normalizeEncoding("UTF-16LE")).toBe("utf16le")
    expect(Bom.normalizeEncoding("utf16be")).toBe("utf16be")
    expect(Bom.normalizeEncoding("UTF-16BE")).toBe("utf16be")
  })
  test("normalizes gbk and gb18030 case-insensitively", () => {
    expect(Bom.normalizeEncoding("gbk")).toBe("gbk")
    expect(Bom.normalizeEncoding("GBK")).toBe("gbk")
    expect(Bom.normalizeEncoding("gb18030")).toBe("gb18030")
    expect(Bom.normalizeEncoding("GB18030")).toBe("gb18030")
  })
  test("unknown encoding falls back to utf8", () => {
    expect(Bom.normalizeEncoding("shift-jis")).toBe("utf8")
    expect(Bom.normalizeEncoding("unknown-encoding")).toBe("utf8")
  })
})

describe("Bom.looksLikeUtf8", () => {
  test("returns true for plain UTF-8 text (no BOM)", () => {
    const buffer = new TextEncoder().encode("Hello, 世界\nLine 2")
    expect(Bom.looksLikeUtf8(buffer)).toBe(true)
  })

  test("returns true for empty buffer (vacuously valid UTF-8)", () => {
    expect(Bom.looksLikeUtf8(new Uint8Array())).toBe(true)
  })

  test("returns false for UTF-8 BOM (BOM requires full-read path to strip)", () => {
    const buffer = new Uint8Array([0xef, 0xbb, 0xbf, 0x61, 0x62, 0x63])
    expect(Bom.looksLikeUtf8(buffer)).toBe(false)
  })

  test("returns false for UTF-16 LE BOM", () => {
    const buffer = new Uint8Array([0xff, 0xfe, 0x61, 0x00])
    expect(Bom.looksLikeUtf8(buffer)).toBe(false)
  })

  test("returns false for GBK bytes (invalid as strict UTF-8)", () => {
    const buffer = gbkEncode("中文测试")
    expect(Bom.looksLikeUtf8(buffer)).toBe(false)
  })
})

describe("Bom.readFileWithEncoding", () => {
  it.live("detects GBK encoding on read", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "test-gbk.txt")

        const raw = gbkEncode("中文测试")
        yield* Effect.promise(() => fsp.writeFile(filePath, raw))

        const result = yield* Bom.readFileWithEncoding(afs, filePath)
        expect(result.encoding).toBe("gbk")
        expect(result.text).toBe("中文测试")
      }),
    ),
  )

  it.live("detects UTF-8 encoding on read", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "test-utf8.txt")

        yield* Effect.promise(() => fsp.writeFile(filePath, new TextEncoder().encode("Hello, UTF-8 测试")))

        const result = yield* Bom.readFileWithEncoding(afs, filePath)
        expect(result.encoding).toBe("utf8")
        expect(result.text).toBe("Hello, UTF-8 测试")
      }),
    ),
  )

  it.live("reads GBK multi-line file", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "test-gbk-multi.txt")

        const content = "第一行\n第二行\n第三行"
        const raw = gbkEncode(content)
        yield* Effect.promise(() => fsp.writeFile(filePath, raw))

        const result = yield* Bom.readFileWithEncoding(afs, filePath)
        expect(result.encoding).toBe("gbk")
        expect(result.text.split("\n")).toEqual(["第一行", "第二行", "第三行"])
      }),
    ),
  )

  it.live("decodes UTF-16 LE file with BOM prefix", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "test-utf16le.txt")

        const bom = new Uint8Array([0xff, 0xfe])
        const body = iconv.encode("中文UTF16LE", "utf16le")
        const raw = Buffer.concat([bom, Buffer.from(body)])
        yield* Effect.promise(() => fsp.writeFile(filePath, raw))

        const result = yield* Bom.readFileWithEncoding(afs, filePath)
        expect(result.encoding).toBe("utf16le")
        expect(result.text).toBe("中文UTF16LE")
      }),
    ),
  )

  it.live("decodes UTF-16 BE file with BOM prefix", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "test-utf16be.txt")

        const bom = new Uint8Array([0xfe, 0xff])
        const body = iconv.encode("中文UTF16BE", "utf16be")
        const raw = Buffer.concat([bom, Buffer.from(body)])
        yield* Effect.promise(() => fsp.writeFile(filePath, raw))

        const result = yield* Bom.readFileWithEncoding(afs, filePath)
        expect(result.encoding).toBe("utf16be")
        expect(result.text).toBe("中文UTF16BE")
      }),
    ),
  )
})

describe("Bom.writeFileWithEncoding", () => {
  it.live("writes GBK file and preserves encoding", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "write-gbk.txt")

        yield* Bom.writeFileWithEncoding(afs, filePath, "中文测试", { encoding: "gbk" })

        const raw = yield* Effect.promise(() => fsp.readFile(filePath))
        const decoded = iconv.decode(raw, "gbk")
        expect(decoded).toBe("中文测试")

        const result = yield* Bom.readFileWithEncoding(afs, filePath)
        expect(result.encoding).toBe("gbk")
        expect(result.text).toBe("中文测试")
      }),
    ),
  )

  it.live("writes UTF-8 file and preserves encoding", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "write-utf8.txt")

        yield* Bom.writeFileWithEncoding(afs, filePath, "Hello UTF-8 测试", { encoding: "utf8" })

        const result = yield* Bom.readFileWithEncoding(afs, filePath)
        expect(result.encoding).toBe("utf8")
        expect(result.text).toBe("Hello UTF-8 测试")
      }),
    ),
  )

  it.live("writes UTF-16 LE file with BOM", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "write-utf16le-bom.txt")

        yield* Bom.writeFileWithEncoding(afs, filePath, "中文UTF16LE写入", { encoding: "utf16le", bom: true })

        const raw = yield* Effect.promise(() => fsp.readFile(filePath))
        expect(raw[0]).toBe(0xff)
        expect(raw[1]).toBe(0xfe)
        const decoded = iconv.decode(raw, "utf16le")
        expect(decoded).toBe("中文UTF16LE写入")
      }),
    ),
  )
})

describe("Bom.writeFileWithEncoding - WriteEncodingError", () => {
  it.live("fails with WriteEncodingError when iconv cannot encode the text", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "invalid-gbk.txt")

        let caughtError: unknown = null
        yield* Bom.writeFileWithEncoding(afs, filePath, "中文🎉GBK", {
          encoding: "gbk",
        }).pipe(
          Effect.catch((e) => {
            caughtError = e
            return Effect.void
          }),
        )

        expect(caughtError).toBeInstanceOf(Bom.WriteEncodingError)
        if (caughtError instanceof Bom.WriteEncodingError) {
          expect(caughtError.encoding).toBe("gbk")
          expect(caughtError.message).toContain("gbk")
        }
      }),
    ),
  )
})

describe("Bom.decodeWithEncoding", () => {
  test("decodes UTF-8 bytes", () => {
    const buffer = new TextEncoder().encode("Hello 世界")
    expect(Bom.decodeWithEncoding(buffer)).toBe("Hello 世界")
  })

  test("decodes GBK bytes", () => {
    const buffer = gbkEncode("中文测试")
    expect(Bom.decodeWithEncoding(buffer)).toBe("中文测试")
  })

  test("decodes UTF-8 BOM bytes (BOM preserved by ignoreBOM)", () => {
    const buffer = new Uint8Array([0xef, 0xbb, 0xbf, 0x61, 0x62, 0x63])
    const result = Bom.decodeWithEncoding(buffer)
    expect(result).toContain("abc")
  })
})
