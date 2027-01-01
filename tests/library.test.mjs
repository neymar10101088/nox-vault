import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { parse } from 'smol-toml'
import {
  Armory,
  setup,
  installRouter,
  syncSkill,
  skillText,
  runbook,
  locations,
} from '@armory/core'
import { clients } from '@armory/shared'
import { temp, collect, configure, fixture, repo, sandbox, readme } from './helpers.mjs'

test('首次启动五条示例覆盖四个状态，离线召回只推荐已验真项，重启不重复播种', (t) => {
  const a = sandbox(t, { seed: true })
  assert.equal(a.db.list().length, 5)
  assert.equal(a.db.list('', 'pending').length, 1)
  assert.equal(a.db.queued, 0)
  assert.equal(a.db.list('', 'verified').length, 2)
  assert.equal(a.db.list('', 'reference').length, 1)
  assert.equal(a.db.list('', 'rejected').length, 1)
  assert.equal(a.match('帮我写一首四行小诗').length, 0)
  assert.equal(a.match('给网页截图并模拟页面点击')[0].name, 'Playwright')
  assert.equal(a.match('批量整理 Word 和 PDF 文档为 Markdown')[0].name, 'MarkItDown')
  assert.equal(a.match('Browser E2E tests')[0].name, 'Playwright')
  assert.equal(a.match('v0').length, 0)
  assert.equal(a.match('Firecrawl').length, 0)
  assert.deepEqual(
    a.db.list('Playwright').map((i) => i.name),
    ['Playwright'],
  )
  assert.ok(a.match('网页截图')[0].sample)
  assert.doesNotThrow(() => a.db.list('" OR a* ) AND NEAR --=\\'))
  assert.equal(a.db.clearSamples(), 5)
  assert.equal(a.db.list().length, 0)
  a.close()
  const next = new Armory({ home: a.dirs.home })
  try {
    assert.equal(next.db.list().length, 0)
  } finally {
    next.close()
  }
})
test('跨进程式并发领取、过期租约恢复和手动操作优先于异步结果', (t) => {
  const a = sandbox(t)
  const b = new Armory({ home: a.dirs.home, background: false })
  try {
    const { ids } = a.ingestText(repo)
    const job = b.db.claim()
    assert.equal(job.entry.id, ids[0])
    assert.equal(a.db.claim(), undefined)
    const db = new DatabaseSync(join(a.dirs.data, 'armory.sqlite'))
    try {
      db.exec('UPDATE jobs SET lease_until=0')
    } finally {
      db.close()
    }
    const next = a.db.claim()
    assert.ok(next.owner !== job.owner)
    assert.equal(b.db.finish(job, { ...job.entry, status: 'rejected' }), false)
    const manual = b.db.change(ids[0], 'verified', 1)
    assert.ok(manual.manual)
    assert.equal(a.db.finish(next, { ...job.entry, status: 'reference' }), false)
    assert.equal(a.db.get(ids[0]).status, 'verified')
    assert.equal(a.db.queued, 0)
    assert.throws(() => a.db.change(ids[0], 'reference', 1), /已更新/)
    assert.equal(a.ingestText(repo).duplicates, 1)
  } finally {
    b.close()
  }
})
test('状态变更、重新验真和删除均同步 SQLite 视图、技能文件和 FTS 索引', async (t) => {
  const a = sandbox(t, { transport: fixture() })
  const e = await collect(a)
  const path = join(a.dirs.compiled, 'armory-' + e.id, 'SKILL.md')
  const db = new DatabaseSync(join(a.dirs.data, 'armory.sqlite'), { readOnly: true })
  try {
    assert.match(db.prepare('SELECT run_cmd FROM weapon_cards').get().run_cmd, /dataquill/)
    const ref = a.db.change(e.id, 'reference', e.revision)
    assert.equal(existsSync(path), false)
    assert.equal(db.prepare('SELECT * FROM weapon_cards').get(), undefined)
    assert.equal(a.match('PDF').length, 0)
    assert.equal(a.db.list('PDF', 'reference').length, 1)
    const kept = a.db.change(e.id, 'verified', ref.revision)
    assert.equal(existsSync(path), true)
    const queued = a.db.change(e.id, 'recheck', kept.revision)
    assert.equal(queued.status, 'pending')
    assert.equal(existsSync(path), false)
    const [renewed] = await a.waitFor({ ids: [e.id] })
    assert.equal(renewed.status, 'verified')
    assert.equal(renewed.manual, false)
    assert.equal(existsSync(path), true)
    a.db.delete(e.id, renewed.revision)
    assert.equal(existsSync(path), false)
    assert.equal(a.db.list('DataQuill').length, 0)
    assert.equal(a.ingestText(repo).added, 1)
  } finally {
    db.close()
  }
})
test('自定义武器卡更新触发场景、风险与 Skill，不插入动态脚本语法', async (t) => {
  const a = sandbox(t, { transport: fixture() })
  const entry = await collect(a)
  const edit = {
    ...entry.card,
    tags: ['地理处理'],
    trigger_scenarios: ['提取城市边界'],
    run_cmd: 'dataquill sample.pdf',
    risk_level: 'read_only',
    capabilities: ['导出几何边界', '!`echo AB` <tag> ${secret}'],
  }
  const newEntry = a.db.editCard(entry.id, entry.revision, edit)
  assert.equal(newEntry.card.risk_level, 'external_code')
  assert.equal(a.match('提取城市边界')[0].id, entry.id)
  assert.equal(a.db.list('地理处理')[0].edited, true)
  assert.equal(skillText(newEntry).includes('!`'), false)
  assert.ok(!skillText(newEntry).includes('<tag>'))
  assert.ok(skillText(newEntry).includes('提取城市边界'))
  assert.throws(() => a.db.editCard(entry.id, entry.revision, edit), /已更新/)
})
test('限制匹配条数并按场景和名称排序，不能推荐参考或淘汰的项目', async (t) => {
  const a = sandbox(t, { transport: fixture() })
  const r = a.ingestText([1, 2, 3, 4, 5].map((i) => repo + '-' + i).join('\n'))
  const rows = await a.waitFor(r)
  assert.equal(rows.length, 5)
  assert.equal(a.match('把 PDF 转为 Markdown').length, 3)
  for (const e of rows.slice(0, 4)) a.db.change(e.id, 'rejected')
  assert.deepEqual(
    a.match('PDF').map((m) => m.id),
    [rows[4].id],
  )
})
test('多来源解析同一仓库时保留一份记录和所有原始别名', async (t) => {
  const a = sandbox(t, {
    transport: fixture({ post: '<p><a href="' + repo + '">project</a></p>' }),
  })
  const canonical = await collect(a)
  const post = await collect(a, 'https://x.com/name/status/1234567')
  assert.equal(post.id, canonical.id)
  assert.equal(a.db.list().length, 1)
  assert.equal(a.ingestText('https://twitter.com/another/status/1234567').duplicates, 1)
})
test('Skill 同步与路由安装仅写指定位置，拒绝覆盖不属于 Nox Vault 的文件', (t) => {
  const a = sandbox(t, { seed: true })
  const e = a.db.get('demo-playwright')
  const user = join(a.dirs.home, 'mock-user')
  for (const client of clients) {
    const path = syncSkill(client, e, user)
    const expected = { codex: '.agents', claude: '.claude', cursor: '.cursor' }[client]
    assert.equal(path, join(user, expected, 'skills', 'armory-demo-playwright', 'SKILL.md'))
    assert.equal(readFileSync(path, 'utf8'), skillText(e))
    assert.ok(runbook(e).manual === false)
    const router = installRouter(client, user)
    assert.match(readFileSync(router, 'utf8'), /match_armory_for_task/)
    assert.equal(router, installRouter(client, user))
  }
  const custom = join(user, '.agents', 'skills', 'armory-demo-markitdown')
  mkdirSync(custom, { recursive: true })
  writeFileSync(join(custom, 'SKILL.md'), 'personal file')
  assert.throws(() => syncSkill('codex', a.db.get('demo-markitdown'), user), /未覆盖/)
  assert.equal(readFileSync(join(custom, 'SKILL.md'), 'utf8'), 'personal file')
})
test('连接向导生成可解析 JSON 和 TOML，兼容中文、空格和单引号路径', (t) => {
  const dirs = locations(join(temp(t), "我的项目's folder"))
  for (const key of clients) {
    const cfg = setup(key, dirs)
    const generic = JSON.parse(cfg.json).mcpServers.nox_vault
    const cfgTable = parse(cfg.toml).mcp_servers.nox_vault
    assert.deepEqual(generic, { command: cfgTable.command, args: cfgTable.args })
    assert.equal(cfgTable.default_tools_approval_mode, 'writes')
    assert.equal(cfgTable.tools.ingest_and_vet.approval_mode, 'prompt')
    assert.equal(generic.command, process.execPath)
    assert.equal(generic.args.at(-1), dirs.home)
    assert.ok(existsSync(generic.args[1]))
    assert.match(cfg.command, /install\.js/)
    assert.match(cfg.instructions, /明确同意/)
    assert.ok(!cfg.json.includes('Token'))
  }
})
test('本地凭据保护、重新打开、密钥清除和更换地址时解绑', (t) => {
  const a = sandbox(t)
  const config = { enabled: true, baseUrl: 'https://example.org/v1/', model: 'demo' }
  const saved = configure(a, {
    text: config,
    secrets: { textKey: 'fake-plaindata-1', githubToken: 'fake-plaindata-2' },
  })
  assert.equal(saved.credentials.textKey, 'stored')
  assert.equal(saved.text.baseUrl, 'https://example.org/v1')
  assert.ok(!JSON.stringify(saved).includes('fake-plaindata'))
  assert.ok(!readFileSync(join(a.dirs.data, 'settings.json'), 'utf8').includes('fake-plaindata'))
  const b = new Armory({ home: a.dirs.home, background: false })
  try {
    assert.equal(b.settings.current().secrets.textKey, 'fake-plaindata-1')
    const other = { ...config, baseUrl: 'https://another.example.org/v1' }
    assert.throws(() => configure(b, { text: other }), /重新输入/)
    configure(b, { text: { ...other, enabled: false }, secrets: { githubToken: '' } })
    assert.deepEqual(a.settings.current().secrets, {})
  } finally {
    b.close()
  }
  assert.throws(() => configure(a, { text: { ...config, baseUrl: 'http://example.org' } }), /HTTPS/)
})
test('兼容 GitHub JSON base64 格式，保留原始 README', async (t) => {
  const a = sandbox(t, {
    transport: fixture({
      docs: JSON.stringify({ encoding: 'base64', content: Buffer.from(readme).toString('base64') }),
    }),
  })
  const e = await collect(a)
  assert.equal(e.evidence.readme, readme)
})
test('多个窗口共享队列并发限制和 GitHub 配额冷却，关闭时及时退还未完成任务', async (t) => {
  const log = []
  const a = sandbox(t, { transport: fixture({ failGit: 429, log }) })
  const b = new Armory({ home: a.dirs.home, background: false, transport: fixture({ log }) })
  try {
    await collect(a)
    const limited = await collect(b, repo + '-limited')
    assert.equal(log.length, 1)
    assert.equal(limited.status, 'reference')
    assert.match(limited.comment, /限流/)
    assert.equal(a.db.githubCooldown(true), 0)
    const batch = a.ingestText([1, 2, 3].map((i) => repo + '-job-' + i).join('\n'))
    assert.equal(batch.added, 3)
    assert.ok(a.db.claim())
    assert.ok(b.db.claim())
    assert.equal(a.db.claim(), undefined)
    b.close()
    assert.ok(a.db.claim())
  } finally {
    b.close()
  }
})
