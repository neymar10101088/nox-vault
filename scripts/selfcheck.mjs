import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const entry = fileURLToPath(new URL('../apps/mcp/dist/index.js', import.meta.url))
const home = mkdtempSync(join(tmpdir(), 'Nox Vault-stdio-'))
const transport = new StdioClientTransport({
  command: process.execPath,
  args: ['--disable-warning=ExperimentalWarning', entry, '--home', home],
  stderr: 'pipe',
  env: { ARMORY_OFFLINE: '1', ARMORY_SEED: '1' },
})
const client = new Client({ name: 'armory-selfcheck', version: '1.0.0' })
let stderr = ''
transport.stderr?.on('data', (b) => {
  stderr += b.toString()
})
const timer = setTimeout(() => {
  console.error('MCP 启动自检超时')
  process.exitCode = 1
  void client.close()
}, 20000)
try {
  await client.connect(transport)
  const { tools } = await client.listTools()
  const names = tools.map((t) => t.name).sort()
  assert.deepEqual(names, [
    'get_tool_runbook',
    'ingest_and_vet',
    'match_armory_for_task',
    'search_armory',
  ])
  const call = async (name, args) => {
    const res = await client.callTool({ name, arguments: args })
    assert.ok(!res.isError, JSON.stringify(res.content))
    assert.deepEqual(res.structuredContent, JSON.parse(res.content[0].text))
    return res.structuredContent
  }
  const { items } = await call('search_armory', { query: '' })
  assert.equal(items.length, 5)
  const { matches } = await call('match_armory_for_task', {
    task_description: '把一批 PDF 转成 Markdown',
  })
  assert.equal(matches[0].name, 'MarkItDown')
  assert.equal(matches[0].approval_required, true)
  const { runbook } = await call('get_tool_runbook', { id: matches[0].id })
  assert.match(runbook.card.run_cmd, /markitdown/)
  const receipt = await call('ingest_and_vet', { url_or_text: '本地自检笔记，未提供项目链接' })
  assert.equal(receipt.items[0].status, 'reference')
  const denied = await client.callTool({
    name: 'get_tool_runbook',
    arguments: { id: receipt.ids[0] },
  })
  assert.equal(denied.isError, true)
  assert.equal(stderr, '')
  console.log('✓ MCP stdio 初始化、工具发现与 4 个真实调用通过')
  console.log('✓ 5 条种子数据 · 中文任务 → ' + matches[0].name + ' · 只读手册 · 未验真条目拦截')
} finally {
  clearTimeout(timer)
  await client.close()
  rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
}
