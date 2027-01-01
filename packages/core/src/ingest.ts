import { createHash } from 'node:crypto'
import { batchLimit, type Candidate, type Kind, type Origin } from '@armory/shared'
import { compact, InputError } from './common.js'

const xHosts = new Set(['x.com', 'twitter.com', 'mobile.twitter.com', 'mobile.x.com'])
const ignored = /^(?:utm_.+|fbclid|gclid|mc_cid|mc_eid|ref_src|ref_url|share_id|spm|si)$/i
const sensitive =
  /(?:^|[_.-])(?:api[_-]?key|access[_-]?token|auth|password|token|secret|signature|credential|session|jwt|key)(?:$|[_.-])/i
const repoPattern = /^\/([a-z\d](?:[a-z\d-]{0,38}))\/([a-z\d_.-]{1,100})(?:\/|$)/i
const githubPages = new Set([
  'features',
  'topics',
  'marketplace',
  'settings',
  'search',
  'orgs',
  'users',
  'login',
  'sponsors',
  'collections',
  'events',
  'explore',
  'about',
  'site',
  'apps',
  'notifications',
  'pulls',
  'enterprise',
  'pricing',
])
export function repoOf(url: URL) {
  if (url.hostname !== 'github.com') return null
  const m = url.pathname.match(repoPattern)
  if (!m || githubPages.has(m[1]!.toLowerCase())) return null
  const repo = m[2]!.replace(/\.git$/i, '')
  if (!repo || /^\.+$/.test(repo)) return null
  return m[1] + '/' + repo
}

export function cleanUrl(input: string) {
  const s = input.trim().replace(/[.,!?:;，。？！；：、\])}》〉」』】“”’）]+$/gu, '')
  if (!s || s.length > 2048) throw new InputError('链接为空或过长')
  if (/^[a-z][a-z\d+.-]*:/i.test(s) && !/^https?:\/\//i.test(s))
    throw new InputError('仅支持 HTTP(S) 链接')
  let u: URL
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s)
  } catch {
    throw new InputError('请检查链接格式')
  }
  if (
    !['http:', 'https:'].includes(u.protocol) ||
    !u.hostname ||
    u.username ||
    u.password ||
    u.port ||
    /\s/.test(s)
  ) {
    throw new InputError('仅支持无凭据、使用默认端口的 HTTP(S) 公开链接')
  }
  u.hash = ''
  if (/^www\.(github\.com|x\.com|twitter\.com)$/.test(u.hostname)) u.hostname = u.hostname.slice(4)
  if (u.hostname === 't.co') u.protocol = 'https:'
  const repo = repoOf(u)
  if (repo) return 'https://github.com/' + repo
  if (xHosts.has(u.hostname)) {
    const status = u.pathname.match(/^\/(?:i\/web|i|[\w]+)\/status(?:es)?\/(\d+)/i)
    if (status) return 'https://x.com/' + u.pathname.split('/')[1] + '/status/' + status[1]
  }
  for (const key of [...u.searchParams.keys()]) {
    if (sensitive.test(key)) throw new InputError('链接似乎含访问凭据，请先移除敏感参数')
    if (ignored.test(key)) u.searchParams.delete(key)
  }
  return u.href
}
export function kindOf(url: string | null): Kind {
  if (!url) return 'text'
  const u = new URL(url)
  return repoOf(u) ? 'github' : xHosts.has(u.hostname) ? 'x' : 'web'
}
export function uniqueKey(c: Candidate) {
  const k = kindOf(c.url)
  if (c.url) {
    const u = new URL(c.url)
    if (k === 'github') return 'github:' + u.pathname.toLowerCase()
    if (k === 'x' && u.pathname.includes('/status/')) return 'x:' + u.pathname.split('/').pop()
    u.searchParams.sort()
    return 'url:' + u.hostname + u.pathname.replace(/\/+$/, '') + u.search
  }
  return (
    'text:' +
    createHash('sha256')
      .update(compact(c.text, 12000).normalize('NFKC').toLowerCase())
      .digest('hex')
  )
}
export function candidateName(c: Candidate) {
  if (c.name) return compact(c.name, 84)
  if (!c.url) return compact(c.text, 42)
  const u = new URL(c.url)
  return (
    repoOf(u)?.split('/')[1] ||
    (kindOf(c.url) === 'x'
      ? 'X 帖子 · ' + u.pathname.split('/').pop()
      : u.hostname.replace(/^www\./, ''))
  )
}
const publicLink =
  /(?:https?:\/\/|(?:www\.)?(?:github\.com|x\.com|twitter\.com)\/|www\.)[^\s<>"'`\u3000，。！？；：、（）【】《》「」“”]+/giu
export function extractLinks(s: string): string[] {
  const matches: string[] = s.match(publicLink) || []
  if (!matches.length && /^(?:[a-z0-9-]+\.)+[a-z]{2,63}(?:\/\S*)?$/i.test(s.trim()))
    matches.push(s.trim())
  return matches
}
export function singlePost(text: string, origin: Origin): Candidate[] {
  const body = text.trim()
  if (!body) return []
  if (body.length > 12000) throw new InputError('单条文字请控制在 12,000 字以内')
  const raw = extractLinks(body).map((s) =>
    s.replace(
      /^((?:https?:\/\/)?(?:www\.)?github\.com\/[a-z\d-]+\/[a-z\d_.-]+)[\p{Script=Han}].*$/iu,
      '$1',
    ),
  )
  if (!raw.length) {
    if (/^(?:\w[\w.+-]*:\/{1,2}|(?:javascript|file|data):)/i.test(body))
      throw new InputError('请使用 HTTP(S) 公开链接')
    return [{ text: body, url: null, origin }]
  }
  const links = raw.map(cleanUrl)
  const repos = links.filter((u) => kindOf(u) === 'github')
  const websites = links.filter(
    (u) => kindOf(u) === 'web' && !['t.co', 'pic.twitter.com'].includes(new URL(u).hostname),
  )
  const short = links.filter((u) => new URL(u).hostname === 't.co')
  const selected = repos.length ? repos : websites.length ? websites : short.length ? short : links
  const normalized = raw.reduce((s, match, i) => s.replace(match, () => links[i]!), body)
  return [...new Set(selected)].map((url) => ({ origin, url, text: normalized }))
}
export interface Parsed {
  items: Candidate[]
  skipped: number
}
export function parseText(text: string, origin: Origin = 'paste', batch = false): Parsed {
  const content = text.trim()
  if (!content) throw new InputError('请先粘贴链接或帖子内容')
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^(?:[-*•]|\d+\.)\s+/, ''))
    .filter(Boolean)
  const raw = extractLinks(content)
  const linkList = raw.length > 1 && !content.replace(publicLink, '').replace(/[\s,;，；、]/g, '')
  const multiple = lines.length > 1 && lines.every((line) => extractLinks(line).length > 0)
  const entries = linkList ? raw : batch || multiple ? lines : [content]
  if (entries.length > batchLimit)
    throw new InputError('一次最多导入 ' + batchLimit + ' 条，建议分批提交')
  const items: Candidate[] = []
  let skipped = 0
  for (const line of entries) {
    try {
      const candidates = singlePost(
        line,
        entries.length > 1 && origin === 'paste' ? 'batch' : origin,
      )
      if (batch && candidates.every((c) => !c.url)) {
        skipped++
        continue
      }
      items.push(...candidates)
    } catch (error) {
      if (entries.length === 1) throw error
      skipped++
    }
  }
  return validateParsed(items, skipped)
}
function validateParsed(items: Candidate[], skipped: number): Parsed {
  if (!items.length) throw new InputError('未找到有效内容，请检查链接或 X 书签格式')
  if (items.length > batchLimit)
    throw new InputError('一次最多导入 ' + batchLimit + ' 条，建议分批提交')
  return { items, skipped }
}

