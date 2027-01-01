import { spawnSync } from 'node:child_process'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import {
  presets,
  type Preferences,
  type SecretKey,
  type SecretChanges,
  type PublicSettings,
} from '@armory/shared'
import { atomicText, InputError, type Locations } from './common.js'
import { validateDestination, localModel } from './network.js'

const modelSchema = z
  .object({
    cli: z.literal('codex').optional(),
    baseUrl: z.string().trim().min(1).max(500),
    model: z.string().trim().min(1).max(160),
    enabled: z.boolean(),
  })
  .strict()
const keySchema = z
  .string()
  .trim()
  .max(2048)
  .regex(/^[\x21-\x7e]*$/)
  .optional()
export const settingsInput = z
  .object({
    offline: z.boolean(),
    text: modelSchema,
    vision: modelSchema,
    secrets: z
      .object({ textKey: keySchema, visionKey: keySchema, githubToken: keySchema })
      .strict()
      .optional(),
  })
  .strict()
export type SettingsInput = z.infer<typeof settingsInput>
export interface Settings extends Preferences {
  secrets: SecretChanges
}
const initial: Preferences = {
  offline: false,
  text: { baseUrl: presets[0].baseUrl, model: presets[0].text, enabled: false },
  vision: { baseUrl: presets[0].baseUrl, model: presets[0].vision, enabled: false },
}
const windows = process.platform === 'win32'
const secretKeys = ['textKey', 'visionKey', 'githubToken'] as const
const envMap: Record<SecretKey, string> = {
  textKey: 'ARMORY_TEXT_KEY',
  visionKey: 'ARMORY_VISION_KEY',
  githubToken: 'ARMORY_GITHUB_TOKEN',
}
function normalizeModelUrl(base: string) {
  let u: URL
  try {
    u = new URL(base)
  } catch {
    throw new InputError('请填写完整的模型 Base URL')
  }
  validateDestination(u, 'model')
  if (u.search || u.hash) throw new InputError('模型地址不支持查询参数或片段')
  return u.href.replace(/\/+$/, '').replace(/\/chat\/completions$/, '')
}

// Windows DPAPI receives the secret only via stdin, never as a command-line argument.
function dpapi(input: string, mode: 'Protect' | 'Unprotect') {
  const script = [
    "$ErrorActionPreference='Stop'",
    'Add-Type -AssemblyName System.Security',
    '$bytes=[Convert]::FromBase64String([Console]::In.ReadToEnd())',
    '$out=[System.Security.Cryptography.ProtectedData]::' +
      mode +
      '($bytes,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Console]::Out.Write([Convert]::ToBase64String($out))',
  ].join(';')
  const r = spawnSync(
    join(
      process.env.SystemRoot || 'C:\\Windows',
      'System32',
      'WindowsPowerShell',
      'v1.0',
      'powershell.exe',
    ),
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { windowsHide: true, input, encoding: 'utf8', timeout: 12000 },
  )
  if (r.status !== 0 || !r.stdout)
    throw new InputError('当前 Windows 用户无法访问 DPAPI，请改用环境变量或检查凭据权限', 500)
  return r.stdout.trim()
}
export class SettingsStore {
  private readonly path: string
  private lastRaw?: string
  private cached?: Settings
  constructor(private dirs: Locations) {
    this.path = join(dirs.data, 'settings.json')
  }

