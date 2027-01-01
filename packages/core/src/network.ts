import { lookup } from 'node:dns/promises'
import { request as http } from 'node:http'
import { request as https } from 'node:https'
import { isIP } from 'node:net'
import { networkInterfaces } from 'node:os'
import ipaddr from 'ipaddr.js'
import { InputError } from './common.js'

export type Destination = 'public' | 'github' | 'model'
export interface RequestConfig {
  destination?: Destination
  headers?: Record<string, string>
  payload?: string
  maxBytes?: number
  timeoutMs?: number
  offline?: boolean
}
export interface ResponseData {
  status: number
  body: string
  url: string
  type: string
  location?: string
  truncated?: boolean
  retryAt?: number
}
export type Transport = (url: string, opts?: RequestConfig) => Promise<ResponseData>
function hostName(u: URL) {
  return u.hostname.replace(/^\[|\]$/g, '').toLowerCase()
}
export function localModel(u: URL) {
  return ['localhost', '127.0.0.1', '::1'].includes(hostName(u))
}
export function isPublicIP(address: string) {
  if (!ipaddr.isValid(address)) return false
  const parsed = ipaddr.parse(address)
  if (parsed.range() !== 'unicast') return false
  if (parsed.kind() === 'ipv6') {
    // Only ordinary global unicast. Exclude IPv4 transition and documentation ranges.
    const h = parsed.toByteArray()
    if ((h[0]! & 0xe0) !== 0x20 || (h[0] === 0x20 && h[1] === 2)) return false
  }
  return true
}
export function validateDestination(u: URL, dest: Destination, offline = false) {
  const name = hostName(u)
  if (
    !['https:', 'http:'].includes(u.protocol) ||
    u.username ||
    u.password ||
    !name ||
    u.href.length > 4096
  )
    throw new InputError('不支持该链接格式或地址含凭据')
  if (dest === 'model' && localModel(u)) return
  if (offline) throw new InputError('已启用离线模式，未访问外部地址')
  if (dest === 'model' && u.protocol !== 'https:') throw new InputError('非本机模型必须使用 HTTPS')
  if (dest === 'github' && u.origin !== 'https://api.github.com')
    throw new InputError('GitHub API 重定向目标不可信')
  if (dest !== 'model' && u.port) throw new InputError('验真只支持标准 HTTP(S) 端口')
  if (
    isIP(name)
      ? !isPublicIP(name)
      : !name.includes('.') ||
        /(?:^|\.)(?:localhost|local|internal|localdomain|lan|home|arpa|invalid|test|onion)\.?$/i.test(
          name,
        )
  ) {
    throw new InputError('已阻止非公网或保留地址')
  }
}
const fakeAddress = (a: string) => /^198\.(?:18|19)\./.test(a) && isIP(a) === 4
// Some local DNS tunnels have a virtual interface and synthesize 198.18/15 answers.
// Never accept that range in a URL. Require a DNS name, TLS, standard port and a local tunnel.
export function tunnelTarget(u: URL, address: string) {
  return (
    process.env.ARMORY_STRICT_DNS !== '1' &&
    u.protocol === 'https:' &&
    !u.port &&
    !isIP(hostName(u)) &&
    /\.[a-z]{2,63}$/i.test(hostName(u)) &&
    fakeAddress(address) &&
    Object.values(networkInterfaces()).some((items) =>
      items?.some((i) => !i.internal && fakeAddress(i.address)),
    )
  )
}
async function resolveAddress(u: URL, dest: Destination) {
  const host = hostName(u)
  if (dest === 'model' && localModel(u)) {
    const address = host === 'localhost' ? '127.0.0.1' : host
    return { address, family: isIP(address) }
  }
  const records = isIP(host)
    ? [{ address: host, family: isIP(host) }]
    : await lookup(host, { all: true, verbatim: true })
  if (!records.length || records.some((r) => !isPublicIP(r.address) && !tunnelTarget(u, r.address)))
    throw new InputError('域名未解析到可信的公网地址')
  return records.find((r) => r.family === 4) ?? records[0]!
}
async function once(u: URL, opts: RequestConfig, signal: AbortSignal): Promise<ResponseData> {
  const dest = opts.destination || 'public'
  validateDestination(u, dest, opts.offline)
  const { address, family } = await resolveAddress(u, dest)
  signal.throwIfAborted()
  const limit = opts.maxBytes ?? 650_000
  return new Promise((resolve, reject) => {
    // Connect to the validated literal IP. Keep the original Host and TLS SNI.
    const headers: Record<string, string> = {
      Host: u.host,
      'User-Agent': 'NoxVault/1.2 (local tool verification)',
      'Accept-Encoding': 'identity',
      ...opts.headers,
    }
    if (opts.payload !== undefined) {
      headers['Content-Type'] = 'application/json'
      headers['Content-Length'] = String(Buffer.byteLength(opts.payload))
    }
    const req = (u.protocol === 'https:' ? https : http)(
      {
        hostname: address,
        family,
        port: u.port || undefined,
        servername: isIP(hostName(u)) ? undefined : hostName(u),
        path: u.pathname + u.search,
        method: opts.payload === undefined ? 'GET' : 'POST',
        headers,
        agent: false,
        signal,
      },
      (res) => {
        const status = res.statusCode || 0
        let retryAt: number | undefined
        if (
          dest === 'github' &&
          (status === 429 ||
            res.headers['x-ratelimit-remaining'] === '0' ||
            (status === 403 && res.headers['retry-after']))
        ) {
          const now = Date.now()
          const wait = Number(res.headers['retry-after'])
          const reset = Number(res.headers['x-ratelimit-reset']) * 1000
          const fallback = Date.parse(res.headers['retry-after'] || '')
          const when =
            wait > 0
              ? now + wait * 1000
              : reset > now
                ? reset + 1000
                : fallback > now
                  ? fallback
                  : now + 60000
          retryAt = Math.min(now + 86400000, when)
        }
        const meta = {
          status,
          url: u.href,
          type: res.headers['content-type'] || '',
          location: res.headers.location,
          retryAt,
        }
        if (status >= 300 && status < 400) {
          resolve({ ...meta, body: '' })
          res.destroy()
          return
        }
        if (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity') {
          reject(new InputError('服务器未提供可读取的原文'))
          res.destroy()
          return
        }
        const chunks: Buffer[] = []
        let size = 0
        res.on('data', (data: Buffer) => {
          size += data.length
          if (size > limit) {
            chunks.push(data.subarray(0, data.length - (size - limit)))
            resolve({ ...meta, body: Buffer.concat(chunks).toString('utf8'), truncated: true })
            res.destroy()
          } else chunks.push(data)
        })
        res.on('error', reject)
        res.on('end', () => resolve({ ...meta, body: Buffer.concat(chunks).toString('utf8') }))
      },
    )
    req.on('error', reject)
    req.end(opts.payload)
  })
}

