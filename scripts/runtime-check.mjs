import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { join, resolve, basename, dirname } from 'node:path'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { once } from 'node:events'
import { fork, spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

const runtime = resolve(process.argv[2])
const exe = join(runtime, 'node.exe')
const dir = mkdtempSync(join(tmpdir(), 'armory-bundle-'))
const env = {
  ...process.env,
  ARMORY_HOME: dir,
  ARMORY_PORT: '0',
  ARMORY_OFFLINE: '1',
  ARMORY_SEED: '1',
  USERPROFILE: dir,
  HOME: dir,
  CODEX_HOME: join(dir, '.codex'),
}
delete env.NODE_OPTIONS
delete env.NODE_PATH
const service = fork(join(runtime, 'apps/server/dist/resident.js'), [], {
  cwd: dir,
  execPath: exe,
  execArgv: ['--disable-warning=ExperimentalWarning'],
  env,
  windowsHide: true,
  stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
})
let stderr = ''
try {
  const abort = AbortSignal.timeout(14500)
  const [msg] = await Promise.race([
    once(service, 'message', { signal: abort }),
    once(service, 'exit', { signal: abort }).then(([code]) => {
      throw Error('HTTP exited ' + code)
    }),
  ])
  const base = 'http://127.0.0.1:' + msg.port
  const req = async (path) => {
    const r = await fetch(base + path, { signal: AbortSignal.timeout(6000) })
    assert.equal(r.status, 200)
    return r.json()
  }
  assert.equal((await req('/api/board')).items.length, 5)
  assert.equal((await req('/api/settings')).dataPath, join(dir, 'data'))
  const page = await (await fetch(base)).text()
  assert.match(page, /Nox Vault/)
  for (const [, path] of page.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g))
    assert.equal((await fetch(base + path)).status, 200)
  for (const file of ['mascot.png', 'portrait.png', 'nox.svg']) {
    const img = await fetch(base + '/brand/' + file)
    assert.equal(img.status, 200)
    assert.match(img.headers.get('Content-Type'), /^image\//)
  }
  assert.equal((await fetch(base + '/brand/secrets.txt')).status, 404)
  const guide = await req('/api/setup/codex')
  assert.equal(guide.codexStatus.mcp, false)
  assert.match(guide.connectCommand, /connect-codex\.mjs/)
  const config = JSON.parse(guide.json).mcpServers.nox_vault
  assert.equal(config.command.toLowerCase(), exe.toLowerCase())
  assert.ok(config.args.includes(dir))
  assert.match(guide.instructions, /match_armory_for_task/)
  const transport = new StdioClientTransport({ ...config, env, cwd: dir, stderr: 'pipe' })
  transport.stderr.on('data', (d) => (stderr += String(d)))
  const client = new Client({ name: 'installer-verifier', version: '1.3.1' })
  try {
    await client.connect(transport)
    const tools = await client.listTools()
    assert.deepEqual(tools.tools.map((x) => x.name).sort(), [
      'get_tool_runbook',
      'ingest_and_vet',
      'match_armory_for_task',
      'search_armory',
    ])
    const recall = await client.callTool({
      name: 'match_armory_for_task',
      arguments: { task_description: '批量将 PDF 转成 Markdown' },
    })
    assert.equal(recall.structuredContent.matches[0].name, 'MarkItDown')
    const add = await client.callTool({
      name: 'ingest_and_vet',
      arguments: { url_or_text: '用于离线验证的笔记' },
    })
    assert.equal(add.structuredContent.added, 1)
    assert.equal((await req('/api/board')).items.length, 6)
  } finally {
    await client.close()
  }
  assert.equal(stderr, '')
  const install = spawnSync(exe, [join(runtime, 'apps/server/dist/install.js'), 'codex'], {
    cwd: dir,
    env,
    windowsHide: true,
    encoding: 'utf8',
  })
  assert.equal(install.status, 0, install.stderr)
  assert.ok(existsSync(join(dir, '.agents', 'skills', 'nox-vault', 'SKILL.md')))
  console.log('已验证内置 Node、生产看板、4 个 MCP 工具、跨进程读写与示例路由安装')
} finally {
  if (service.connected) {
    const finish = once(service, 'exit')
    service.send('quit')
    await finish
  }
  if (dirname(dir) === resolve(tmpdir()) && basename(dir).startsWith('armory-bundle-'))
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
}
