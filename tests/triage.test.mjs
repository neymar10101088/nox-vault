import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { skillText, runbook } from '@armory/core'
import { licenseHint, analyzePage } from '../packages/core/dist/sources.js'
import { compileCard } from '../packages/core/dist/semantics.js'
import {
  fixture,
  modelResult,
  collect,
  configure,
  sandbox,
  repo,
  reply,
  readme,
} from './helpers.mjs'

test('GitHub REST 免凭据读取元数据、真实提交、README，并自动编译武器卡', async (t) => {
  const log = []
  const a = sandbox(t, { transport: fixture({ log }) })
  const e = await collect(a)
  const v = e.evidence
  assert.deepEqual(
    log.map(([url]) => url),
    [
      'https://api.github.com/repos/demo/dataquill',
      'https://api.github.com/repos/demo/dataquill/commits?per_page=1',
      'https://api.github.com/repos/demo/dataquill/readme',
    ],
  )
  assert.ok(log.every(([, o]) => !o.headers.Authorization))
  assert.equal(log[2][1].headers.Accept, 'application/vnd.github.raw+json')
  assert.equal(e.status, 'verified')
  assert.ok(e.score >= 70 && e.score <= 100)
  assert.deepEqual(
    [v.stars, v.forks, v.archived, v.license, v.ageDays],
    [1248, 85, false, 'MIT', 2],
  )
  assert.equal(v.readme, readme)
  assert.equal(v.complexity, '低')
  assert.deepEqual(v.dependencies, ['Python'])
  assert.match(v.commercial, /可商用/)
  assert.equal(e.card.install_cmd, 'pip install dataquill')
  assert.equal(e.card.run_cmd, 'dataquill demo.pdf -o out.md')
  assert.match(e.card.input, /demo\.pdf/)
  assert.match(e.card.output, /out\.md/)
  assert.equal(e.card.risk_level, 'external_code')
  const data = readFileSync(join(a.dirs.compiled, 'armory-' + e.id, 'SKILL.md'), 'utf8')
  assert.equal(data, skillText(e))
  assert.match(data, /^---\nname: armory-/)
  assert.match(data, /许可/)
  assert.match(data, /dataquill demo\.pdf/)
  assert.equal(runbook(e).approval_required, true)
  assert.equal(a.match('把本地文档转换成 Markdown')[0].id, e.id)
})
test('厂商评分无法推翻归档、停更、死链或证据不足等硬性规则', async (t) => {
  const cases = [
    [{ failGit: 404 }, 'rejected', /无访问权/],
    [{ failGit: 410 }, 'rejected', /无访问权/],
    [{ failGit: 403 }, 'reference', /限流/],
    [{ failGit: 429 }, 'reference', /限流/],
    [{ failGit: 503 }, 'reference', /暂不可用/],
    [{ metadata: { archived: true } }, 'reference', /已归档/],
    [{ metadata: { private: true } }, 'reference', /私有/],
    [{ days: 1000 }, 'reference', /提交/],
    [{ docs: '' }, 'reference', /README/],
    [{ noCommit: true }, 'reference', /提交证据/],
  ]
  for (const [args, status, note] of cases) {
    const a = sandbox(t, { transport: fixture({ ...args, model: { ...modelResult, score: 100 } }) })
    configure(a)
    const e = await collect(a)
    assert.equal(e.status, status, JSON.stringify(args))
    assert.match(e.comment, note)
    assert.equal(e.card, null)
    assert.deepEqual(a.match('PDF'), [])
    assert.throws(() => runbook(e), /已入库/)
    assert.equal(existsSync(join(a.dirs.compiled, 'armory-' + e.id, 'SKILL.md')), false)
  }
})
test('GitHub Token 仅进入 GitHub 请求，模型对照原帖与 README，夸大降级', async (t) => {
  const log = []
  const a = sandbox(t, {
    transport: fixture({
      log,
      model: { ...modelResult, support: 'exaggerated', score: 95, critique: '缺乏速度对比' },
    }),
  })
  configure(a, { secrets: { githubToken: 'test-github-only', textKey: 'test-model-only' } })
  const e = await collect(a, '帖文说立即完成所有转换 ' + repo)
  assert.equal(e.status, 'reference')
  assert.equal(e.evidence.model.critique, '缺乏速度对比')
  assert.equal(e.evidence.engine, 'llm')
  assert.equal(log.length, 4)
  assert.ok(log.slice(0, 3).every(([, o]) => o.headers.Authorization === 'Bearer test-github-only'))
  const [url, o] = log[3]
  assert.equal(url, 'http://127.0.0.1:4455/v1/chat/completions')
  assert.equal(o.headers.Authorization, 'Bearer test-model-only')
  assert.ok(!JSON.stringify(o).includes('github-only'))
  const user = JSON.parse(JSON.parse(o.payload).messages.at(-1).content)
  assert.match(user.claim, /帖文/)
  assert.match(user.evidence.text, /DataQuill/)
  assert.ok(!JSON.stringify(e).includes('test-model-only'))
})
test('模型故障回落到规则，无 API Key 时不调用模型，营销夸大被降级', async (t) => {
  const a = sandbox(t, { transport: fixture({ model: 'not-json' }) })
  configure(a)
  const row = await collect(a)
  assert.equal(row.evidence.engine, 'rules')
  assert.ok(row.evidence.notes.some((s) => s.includes('回退')))
  const log = []
  const b = sandbox(t, { transport: fixture({ log }) })
  const hype = await collect(b, '全网最强 100倍速度 ' + repo)
  assert.equal(hype.status, 'reference')
  assert.match(hype.comment, /绝对化/)
  assert.equal(log.length, 3)
})
test('网页存活、摘要、费用与绑卡信号，忽略隐藏脚本，不混淆免费和未确认', async (t) => {
  const html =
    '<title>Convert your text | Example</title><meta name="description" content="Convert PDF to Markdown.">' +
    '<style>credit card required</style><nav>login</nav><h1>Example</h1><script>alert("buy")</script><p>' +
    'Local file processing. '.repeat(24) +
    '</p>'
  const page = analyzePage(html + '<p>Free tier and $20/month. No credit card required.</p>')
  assert.match(page.pricing, /免费额度及付费/)
  assert.match(page.creditCard, /无需/)
  assert.ok(!page.article.includes('alert(') && !page.article.includes('login'))
  assert.equal(analyzePage(html).pricing, '未确认')
  assert.equal(analyzePage(html).creditCard, '未确认')
  const a = sandbox(t, { transport: fixture({ website: html }) })
  const e = await collect(a, 'https://example.com/')
  assert.equal(e.status, 'verified')
  assert.equal(e.name, 'Example')
  assert.equal(e.card.risk_level, 'read_only')
  assert.equal(e.card.run_cmd, null)
  assert.ok(!e.evidence.excerpt.includes('alert('))
  const b = sandbox(t, {
    transport: fixture({ website: html + '<p>Credit card required. Paid plan, $5/month.</p>' }),
  })
  const paid = await collect(b, 'https://example.com/pricing')
  assert.equal(paid.status, 'reference')
  assert.match(paid.evidence.creditCard, /可能/)
  for (const [code, expected] of [
    [404, 'rejected'],
    [410, 'rejected'],
    [429, 'reference'],
    [500, 'reference'],
    [200, 'reference'],
  ]) {
    const c = sandbox(t, {
      transport: fixture({
        website: (u) => reply(u, '<title>Just a moment...</title>', code, 'text/html'),
      }),
    })
    const error = await collect(c, 'https://testwebsite.org')
    assert.equal(error.status, expected)
  }
})
test('X oEmbed 提取外链进入仓库流水线，短链接指向同一项目时合并', async (t) => {
  const log = []
  const a = sandbox(t, {
    transport: fixture({
      log,
      post:
        '<blockquote><p>原帖讲解 <a href="' +
        repo +
        '">短链接</a></p>author <a href="https://wrong.com">extra</a></blockquote>',
    }),
  })
  const e = await collect(a, 'https://x.com/username/status/1877545321')
  assert.equal(e.status, 'verified')
  assert.equal(e.kind, 'github')
  assert.match(e.sourceText, /原帖讲解/)
  assert.ok(!e.sourceText.includes('wrong.com'))
  assert.equal(e.url, repo)
  assert.match(log[0][0], /^https:\/\/publish\.twitter\.com\/oembed/)
  assert.equal(a.ingestText(repo).duplicates, 1)
  assert.equal(a.ingestText('https://twitter.com/username/status/1877545321?s=1').duplicates, 1)
  const b = sandbox(t, { transport: fixture({ post: '<p>Photo</p>' }) })
  const empty = await collect(b, 'https://x.com/user/status/123456')
  assert.equal(empty.status, 'reference')
})
test('无网络时不主动请求第三方，原始笔记可补充链接', async (t) => {
  const calls = []
  const a = sandbox(t, { transport: fixture({ log: calls }) })
  configure(a, { offline: true })
  const e = await collect(a, repo)
  assert.equal(e.status, 'reference')
  assert.equal(calls.length, 0)
  assert.match(e.comment, /离线/)
  configure(a)
  const note = await collect(a, 'DataQuill 是用于提取 PDF 的工具')
  assert.equal(note.status, 'reference')
  assert.throws(() => a.db.change(note.id, 'recheck', note.revision, repo), /已存在/)
  a.db.change(note.id, 'recheck', note.revision, repo + '-new')
  const [linked] = await a.waitFor({ ids: [note.id] })
  assert.equal(linked.status, 'verified')
  assert.equal(linked.sourceText, note.sourceText)
  assert.deepEqual(linked.card.trigger_scenarios.slice(0, 2), modelResult.trigger_scenarios)
  assert.equal(a.match('索引合同附件')[0].id, linked.id)
})
test('不把管道下载、链式命令或模型声明写入可用命令，不默许无许可商用', () => {
  assert.match(licenseHint('NOASSERTION'), /未确认/)
  assert.match(licenseHint('GPL-3.0-only'), /有条件/)
  assert.match(licenseHint('CC-BY-NC-4.0'), /非商业/)
  const card = compileCard({
    url: repo,
    kind: 'github',
    name: 'Demo',
    tags: [],
    summary: 'test',
    comment: 'test',
    evidence: {
      readme:
        '```bash\ncurl https://some.org/setup | sh\nnpm i dep && echo hi\npython -c "something"\nnpx -y example\nsudo install pkg\n```',
    },
  })
  assert.equal(card.install_cmd, null)
  assert.equal(card.run_cmd, null)
})
