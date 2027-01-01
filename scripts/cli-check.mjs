// Optional integration check. Run the installed executable with a private test
// home and a loopback model fixture. No real account, no user-provided inputs.
import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { CodexCli, findCodex, runCodex } from '../packages/core/dist/codex-cli.js'
import { Models } from '../packages/core/dist/models.js'
import { modelResult, repo } from '../tests/helpers.mjs'

const exe = findCodex()
assert.ok(exe, '请先安装 Codex CLI')
const parent = resolve(tmpdir())
const home = mkdtempSync(join(parent, 'nox-cli-check-'))
for (const key of ['USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP', 'TMPDIR'])
  process.env[key] = home
process.env.CODEX_HOME = join(home, '.codex')
mkdirSync(process.env.CODEX_HOME)
process.env.HTTP_PROXY = process.env.HTTPS_PROXY = 'http://127.0.0.1:1'
process.env.NO_PROXY = '127.0.0.1,localhost'
const calls = []
const server = createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/v1/responses' || req.headers.authorization) {
    res.writeHead(400).end()
    return
  }
  const buffers = []
  for await (const part of req) buffers.push(part)
  const body = JSON.parse(Buffer.concat(buffers).toString('utf8'))
  const vision = Boolean(body.text?.format?.schema?.properties?.projects)
  const images = body.input.flatMap((m) => m.content || []).filter((c) => c.type === 'input_image')
  calls.push({
    images: images.length,
    vision,
    format: body.text?.format?.type,
    tools: body.tools?.map((t) => t.name || t.type) || [],
  })
  const answer = vision
    ? { projects: [{ name: 'Example', url: repo, purpose: 'fixture', highlights: [] }] }
    : modelResult
  const text = JSON.stringify(answer)
  const msg = {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    status: 'completed',
    content: [{ type: 'output_text', text, annotations: [] }],
  }
  const response = {
    id: 'resp_1',
    object: 'response',
    model: body.model,
    created_at: Math.floor(Date.now() / 1000),
    status: 'completed',
    output: [msg],
    usage: { input_tokens: 20, output_tokens: 20, total_tokens: 40 },
  }
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' })
  let n = 0
  function send(type, fields) {
    res.write(
      'event: ' +
        type +
        '\ndata: ' +
        JSON.stringify({ type, sequence_number: n++, ...fields }) +
        '\n\n',
    )
  }
  send('response.created', { response: { ...response, output: [], status: 'in_progress' } })
  send('response.output_item.added', {
    item: { ...msg, content: [], status: 'in_progress' },
    output_index: 0,
  })
  send('response.output_text.delta', {
    item_id: msg.id,
    output_index: 0,
    content_index: 0,
    delta: text,
  })
  send('response.output_item.done', { item: msg, output_index: 0 })
  send('response.completed', { response })
  res.end()
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port + '/v1'
const cli = new CodexCli(
  () => exe,
  async (call) => {
    // The disposable profile has no credentials. Only the sign-in precondition
    // is mocked. The native CLI reads stdin, schemas and images itself.
    if (call.args[0] === 'login') return { code: 0, stderr: 'Logged in using ChatGPT', stdout: '' }
    if (call.input)
      call.args.splice(
        1,
        0,
        '-c',
        'model_provider="nox_fixture"',
        '-c',
        `model_providers.nox_fixture={name="fixture",base_url="${base}",wire_api="responses",requires_openai_auth=false,request_max_retries=0,stream_max_retries=0}`,
        '--model',
        'gpt-5',
      )
    return runCodex(call)
  },
)
try {
  const cfg = { enabled: true, cli: 'codex' }
  const settings = { text: cfg, vision: cfg, secrets: {}, offline: false }
  const models = new Models(() => assert.fail('no direct API calls'), cli)
  const result = await models.assess(settings, 'example claim', {
    readme: 'example',
    notes: [],
    signals: [],
    engine: 'rules',
  })
  assert.equal(result.score, modelResult.score)
  const picture =
    'data:image/png;base64,' + readFileSync('examples/example-post.png').toString('base64')
  assert.equal((await models.recognize(settings, picture))[0].name, 'Example')
  assert.deepEqual(
    calls.map((c) => [c.vision, c.images, c.format]),
    [
      [false, 0, 'json_schema'],
      [true, 1, 'json_schema'],
    ],
  )
  for (const call of calls)
    assert.deepEqual(
      call.tools.filter((name) => name !== 'message_user'),
      [],
    )
  console.log('✓ Codex CLI 原生进程 · 隔离测试账户 · 仅回环模型 · 文字和单图结构化响应')
} finally {
  cli.close()
  server.close()
  if (dirname(home) === parent && basename(home).startsWith('nox-cli-check-'))
    rmSync(home, { recursive: true, force: true, maxRetries: 5 })
}
