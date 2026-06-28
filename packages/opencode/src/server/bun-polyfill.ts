/**
 * Bun API polyfill for Node.js 杩愯鏃躲€? *
 * build-node.ts 鐢?target:"node" 鎵撳寘锛屼絾 Bun.build 涓嶄細鎶婃簮鐮佷腑鐨? * Bun.file() / Bun.write() 鏇挎崲涓?Node.js 绛夋晥 API銆? * 鏈枃浠跺湪 server 鍏ュ彛鏈€鍏堝姞杞斤紝浣?globalThis.Bun 鍦?Node.js 涓嬪彲鐢ㄣ€? *
 * 鍙鐩?server bundle 瀹為檯鐢ㄥ埌鐨?Bun API锛? *   - Bun.file(path).text()
 *   - Bun.file(path).exists()
 *   - Bun.file(path).arrayBuffer()
 *   - Bun.write(path, content)
 *   - Bun.version
 */

import fs from "node:fs/promises"
import path from "node:path"

// @ts-ignore - 鍙湪 Node.js 涓嬫敞鍏ワ紝姝ゆ椂 Bun 绫诲瀷涓嶅彲鐢?globalThis.Bun ??= createPolyfill()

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
