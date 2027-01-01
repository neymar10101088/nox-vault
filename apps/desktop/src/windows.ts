import {
  BrowserWindow,
  screen,
  shell,
  session,
  type Point,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type WebContents,
  app,
} from 'electron'
import { join } from 'node:path'
import {
  petSizes,
  type Delivery,
  type DesktopEvent,
  type FeedSignal,
  type PetFrame,
  type WindowRole,
} from '@armory/shared'
import { iconPath } from './companion.js'
import { Preferences, clamp } from './preferences.js'
type BoardPage = 'board' | 'desktop' | 'vision' | 'setup'

export function constrainSession(getOrigin: () => string) {
  const s = session.defaultSession
  const allow = (contents: WebContents | null, permission: string) =>
    permission === 'clipboard-sanitized-write' &&
    !!contents?.isFocused() &&
    contents.getURL().startsWith(getOrigin() + '/')
  s.setPermissionRequestHandler((contents, permission, respond) =>
    respond(allow(contents, permission)),
  )
  s.setPermissionCheckHandler((contents, permission) => allow(contents, permission))
  s.webRequest.onBeforeRequest((details, done) => {
    try {
      const u = new URL(details.url)
      const allowed =
        u.origin === getOrigin() || ['data:', 'blob:', 'devtools:'].includes(u.protocol)
      done({ cancel: !allowed })
    } catch {
      done({ cancel: true })
    }
  })
}
export class Windows {
  private views = new Map<WindowRole, BrowserWindow>()
  private ready = new Set<WebContents>()
  private pending = new Map<WindowRole, DesktopEvent[]>()
  private drag?: { cursor: Point; origin: Point }
  private petFrame: PetFrame = 'body'
  private hiddenTimer?: NodeJS.Timeout
  private boardTimer?: NodeJS.Timeout
  private captureBusy = false
  private closing = false
  readonly origin: string
  constructor(
    readonly port: number,
    private prefs: Preferences,
  ) {
    this.origin = 'http://127.0.0.1:' + port
  }
  private alive(role: WindowRole) {
    const view = this.views.get(role)
    return view && !view.isDestroyed() ? view : undefined
  }
  role(event: IpcMainEvent | IpcMainInvokeEvent) {
    if (event.senderFrame !== event.sender.mainFrame) return
    if (!event.senderFrame.url.startsWith(this.origin + '/')) return
    for (const [role, win] of this.views)
      if (!win.isDestroyed() && win.webContents === event.sender) return role
    return
  }
  private send(role: WindowRole, event: DesktopEvent) {
    const win = this.alive(role)
    if (!win) return
    if (this.ready.has(win.webContents)) win.webContents.send('armory:event', event)
    else {
      const q = this.pending.get(role) || []
      this.pending.set(role, [...q.slice(-4), event])
    }
  }
  connected(event: IpcMainEvent) {
    const role = this.role(event)
    if (!role) return
    this.ready.add(event.sender)
    this.send(role, { type: 'state', state: this.prefs.state(this.port) })
    for (const delivery of this.pending.get(role) || []) this.send(role, delivery)
    this.pending.delete(role)
  }
  private caption(role: WindowRole) {
    if (role === 'board') return 'Nox Vault'
    if (role === 'pet') return 'Nox · Nox Vault'
    return (this.prefs.english ? 'Quick capture' : '快速投喂') + ' · Nox Vault'
  }
  private create(role: WindowRole) {
    const board = role === 'board',
      pet = role === 'pet'
    const commonArea = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
    const width = Math.min(commonArea.width, board ? 1440 : 624)
    const height = Math.min(commonArea.height, board ? 930 : 330)
    const rect = pet
      ? this.prefs.petBounds()
      : {
          width,
          height,
          x: commonArea.x + Math.round((commonArea.width - width) / 2),
          y: commonArea.y + Math.round((commonArea.height - height) * (board ? 0.5 : 0.35)),
        }
    const win = new BrowserWindow({
      ...rect,
      show: false,
      title: this.caption(role),
      autoHideMenuBar: true,
      icon: iconPath,
      skipTaskbar: !board,
      minWidth: board ? Math.min(800, width) : undefined,
      minHeight: board ? Math.min(580, height) : undefined,
      backgroundColor: board ? '#faf9fd' : '#00000000',
      transparent: !board,
      hasShadow: board,
      frame: board,
      alwaysOnTop: !board,
      resizable: board,
      maximizable: board,
      minimizable: board,
      fullscreenable: false,
      focusable: !pet,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        webviewTag: false,
        allowRunningInsecureContent: false,
        devTools: !app.isPackaged,
        spellcheck: false,
        preload: join(import.meta.dirname, 'preload.cjs'),
        additionalArguments: ['--armory-role=' + role],
        backgroundThrottling: true,
        disableDialogs: false,
      },
    })
    this.views.set(role, win)
    const wc = win.webContents
    // On Windows the 'floating' level can lose topmost status as soon as
    // another app is focused. Both overlays stay inside the monitor work area.
    if (!board) win.setAlwaysOnTop(true, process.platform === 'win32' ? 'pop-up-menu' : 'floating')
    win.removeMenu()
    wc.on('will-navigate', (e) => e.preventDefault())
    wc.on('will-attach-webview', (e) => e.preventDefault())
    win.on('page-title-updated', (e) => e.preventDefault())
    wc.setWindowOpenHandler(({ url, disposition }) => {
      try {
        const u = new URL(url)
        if (
          board &&
          ['foreground-tab', 'background-tab', 'new-window', 'default'].includes(disposition) &&
          ['https:', 'http:'].includes(u.protocol) &&
          !u.username &&
          !u.password &&
          !u.port &&
          u.origin !== this.origin &&
          url.length < 3000
        )
          void shell.openExternal(u.href).catch(() => {})
      } catch {
        /* Never launch custom protocols. */
      }
      return { action: 'deny' }
    })
    wc.on('did-start-navigation', (details) => {
      if (details.isMainFrame && !details.isSameDocument) this.ready.delete(wc)
    })
    wc.on('render-process-gone', () => {
      const show = win.isVisible()
      win.destroy()
      if (!this.closing && show)
        setTimeout(() => {
          if (this.closing) return
          if (role === 'board') this.board()
          if (role === 'pet') this.refresh()
          if (role === 'quick') this.quick({ error: '快速投喂已恢复，请重新粘贴内容' })
        }, 800)
    })
    win.on('closed', () => {
      this.ready.delete(wc)
      this.views.delete(role)
      this.pending.delete(role)
    })
    win.on('close', (e) => {
      if (this.closing) return
      e.preventDefault()
      if (pet) this.hidePet()
      else this.hide(role)
    })
    void win.loadURL(this.origin + '/').catch(() => {})
    return win
  }
  private reveal(role: WindowRole) {
    const win = this.alive(role) || this.create(role)
    const show = () => {
      if (win.isDestroyed() || this.closing || (this.captureBusy && role !== 'board')) return
      if (win.isMinimized()) win.restore()
      if (role === 'pet') {
        if (this.prefs.visible && !win.isVisible()) win.showInactive()
      } else {
        win.show()
        win.focus()
        win.webContents.focus()
      }
    }
    if (!this.ready.has(win.webContents)) win.once('ready-to-show', show)
    else show()
    return win
  }
  board(target?: BoardPage) {
    clearTimeout(this.boardTimer)
    const win = this.reveal('board')
    if (target) this.send('board', { type: 'open', target })
    return win
  }
  quick(data?: Delivery) {
    if (this.captureBusy) return
    clearTimeout(this.hiddenTimer)
    const existing = this.alive('quick')
    if (existing && !existing.isVisible()) {
      const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
      const { width, height } = existing.getBounds()
      existing.setBounds(
        clamp(
          {
            width,
            height,
            x: area.x + Math.round((area.width - width) / 2),
            y: area.y + Math.round((area.height - height) * 0.35),
          },
          area,
        ),
      )
    }
    this.reveal('quick')
    this.send('quick', { type: 'capture', data })
  }
  resize(height: number) {
    const win = this.alive('quick')
    if (!win || !Number.isFinite(height)) return
    const area = screen.getDisplayMatching(win.getBounds()).workArea
    const bounds = win.getBounds()
    const next = Math.min(area.height, Math.max(240, Math.min(760, Math.ceil(height))))
    if (Math.abs(next - bounds.height) > 1) win.setBounds(clamp({ ...bounds, height: next }, area))
  }
  hide(role: WindowRole) {
    const win = this.alive(role)
    if (!win) return
    if (role === 'board') {
      clearTimeout(this.boardTimer)
      // Release the hidden renderer after a short grace period. The service and queue stay live.
      this.boardTimer = setTimeout(() => {
        if (!win.isDestroyed() && !win.isVisible()) win.destroy()
      }, 60000)
    }
    if (role === 'quick') {
      this.send('quick', { type: 'forget' })
      clearTimeout(this.hiddenTimer)
      this.hiddenTimer = setTimeout(() => {
        if (!win.isDestroyed() && !win.isVisible() && !this.captureBusy) win.destroy()
      }, 25000)
    }
    win.hide()
  }
  private hidePet() {
    this.alive('pet')?.hide()
  }
  shape(frame = this.petFrame) {
    this.petFrame = frame
    const win = this.alive('pet')
    if (!win) return
    const { width, height } = win.getContentBounds()
    const d = petSizes[this.prefs.state(this.port).size]
    const x = Math.floor((width - d) / 2),
      y = height - d - 5
    // Keep the original anchor. Hidden pixels above a crouching cat must pass clicks through.
    if (frame === 'lowering') {
      win.setShape([{ x, y, width: d, height: d }])
      return
    }
    if (frame === 'peek') {
      const band = (left: number, top: number, right: number, bottom: number) => ({
        x: x + Math.floor(left * d),
        y: y + Math.floor(top * d),
        width: Math.ceil((right - left) * d) + 1,
        height: Math.ceil((bottom - top) * d) + 1,
      })
      win.setShape([
        band(0.15, 0.45, 0.85, 0.73),
        band(0.08, 0.68, 0.92, 0.91),
        band(0.01, 0.86, 0.99, 1),
      ])
      return
    }
    win.setShape(
      frame === 'expanded'
        ? [{ x: 0, y: 0, width, height }]
        : [
            {
              x: x + Math.round(d * 0.155),
              y: y - 3,
              width: Math.round(d * 0.69),
              height: Math.round(d * 0.23),
            },
            { x: x + 2, y: y + Math.round(d * 0.14), width: d - 4, height: Math.round(d * 0.73) },
            {
              x: x + Math.round(d * 0.15),
              y: y + Math.round(d * 0.8),
              width: Math.round(d * 0.7),
              height: Math.round(d * 0.2) + 3,
            },
          ],
    )
  }
  refresh() {
    if (this.prefs.visible && !this.captureBusy) {
      const win = this.reveal('pet')
      win.setBounds(this.prefs.petBounds())
      this.shape()
    } else this.hidePet()
    const state = this.prefs.state(this.port)
    for (const role of this.views.keys()) {
      this.alive(role)?.setTitle(this.caption(role))
      this.send(role, { type: 'state', state })
    }
  }
  move(stage: 'move-start' | 'move' | 'move-end') {
    const win = this.alive('pet')
    if (!win) return
    const cursor = screen.getCursorScreenPoint()
    if (stage === 'move-start') {
      this.drag = { cursor, origin: win.getBounds() }
      return
    }
    const start = this.drag
    if (!start) return
    const area = screen.getDisplayNearestPoint(cursor).workArea
    const { x, y } = clamp(
      {
        ...win.getBounds(),
        x: start.origin.x + cursor.x - start.cursor.x,
        y: start.origin.y + cursor.y - start.cursor.y,
      },
      area,
    )
    win.setPosition(x, y)
    if (stage === 'move-end') {
      this.drag = undefined
      this.prefs.position({ x, y })
    }
  }
  reposition() {
    const win = this.alive('pet')
    if (win) win.setBounds(this.prefs.petBounds())
    const quick = this.alive('quick')
    if (quick) quick.setBounds(clamp(quick.getBounds()))
  }
  feed(signal: FeedSignal) {
    if (this.prefs.visible) this.send('pet', { type: 'feed', signal })
  }
  async snip(take: () => Promise<string>) {
    if (this.captureBusy || this.closing) return
    this.captureBusy = true
    const quick = this.alive('quick')
    const restore = quick?.isVisible()
    quick?.hide()
    this.hidePet()
    let data: Delivery | undefined
    try {
      const image = await take()
      if (image) data = { image }
    } catch (error) {
      data = { error: error instanceof Error ? error.message : '无法框选截图' }
    } finally {
      this.captureBusy = false
      if (!this.closing) {
        this.refresh()
        if (data && 'image' in data) this.feed({ phase: 'bite', kind: 'image' })
        if (data || restore) this.quick(data)
      }
    }
  }
  close() {
    this.closing = true
    clearTimeout(this.hiddenTimer)
    clearTimeout(this.boardTimer)
    for (const win of this.views.values()) win.destroy()
    this.pending.clear()
  }
}
