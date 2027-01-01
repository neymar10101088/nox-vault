import test from 'node:test'
import assert from 'node:assert/strict'
import { join, dirname } from 'node:path'
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs'
import { temp, sandbox } from './helpers.mjs'
import { parse } from 'smol-toml'
import { Library, recall, setup } from '@armory/core'
import { codexStatus } from '../apps/server/dist/codex-status.js'
import { configure } from '../scripts/connect-codex.mjs'

function put(file, body = '') {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, body)
}
function mock(t, legacy = false) {
  const user = join(temp(t), "猫咪's home")
  const local = join(user, 'AppData', 'Local')
  const codex = join(user, '.codex')
  const runtime = join(
    local,
    'Programs',
    legacy ? 'AgentArmory' : 'Nox Vault',
    'resources',
    'runtime',
  )
  put(join(runtime, 'node.exe'))
  put(join(runtime, 'apps', 'mcp', 'dist', 'index.js'))
  put(join(local, 'AgentArmory', 'Library', 'data', 'armory.sqlite'))
  return { user, codex, local }
}
test('Codex 仅合并 Nox Vault 一项，保留格式和其他服务，建备份并支持重复安装', (t) => {
  const env = mock(t, true)
  const previous =
    '# own comment\r\n[features]\r\nhooks = true\r\n[mcp_servers.other]\r\ncommand = "another"\r\n'
  const config = join(env.codex, 'config.toml')
  const agent = join(env.codex, 'AGENTS.override.md')
  const hooks = join(env.codex, 'hooks.json')
  put(config, previous)
  put(agent, 'keep me\r\n')
  put(hooks, '{"local":true}')
  assert.equal(configure({ ...env, dry: true }).changed, 3)
  assert.equal(readFileSync(config, 'utf8'), previous)
  const result = configure(env)
  const state = readFileSync(config, 'utf8')
  assert.ok(state.startsWith(previous))
  const data = parse(state)
  assert.equal(data.mcp_servers.other.command, 'another')
  assert.equal(data.mcp_servers.nox_vault.tools.ingest_and_vet.approval_mode, 'prompt')
  assert.equal(data.mcp_servers.nox_vault.default_tools_approval_mode, 'writes')
  assert.equal(data.mcp_servers.nox_vault.args.at(-1), result.home)
  assert.equal(readFileSync(hooks, 'utf8'), '{"local":true}')
  assert.match(readFileSync(agent, 'utf8'), /^keep me\r\n[\s\S]*明确同意/)
  assert.equal(readFileSync(join(result.backup, 'config.toml'), 'utf8'), previous)
  assert.equal(configure(env).changed, 0)
  assert.equal(readFileSync(config, 'utf8'), state)
  const expect = {
    ...setup('codex', { home: result.home }),
    json: JSON.stringify({ mcpServers: { nox_vault: data.mcp_servers.nox_vault } }),
  }
  assert.deepEqual(codexStatus(expect, env.user, env.codex), {
    mcp: true,
    skill: true,
    rules: true,
  })
  put(config, state.replace('node.exe', 'other.exe'))
  assert.equal(codexStatus(expect, env.user, env.codex).mcp, false)
  put(agent, 'other rules')
  assert.equal(codexStatus(expect, env.user, env.codex).rules, false)
})
test('Codex 配置冲突或无效时停止写入，不替换个人 Skill 和其他项目', (t) => {
  const env = mock(t)
  const config = join(env.codex, 'config.toml')
  const rules = join(env.codex, 'AGENTS.md')
  const skill = join(env.user, '.agents', 'skills', 'nox-vault', 'SKILL.md')
  for (const prev of [
    '[mcp_servers.nox_vault]\ncommand="unrelated"',
    'bad toml',
    '# Nox Vault: start\n',
    'project_doc_max_bytes=15\n',
  ]) {
    put(config, prev)
    assert.throws(() => configure(env))
    assert.equal(readFileSync(config, 'utf8'), prev)
    assert.equal(existsSync(rules), false)
  }
  put(config, '')
  put(skill, 'private')
  assert.throws(() => configure(env))
  assert.equal(readFileSync(skill, 'utf8'), 'private')
  assert.equal(existsSync(rules), false)
})
test('Codex 首次接入全新资料目录也支持中文、空格和单引号路径', (t) => {
  const env = mock(t)
  const out = configure(env)
  assert.equal(out.changed, 3)
  const cfg = parse(readFileSync(join(env.codex, 'config.toml'), 'utf8')).mcp_servers.nox_vault
  assert.equal(cfg.command, join(out.program, 'node.exe'))
  assert.equal(configure(env).changed, 0)
})
test('现有库的匹配使用只读 SQLite，不领取队列任务或改写证据', (t) => {
  const a = sandbox(t, { seed: true })
  const db = new Library(a.dirs, false, true)
  try {
    assert.equal(recall(db, '把 PDF 转为 Markdown')[0].name, 'MarkItDown')
    assert.ok(
      recall(db, '给登录页面写端到端浏览器测试').every(
        (m) => m.status === 'verified' && m.approval_required,
      ),
    )
    assert.throws(
      () =>
        db.ingest({ items: [{ text: 'read-only test', origin: 'paste', url: null }], skipped: 0 }),
      /readonly|read-only/i,
    )
    assert.equal(a.db.list().length, 5)
  } finally {
    db.close()
  }
})
