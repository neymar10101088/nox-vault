import {
  app,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  Tray,
  type MenuItemConstructorOptions,
} from 'electron'
import { join, resolve, dirname } from 'node:path'
import { existsSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs'
import { Companion, iconPath, runtime } from './companion.js'
import { applicationId, Preferences } from './preferences.js'
import { constrainSession, Windows } from './windows.js'
import type { DesktopCommand, DesktopPatch, FeedSignal, Delivery } from '@armory/shared'

const development = !app.isPackaged
const base = development
  ? resolve(process.env.ARMORY_DEV_PROFILE || join(runtime, '.qa', 'desktop-profile'))
  : join(process.env.LOCALAPPDATA || app.getPath('appData'), 'AgentArmory')
const profile = join(base, 'Desktop')
const status = join(profile, 'session.json')
const home =
  development && process.env.ARMORY_HOME ? resolve(process.env.ARMORY_HOME) : join(base, 'Library')
const background = process.argv.includes('--background')
mkdirSync(profile, { recursive: true })
app.setPath('userData', profile)
app.setName('Nox Vault')
app.setAppUserModelId(applicationId)
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-http-cache')
app.enableSandbox()
let views: Windows | undefined
let tray: Tray | undefined
let prefs: Preferences
let service: Companion
let quitting = false
let restarting = false
let reopen = false
let lastRestart = 0

const label = (zh: string, en: string) => (prefs?.english ? en : zh)
const quick = () => views?.quick()
const snip = () => {
  if (views) void views.snip(() => service.snip(prefs.english))
}
const board = () => {
  views?.board()
}
function reset() {
  prefs.position()
  prefs.change({ visible: true })
  refresh()
}
function refresh() {
  views?.refresh()
  if (tray) {
    const s = prefs.state(views?.port || 0)
    try {
      writeFileSync(status, JSON.stringify({ pid: process.pid, ...s }, null, 2))
    } catch {
      /* Read-only profile */
    }
    tray.setToolTip(
      'Nox Vault · ' +
        (s.quick ? label('投喂 ', 'Feed ') + s.quick : label('点击打开武器库', 'Open vault')) +
        (s.snip ? label(' · 截图 ', ' · Snip ') + s.snip : ''),
    )
  }
}
function configure(patch: DesktopPatch) {
  prefs.change(patch)
  refresh()
}
function menu() {
  if (!views || !tray) return
  const state = prefs.state(views.port)
  const safe = (patch: DesktopPatch) => {
    try {
      configure(patch)
    } catch (e) {
      dialog.showErrorBox(
        'Nox Vault',
        e instanceof Error ? e.message : label('无法修改设置', 'Could not update preferences'),
      )
    }
  }
  const list: MenuItemConstructorOptions[] = [
    { label: label('打开武器库', 'Open vault'), click: board },
    {
      label: label('快速投喂', 'Quick capture') + (state.quick ? '          ' + state.quick : ''),
      click: quick,
    },
    {
      label: label('框选截图', 'Snip') + (state.snip ? '          ' + state.snip : ''),
      click: snip,
    },
    { type: 'separator' },
    {
      label: label('显示桌面猫咪 · Nox', 'Show Nox on desktop'),
      type: 'checkbox',
      checked: state.visible,
      click: () => safe({ visible: !state.visible }),
    },
    { label: label('将 Nox 移回右下角', 'Move Nox to the lower right'), click: reset },
    {
      label: label('登录 Windows 时静默启动', 'Start quietly at sign-in'),
      type: 'checkbox',
      checked: state.login,
      enabled: state.installed,
      click: () => safe({ login: !state.login }),
    },
    {
      label: label('桌面与快捷键设置…', 'Desktop & shortcuts…'),
      click: () => {
        views?.board('desktop')
      },
    },
    { type: 'separator' },
    { label: label('退出 Nox Vault', 'Quit Nox Vault'), click: () => app.quit() },
  ]
  tray.popUpContextMenu(Menu.buildFromTemplate(list))
}
function valid(d: Delivery) {
  if (!d || typeof d !== 'object') return false
  if ('image' in d)
    return (
      typeof d.image === 'string' &&
      d.image.length <= 11200000 &&
      /^data:image\/(?:png|jpeg|webp);base64,/.test(d.image)
    )
  if ('text' in d) return typeof d.text === 'string' && d.text.length < 500000
  return typeof d.error === 'string' && d.error.length < 300
}
function signal(s: FeedSignal) {
  if (s.phase === 'error') {
    if (typeof s.message === 'string')
      views?.feed({ phase: 'error', message: s.message.slice(0, 80) })
  } else if (['image', 'note', 'link'].includes(s.kind)) {
    if (s.phase === 'bite') views?.feed({ phase: 'bite', kind: s.kind })
    if (
      s.phase === 'done' &&
      [s.added, s.duplicates, s.skipped].every((n) => Number.isSafeInteger(n) && n >= 0)
    )
      views?.feed({
        phase: s.phase,
        kind: s.kind,
        added: s.added,
        duplicates: s.duplicates,
        skipped: s.skipped,
      })
  }
}
function bind() {
  ipcMain.on('armory:ready', (e) => views?.connected(e))
  ipcMain.handle('armory:desktop', async (e, cmd: DesktopCommand) => {
    const w = views,
      role = w?.role(e)
    if (!w || !role || !cmd || typeof cmd !== 'object') throw new Error('无效请求')
    switch (cmd.action) {
      case 'state':
        break
      case 'board':
        if (['board', 'vision', 'setup', 'desktop'].includes(cmd.target)) {
          if (role === 'quick') w.hide('quick')
          w.board(cmd.target)
        }
        break
      case 'quick':
        if (!cmd.data || valid(cmd.data)) w.quick(cmd.data)
        break
      case 'snip':
        snip()
        break
      case 'menu':
        menu()
        break
      case 'close':
        if (role === 'pet') configure({ visible: false })
        else w.hide(role)
        break
      case 'move-start':
      case 'move':
      case 'move-end':
        if (role === 'pet') w.move(cmd.action)
        break
      case 'pet-frame':
        if (role === 'pet' && ['body', 'lowering', 'peek', 'expanded'].includes(cmd.frame))
          w.shape(cmd.frame)
        break
      case 'resize':
        if (role === 'quick') w.resize(cmd.height)
        break
      case 'feed':
        signal(cmd.signal)
        break
      case 'ocr':
        if (role !== 'quick') throw new Error('请通过快速投喂识别图片')
        return service.ocr(cmd.image)
      case 'configure':
        if (role === 'board') configure(cmd.patch)
        break
      case 'reset':
        if (role === 'board') reset()
        break
      case 'demo':
        if (role === 'board') w.feed({ phase: 'bite', kind: 'link' })
        break
      default:
        throw new Error('此操作不受支持')
    }
    return prefs.state(w.port)
  })
}
async function launch() {
  prefs = new Preferences(profile, { quick, snip })
  service = new Companion(home, () => void recover())
  const port = await service.start()
  views = new Windows(port, prefs)
  constrainSession(() => views?.origin || '')
  bind()
  Menu.setApplicationMenu(null)
  const icon = nativeImage.createFromPath(join(dirname(iconPath), 'tray.png'))
  if (!existsSync(iconPath) || icon.isEmpty()) throw new Error('应用图标不可用')
  tray = new Tray(icon.resize({ width: 32, height: 32 }))
  tray.on('click', board)
  tray.on('right-click', menu)
  screen.on('display-removed', () => views?.reposition())
  screen.on('display-metrics-changed', () => views?.reposition())
  refresh()
  if (process.argv.includes('--quick')) quick()
  else if (!background || reopen) board()
}
async function recover() {
  if (quitting || restarting) return
  try {
    restarting = true
    const previous = views?.port
    views?.close()
    views = undefined
    if (Date.now() - lastRestart < 30000) throw new Error('服务反复退出')
    lastRestart = Date.now()
    const port = await service.start(previous)
    if (quitting) {
      service.stop()
      return
    }
    views = new Windows(port, prefs)
    refresh()
    tray?.displayBalloon({
      title: label('Nox Vault 已恢复', 'Nox Vault reconnected'),
      content: label(
        '本地服务已重新连接，未提交的内容需要重新粘贴。',
        'The local service has restarted. Paste any unsaved input again.',
      ),
      noSound: true,
    })
  } catch {
    failed()
  } finally {
    restarting = false
  }
}
function failed() {
  if (quitting) return
  dialog.showErrorBox(
    label('Nox Vault 启动失败', 'Nox Vault could not start'),
    label(
      '请检查安装目录是否完整，以及当前账户能否写入本地资料目录。重新安装会保留武器库。',
      'Check the installation and permissions to save local data. Reinstalling preserves the vault.',
    ) +
      '\n\n' +
      home,
  )
  app.quit()
}
if (!app.requestSingleInstanceLock() || process.argv.includes('--quit')) app.quit()
else {
  app.on('second-instance', (_, args) => {
    if (args.includes('--quit')) {
      app.quit()
      return
    }
    if (args.includes('--background')) return
    if (!views) {
      reopen = true
      return
    }
    if (args.includes('--quick')) quick()
    else board()
  })
  app.on('window-all-closed', () => {
    /* The tray owns the lifetime. */
  })
  app.on('activate', board)
  app.on('before-quit', () => {
    quitting = true
    globalShortcut.unregisterAll()
    views?.close()
    tray?.destroy()
    service?.stop()
    try {
      unlinkSync(status)
    } catch {
      /* No session file. */
    }
  })
  app
    .whenReady()
    .then(launch)
    .catch((error) => {
      console.error(error)
      failed()
    })
}
