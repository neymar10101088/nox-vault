import {
  mkdirSync,
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  lstatSync,
  unlinkSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { parse } from 'smol-toml'
import { isDeepStrictEqual } from 'node:util'

function read(file) {
  if (!existsSync(file)) return null
  const info = lstatSync(file)
  if (info.isSymbolicLink() || !info.isFile()) throw new Error('Not a regular file: ' + file)
  return readFileSync(file, 'utf8')
}
function table(text) {
  return parse((text || '').replace(/^\uFEFF/, ''))
}
function managed(old, contents, md) {
  const start = md ? '<!-- Nox Vault: start -->' : '# Nox Vault: start'
  const end = md ? '<!-- Nox Vault: end -->' : '# Nox Vault: end'
  const line = old.includes('\r\n') ? '\r\n' : '\n'
  const body = [start, contents.trim(), end].join('\n').replace(/\r?\n/g, line)
  if (!old.includes(start) && !old.includes(end))
    return old + (old ? (old.endsWith('\n') ? line : line + line) : '') + body + line
  if (
    old.split(start).length !== 2 ||
    old.split(end).length !== 2 ||
    old.indexOf(end) < old.indexOf(start)
  )
    throw new Error('Nox Vault block markers are not paired')
  return old.slice(0, old.indexOf(start)) + body + old.slice(old.indexOf(end) + end.length)
}
function atomic(file, data) {
  const parent = dirname(file)
  mkdirSync(parent, { recursive: true, mode: 0o700 })
  if (lstatSync(parent).isSymbolicLink()) throw new Error('Refusing symlink: ' + parent)
  const temp = join(parent, '.nox-' + randomUUID() + '.tmp')
  writeFileSync(temp, data, { encoding: 'utf8', flag: 'wx', mode: 0o600 })
  renameSync(temp, file)
}
export function configure({
  user = homedir(),
  codex = process.env.CODEX_HOME || join(user, '.codex'),
  local = process.env.LOCALAPPDATA,
  root = fileURLToPath(new URL('../', import.meta.url)),
  dry = false,
} = {}) {
  if (!local) throw new Error('Windows LOCALAPPDATA is not set')
  const program = ['Nox Vault', 'AgentArmory']
    .map((dir) => join(local, 'Programs', dir, 'resources', 'runtime'))
    .find((dir) => existsSync(join(dir, 'node.exe')))
  if (!program) throw new Error('Install Nox Vault first')
  const home = join(local, 'AgentArmory', 'Library')
  const exe = join(program, 'node.exe')
  const args = [
    '--disable-warning=ExperimentalWarning',
    join(program, 'apps', 'mcp', 'dist', 'index.js'),
    '--home',
    home,
  ]
  for (const f of [exe, args[1], join(home, 'data', 'armory.sqlite')])
    if (!existsSync(f)) throw new Error('Not found: ' + f)
  const snippet = read(join(root, 'AGENTS_SNIPPET.md'))
  const skill = read(join(root, 'skills', 'nox-vault', 'SKILL.md'))
  if (!snippet?.includes('match_armory_for_task') || !skill?.includes('name: nox-vault'))
    throw new Error('Missing routing instructions')
  const override = join(codex, 'AGENTS.override.md')
  const config = join(codex, 'config.toml')
  const rules = read(override)?.trim() ? override : join(codex, 'AGENTS.md')
  const global = join(user, '.agents', 'skills', 'nox-vault', 'SKILL.md')
  const prev = read(config),
    oldRules = read(rules),
    oldSkill = read(global)
  const cfg = table(prev)
  const marker = '<!-- Managed by Nox Vault v1 -->'
  const skillText = skill + '\n' + marker + '\n'
  if (
    oldSkill !== null &&
    oldSkill !== skillText &&
    !oldSkill.includes(marker) &&
    !oldSkill.includes('<!-- Managed by AgentArmory v1 -->')
  )
    throw new Error('An unrelated nox-vault skill exists')
  const block = [
    '[mcp_servers.nox_vault]',
    'command = ' + JSON.stringify(exe),
    'args = ' + JSON.stringify(args),
    'default_tools_approval_mode = "writes"',
    '[mcp_servers.nox_vault.tools.ingest_and_vet]',
    'approval_mode = "prompt"',
  ].join('\n')
  const expected = table(block).mcp_servers.nox_vault
  const previous = cfg.mcp_servers?.nox_vault
  if (previous && !prev.includes('# Nox Vault: start') && !isDeepStrictEqual(previous, expected))
    throw new Error('An unrelated nox_vault server already exists')
  const configText = isDeepStrictEqual(previous, expected)
    ? prev
    : managed(prev || '', block, false)
  const actual = table(configText)
  if (!isDeepStrictEqual(expected, actual.mcp_servers.nox_vault)) throw new Error('Config mismatch')
  const compare = table(prev)
  compare.mcp_servers ??= table('[mcp_servers]').mcp_servers
  compare.mcp_servers.nox_vault = expected
  if (!isDeepStrictEqual(actual, compare)) throw new Error('Unexpected change to other settings')
  const rulesText = managed(oldRules || '', snippet, true)
  if (Buffer.byteLength(rulesText) > (cfg.project_doc_max_bytes ?? 32768))
    throw new Error('Global instructions exceed configured byte limit')
  const changes = [
    { path: config, original: prev, value: configText },
    { path: rules, original: oldRules, value: rulesText },
    { path: global, original: oldSkill, value: skillText },
  ].filter((p) => p.original !== p.value)
  const result = { files: [config, rules, global], changed: changes.length, program, home }
  if (!changes.length || dry) return result
  const backup = join(
    codex,
    'backups',
    'nox-vault-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 6),
  )
  mkdirSync(backup, { recursive: true, mode: 0o700 })
  const applied = []
  try {
    for (const p of changes) {
      if (read(p.path) !== p.original)
        throw new Error('Settings changed while editing. Please retry.')
      if (p.original !== null)
        writeFileSync(join(backup, basename(p.path)), p.original, { flag: 'wx', mode: 0o600 })
      atomic(p.path, p.value)
      applied.push(p)
      if (read(p.path) !== p.value) throw new Error('Verification failed')
    }
  } catch (e) {
    for (const p of applied.reverse())
      if (read(p.path) === p.value) {
        if (p.original === null) unlinkSync(p.path)
        else atomic(p.path, p.original)
      }
    throw e
  }
  return { ...result, backup }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(JSON.stringify(configure({ dry: process.argv.includes('--check') }), null, 2))
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
