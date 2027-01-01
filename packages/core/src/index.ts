import { setTimeout as delay } from 'node:timers/promises'
import type { Entry, IngestResult, Origin, VisionTarget } from '@armory/shared'
import { locations, messageOf, InputError } from './common.js'
import { Library, type Claim } from './database.js'
import { parseBookmarks, parseText, type Parsed } from './ingest.js'
import { Models } from './models.js'
import { CodexCli } from './codex-cli.js'
import { request, type Transport } from './network.js'
import { recall } from './recall.js'
import { SettingsStore } from './settings.js'
import { triage } from './triage.js'

export { Library, recall }
export { root, locations, InputError, messageOf } from './common.js'
export { settingsInput } from './settings.js'
export { runbook, skillText, syncSkill, installRouter, setup, slug } from './skills.js'

export interface Options {
  codex?: CodexCli
  home?: string
  seed?: boolean
  transport?: Transport
  background?: boolean
}
export class Armory {
  readonly dirs
  readonly db
  readonly settings
  readonly codex
  private readonly models: Models
  private readonly transport: Transport
  private timer?: NodeJS.Timeout
  private active = new Set<Promise<void>>()
  private closing = false
  constructor(options: Options = {}) {
    this.dirs = locations(options.home)
    this.db = new Library(this.dirs, options.seed ?? process.env.ARMORY_SEED !== '0')
    this.settings = new SettingsStore(this.dirs)
    const fetch = options.transport || request
    this.transport = async (url, opts) => {
      if (this.closing) throw new InputError('本地服务已关闭')
      if (opts?.destination !== 'github') return fetch(url, opts)
      const authenticated = Boolean(opts.headers?.Authorization)
      const until = this.db.githubCooldown(authenticated)
      if (until > Date.now())
        throw new InputError(
          'GitHub API 已限流，请于 ' +
            new Date(until).toLocaleString('zh-CN', { hour12: false }) +
            ' 后重新验真',
        )
      const result = await fetch(url, opts)
      if (!this.closing && (result.retryAt || result.status === 429))
        this.db.githubCooldown(authenticated, result.retryAt || Date.now() + 60000)
      return result
    }
    this.codex = options.codex || new CodexCli()
    this.models = new Models(this.transport, this.codex, () => this.settings.current())
    if (options.background !== false) {
      this.timer = setInterval(() => this.pump(), 2500)
      this.timer.unref()
      this.pump()
    }
  }
  ingest(parsed: Parsed) {
    const result = this.db.ingest(parsed)
    if (this.timer) this.pump()
    return result
  }
  ingestText(text: string, origin: Origin = 'paste', batch = false) {
    return this.ingest(parseText(text, origin, batch))
  }
  ingestBookmarks(json: string) {
    return this.ingest(parseBookmarks(json))
  }
  async ingestImage(image: string, expected?: VisionTarget) {
    const settings = this.settings.current()
    if (
      (settings.vision.cli && !expected) ||
      (expected &&
        (expected.cli !== settings.vision.cli ||
          expected.baseUrl !== settings.vision.baseUrl ||
          expected.model !== settings.vision.model))
    )
      throw new InputError('视觉服务已更改，请重新打开截图预览后确认', 409)
    const items = await this.models.recognize(settings, image)
    return this.ingest({ items, skipped: 0 })
  }
  match(task: string) {
    return recall(this.db, task)
  }
  private async process(claim: Claim) {
    const { entry } = claim
    let result: Entry
    try {
      result = await triage(entry, this.settings.current(), this.transport, this.models)
    } catch (error) {
      const note = messageOf(error, '验真未完成，请检查配置并重试')
      result = {
        ...entry,
        score: 35,
        status: 'reference',
        worker: null,
        comment: note,
        evidence: {
          engine: 'rules',
          checkedAt: new Date().toISOString(),
          notes: [note],
          signals: ['未能取得足够的证据'],
        },
      }
    }
    if (!this.closing) this.db.finish(claim, result)
  }
  pump() {
    if (this.closing) return
    try {
      while (this.active.size < 2) {
        const claim = this.db.claim()
        if (!claim) return
        const task = this.process(claim)
          .catch(() => console.error('[Nox Vault] 无法保存验真结果，请检查本地目录的写入权限。'))
          .finally(() => {
            this.active.delete(task)
            this.pump()
          })
        this.active.add(task)
      }
    } catch {
      console.error('[Nox Vault] 本地验真队列暂时不可用，稍后重试。')
    }
  }
  async waitFor(result: IngestResult, limitMs = 23000) {
    const deadline = Date.now() + limitMs
    this.pump()
    for (;;) {
      const rows = result.ids.map((id) => this.db.get(id))
      if (rows.every((r) => r.status !== 'pending' || r.sample) || Date.now() >= deadline)
        return rows
      await delay(80)
    }
  }
  close() {
    if (this.closing) return
    this.closing = true
    this.codex.close()
    clearInterval(this.timer)
    this.db.close()
  }
}
