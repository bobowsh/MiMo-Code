/**
 * 杞婚噺绾х綉缁滆繛閫氭€ф帰娴嬨€? * 鍚?npm registry 鍙戜竴涓?HEAD 璇锋眰锛屽垽鏂兘鍚﹁仈缃戙€? * 瓒呮椂 3 绉掞紝涓嶆姏鍑哄紓甯革紝涓嶄細鍗′綇鍚姩銆? */
const DETECT_URL = "https://registry.npmmirror.com/"
const DETECT_TIMEOUT_MS = 3000

export async function detectNetwork(): Promise<boolean> {
  try {
    const res = await fetch(DETECT_URL, {
      method: "HEAD",
      signal: AbortSignal.timeout(DETECT_TIMEOUT_MS),
    })
    return res.ok
  } catch {
    return false
  }
}
