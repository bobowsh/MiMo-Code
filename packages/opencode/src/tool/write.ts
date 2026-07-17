import z from "zod"
import * as path from "path"
import { Effect } from "effect"
import * as Tool from "./tool"
import { LSP } from "../lsp"
import { createTwoFilesPatch } from "diff"
import DESCRIPTION from "./write.txt"
import { Bus } from "../bus"
import { File } from "../file"
import { FileWatcher } from "../file/watcher"
import { Format } from "../format"
import { AppFileSystem } from "@mimo-ai/shared/filesystem"
import { Instance } from "../project/instance"
import { SessionCwd } from "./session-cwd"
import { trimDiff } from "./edit"
import { assertWriteAllowed, askEditUnlessMemory } from "./external-directory"

import { Config } from "@/config"
import { ConfigEncoding } from "@/config/encoding"
import * as Bom from "@/util/bom"

const MAX_PROJECT_DIAGNOSTICS_FILES = 5

export const WriteTool = Tool.define(
  "write",
  Effect.gen(function* () {
    const lsp = yield* LSP.Service
    const fs = yield* AppFileSystem.Service
    const bus = yield* Bus.Service
    const format = yield* Format.Service
    const config = yield* Config.Service

    return {
      description: DESCRIPTION,
      parameters: z.object({
        content: z.string().describe("The content to write to the file"),
        file_path: z.string().describe("The absolute path to the file to write (must be absolute, not relative)"),
        encoding: z.string().describe("File encoding to use (e.g., 'gbk', 'utf-8'). If not specified, uses default encoding based on file extension or config").optional(),
      }),
      execute: (params: { content: string; file_path: string; encoding?: string }, ctx: Tool.Context) =>
        Effect.gen(function* () {
          const filepath = path.isAbsolute(params.file_path)
            ? params.file_path
            : path.join(SessionCwd.get(ctx.sessionID), params.file_path)
          yield* assertWriteAllowed(ctx, filepath)

          const exists = yield* fs.existsSafe(filepath)
          const source = exists
            ? yield* Bom.readFileWithEncoding(fs, filepath)
            : {
                bom: false,
                text: "",
                encoding: ConfigEncoding.getFileEncoding(filepath, (yield* config.get()).fileEncoding),
              }
          const next = Bom.split(params.content)
          const desiredBom = source.bom || next.bom
          const desiredEncoding = Bom.normalizeEncoding(params.encoding ?? source.encoding)
          const contentOld = source.text
          const contentNew = next.text

          const diff = trimDiff(createTwoFilesPatch(filepath, filepath, contentOld, contentNew))
          yield* askEditUnlessMemory(ctx, filepath, {
            patterns: [path.relative(Instance.worktree, filepath)],
            diff,
          })

          yield* Bom.writeFileWithEncoding(fs, filepath, contentNew, {
            encoding: desiredEncoding,
            bom: desiredBom,
          })
          yield* format.file(filepath)
          yield* bus.publish(File.Event.Edited, { file: filepath })
          yield* bus.publish(FileWatcher.Event.Updated, {
            file: filepath,
            event: exists ? "change" : "add",
          })

          let output = "Wrote file successfully."
          yield* lsp.touchFile(filepath, true)
          const diagnostics = yield* lsp.diagnostics()
          const normalizedFilepath = AppFileSystem.normalizePath(filepath)
          let projectDiagnosticsCount = 0
          for (const [file, issues] of Object.entries(diagnostics)) {
            const current = file === normalizedFilepath
            if (!current && projectDiagnosticsCount >= MAX_PROJECT_DIAGNOSTICS_FILES) continue
            const block = LSP.Diagnostic.report(current ? filepath : file, issues)
            if (!block) continue
            if (current) {
              output += `\n\nLSP errors detected in this file, please fix:\n${block}`
              continue
            }
            projectDiagnosticsCount++
            output += `\n\nLSP errors detected in other files:\n${block}`
          }

          return {
            title: path.relative(Instance.worktree, filepath),
            metadata: {
              diagnostics,
              diff,
              filepath,
              exists: exists,
            },
            output,
          }
        }).pipe(
          Effect.catch((e) => {
            if (!(e instanceof Bom.WriteEncodingError)) return Effect.die(e)
            return Effect.succeed({
              title: path.relative(params.file_path, ""),
              output: `Failed to write file as ${e.encoding}: ${e.message}. Try changing the encoding parameter to 'utf-8' or check the file content.`,
              metadata: { diagnostics: {}, filepath: params.file_path, exists: false },
            })
          }),
        ),
    }
  }),
)
