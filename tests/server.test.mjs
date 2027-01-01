import { once } from 'node:events'
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createLocalServer } from '../apps/server/dist/server.js'
import { temp, fixture, modelResult, png, repo } from './helpers.mjs'
import { request } from '../packages/core/dist/network.js'
import { Armory } from '@armory/core'

const close = (s) =>
  new Promise((resolve) => {
    s.close(resolve)
    s.closeAllConnections()
  })
async function listen(server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return 'http://127.0.0.1:' + server.address().port
}
async function app(t, options = {}) {
  const home = temp(t, () => close(server))
  const server = createLocalServer({
    home,
    skillsHome: join(home, 'profile'),
    transport: fixture(),
    ...options,
  })
  const origin = await listen(server)
  const { token } = await (await fetch(origin + '/api/session')).json()
  const call = (path, body, method = body ? 'POST' : 'GET') =>
    fetch(origin + '/api' + path, {
      method,
      headers: { origin, 'content-type': 'application/json', 'x-armory-token': token },
      body: body && JSON.stringify(body),
    })
  return { home, origin, token, call }
}
test('本机 CLI 接口禁止外站与自定义命令，确认发送时绑定实际视觉通道', async (t) => {
  let checks = 0,
    requests = 0
  const { origin, call } = await app(t, {
    codex: {
      status: async () => {
        checks++
        return { state: 'ready', version: '0.179.0' }
      },
      complete: async ({ image }) => {
        assert.equal(image, png)
        requests++
        return JSON.stringify({
          projects: [{ name: 'local fixture', url: null, purpose: 'example', highlights: [] }],
        })
      },
      close() {},
    },
  })
  assert.equal((await fetch(origin + '/api/codex/status', { method: 'POST' })).status, 403)
  assert.equal((await call('/codex/status', { args: ['exec'] })).status, 400)
  assert.equal(checks, 0)
  const status = await (await call('/codex/status', {})).json()
  assert.deepEqual(status, { state: 'ready', version: '0.179.0' })
  const { offline, text, vision } = await (await call('/settings')).json()
  const config = { offline, text, vision: { ...vision, enabled: true, cli: 'codex' } }
  assert.equal((await call('/settings', config, 'PUT')).status, 200)
  const picture = { kind: 'image', content: png }
  const dest = { baseUrl: vision.baseUrl, model: vision.model }
  assert.equal((await call('/ingest', picture)).status, 409)
  assert.equal((await call('/ingest', { ...picture, expected: dest })).status, 409)
  assert.equal(requests, 0)
  assert.equal(
    (await call('/ingest', { ...picture, expected: { ...dest, cli: 'codex' } })).status,
    200,
  )
  assert.equal(requests, 1)
})

