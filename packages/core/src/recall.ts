import type { Match } from '@armory/shared'
import type { Library } from './database.js'
import { normalize, tokens, topicsFor } from './semantics.js'
import { runbook } from './skills.js'

const general = new Set([
  '页面',
  '文件',
  '数据',
  '内容',
  '自动',
  '文档',
  '报告',
  '测试',
  '网页',
  '生成',
  '转换',
  '批量',
  '本地',
  '输入',
  '输出',
  '截图',
  '工具',
  '使用',
  '管理',
  '开发',
  '提取',
  '运行',
  '结果',
  '转换为',
  '支持',
  '用户',
  '多个',
  '功能',
  '任务',
  '执行',
  '浏览',
  '文字',
  '解析',
  'test',
  'page',
  'read',
  'data',
  'text',
  'web',
  'convert',
  'files',
  'project',
  'local',
  'report',
])
export function recall(db: Library, task: string): Match[] {
  const q = normalize(task)
  const words = tokens(q)
  const goals = topicsFor(q)
  const results = db
    .ranked(q)
    .flatMap(({ entry: e, rank }) => {
      const card = e.card!
      const title = normalize(e.name)
      const scenes = normalize([...e.tags, ...card.trigger_scenarios].join(' '))
      const body = normalize([e.summary, ...card.capabilities, card.input, card.output].join(' '))
      const themes = topicsFor([scenes, body, title].join(' '))
      const shared = goals.filter((g) => themes.includes(g))
      const name = title.length >= 2 && q.includes(title)
      const keys = words.filter((w) => title.includes(w) || scenes.includes(w) || body.includes(w))
      const strong = keys.filter((k) => !general.has(k))
      const exact = card.trigger_scenarios.find((s) => s.length > 2 && q.includes(normalize(s)))
      if (!name && !exact && !shared.length && !strong.length && keys.length < 2) return []
      const reason = [
        ...(name ? ['工具名称 · ' + e.name] : []),
        ...shared.map((t) => '匹配场景 · ' + t),
      ]
      if (exact) reason.push('触发场景 · ' + exact)
      if (keys.length)
        reason.push('关键字 · ' + [...new Set([...strong, ...keys])].slice(0, 5).join('、'))
      const weight =
        Number(name) * 34 +
        Number(!!exact) * 24 +
        shared.length * 12 +
        strong.reduce((n, w) => n + (title.includes(w) ? 7 : scenes.includes(w) ? 4 : 2), 0) +
        Math.min(5, keys.length) +
        Math.min(3, Math.abs(rank)) +
        (e.score || 0) / 100 -
        (e.sample ? 1 : 0)
      return [{ weight, match: { ...runbook(e), reasons: reason.slice(0, 4) } }]
    })
    .sort((a, b) => b.weight - a.weight)
  return results
    .filter((r) => r.weight >= (results[0]?.weight || 0) * 0.3)
    .slice(0, 3)
    .map((r) => r.match)
}