export const request: Transport = async (input, opts = {}) => {
  const controller = new AbortController()
  let timer: NodeJS.Timeout | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new InputError('连接超时，稍后可重新验真'))
      controller.abort()
    }, opts.timeoutMs ?? 12000)
  })
  try {
    let u = new URL(input)
    for (let redirects = 0; redirects <= 4; redirects++) {
      const result = await Promise.race([once(u, opts, controller.signal), deadline])
      if (![301, 302, 303, 307, 308].includes(result.status) || !result.location) return result
      if (opts.destination === 'model' || opts.payload !== undefined)
        throw new InputError('模型地址发生重定向，已停止发送，请填写最终接口地址')
      const next = new URL(result.location, u)
      if (u.protocol === 'https:' && next.protocol !== 'https:')
        throw new InputError('已阻止不安全的 HTTPS 降级跳转')
      u = next
    }
    throw new InputError('链接重定向次数过多')
  } catch (error) {
    if (error instanceof InputError) throw error
    const code = (error as NodeJS.ErrnoException)?.code || ''
    if (['ENOTFOUND', 'EAI_AGAIN'].includes(code))
      throw new InputError('域名解析失败，暂时无法判断链接是否有效')
    if (code === 'ECONNREFUSED') throw new InputError('目标拒绝连接，请检查服务是否启动')
    throw new InputError('无法建立连接，请检查网络或证书后重试')
  } finally {
    clearTimeout(timer)
  }
}
