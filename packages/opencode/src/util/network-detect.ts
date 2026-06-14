/**
 * 轻量级网络连通性探测。
 * 向 npm registry 发一个 HEAD 请求，判断能否联网。
 * 超时 3 秒，不抛出异常，不会卡住启动。
 */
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
