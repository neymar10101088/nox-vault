import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Armory } from '@armory/core'

// Tests never use the developer's real API keys, database, or skills directory.
for (const key of Object.keys(process.env)) if (key.startsWith('ARMORY_')) delete process.env[key]
export function temp(t, dispose = () => {}) {
  const home = mkdtempSync(join(tmpdir(), 'armory-test-'))
  t.after(async () => {
    await dispose()
    rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 80 })
  })
  return home
}
export function sandbox(t, options = {}) {
  const a = new Armory({
    home: temp(t, () => a.close()),
    background: false,
    seed: false,
    transport: async () => {
      throw new Error('Unexpected network request')
    },
    ...options,
  })
  return a
}
export const repo = 'https://github.com/demo/dataquill'
export const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOjkFhQAAAAASUVORK5CYII='
export const readme = `# DataQuill
Convert PDF, DOCX and spreadsheet files to Markdown. This command-line utility uses Python and
writes UTF-8 output while preserving headings, lists, and tables.
\`\`\`shell
pip install dataquill
dataquill demo.pdf -o out.md
\`\`\`
`
export const modelResult = {
  summary: '在本地将 PDF 文档转为 Markdown',
  critique: '扫描件须配备 OCR。',
  support: 'supported',
  score: 90,
  trigger_scenarios: ['为文章转存 Markdown', '索引合同附件'],
  capabilities: ['保留原文格式与标题'],
  input: 'PDF 文件',
  output: 'Markdown 文本',
  tags: ['文档归档'],
}
export function reply(url, body, status = 200, type = 'application/json') {
  return { url, body: typeof body === 'string' ? body : JSON.stringify(body), status, type }
}
export function fixture({
  metadata = {},
  days = 2,
  docs = readme,
  model = modelResult,
  image,
  website,
  post,
  log = [],
  failGit = 0,
  noCommit = false,
} = {}) {
  return async (url, opts = {}) => {
    log.push([url, opts])
    if (opts.destination === 'model') {
      const vision = Array.isArray(JSON.parse(opts.payload).messages.at(-1).content)
      const content = vision ? image : model
      return reply(url, {
        choices: [
          { message: { content: typeof content === 'string' ? content : JSON.stringify(content) } },
        ],
      })
    }
    if (url.startsWith('https://publish.twitter.com/'))
      return reply(url, { html: post ?? '<p>只有笔记</p>' })
    if (opts.destination === 'github') {
      if (failGit) return reply(url, {}, failGit)
      if (url.endsWith('/commits?per_page=1')) {
        if (noCommit) return reply(url, {}, 503)
        return reply(url, [
          { commit: { committer: { date: new Date(Date.now() - days * 86400000).toISOString() } } },
        ])
      }
      if (url.endsWith('/readme'))
        return docs ? reply(url, docs, 200, 'text/plain') : reply(url, '', 404)
      return reply(url, {
        name: 'DataQuill',
        full_name: 'demo/dataquill',
        description: 'PDF document conversion',
        stargazers_count: 1248,
        forks_count: 85,
        archived: false,
        license: { spdx_id: 'MIT' },
        ...metadata,
      })
    }
    if (website)
      return typeof website === 'string' ? reply(url, website, 200, 'text/html') : website(url)
    return reply(url, '', 404)
  }
}
export function configure(a, changes = {}) {
  const model = { model: 'fixture', baseUrl: 'http://127.0.0.1:4455/v1', enabled: true }
  return a.settings.save({ offline: false, text: model, vision: model, ...changes })
}
export async function collect(a, text = repo) {
  const receipt = a.ingestText(text)
  const rows = await a.waitFor(receipt, 3500)
  if (!rows.length || rows.some((row) => row.status === 'pending'))
    throw new Error('queue did not settle')
  return rows[0]
}
