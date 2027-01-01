import type { Entry, FinalStatus } from '@armory/shared'
import { compact, messageOf } from './common.js'
import { type Models, type Verdict, summarizeVerdict } from './models.js'
import type { Transport } from './network.js'
import { compileCard, inferTags } from './semantics.js'
import type { Settings } from './settings.js'
import { gather, type Findings } from './sources.js'
import { uniqueKey } from './ingest.js'

function rules(f: Findings) {
  const e = f.evidence
  let score = 0
  let max = 100
  const cap = (n: number) => {
    max = Math.min(max, n)
  }
  if (f.outcome === 'dead') return { score: 0, max: 0 }
  if (f.outcome === 'uncertain') return { score: e.excerpt ? 45 : 35, max: 59 }
  if (f.outcome === 'empty') return { score: 18, max: 25 }
  if (f.kind === 'github') {
    score = 48
    if (e.readme && e.readme.length >= 120) score += 13
    else {
      cap(64)
      e.signals.push('缺少足够的 README 佐证')
    }
    if (e.ageDays === undefined) {
      cap(69)
      e.signals.push('缺少提交证据')
    } else if (e.ageDays <= 90) score += 17
    else if (e.ageDays <= 365) score += 11
    else if (e.ageDays <= 730) {
      score += 2
      cap(69)
    } else {
      score -= 14
      cap(55)
      e.signals.push('超过两年无提交，可能已停止维护')
    }
    score += e.commercial?.includes('可商用') ? 8 : 0
    score += Math.min(6, Math.round(Math.log10(1 + (e.stars || 0)) * 1.5))
    score += Math.min(3, Math.round(Math.log10(1 + (e.forks || 0))))
    if (e.complexity === '高') score -= 5
    if (f.outcome === 'archived') {
      score -= 30
      cap(55)
    }
  } else {
    score = (e.excerpt?.length || 0) > 350 ? 78 : 65
    if (e.pricing?.includes('免费')) score += 4
    if (e.pricing?.includes('收费')) score -= 6
    if (e.creditCard?.includes('可能')) {
      score -= 15
      cap(69)
    }
    if (!f.name || !f.summary) {
      score -= 15
      cap(65)
    }
  }
  if (
    /全网最强|百分百|一键暴富|完全取代所有|史上最强|永远免费|永久无限|100倍|100x faster|replaces? everything/i.test(
      f.text,
    )
  ) {
    e.signals.push('原帖存在绝对化宣传，需核实对比依据')
    score -= 13
    cap(69)
  }
  return { score, max }
}
export async function triage(
  entry: Entry,
  settings: Settings,
  transport: Transport,
  models: Models,
): Promise<Entry> {
  const f = await gather(entry, transport, settings)
  const e = f.evidence
  let { score, max } = rules(f)
  let verdict: Verdict | undefined
  if (settings.text.enabled && (e.readme || e.excerpt) && ['ok', 'archived'].includes(f.outcome)) {
    try {
      verdict = await models.assess(settings, f.text, e)
      e.model = summarizeVerdict(verdict)
      if (settings.text.cli) e.model.via = settings.text.cli
      e.engine = 'llm'
      score = score * 0.68 + verdict.score * 0.32
      if (verdict.support === 'exaggerated') {
        max = Math.min(max, 60)
        e.signals.push('模型判断原帖有夸大成分')
      } else if (verdict.support === 'partial') score -= 6
    } catch (error) {
      e.notes.push('模型分析未完成，已回退到本地规则。' + messageOf(error))
    }
  }
  score = Math.min(max, Math.max(0, Math.round(score)))
  const status: FinalStatus = score >= 70 ? 'verified' : score >= 30 ? 'reference' : 'rejected'
  const note =
    e.signals[0] ||
    e.model?.critique ||
    (f.kind === 'github'
      ? '仓库可访问且有近期维护，安装前仍需核对版本和依赖。'
      : '页面可访问，使用前请核对实际收费和数据条款。')
  const summary = compact(
    e.model?.summary || f.summary || (f.text !== entry.url ? f.text : '') || note,
    220,
  )
  const tags = inferTags([f.name, summary, (e.excerpt || '').slice(0, 650)].join(' '), verdict)
  const resolved = {
    ...entry,
    sourceText: f.text,
    url: f.url,
    name: f.name,
    kind: f.kind,
    summary,
    tags,
    score,
    status,
    manual: false,
    sample: false,
    comment: compact(note),
    evidence: e,
    card: null,
    worker: null,
  }
  if (f.url !== entry.url && entry.url) e.notes.push('已从原链接解析到项目 · ' + entry.url)
  return { ...resolved, card: status === 'verified' ? compileCard(resolved, verdict) : null }
}
export function canonical(entry: Entry) {
  return uniqueKey({ text: entry.sourceText, url: entry.url, origin: entry.origin })
}
