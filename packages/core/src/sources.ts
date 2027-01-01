import { SAXParser } from 'parse5-sax-parser'
import { z } from 'zod'
import type { Entry, Evidence, Kind } from '@armory/shared'
import { compact, InputError, messageOf } from './common.js'
import { cleanUrl, kindOf, repoOf, singlePost } from './ingest.js'
import type { Transport, ResponseData } from './network.js'
import type { Settings } from './settings.js'

export interface Findings {
  name: string
  summary: string
  evidence: Evidence
  kind: Kind
  url: string | null
  text: string
  outcome: 'ok' | 'dead' | 'uncertain' | 'archived' | 'empty'
}
export function licenseHint(spdx: string) {
  if (/^(?:MIT|ISC|BSD-[23]-Clause|Apache-2\.0|Zlib|0BSD|BSL-1\.0|Unlicense|CC0-1\.0)$/i.test(spdx))
    return '通常可商用 · 按原协议保留声明并履行相应义务'
  if (
    /^(?:A?GPL-[23]\.0|LGPL-2\.[01]|LGPL-3\.0|MPL-2\.0|EPL-2\.0)(?:-only|-or-later)?$/i.test(spdx)
  )
    return '有条件可商用 · 可能有源码提供、同许可等义务'
  if (/(?:^|-)NC(?:-|$)|NonCommercial/i.test(spdx)) return '含非商业限制 · 商用需另获授权'
  return '商用权限未确认 · 请逐项核对 LICENSE 或联系作者'
}
function environment(readme: string): Pick<Evidence, 'dependencies' | 'complexity'> {
  const rules: [string, RegExp][] = [
    ['Node.js', /\b(node(?:\.js)?|npm|npx|pnpm|yarn|bun)\b/i],
    ['Python', /\b(python[23]?|pip[3]?|pyproject|conda|poetry|uv (?:run|pip|sync))\b/i],
    ['Rust', /\b(rust|cargo)\b/i],
    ['Go', /\b(golang|go (?:install|build|run)|go 1\.\d+)\b/i],
    ['JVM', /\b(java|jvm|maven|gradle)\b/i],
    ['Docker', /\b(docker|containerd)\b/i],
    ['数据库', /\b(redis|mysql|postgresql|postgres|mongodb)\b/i],
    ['GPU / CUDA', /\b(cuda|nvidia|gpu required)\b/i],
    ['系统编译工具', /\b(cmake|gcc|clang|build-essential|make install)\b/i],
    ['模型凭据', /\b(?:OPENAI_API_KEY|ANTHROPIC_API_KEY|API[_ ]KEY)\b/i],
  ]
  const dependencies = rules.filter(([, r]) => r.test(readme)).map(([k]) => k)
  return {
    dependencies,
    complexity: !dependencies.length
      ? '未知'
      : dependencies.length >= 4 || dependencies.includes('GPU / CUDA')
        ? '高'
        : dependencies.length >= 2
          ? '中'
          : '低',
  }
}
export function markdownText(raw: string) {
  return compact(
    raw
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/<[^>\n]+>/g, ' ')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[*#_`|~>\[\]]/g, ' '),
    1600,
  )
}
function classifyHttp(f: Findings, res: ResponseData) {
  const e = f.evidence
  e.httpStatus = res.status
  if (res.retryAt)
    e.notes.push(
      'GitHub API 配额受限，请于 ' +
        new Date(res.retryAt).toLocaleString('zh-CN', { hour12: false }) +
        ' 后重试',
    )
  if (res.status >= 200 && res.status < 300) return true
  if ([404, 410].includes(res.status)) {
    f.outcome = 'dead'
    e.signals.push(
      f.kind === 'github' ? '仓库不存在或当前凭据无访问权' : '请求的资源不存在或已移除',
    )
  } else {
    f.outcome = 'uncertain'
    e.signals.push(
      [401, 403, 429].includes(res.status)
        ? '访问受限或被限流，请核对权限后重试'
        : '服务暂不可用，不能断定项目已失效',
    )
  }
  return false
}
function json(body: string): unknown {
  try {
    return JSON.parse(body)
  } catch {
    throw new InputError('上游没有返回可读的 JSON 资料')
  }
}
const metadata = z.object({
  name: z.string(),
  full_name: z.string(),
  description: z.string().nullish(),
  private: z.boolean().optional(),
  stargazers_count: z.number(),
  forks_count: z.number(),
  archived: z.boolean(),
  disabled: z.boolean().optional(),
  license: z.object({ spdx_id: z.string().nullish() }).nullish(),
})
const commit = z.array(
  z.object({
    commit: z.object({
      committer: z.object({ date: z.string() }).nullish(),
      author: z.object({ date: z.string() }).nullish(),
    }),
  }),
)
async function github(f: Findings, transport: Transport, settings: Settings) {
  const repo = repoOf(new URL(f.url!))
  if (!repo) throw new InputError('未能解析 GitHub 仓库')
  const token = settings.secrets.githubToken
  const get = (path = '', raw = false) =>
    transport('https://api.github.com/repos/' + repo + path, {
      destination: 'github',
      offline: settings.offline,
      headers: {
        Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      maxBytes: raw ? 512000 : 300000,
    })
  const e = f.evidence
  const result = await get()
  if (!classifyHttp(f, result)) return
  const parsed = metadata.safeParse(json(result.body))
  if (!parsed.success) throw new InputError('仓库信息不完整，保留以便复查')
  const m = parsed.data
  if (m.private) {
    e.signals.push('检测到私有仓库，已停止读取正文及模型分析')
    f.outcome = 'uncertain'
    return
  }
  f.name = compact(m.name, 80)
  f.summary = compact(m.description || '')
  e.stars = m.stargazers_count
  e.forks = m.forks_count
  e.archived = m.archived
  e.license = m.license?.spdx_id || '未声明'
  e.commercial = licenseHint(e.license)
  e.notes.push('GitHub REST · ' + compact(m.full_name, 150))
  if (m.archived || m.disabled) {
    f.outcome = 'archived'
    e.signals.push(m.archived ? '仓库已归档，后续更新可能受限' : '仓库已被禁用')
  }
  const [latest, docs] = await Promise.allSettled([
    get('/commits?per_page=1'),
    get('/readme', true),
  ])
  if (latest.status === 'fulfilled' && latest.value.status === 200) {
    try {
      const first = commit.parse(json(latest.value.body))[0]?.commit
      const date = first?.committer?.date || first?.author?.date
      if (date && Number.isFinite(Date.parse(date))) {
        e.lastCommit = new Date(date).toISOString()
        e.ageDays = Math.max(0, Math.floor((Date.now() - Date.parse(date)) / 86400000))
      }
    } catch {}
  } else if (latest.status === 'fulfilled' && latest.value.status === 409) {
    f.outcome = 'empty'
    e.signals.push('仓库目前没有可用提交')
  }
  if (e.ageDays === undefined) e.notes.push('未获得真实提交日期，未使用推送时间代替')
  if (docs.status === 'fulfilled' && docs.value.status === 200) {
    let raw = docs.value.body
    if (raw.trimStart().startsWith('{')) {
      try {
        const obj = JSON.parse(raw)
        if (obj.encoding === 'base64' && typeof obj.content === 'string')
          raw = Buffer.from(obj.content, 'base64').toString('utf8')
      } catch {}
    }
    e.readme = raw.slice(0, 100000).replace(/\u0000/g, '')
    if (raw.length > 100000 || docs.value.truncated)
      e.notes.push('README 较长，已截取开头用于本地分析')
    e.excerpt = markdownText(e.readme)
    Object.assign(e, environment(e.readme))
    if (!f.summary) f.summary = compact(e.excerpt, 180)
    e.notes.push('环境复杂度按 README 中提及的运行时和服务估算，可能含可选依赖')
  } else e.notes.push('未读到 README，请检查文档、API 配额或访问权限')
  if (e.ageDays !== undefined && e.ageDays > 365)
    e.signals.push('最近一次提交距今 ' + e.ageDays + ' 天')
  if (e.commercial.includes('未确认') || e.commercial.includes('限制')) e.signals.push(e.commercial)
}

// Stream HTML tokens without running JavaScript or building an unbounded DOM tree.
function readHTML(html: string, post = false) {
  const parser = new SAXParser()
  const ignored = new Set([
    'style',
    'script',
    'iframe',
    'canvas',
    'noscript',
    'template',
    'svg',
    'nav',
    'header',
    'footer',
  ])
  const hidden: string[] = []
  const meta = new Map<string, string>()
  let heading = '',
    title = '',
    body = '',
    part = '',
    hasParagraph = false,
    done = false,
    inLink = false
  parser.on('startTag', ({ tagName: tag, attrs, selfClosing }) => {
    if (done) return
    if (ignored.has(tag) && !selfClosing) hidden.push(tag)
    if (hidden.length) return
    const attr = (key: string) => attrs.find((a) => a.name === key)?.value || ''
    if (tag === 'meta') meta.set((attr('name') || attr('property')).toLowerCase(), attr('content'))
    if (tag === 'title' || (tag === 'h1' && !heading)) part = tag
    if (post && tag === 'p' && !hasParagraph) {
      hasParagraph = true
      body = ''
    }
    if (post && tag === 'a' && /^https?:\/\//i.test(attr('href'))) {
      body += ' ' + attr('href') + ' '
      inLink = true
    }
    if (tag === 'br') body += ' '
  })
  parser.on('endTag', ({ tagName: tag }) => {
    if (hidden.length) {
      if (hidden.at(-1) === tag) hidden.pop()
      return
    }
    if (part === tag) part = ''
    if (post && hasParagraph && tag === 'p') done = true
    if (tag === 'a') inLink = false
    if (/^(?:p|h[1-6]|li|section|div|tr|td|a|button)$/.test(tag)) body += ' '
  })
  parser.on('text', ({ text }) => {
    if (done || hidden.length || inLink) return
    if (part === 'title') title += text
    else {
      if (part === 'h1') heading += text
      body += text
    }
  })
  parser.end(html)
  return {
    title: compact(meta.get('og:title') || title || heading, 100),
    desc: compact(meta.get('description') || meta.get('og:description') || '', 380),
    article: compact(body, 30000),
  }
}
export function analyzePage(html: string) {
  const { title, desc, article } = readHTML(html)
  const text = compact(desc + ' ' + article, 30000)
  const cardFree =
    /\b(?:no (?:credit |debit )?card (?:is )?(?:required|needed)|without (?:a )?(?:credit )?card)\b|无需(?:信用卡|绑卡)|免绑卡|不需要信用卡/i
  const cardPaid =
    /(?:credit |debit )?card (?:is )?required|required (?:a )?credit card|需(?:要)?(?:信用卡|绑卡)|必须绑卡/i
  const subscription =
    /(?:[$€£¥￥]\s*[1-9]\d*(?:\.\d+)?(?:\s*\/|\s*per\b|\s*[月年])|(?:付费订阅|需付费|购买套餐|按月付费|订阅费用|付费版|paid (?:plan|subscription)|per month|pricing plans|monthly subscription|billing required|free trial|免费试用))/i
  const free =
    /(?:free (?:forever|tier|plan|to use|of charge)|for free|永久免费|完全免费|免费版|免费使用)/i
  const paid = subscription.test(text),
    freeTier = free.test(text)
  const pricing =
    paid && freeTier
      ? '有免费额度及付费方案'
      : paid
        ? '存在收费或试用信号'
        : freeTier
          ? '宣称可免费使用'
          : '未确认'
  const creditCard = cardFree.test(text)
    ? '页面称无需绑卡'
    : cardPaid.test(text)
      ? '可能需要绑卡'
      : '未确认'
  const match =
    text.match(cardFree) || text.match(cardPaid) || text.match(subscription) || text.match(free)
  const priceEvidence =
    match?.index === undefined
      ? undefined
      : text.slice(Math.max(0, match.index - 50), match.index + 100)
  return { title, desc, article, text, pricing, creditCard, priceEvidence }
}
async function website(f: Findings, transport: Transport, settings: Settings) {
  const result = await transport(f.url!, {
    offline: settings.offline,
    headers: { Accept: 'text/html,text/plain;q=0.9' },
  })
  const e = f.evidence
  if (!classifyHttp(f, result)) return
  e.target = cleanUrl(result.url)
  if (kindOf(e.target) === 'github') {
    f.kind = 'github'
    f.url = e.target
    return github(f, transport, settings)
  }
  if (kindOf(e.target) === 'x') {
    f.kind = 'x'
    f.url =
      e.notes.find((s) => s.startsWith('原帖来源 · '))?.slice('原帖来源 · '.length) || e.target
    f.outcome = 'uncertain'
    e.signals.push('外链返回 X 页面，未找到独立项目地址，请补充官网或仓库链接')
    return
  }
  f.url = e.target
  if (result.type && !/text\/(?:html|plain)|application\/xhtml/i.test(result.type)) {
    f.outcome = 'uncertain'
    e.signals.push('链接可访问，但未返回可读网页')
    return
  }
  const page = analyzePage(result.body)
  if (
    /just a moment|attention required|checking your browser|access denied|captcha|sign in to continue|登录后查看|安全检查/i.test(
      page.title + ' ' + page.text.slice(0, 150),
    ) ||
    page.text.length < 80
  ) {
    f.outcome = 'uncertain'
    e.signals.push('正文太少、需要登录或仅支持动态渲染，无法核实功能')
  }
  const brand = new URL(e.target).hostname.replace(/^www\./, '').split('.')[0]!
  const sections = page.title
    .split(/\s*[|–—]\s*|\s+-\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
  const byDomain = sections.find(
    (t) => t.toLowerCase().replace(/[^a-z\d]/g, '') === brand.replace(/[^a-z\d]/g, ''),
  )
  f.name = compact(byDomain || sections[0] || f.name, 70)
  f.summary = compact(page.desc || page.article, 180)
  e.excerpt = page.text.slice(0, 6000)
  e.pricing = page.pricing
  e.creditCard = page.creditCard
  e.priceEvidence = page.priceEvidence
  e.notes.push('仅分析当前公开页面的静态文字，不登录、不提交表单。未提及收费不代表免费。')
  if (/收费|付费/.test(page.pricing)) e.signals.push(page.pricing)
  if (page.creditCard.includes('可能')) e.signals.push(page.creditCard)
}

async function resolvePost(f: Findings, transport: Transport, settings: Settings) {
  const e = f.evidence
  const original = f.url!
  const oembed =
    'https://publish.twitter.com/oembed?omit_script=true&dnt=true&url=' +
    encodeURIComponent(original.replace('https://x.com/', 'https://twitter.com/'))
  const response = await transport(oembed, { offline: settings.offline, maxBytes: 128000 })
  f.outcome = 'uncertain'
  e.httpStatus = response.status
  if (response.status !== 200) {
    e.signals.push('无法读取公开 X 帖子，请粘贴原帖文字或截图')
    return
  }
  const html = z.object({ html: z.string() }).safeParse(json(response.body))
  if (!html.success) {
    e.signals.push('未取得公开帖子内容')
    return
  }
  const post = readHTML(html.data.html, true).article.slice(0, 4000)
  e.notes.push('原帖来源 · ' + original)
  f.text = post || f.text
  const target = singlePost(post, 'paste').find((c) => c.url && kindOf(c.url) !== 'x')?.url
  if (!target) {
    e.signals.push('帖子没有可核对的项目链接')
    e.excerpt = post
    return
  }
  f.url = target
  f.kind = kindOf(target)
  e.target = target
  f.outcome = 'ok'
  delete e.httpStatus
}
export async function gather(
  entry: Entry,
  transport: Transport,
  settings: Settings,
): Promise<Findings> {
  const f: Findings = {
    name: entry.name,
    summary: '',
    text: entry.sourceText,
    url: entry.url,
    kind: entry.kind,
    outcome: 'ok',
    evidence: {
      checkedAt: new Date().toISOString(),
      engine: 'rules',
      target: entry.url || undefined,
      notes: [],
      signals: [],
    },
  }
  if (!entry.url) {
    f.outcome = 'uncertain'
    f.evidence.signals.push('缺少可核对的公开链接，原文已保留')
    return f
  }
  if (settings.offline) {
    f.outcome = 'uncertain'
    f.evidence.signals.push('离线模式下未联网核实')
    return f
  }
  try {
    if (f.kind === 'x') await resolvePost(f, transport, settings)
    if (f.kind === 'github') await github(f, transport, settings)
    if (f.kind === 'web') await website(f, transport, settings)
  } catch (error) {
    f.outcome = 'uncertain'
    f.evidence.signals.push(messageOf(error, '来源暂时无法读取，稍后可重新验真'))
  }
  return f
}
