import { Schema } from "effect"
import path from "path"

export const FileEncoding = Schema.Literals(["gbk", "utf8"])
export type FileEncoding = Schema.Schema.Type<typeof FileEncoding>

export const FileEncodingMap = Schema.Record(Schema.String, FileEncoding)
export type FileEncodingMap = Schema.Schema.Type<typeof FileEncodingMap>

export const FileEncodingInfo = Schema.Struct({
  map: Schema.optional(FileEncodingMap).annotate({
    description: "鏂囦欢鎵╁睍鍚嶅埌缂栫爜鐨勬槧灏勮〃锛屽 { \".cpp\": \"gbk\" }",
  }),
  default: Schema.optional(FileEncoding).annotate({
    description: "鏈尮閰嶆枃浠剁被鍨嬫椂鐨勯粯璁ょ紪鐮侊紝榛樿 utf8",
  }),
})
export type FileEncodingInfo = Schema.Schema.Type<typeof FileEncodingInfo>

const DEFAULT_ENCODING_MAP: Record<string, "gbk" | "utf8"> = {
  ".h": "gbk",
  ".hpp": "gbk",
  ".hxx": "gbk",
  ".cpp": "gbk",
  ".c": "gbk",
  ".cc": "gbk",
  ".cxx": "gbk",
  ".sln": "gbk",
  ".vcproj": "gbk",
  ".vcxproj": "gbk",
  ".vcxproj.filters": "gbk",
  ".csproj": "gbk",
  ".fsproj": "gbk",
  ".xml": "gbk",
  ".xaml": "gbk",
  ".xsd": "gbk",
  ".xsl": "gbk",
  ".xslt": "gbk",
  ".icd": "gbk",
}

function lookupEncoding(
  baseName: string,
  ...maps: (Record<string, "gbk" | "utf8"> | undefined)[]
): "gbk" | "utf8" | undefined {
  let match: string | undefined
  for (const map of maps) {
    if (!map) continue
    for (const key of Object.keys(map)) {
      if (baseName.endsWith(key) && (!match || key.length > match.length)) {
        match = key
      }
    }
  }
  if (match) {
    for (const map of maps) {
      const v = map?.[match]
      if (v === "gbk" || v === "utf8") return v
    }
  }
}

export function getFileEncoding(
  filePath: string,
  config?: FileEncodingInfo,
): "gbk" | "utf8" {
  const baseName = path.basename(filePath).toLowerCase()
  const result = lookupEncoding(baseName, config?.map, DEFAULT_ENCODING_MAP)
  if (result) return result
  if (config?.default === "gbk") return "gbk"
  return "utf8"
}

export * as ConfigEncoding from "./encoding"