// Accept JSON arrays, X archive assignments and common nested tweet exports. Never evaluate script.
export function parseBookmarks(file: string): Parsed {
  let value: unknown
  try {
    value = JSON.parse(
      file
        .trim()
        .replace(/^window\.YTD\.[\w.]+\s*=\s*/, '')
        .replace(/;\s*$/, ''),
    )
  } catch {
    throw new InputError('无法解析 JSON，请使用书签导出文件或合法的 JSON 数组')
  }
  const items: Candidate[] = []
  let visited = 0,
    skipped = 0
  function visit(v: unknown, depth = 0) {
    if (++visited > 30000 || depth > 20 || items.length > batchLimit)
      throw new InputError('书签结构过深或超过 500 条，请拆分导入')
    if (Array.isArray(v)) {
      for (const node of v) visit(node, depth + 1)
      return
    }
    if (typeof v === 'string') {
      try {
        if (v.trim()) items.push(...singlePost(v, 'bookmark'))
        else skipped++
      } catch {
        skipped++
      }
      return
    }
    if (!v || typeof v !== 'object') {
      skipped++
      return
    }
    const obj = v as Record<string, unknown>
    for (const field of [
      'bookmarks',
      'tweets',
      'items',
      'results',
      'links',
      'entries',
      'data',
      'bookmark',
      'tweet',
      'legacy',
      'tweet_results',
      'result',
    ]) {
      if (obj[field] && typeof obj[field] === 'object') {
        visit(obj[field], depth + 1)
        return
      }
    }
    const first = (...keys: string[]) =>
      keys.map((k) => obj[k]).find((e): e is string => typeof e === 'string' && !!e.trim()) || ''
    let body = first('full_text', 'fullText', 'text', 'content', 'description', 'title')
    const entities = (obj.entities as { urls?: unknown[] } | undefined)?.urls || obj.urls
    if (Array.isArray(entities))
      for (const entry of entities) {
        const expanded =
          typeof entry === 'string'
            ? entry
            : entry?.expanded_url || entry?.expandedUrl || entry?.unwound_url || entry?.url
        if (typeof expanded !== 'string') continue
        if (typeof entry.url === 'string' && body.includes(entry.url))
          body = body.replace(entry.url, () => expanded)
        else if (!body.includes(expanded)) body += ' ' + expanded
      }
    const id = first('tweetId', 'tweet_id', 'id_str', 'rest_id', 'id')
    const link =
      first('expanded_url', 'expandedUrl', 'url', 'link', 'tweetUrl', 'tweet_url', 'permalink') ||
      (/^\d{5,}$/.test(id) ? 'https://x.com/i/status/' + id : '')
    if (link && !body.includes(link)) body += ' ' + link
    if (!body.trim()) {
      skipped++
      return
    }
    try {
      items.push(...singlePost(body, 'bookmark'))
    } catch {
      skipped++
    }
  }
  visit(value)
  return validateParsed(items, skipped)
}
