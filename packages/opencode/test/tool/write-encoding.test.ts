import { describe, expect, test } from "bun:test"
import path from "path"
import fsp from "fs/promises"
import { Effect, Layer } from "effect"
import iconv from "iconv-lite"
import * as Bom from "../../src/util/bom"
import { ConfigEncoding } from "../../src/config/encoding"
import { Config } from "../../src/config"
import { AppFileSystem } from "@mimo-ai/shared/filesystem"
import { testEffect } from "../lib/effect"
import { provideTmpdirInstance } from "../fixture/fixture"
import * as CrossSpawnSpawner from "../../src/effect/cross-spawn-spawner"

const it = testEffect(
  Layer.mergeAll(AppFileSystem.defaultLayer, Config.defaultLayer, CrossSpawnSpawner.defaultLayer),
)

describe("ConfigEncoding.getFileEncoding", () => {
  test("returns gbk for .cpp files with default config", () => {
    expect(ConfigEncoding.getFileEncoding("/path/to/test.cpp")).toBe("gbk")
  })

  test("returns gbk for .h files with default config", () => {
    expect(ConfigEncoding.getFileEncoding("/path/to/test.h")).toBe("gbk")
  })

  test("returns gbk for .hpp files", () => {
    expect(ConfigEncoding.getFileEncoding("header.hpp")).toBe("gbk")
  })

  test("returns gbk for .c files", () => {
    expect(ConfigEncoding.getFileEncoding("source.c")).toBe("gbk")
  })

  test("returns gbk for .sln files", () => {
    expect(ConfigEncoding.getFileEncoding("project.sln")).toBe("gbk")
  })

  test("returns gbk for .vcxproj files", () => {
    expect(ConfigEncoding.getFileEncoding("project.vcxproj")).toBe("gbk")
  })

  test("returns gbk for .xml files", () => {
    expect(ConfigEncoding.getFileEncoding("config.xml")).toBe("gbk")
  })

  test("returns gbk for .xaml files", () => {
    expect(ConfigEncoding.getFileEncoding("page.xaml")).toBe("gbk")
  })

  test("returns gbk for .icd files", () => {
    expect(ConfigEncoding.getFileEncoding("file.icd")).toBe("gbk")
  })

  test("returns gbk for .vcxproj.filters files", () => {
    expect(ConfigEncoding.getFileEncoding("project.vcxproj.filters")).toBe("gbk")
  })

  test("returns utf8 for .txt files with default config", () => {
    expect(ConfigEncoding.getFileEncoding("readme.txt")).toBe("utf8")
  })

  test("returns utf8 for .md files with default config", () => {
    expect(ConfigEncoding.getFileEncoding("readme.md")).toBe("utf8")
  })

  test("returns utf8 for .json files with default config", () => {
    expect(ConfigEncoding.getFileEncoding("package.json")).toBe("utf8")
  })

  test("returns utf8 for .ts files with default config", () => {
    expect(ConfigEncoding.getFileEncoding("index.ts")).toBe("utf8")
  })

  test("returns utf8 for files with no extension", () => {
    expect(ConfigEncoding.getFileEncoding("Makefile")).toBe("utf8")
  })

  test("user custom mapping overrides default", () => {
    expect(ConfigEncoding.getFileEncoding("main.go", { map: { ".go": "gbk" } })).toBe("gbk")
  })

  test("user custom mapping uses utf8 for unspecified extension", () => {
    expect(ConfigEncoding.getFileEncoding("main.go", { map: { ".cpp": "gbk" } })).toBe("utf8")
  })

  test("user custom default encoding applied to unknown extensions", () => {
    expect(ConfigEncoding.getFileEncoding("custom.xyz", { default: "gbk" })).toBe("gbk")
  })

  test("user map takes priority over built-in default", () => {
    expect(ConfigEncoding.getFileEncoding("main.cpp", { map: { ".cpp": "utf8" } })).toBe("utf8")
  })
})

describe("write tool encoding integration", () => {
  it.live("creates .cpp file with GBK encoding", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "test.cpp")

        yield* Bom.writeFileWithEncoding(afs, filePath, "// 中文注释", {
          encoding: ConfigEncoding.getFileEncoding(filePath),
        })

        const raw = yield* Effect.promise(() => fsp.readFile(filePath))
        const decoded = iconv.decode(raw, "gbk")
        expect(decoded).toBe("// 中文注释")

        const result = yield* Bom.readFileWithEncoding(afs, filePath)
        expect(result.encoding).toBe("gbk")
      }),
    ),
  )

  it.live("creates .txt file with UTF-8 encoding", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "readme.txt")

        yield* Bom.writeFileWithEncoding(afs, filePath, "Hello, 世界", {
          encoding: ConfigEncoding.getFileEncoding(filePath),
        })

        const result = yield* Bom.readFileWithEncoding(afs, filePath)
        expect(result.encoding).toBe("utf8")
        expect(result.text).toBe("Hello, 世界")
      }),
    ),
  )

  it.live("creates .xml file with GBK encoding by default", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "config.xml")

        yield* Bom.writeFileWithEncoding(afs, filePath, "<root>中文</root>", {
          encoding: ConfigEncoding.getFileEncoding(filePath),
        })

        const result = yield* Bom.readFileWithEncoding(afs, filePath)
        expect(result.encoding).toBe("gbk")
        expect(result.text).toBe("<root>中文</root>")
      }),
    ),
  )

  it.live("allows explicit encoding parameter to override default", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "override.txt")

        yield* Bom.writeFileWithEncoding(afs, filePath, "// 中文注释", { encoding: "utf8" })

        const result = yield* Bom.readFileWithEncoding(afs, filePath)
        expect(result.encoding).toBe("utf8")
        expect(result.text).toBe("// 中文注释")
      }),
    ),
  )

  it.live("writes .txt file as GBK when explicitly specified", () =>
    provideTmpdirInstance((dir) =>
      Effect.gen(function* () {
        const afs = yield* AppFileSystem.Service
        const filePath = path.join(dir, "forced-gbk.txt")

        yield* Bom.writeFileWithEncoding(afs, filePath, "中文内容", { encoding: "gbk" })

        const result = yield* Bom.readFileWithEncoding(afs, filePath)
        expect(result.encoding).toBe("gbk")
        expect(result.text).toBe("中文内容")
      }),
    ),
  )
})