test('HTTP 只允许同源，写操作校验令牌，静态根不可访问数据或源码', async (t) => {
  const { origin, token, call } = await app(t)
  const noToken = await fetch(origin + '/api/ingest', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'text', content: repo }),
  })
  assert.equal(noToken.status, 403)
  const cors = await fetch(origin + '/api/board', { headers: { origin: 'https://example.org' } })
  assert.equal(cors.status, 403)
  assert.equal(cors.headers.get('access-control-allow-origin'), null)
  assert.ok(cors.headers.get('content-security-policy').includes("frame-ancestors 'none'"))
  const cross = await fetch(origin + '/api/ingest', {
    method: 'POST',
    headers: {
      'x-armory-token': token,
      origin: 'https://example.org',
      'content-type': 'application/json',
    },
    body: '{}',
  })
  assert.equal(cross.status, 403)
  for (const path of [
    '/data/settings.json',
    '/apps/server/src/index.ts',
    '/assets/../data/armory.sqlite',
    '/compiled-skills/armory-demo-markitdown/SKILL.md',
    '/.git/config',
  ])
    assert.equal((await fetch(origin + path)).status, 404)
  assert.equal((await call('/setup/bogus')).status, 400)
  assert.equal((await call('/ingest', { kind: 'bookmarks', content: 'wrong input' })).status, 400)
  assert.equal((await call('/ingest', { kind: 'image', content: png })).status, 400)
  assert.equal((await call('/board')).status, 200)
  const settings = await (await call('/settings')).json()
  assert.ok(!('secrets' in settings))
  assert.ok(!('githubToken' in settings))
  const toml = await (await call('/setup/codex')).json()
  assert.match(toml.toml, /mcp_servers\.nox_vault/)
})
test('看板接口从投喂到重验、导出、写入沙盒 Skill、更新状态、清理示例和删除', async (t) => {
  const { home, call } = await app(t)
  const receipt = await (await call('/ingest', { kind: 'text', content: repo })).json()
  assert.equal(receipt.added, 1)
  const id = receipt.ids[0]
  const url = '/entries/' + id
  const wait = async () => {
    for (let i = 0; i < 40; i++) {
      const row = await (await call(url)).json()
      if (row.status !== 'pending') return row
      await new Promise((resolve) => setTimeout(resolve, 30))
    }
    throw new Error('timed out')
  }
  const row = await wait()
  assert.equal(row.status, 'verified')
  const skill = await call(url + '/skill')
  assert.match(skill.headers.get('content-disposition'), /attachment/)
  assert.match(await skill.text(), /dataquill demo\.pdf/)
  const { file } = await (
    await call(url + '/sync', { revision: row.revision, client: 'cursor' })
  ).json()
  assert.match(file, /[\\/]profile[\\/]\.cursor[\\/]skills/)
  assert.ok(existsSync(file))
  const sync = await call(url + '/sync', { revision: row.revision, client: '../bad' })
  assert.equal(sync.status, 400)
  const { steps, precautions, ...fields } = row.card
  assert.ok(steps.length && precautions.length)
  const updated = await (
    await call(
      url + '/card',
      {
        revision: row.revision,
        card: { ...fields, tags: ['单据核对'], trigger_scenarios: ['提取单据条码'] },
      },
      'PUT',
    )
  ).json()
  assert.equal(updated.edited, true)
  assert.equal((await (await call('/recall', { task: '提取单据条码' })).json()).matches[0].id, id)
  const old = await call(url + '/status', { revision: row.revision, status: 'rejected' })
  assert.equal(old.status, 409)
  const changed = await (
    await call(url + '/status', { revision: updated.revision, status: 'reference' })
  ).json()
  assert.equal(changed.status, 'reference')
  assert.equal((await call(url + '/skill')).status, 409)
  assert.equal((await call(url + '/recheck', { revision: changed.revision })).status, 200)
  const renewed = await wait()
  assert.equal(renewed.status, 'verified')
  const cleared = await (await call('/samples', {}, 'DELETE')).json()
  assert.equal(cleared.count, 5)
  assert.equal((await (await call('/board')).json()).items.length, 1)
  assert.equal((await call(url, { revision: renewed.revision }, 'DELETE')).status, 200)
  assert.equal((await call(url)).status, 404)
  assert.equal((await (await call('/board')).json()).items.length, 0)
  assert.ok(
    !readFileSync(join(home, 'data', 'armory.sqlite')).includes(Buffer.from('image/png;base64')),
  )
})
test('通过真实回环 HTTP 服务验证 OpenAI 兼容视觉和文本请求，拒绝模型重定向', async (t) => {
  const received = []
  const model = createServer(async (req, res) => {
    let text = ''
    for await (const chunk of req) text += chunk
    if (req.url === '/redirect') {
      res.writeHead(302, { location: '/elsewhere' })
      res.end()
      return
    }
    const payload = JSON.parse(text)
    received.push({ payload, url: req.url, auth: req.headers.authorization })
    const content =
      payload.model === 'vision-test'
        ? {
            projects: [
              { name: 'DataQuill', url: repo, purpose: '整理文档', highlights: ['离线整理'] },
            ],
          }
        : modelResult
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(
      JSON.stringify({
        choices: [{ message: { content: '```json\n' + JSON.stringify(content) + '\n```' } }],
      }),
    )
  })
  const base = await listen(model)
  const home = temp(t, async () => {
    a.close()
    await close(model)
  })
  const fake = fixture()
  const a = new Armory({
    home,
    background: false,
    seed: false,
    transport: (url, o) => (o.destination === 'model' ? request(url, o) : fake(url, o)),
  })
  const config = { baseUrl: base + '/v1', enabled: true, model: 'text-test' }
  a.settings.save({
    offline: false,
    text: config,
    vision: { ...config, model: 'vision-test' },
    secrets: { textKey: 'text-local', visionKey: 'vision-local' },
  })
  await assert.rejects(
    a.ingestImage(png, { baseUrl: base + '/old', model: 'vision-test' }),
    /视觉服务已更改/,
  )
  await assert.rejects(
    a.ingestImage(png, { baseUrl: base + '/v1', model: 'previous' }),
    /视觉服务已更改/,
  )
  assert.equal(received.length, 0)
  const receipt = await a.ingestImage(png, { baseUrl: base + '/v1', model: 'vision-test' })
  const [row] = await a.waitFor(receipt)
  assert.equal(row.status, 'verified')
  assert.equal(row.evidence.engine, 'llm')
  assert.equal(row.evidence.model.score, 90)
  assert.equal(received.length, 2)
  assert.equal(received[0].url, '/v1/chat/completions')
  assert.equal(received[0].auth, 'Bearer vision-local')
  assert.equal(received[0].payload.messages[1].content[1].image_url.url, png)
  assert.equal(received[1].auth, 'Bearer text-local')
  assert.ok(!JSON.stringify(received[1]).includes(png))
  assert.match(received[1].payload.messages[1].content, /整理文档/)
  await assert.rejects(
    request(base + '/redirect', { destination: 'model', payload: '{}' }),
    /重定向/,
  )
  assert.equal(received.length, 2)
})
