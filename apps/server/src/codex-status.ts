import { readFileSync, lstatSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { englishRouting } from '@armory/shared'
import { parse } from 'smol-toml'
import type { Setup } from '@armory/shared'

function localText(path: string) {
  try {
    const info = lstatSync(path)
    if (!info.isFile() || info.isSymbolicLink() || info.size > 2_000_000) return ''
    return readFileSync(path, 'utf8')
      .replace(/^\uFEFF/, '')
      .replace(/\r\n/g, '\n')
  } catch {
    return ''
  }
}
// Check only the configured integration. Never send raw Codex settings to a renderer.
export function codexStatus(
  expected: Setup,
  user = homedir(),
  home = process.env.CODEX_HOME || join(user, '.codex'),
) {
  const status = { mcp: false, rules: false, skill: false }
  try {
    const cfg = parse(localText(join(home, 'config.toml'))) as Record<string, unknown>
    const mcp = (cfg.mcp_servers as Record<string, Record<string, unknown>> | undefined)?.nox_vault
    const wanted = JSON.parse(expected.json).mcpServers.nox_vault
    const same = (a: unknown, b: string) =>
      typeof a === 'string' &&
      (process.platform === 'win32'
        ? resolve(a).toLowerCase() === resolve(b).toLowerCase()
        : resolve(a) === resolve(b))
    const disabled = Array.isArray(mcp?.disabled_tools) ? mcp.disabled_tools : []
    const enabled = Array.isArray(mcp?.enabled_tools) ? mcp.enabled_tools : null
    status.mcp =
      !!mcp &&
      mcp.enabled !== false &&
      same(mcp.command, wanted.command) &&
      Array.isArray(mcp.args) &&
      mcp.args.length === wanted.args.length &&
      mcp.args.every((a, i) =>
        i === 1 || i === 3 ? same(a, wanted.args[i]) : a === wanted.args[i],
      ) &&
      ['match_armory_for_task', 'get_tool_runbook'].every(
        (t) => !disabled.includes(t) && (!enabled || enabled.includes(t)),
      )
    const guidance =
      localText(join(home, 'AGENTS.override.md')).trim() || localText(join(home, 'AGENTS.md'))
    const cap = typeof cfg.project_doc_max_bytes === 'number' ? cfg.project_doc_max_bytes : 32768
    const loaded = Buffer.from(guidance).subarray(0, Math.max(0, cap)).toString('utf8')
    status.rules =
      loaded.includes(englishRouting.trim()) ||
      loaded.includes(expected.instructions.trim().replace(/\r\n/g, '\n'))
    const skill = localText(join(user, '.agents', 'skills', 'nox-vault', 'SKILL.md'))
    status.skill =
      skill.includes('name: nox-vault') &&
      skill.includes('match_armory_for_task') &&
      skill.includes('get_tool_runbook')
  } catch {
    /* Missing, partial or malformed settings stay disconnected. */
  }
  return status
}