  private key(create = false) {
    const path = join(this.dirs.data, '.local-key')
    if (create && !existsSync(path))
      writeFileSync(path, randomBytes(32), { flag: 'wx', mode: 0o600 })
    return readFileSync(path)
  }
  private seal(secrets: SecretChanges): string | undefined {
    if (!Object.keys(secrets).length) return undefined
    const raw = Buffer.from(JSON.stringify(secrets))
    if (windows) return 'dpapi:' + dpapi(raw.toString('base64'), 'Protect')
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.key(true), iv)
    const enc = Buffer.concat([cipher.update(raw), cipher.final()])
    return 'local:' + Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64')
  }
  private open(ciphertext?: string): SecretChanges {
    if (!ciphertext) return {}
    if (windows && ciphertext.startsWith('dpapi:'))
      return JSON.parse(Buffer.from(dpapi(ciphertext.slice(6), 'Unprotect'), 'base64').toString())
    if (!ciphertext.startsWith('local:')) throw new InputError('无法在此系统读取原有凭据')
    const bytes = Buffer.from(ciphertext.slice(6), 'base64')
    const decipher = createDecipheriv('aes-256-gcm', this.key(), bytes.subarray(0, 12))
    decipher.setAuthTag(bytes.subarray(12, 28))
    return JSON.parse(
      Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString(),
    )
  }
  private stored(): Settings {
    if (!existsSync(this.path)) return { ...structuredClone(initial), secrets: {} }
    try {
      const raw = readFileSync(this.path, 'utf8')
      if (raw !== this.lastRaw || !this.cached) {
        const { prefs, sealed } = JSON.parse(raw)
        this.cached = { ...settingsInput.parse(prefs), secrets: this.open(sealed) }
        this.lastRaw = raw
      }
      return structuredClone(this.cached)
    } catch (e) {
      if (e instanceof InputError) throw e
      throw new InputError('无法读取本地配置，请检查 settings.json 和当前用户权限', 500)
    }
  }
  // Environment keys are bound to a trusted endpoint and cannot be redirected via the dashboard.
  private env(key: SecretKey, prefs: Preferences) {
    const value = process.env[envMap[key]]
    if (!value || key === 'githubToken') return value
    const type = key === 'textKey' ? 'text' : 'vision'
    const host = process.env['ARMORY_' + type.toUpperCase() + '_BASE_URL'] || initial[type].baseUrl
    return normalizeModelUrl(host) === prefs[type].baseUrl ? value : undefined
  }
  current(): Settings {
    const data = this.stored()
    for (const key of secretKeys) {
      const value = this.env(key, data)
      if (value) data.secrets[key] = value
    }
    if (process.env.ARMORY_OFFLINE === '1') data.offline = true
    return data
  }
  public(): PublicSettings {
    const { secrets, ...prefs } = this.current()
    const credentials = {} as PublicSettings['credentials']
    for (const k of secretKeys)
      credentials[k] = this.env(k, prefs) ? 'env' : secrets[k] ? 'stored' : 'missing'
    return {
      ...prefs,
      credentials,
      storage: windows ? 'dpapi' : 'file',
      dataPath: this.dirs.data,
      skillPath: this.dirs.compiled,
    }
  }
  save(value: SettingsInput) {
    const { secrets: changes = {}, ...prefs } = settingsInput.parse(value)
    const prev = this.stored()
    const secrets = { ...prev.secrets }
    for (const k of secretKeys) {
      if (changes[k] !== undefined) {
        if (changes[k]) secrets[k] = changes[k]
        else delete secrets[k]
      }
    }
    for (const type of ['text', 'vision'] as const) {
      const key = type === 'text' ? 'textKey' : 'visionKey'
      const setting = prefs[type]
      setting.baseUrl = normalizeModelUrl(setting.baseUrl)
      if (prev[type].baseUrl !== setting.baseUrl && changes[key] === undefined) delete secrets[key]
      if (
        setting.enabled &&
        !setting.cli &&
        !localModel(new URL(setting.baseUrl)) &&
        !secrets[key] &&
        !this.env(key, prefs)
      ) {
        throw new InputError(
          (type === 'text' ? '文本' : '视觉') + '模型需要 API Key。更换服务地址后请重新输入',
        )
      }
    }
    const raw = JSON.stringify({ prefs, sealed: this.seal(secrets) }, null, 2)
    atomicText(this.dirs.data, 'settings.json', raw)
    this.lastRaw = raw
    this.cached = { ...prefs, secrets }
    return this.public()
  }
}
