import { app, globalShortcut, screen, type Point, type Rectangle } from 'electron'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  hotkeys,
  petSizes,
  type DesktopPatch,
  type DesktopState,
  type PetSize,
} from '@armory/shared'

type Bind = 'quick' | 'snip'
type KeyState = Record<Bind, string>
interface Saved extends KeyState {
  language: 'zh' | 'en'
  size: PetSize
  visible: boolean
  motion: boolean
  position?: Point
}
const binds = ['quick', 'snip'] as const
// Electron looks up openAtLogin using the AppUserModelID. Keep this value
// identical to the current-user Run entry created by installer.nsi.
export const applicationId = 'NoxVault'
const options = { path: process.execPath, args: ['--background'] }
function isKey(k: Bind, v: unknown): v is string {
  return (hotkeys[k] as readonly unknown[]).includes(v)
}
function size(v: unknown): v is PetSize {
  return typeof v === 'string' && Object.hasOwn(petSizes, v)
}
export function clamp(
  rect: Rectangle,
  display = screen.getDisplayMatching(rect).workArea,
): Rectangle {
  const { width, height } = rect
  return {
    x: Math.max(display.x, Math.min(rect.x, display.x + display.width - width)),
    y: Math.max(display.y, Math.min(rect.y, display.y + display.height - height)),
    width,
    height,
  }
}
export class Preferences {
  private path: string
  private saved: Saved = {
    language: 'zh',
    visible: true,
    size: 'medium',
    motion: true,
    quick: hotkeys.quick[0],
    snip: hotkeys.snip[0],
  }
  private active: KeyState = { quick: '', snip: '' }
  constructor(
    profile: string,
    private actions: Record<Bind, () => void>,
  ) {
    mkdirSync(profile, { recursive: true })
    this.path = join(profile, 'desktop.json')
    try {
      const raw = JSON.parse(readFileSync(this.path, 'utf8'))
      for (const k of binds) if (isKey(k, raw[k])) this.saved[k] = raw[k]
      if (raw.language === 'en') this.saved.language = 'en'
      if (size(raw.size)) this.saved.size = raw.size
      for (const k of ['visible', 'motion'] as const)
        if (typeof raw[k] === 'boolean') this.saved[k] = raw[k]
      if (
        Number.isSafeInteger(raw.position?.x) &&
        Number.isSafeInteger(raw.position?.y) &&
        Math.abs(raw.position.x) < 1000000 &&
        Math.abs(raw.position.y) < 1000000
      )
        this.saved.position = { x: raw.position.x, y: raw.position.y }
    } catch {
      /* A clean install uses the defaults. */
    }
    for (const k of binds) {
      if (!this.saved[k]) continue
      for (const key of new Set([this.saved[k], ...hotkeys[k]])) {
        if (key && this.register(k, key)) {
          this.active[k] = key
          break
        }
      }
    }
  }
  private register(k: Bind, key: string) {
    try {
      return globalShortcut.register(key, this.actions[k])
    } catch {
      return false
    }
  }
  private persist() {
    const temp = this.path + '.tmp'
    writeFileSync(temp, JSON.stringify(this.saved, null, 2), 'utf8')
    renameSync(temp, this.path)
  }
  state(port: number): DesktopState {
    const { visible, size, motion } = this.saved
    const login = app.isPackaged ? app.getLoginItemSettings(options) : null
    return {
      visible,
      language: this.saved.language,
      size,
      motion,
      ...this.active,
      version: app.getVersion(),
      port,
      installed: app.isPackaged,
      login:
        !!login?.openAtLogin &&
        login.launchItems.some(
          (item) => item.scope === 'user' && item.name === applicationId && item.enabled,
        ),
    }
  }
  change(patch: DesktopPatch) {
    if (!patch || typeof patch !== 'object' || Object.keys(patch).length !== 1)
      throw new Error('一次只能调整一个选项')
    if (typeof patch.login === 'boolean' && app.isPackaged) {
      app.setLoginItemSettings({
        ...options,
        name: applicationId,
        openAtLogin: patch.login,
        enabled: patch.login,
      })
      if (this.state(0).login !== patch.login)
        throw new Error('未能修改登录启动项，请检查 Windows 启动应用设置')
      return
    }
    if (patch.language === 'en' || patch.language === 'zh') this.saved.language = patch.language
    else if (typeof patch.visible === 'boolean') this.saved.visible = patch.visible
    else if (typeof patch.motion === 'boolean') this.saved.motion = patch.motion
    else if (size(patch.size)) this.saved.size = patch.size
    else {
      const k = binds.find((key) => key in patch)
      if (!k || !isKey(k, patch[k])) throw new Error('无效的桌面设置')
      const key = patch[k]!
      const old = this.active[k]
      if (key !== old) {
        if (key && !this.register(k, key)) throw new Error('此快捷键已被占用，请换一个组合')
        if (old) globalShortcut.unregister(old)
        this.active[k] = key
      }
      this.saved[k] = key
    }
    this.persist()
  }
  get english() {
    return this.saved.language === 'en'
  }
  get visible() {
    return this.saved.visible
  }
  petBounds() {
    const height = petSizes[this.saved.size] + 54
    const width = Math.max(182, height + 14)
    const area = screen.getPrimaryDisplay().workArea
    const pos = this.saved.position || {
      x: area.x + area.width - width - 16,
      y: area.y + area.height - height - 24,
    }
    return clamp({ ...pos, width, height })
  }
  position(pos?: Point) {
    this.saved.position = pos
    this.persist()
  }
}
