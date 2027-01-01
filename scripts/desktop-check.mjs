import { _electron as electron } from 'playwright'
import { existsSync, mkdirSync, readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { resolve, join, dirname, basename } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

if (process.platform !== 'win32') throw Error('需要 Windows 桌面环境')
const home = mkdtempSync(join(tmpdir(), 'armory-electron-'))
const captureDocs = process.argv.includes('--capture-docs')
const output = resolve(captureDocs ? 'docs/screenshots' : '.qa/desktop')
const image = readFileSync(resolve('examples/example-post.png')).toString('base64')
mkdirSync(output, { recursive: true })
const errors = []
const decoy = createServer((_, res) => {
  errors.push('Opened unrelated listener')
  res.end('unrelated')
})
decoy.listen(0, '127.0.0.1')
await once(decoy, 'listening')
const occupied = decoy.address().port
const env = {
  ...process.env,
  ARMORY_DEV_PROFILE: home,
  CODEX_HOME: join(home, '.codex'),
  USERPROFILE: home,
  HOME: home,
  ARMORY_HOME: join(home, 'library'),
  ARMORY_OFFLINE: '1',
  ARMORY_PORT: String(occupied),
  ARMORY_SEED: '1',
}
delete env.ELECTRON_RUN_AS_NODE
for (const k of ['ARMORY_TEXT_KEY', 'ARMORY_VISION_KEY', 'ARMORY_GITHUB_TOKEN']) delete env[k]
let app, base
async function until(test, description, timeout = 15000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    const out = await test()
    if (out) return out
    await delay(95)
  }
  throw new Error('Timeout: ' + description)
}
async function launch(background) {
  app = await electron.launch({
    args: [resolve('apps/desktop'), ...(background ? ['--background'] : [])],
    env,
    timeout: 30000,
  })
  app.on('window', (p) => {
    p.setDefaultTimeout(8500)
    p.on('pageerror', (e) => errors.push(String(e)))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    p.on('request', (req) => {
      if (/^https?:/.test(req.url()) && !req.url().startsWith('http://127.0.0.1:'))
        errors.push('Unexpected remote renderer request')
    })
  })
  await until(() => existsSync(join(home, 'Desktop/session.json')), 'session')
  const s = JSON.parse(readFileSync(join(home, 'Desktop/session.json')))
  assert.ok(s.port && s.port !== occupied)
  base = 'http://127.0.0.1:' + s.port
}
const cmd = (p, command) => p.evaluate((command) => window.armoryDesk.send(command), command)
const get = async (path) => (await fetch(base + '/api/' + path)).json()
const boardData = async () => (await get('board')).items
const role = async (name) =>
  until(async () => {
    for (const p of app.windows()) {
      const item = await p.evaluate(() => window.armoryDesk?.role).catch(() => null)
      if (item === name && (await p.locator('#root>*').count())) return p
    }
  }, name + ' window')
