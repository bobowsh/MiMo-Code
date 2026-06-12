/**
 * Bun API polyfill for Node.js 运行时。
 *
 * build-node.ts 用 target:"node" 打包，但 Bun.build 不会把源码中的
 * Bun.file() / Bun.write() 替换为 Node.js 等效 API。
 * 本文件在 server 入口最先加载，使 globalThis.Bun 在 Node.js 下可用。
 *
 * 只覆盖 server bundle 实际用到的 Bun API：
 *   - Bun.file(path).text()
 *   - Bun.file(path).exists()
 *   - Bun.file(path).arrayBuffer()
 *   - Bun.write(path, content)
 *   - Bun.version
 */

import fs from "node:fs/promises"
import path from "node:path"

// @ts-ignore - 只在 Node.js 下注入，此时 Bun 类型不可用
globalThis.Bun ??= createPolyfill()

function createPolyfill() {
  class BunFile {
    #path: string

    constructor(filePath: string) {
      this.#path = filePath
    }

    async text(): Promise<string> {
      return fs.readFile(this.#path, "utf-8")
    }

    async exists(): Promise<boolean> {
      try {
        await fs.access(this.#path)
        return true
      } catch {
        return false
      }
    }

    async arrayBuffer(): Promise<ArrayBuffer> {
      const buffer = await fs.readFile(this.#path)
      return buffer.buffer as ArrayBuffer
    }
  }

  function file(filePath: string): BunFile {
    return new BunFile(filePath)
  }

  async function write(
    destination: string,
    content: string | ArrayBuffer | Uint8Array,
  ): Promise<number> {
    const dir = path.dirname(destination)
    await fs.mkdir(dir, { recursive: true })
    if (typeof content === "string") {
      await fs.writeFile(destination, content, "utf-8")
    } else {
      await fs.writeFile(destination, new Uint8Array(
        content instanceof ArrayBuffer ? content : content,
      ))
    }
    return typeof content === "string"
      ? Buffer.byteLength(content, "utf-8")
      : content.byteLength
  }

  return { file, write, version: "1.0.0-node-polyfill", $: undefined }
}
