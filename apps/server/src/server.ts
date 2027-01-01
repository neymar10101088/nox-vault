import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join, extname } from 'node:path'
import { z } from 'zod'
import {
  Armory,
  InputError,
  messageOf,
  root,
  settingsInput,
  setup,
  skillText,
  syncSkill,
  type Options,
} from '@armory/core'
import { codexStatus } from './codex-status.js'
import { clients, statuses } from '@armory/shared'

const client = z.enum(clients)
const revision = z.number().int().positive()
const idPath = /^\/api\/entries\/([a-z0-9-]{1,50})(?:\/(status|recheck|skill|sync|card))?$/
const field = z
  .string()
  .trim()
  .min(1)
  .max(400)
  .regex(/^[^\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+$/u)
const cardInput = z
  .object({
    tags: z.array(z.string().trim().min(1).max(25)).max(10),
    trigger_scenarios: z.array(field).min(1).max(12),
    capabilities: z.array(field).min(1).max(12),
    input: field,
    output: field,
    install_cmd: field.nullable(),
    run_cmd: field.nullable(),
    risk_level: z.enum(['read_only', 'dependencies', 'external_code']),
  })
  .strict()
const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
}
function json(res: ServerResponse, body: unknown, code = 200) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}
async function read<T>(req: IncomingMessage, schema: z.ZodType<T>, limit = 16000): Promise<T> {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    throw new InputError('仅接受 JSON 请求', 415)
  if (Number(req.headers['content-length'] || 0) > limit)
    throw new InputError('提交的内容过大', 413)
  const chunks: Buffer[] = []
  let n = 0
  for await (const part of req) {
    n += part.length
    if (n > limit) throw new InputError('提交的内容过大', 413)
    chunks.push(part)
  }
  let data: unknown
  try {
    data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new InputError('JSON 请求无效')
  }
  return schema.parse(data)
}
function staticFile(path: string, res: ServerResponse) {
  if (
    !/^\/(?:assets\/[\w@.-]+|favicon\.svg|brand\/(?:nox\.svg|(?:mascot|portrait)\.png))?$/.test(
      path,
    )
  )
    throw new InputError('页面不存在', 404)
  const file = join(root, 'apps', 'web', 'dist', path === '/' ? 'index.html' : path.slice(1))
  const type = contentTypes[extname(file)]
  if (!type || !existsSync(file)) throw new InputError('资源不存在，请先 npm run build', 404)
  res.writeHead(200, {
    'Content-Type': type,
    'Cache-Control': path.startsWith('/assets/')
      ? 'private, max-age=31536000, immutable'
      : 'no-store',
  })
  res.end(readFileSync(file))
}
export function createLocalServer(
  options: Options & { skillsHome?: string; desktop?: boolean } = {},
) {
  const armory = new Armory(options)
  const csrf = randomBytes(32).toString('hex')
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; connect-src 'self'",
    )
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()')
    try {
      const host = req.headers.host
      if (
        !['127.0.0.1:' + req.socket.localPort, 'localhost:' + req.socket.localPort].includes(
          host || '',
        )
      )
        throw new InputError('仅允许本机访问', 403)
      if (!req.url?.startsWith('/') || req.url.startsWith('//')) throw new InputError('无效路径')
      const url = new URL(req.url, 'http://' + host)
      const path = url.pathname
      const method = req.method
      const get = method === 'GET',
        post = method === 'POST'
      if (get && !path.startsWith('/api/')) return staticFile(path, res)
      if (
        (req.headers.origin && req.headers.origin !== 'http://' + host) ||
        (req.headers['sec-fetch-site'] &&
          !['none', 'same-origin'].includes(String(req.headers['sec-fetch-site'])))
      )
        throw new InputError('已阻止跨站请求', 403)
      if (!get && req.headers['x-armory-token'] !== csrf)
        throw new InputError('会话已失效，请刷新看板', 403)
      const db = armory.db
      if (get && path === '/api/session') return json(res, { token: csrf })
      if (get && path === '/api/version')
        return json(res, { version: db.version, queued: db.queued })
      if (get && path === '/api/board') {
        const query = z
          .string()
          .max(300)
          .parse(url.searchParams.get('q') || '')
        const status = z
          .enum(statuses)
          .optional()
          .parse(url.searchParams.get('status') || undefined)
        const version = db.version
        return json(res, { items: db.list(query, status), version, queued: db.queued })
      }
      if (post && path === '/api/ingest') {
        const { kind, content, expected } = await read(
          req,
          z
            .object({
              kind: z.enum(['text', 'batch', 'bookmarks', 'image', 'ocr']),
              content: z.string().min(1),
              expected: z
                .object({
                  model: z.string().max(160),
                  baseUrl: z.string().max(500),
                  cli: z.literal('codex').optional(),
                })
                .strict()
                .optional(),
            })
            .strict(),
          12 * 1024 * 1024,
        )
        if (kind !== 'image' && content.length > 5_000_000)
          throw new InputError('文件过大，请拆分导入', 413)
        return json(
          res,
          kind === 'bookmarks'
            ? armory.ingestBookmarks(content)
            : kind === 'image'
              ? await armory.ingestImage(content, expected)
              : armory.ingestText(
                  content,
                  kind === 'batch' ? 'batch' : kind === 'ocr' ? 'screenshot' : 'paste',
                  kind === 'batch',
                ),
        )
      }
      if (post && path === '/api/recall') {
        const { task } = await read(req, z.object({ task: z.string().trim().min(1).max(3000) }))
        return json(res, { matches: armory.match(task) })
      }
      if (get && path === '/api/settings') return json(res, armory.settings.public())
      if (post && path === '/api/codex/status') {
        await read(req, z.object({}).strict())
        return json(res, await armory.codex.status())
      }
      if (method === 'PUT' && path === '/api/settings')
        return json(res, armory.settings.save(await read(req, settingsInput)))
      if (method === 'DELETE' && path === '/api/samples')
        return json(res, { count: db.clearSamples() })
      if (get && path.startsWith('/api/setup/')) {
        const id = client.parse(path.slice(11))
        const cfg = setup(id, armory.dirs)
        if (id === 'codex' && options.desktop) {
          cfg.codexStatus = codexStatus(cfg)
          const command = join(root, 'scripts', 'connect-codex.mjs')
          if (process.platform === 'win32' && existsSync(command)) {
            const quote = (v: string) => "'" + v.replaceAll("'", "''") + "'"
            cfg.connectCommand = '& ' + quote(process.execPath) + ' ' + quote(command)
          }
        }
        return json(res, cfg)
      }
      const entry = path.match(idPath)
      if (entry) {
        const id = entry[1]!,
          action = entry[2]
        if (get && !action) return json(res, db.get(id))
        if (method === 'DELETE' && !action) {
          const body = await read(req, z.object({ revision }))
          db.delete(id, body.revision)
          return json(res, { ok: true })
        }
        if (post && action === 'status') {
          const body = await read(
            req,
            z.object({ status: z.enum(['verified', 'reference', 'rejected']), revision }),
          )
          return json(res, db.change(id, body.status, body.revision))
        }
        if (post && action === 'recheck') {
          const body = await read(
            req,
            z.object({ revision, link: z.string().trim().min(1).max(2048).optional() }),
          )
          const data = db.change(id, 'recheck', body.revision, body.link)
          armory.pump()
          return json(res, data)
        }
        if (method === 'PUT' && action === 'card') {
          const body = await read(req, z.object({ revision, card: cardInput }), 48000)
          return json(res, db.editCard(id, body.revision, body.card))
        }
        if (get && action === 'skill') {
          const data = skillText(db.get(id))
          res.writeHead(200, {
            'Content-Type': 'text/markdown; charset=utf-8',
            'Content-Disposition': 'attachment; filename="SKILL.md"',
          })
          return res.end(data)
        }
        if (post && action === 'sync') {
          const body = await read(req, z.object({ client, revision }))
          const current = db.get(id)
          if (current.revision !== body.revision)
            throw new InputError('条目已更新，请重新打开', 409)
          const file = syncSkill(body.client, current, options.skillsHome)
          return json(res, { file })
        }
      }
      throw new InputError('接口不存在', 404)
    } catch (error) {
      if (res.writableEnded) return
      if (error instanceof z.ZodError)
        return json(res, { error: '输入参数无效，请检查内容和长度' }, 400)
      const status = error instanceof InputError ? error.status : 500
      if (status === 500) console.error('[Nox Vault] 本地请求失败，请检查数据与文件读写权限。')
      json(res, { error: messageOf(error, '本地服务发生错误，请检查文件权限') }, status)
    }
  })
  server.requestTimeout = 60000
  server.headersTimeout = 10000
  server.on('close', () => armory.close())
  return server
}