const visible = async (page) => {
  const w = await app.browserWindow(page)
  try {
    return await w.evaluate((w) => w.isVisible())
  } finally {
    await w.dispose()
  }
}
async function checkTopmost(page) {
  const win = await app.browserWindow(page)
  try {
    assert.equal(
      await win.evaluate((w) => w.isAlwaysOnTop()),
      true,
      'Windows detached overlay must stay on top',
    )
  } finally {
    await win.dispose()
  }
}
const tools = (p, title) => p.getByRole('button', { name: title, exact: true })
async function shot(p, name, selector) {
  const el = selector ? p.locator(selector) : p
  await p.evaluate(() => document.fonts.ready)
  await el.screenshot({
    path: join(output, name + '.png'),
    omitBackground: true,
    scale: 'css',
    timeout: 6500,
  })
}
async function transfer(p, eventName, kind, content) {
  await p.evaluate(
    ({ eventName, kind, content }) => {
      const dt = new DataTransfer()
      if (kind === 'image')
        dt.items.add(
          new File([Uint8Array.from(atob(content), (x) => x.charCodeAt(0))], 'fixture.png', {
            type: 'image/png',
          }),
        )
      else dt.setData(kind, content)
      const e =
        eventName === 'paste'
          ? new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
          : new DragEvent(eventName, { dataTransfer: dt, bubbles: true, cancelable: true })
      const target = document.querySelector('.pet-surface,.quick-stage,.capture') || document.body
      target.dispatchEvent(e)
    },
    { eventName, kind, content },
  )
}
async function closed() {
  const url = base
  await app.close()
  app = undefined
  await until(async () => {
    try {
      await fetch(url + '/api/version', { signal: AbortSignal.timeout(500) })
      return false
    } catch {
      return true
    }
  }, 'service close')
  assert.equal(existsSync(join(home, 'Desktop/session.json')), false)
}
try {
  await launch(true)
  const pet = await role('pet')
  await delay(600)
  const state = await cmd(pet, { action: 'state' })
  assert.equal(state.installed, false)
  assert.equal(state.login, false)
  assert.equal(app.windows().length, 1, 'background must not open the dashboard')
  assert.equal(await visible(pet), true)
  assert.equal(await pet.evaluate(() => typeof window.require), 'undefined')
  assert.ok(state.quick && state.snip)
  assert.equal(
    await app.evaluate(
      ({ globalShortcut }, keys) => keys.every((k) => globalShortcut.isRegistered(k)),
      [state.quick, state.snip],
    ),
    true,
  )
  assert.equal((await boardData()).length, 5)
  assert.equal((await get('settings')).offline, true)
  console.log('✓ 静默进入托盘、单个 Nox、端口冲突回退、沙箱、实际快捷键', state.quick, state.snip)
  await shot(pet, 'pet')
  await pet.locator('[data-mood=peek]').waitFor()
  await delay(740)
  const cat = await pet.locator('.pet-figure').boundingBox()
  const drop = await pet
    .locator('.nox-crouch')
    .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).f)
  assert.ok(drop > 600 && drop < 720, 'Half of the cat is visible behind the ledge')
  assert.equal(await pet.locator('.pet-tools').count(), 0)
  await shot(pet, 'pet-peek')
  await checkTopmost(pet)
  await pet.mouse.move(cat.x + cat.width * 0.48, cat.y + cat.height * 0.82)
  await tools(pet, '框选截图').waitFor()
  await delay(410)
  assert.equal(
    await pet
      .locator('.nox-crouch')
      .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).f),
    0,
  )
  console.log('✓ Nox 闲置趴下、半颗头和小爪、靠近露出的眼睛起身')
  await shot(pet, 'pet-hover')
  await pet.mouse.click(94, 110)
  const quick = await role('quick')
  await until(() => visible(quick), 'clicked pet opens quick')
  await checkTopmost(quick)
  await delay(460)
  await shot(quick, 'quick')
  const input = quick.getByLabel('输入链接或帖子')
  await input.fill('https://example.org/armory-local')
  await input.press('Enter')
  await quick.getByText('已收下 1 条', { exact: true }).waitFor()
  await until(async () => !(await visible(quick)), 'auto-hide')
  assert.equal((await boardData()).length, 6)
  console.log('✓ 单击 Nox、快速投喂、回车提交与收起')
  const duplicate = 'https://example.org/armory-local?utm_source=fixture'
  await pet.locator('[data-mood=peek]').waitFor({ timeout: 12500 })
  await delay(660)
  await pet.evaluate(() => {
    window.opening = new Promise((resolve) => {
      const points = []
      const start = performance.now()
      function frame(now) {
        const jaw = document.querySelector('.nox-jaw')
        points.push([now, jaw.getBBox().height])
        if (now - start >= 850) resolve(points)
        else requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    })
  })
  await transfer(pet, 'dragenter', 'text/uri-list', duplicate)
  await pet.locator('[data-mood=hungry]').waitFor()
  await transfer(pet, 'dragover', 'text/uri-list', duplicate)
  await delay(415)
  await transfer(pet, 'dragover', 'text/uri-list', duplicate)
  const frames = await pet.evaluate(() => window.opening)
  const heights = new Set(frames.map(([, h]) => Math.round(h)))
  const fps = Math.round(((frames.length - 1) * 1000) / (frames.at(-1)[0] - frames[0][0]))
  console.log('✓ 实际桌宠窗口张嘴过程', fps, 'fps，', heights.size, '个不同的下巴高度')
  assert.ok(heights.size > 5, 'the jaw changed gradually')
  const mouth = await pet.locator('.nox-mouth use').first().boundingBox()
  assert.ok(mouth.width > cat.width * 0.4 && mouth.height > cat.height * 0.28)
  await transfer(pet, 'dragover', 'text/uri-list', duplicate)
  await shot(pet, 'pet-hungry')
  await transfer(pet, 'dragleave', 'text/uri-list', duplicate)
  await until(
    async () => (await pet.locator('.nox-mouth').getAttribute('opacity')) === '0',
    'cancel closes mouth',
  )
  await transfer(pet, 'dragenter', 'text/uri-list', duplicate)
  await pet.locator('[data-mood=hungry]').waitFor()
  await transfer(pet, 'drop', 'text/uri-list', duplicate)
  await pet.locator('[data-mood=eating]').waitFor()
  await delay(530)
  await shot(pet, 'pet-bite')
  await pet.getByText('已经收藏过啦').waitFor()
  assert.equal((await boardData()).length, 6)
  await transfer(pet, 'drop', 'text/plain', 'https://github.com/example/pet-fixture')
  await pet.getByText('收下啦，去验真！').waitFor()
  assert.equal((await boardData()).length, 7)
  console.log('✓ Nox 张嘴、吸入链接、去重、直接排队')
  await transfer(pet, 'drop', 'image', image)
  await pet.locator('.nox-food image').waitFor()
  await delay(500)
  await shot(pet, 'pet-screenshot')
  await until(() => visible(quick), 'drop opens review')
  const recognized = quick.getByLabel('识别结果')
  await until(
    async () => /github\.com\/microsoft\/markitdown/i.test(await recognized.inputValue()),
    'real local OCR reads URL',
  )
  assert.equal((await boardData()).length, 7)
  await delay(690)
  await shot(quick, 'desktop-ocr')
  await tools(quick, '视觉模型').click()
  assert.equal(await tools(quick, '确认发送').isEnabled(), false)
  await tools(quick, '本机文字识别').click()
  await recognized.fill('本地识别结果 https://github.com/example/ocr-fixture')
  await tools(quick, '投喂').click()
  await until(async () => !(await visible(quick)), 'OCR submit')
  assert.equal(
    (await boardData()).find((row) => row.url?.endsWith('example/ocr-fixture')).origin,
    'screenshot',
  )
  await cmd(pet, { action: 'quick' })
  await until(() => visible(quick), 'quick')
  const pretendCli = async (route) => {
    const settings = await get('settings')
    await route.fulfill({
      json: {
        ...settings,
        offline: false,
        vision: { ...settings.vision, cli: 'codex', enabled: true },
      },
    })
  }
  await quick.route('**/api/settings', pretendCli)
  await quick.evaluate(() => window.dispatchEvent(new Event('focus')))
  await transfer(quick, 'paste', 'image', image)
  await recognized.waitFor()
  await tools(quick, '视觉模型').click()
  await quick.getByText('Codex CLI · ChatGPT', { exact: true }).waitFor()
  assert.equal(await tools(quick, '确认发送').isEnabled(), true)
  await delay(430)
  await shot(quick, 'desktop-codex')
  await quick.unroute('**/api/settings', pretendCli)
  await quick.keyboard.press('Escape')
  await until(async () => !(await visible(quick)), 'cancel')
  assert.equal((await boardData()).length, 8)
  console.log('✓ 本机 OCR、仅确认后入库、截图来源、取消无写入')
  await cmd(pet, { action: 'board', target: 'board' })
  const board = await role('board')
  await checkTopmost(pet)
  console.log('✓ Windows 桌宠和快速投喂保持置顶，打开看板不遮挡桌宠')
  const { copyright, version } = JSON.parse(readFileSync(resolve('package.json'), 'utf8'))
  assert.equal(await board.locator('footer small').innerText(), copyright)
  await tools(board, '关于 Nox Vault').click()
  assert.equal(await board.locator('.vault-about .body-copy').innerText(), copyright)
  assert.equal(await board.locator('.vault-about .kai-hero span').innerText(), 'v' + version)
  await board.keyboard.press('Escape')
  await board.locator('dialog[open]').waitFor({ state: 'hidden' })
  console.log('✓ Windows 桌面版页脚、关于和版本信息')
  await tools(board, 'Switch to English').click()
  await until(
    async () => (await cmd(pet, { action: 'state' })).language === 'en',
    'English desktop state',
  )
  await board.getByLabel('Quick capture input', { exact: true }).waitFor()
  await cmd(pet, { action: 'quick' })
  await quick.getByLabel('Enter a link or post', { exact: true }).waitFor()
  await until(
    async () => await pet.evaluate(() => document.documentElement.lang === 'en'),
    'English pet',
  )
  await shot(quick, 'quick-en')
  await quick.keyboard.press('Escape')
  await until(async () => !(await visible(quick)), 'hide English quick')
  await tools(board, 'Desktop & shortcuts').click()
  await board.getByText('Hi, I’m Nox', { exact: true }).waitFor()
  await tools(board, 'Done').click()
  await tools(board, '切换至中文').click()
  await until(
    async () => (await cmd(pet, { action: 'state' })).language === 'zh',
    'Chinese desktop state',
  )
  console.log('✓ 中英文即时切换 · 主看板、桌宠设置、投喂窗口和 Nox')
  await tools(board, '桌面与快捷键').click()
  const panel = board.locator('.kai-settings')
  await panel.waitFor()
  await delay(410)
  await shot(board, 'desktop-settings', '.kai-settings')
  await tools(board, '试喂一下').click()
  await pet.locator('[data-mood=eating]').waitFor()
  await tools(board, '小').click()
  await until(async () => (await cmd(board, { action: 'state' })).size === 'small', 'resize')
  await board.getByRole('switch', { name: 'Nox 动画' }).click()
  await pet.locator('.nox-art.still').waitFor()
  assert.equal(
    await pet.evaluate(
      () => document.querySelector('.nox-art').getAnimations({ subtree: true }).length,
    ),
    0,
  )
  await board.getByRole('switch', { name: 'Nox 动画' }).click()
  await pet.locator('.nox-art.still').waitFor({ state: 'hidden' })
  await board.getByRole('switch', { name: '显示桌面猫咪' }).click()
  await until(async () => !(await visible(pet)), 'hide')
  await board.getByRole('switch', { name: '显示桌面猫咪' }).click()
  await until(() => visible(pet), 'show')
  await board.getByLabel('快速投喂快捷键').selectOption('')
  await until(
    async () =>
      !(await app.evaluate(
        ({ globalShortcut }, key) => globalShortcut.isRegistered(key),
        state.quick,
      )),
    'unregister',
  )
  await board.getByLabel('快速投喂快捷键').selectOption(state.quick)
  await until(
    async () =>
      await app.evaluate(
        ({ globalShortcut }, key) => globalShortcut.isRegistered(key),
        state.quick,
      ),
    'register',
  )
  await tools(board, '完成').click()
  await tools(board, '切换深色模式').click()
  await transfer(board, 'paste', 'image', image)
  await until(() => visible(quick), 'board paste shows quick')
  await recognized.waitFor()
  assert.equal(await quick.evaluate(() => document.documentElement.dataset.theme), 'dark')
  await quick.keyboard.press('Escape')
  await until(async () => !(await visible(quick)), 'escape')
  assert.equal((await boardData()).length, 8)
  await tools(board, 'Switch to English').click()
  await until(async () => (await cmd(pet, { action: 'state' })).language === 'en', 'language saved')
  const win = await app.browserWindow(board)
  await win.evaluate((w) => w.close())
  await win.dispose()
  await until(async () => !(await visible(board)), 'board hides to tray')
  assert.equal((await get('version')).queued, 0)
  assert.equal(await visible(pet), true)
  await closed()
  console.log('✓ 桌面设置、大小、显隐、快捷键切换、主题同步、关闭看板后服务可用')
  await launch(true)
  const pet2 = await role('pet')
  const state2 = await cmd(pet2, { action: 'state' })
  assert.equal(state2.language, 'en')
  assert.equal(state2.size, 'small')
  assert.equal(state2.quick, state.quick)
  assert.equal((await boardData()).length, 8)
  await closed()
  console.log('✓ 重启保留个人库与偏好、退出后端口释放')
  assert.deepEqual(errors, [])
  console.log('✓ 桌面交互自检通过，没有外部渲染请求和页面错误')
} finally {
  if (app) await app.close().catch(() => {})
  decoy.close()
  if (dirname(home) === resolve(tmpdir()) && basename(home).startsWith('armory-electron-'))
    rmSync(home, { recursive: true, force: true, maxRetries: 5 })
}
