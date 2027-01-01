import { once } from 'node:events'
import { mkdtempSync, mkdirSync, rmSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createLocalServer } from '../apps/server/dist/server.js'
import { root } from '@armory/core'
import { fixture, repo } from '../tests/helpers.mjs'

const output = process.argv.includes('--capture-docs')
const dir = join(root, output ? 'docs/screenshots' : '.qa/browser')
mkdirSync(dir, { recursive: true })
const home = mkdtempSync(join(tmpdir(), 'Nox Vault-ui-'))
const calls = []
let cliChecks = 0
const server = createLocalServer({
  codex: {
    status: async () => {
      cliChecks++
      return { state: 'ready', version: '0.179.0' }
    },
    complete: async () => {
      throw Error('unexpected Codex call')
    },
    close() {},
  },
  home,
  seed: true,
  skillsHome: join(home, 'profile'),
  transport: fixture({
    log: calls,
    image: {
      projects: [
        {
          name: 'Vision Project',
          url: repo + '/tree/main',
          purpose: '本机图片识别测试',
          highlights: ['批量提取'],
        },
      ],
    },
  }),
})
const browserPath = process.env.ARMORY_CHROMIUM || chromium.executablePath()
const browser = await chromium.launch({
  headless: true,
  ...(existsSync(browserPath) ? { executablePath: browserPath } : {}),
  args: ['--disable-background-networking'],
})
const errors = []
let page
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const screenshot = join(root, 'examples', 'example-post.png')
  if (output || !existsSync(screenshot)) {
    const example = await browser.newPage({ viewport: { width: 970, height: 560 } })
    await example.goto(pathToFileURL(join(root, 'examples/example-post.html')).href)
    await example.screenshot({ path: screenshot, fullPage: true })
    await example.close()
  }
  page = await browser.newPage({
    viewport: { width: 1440, height: 985 },
    reducedMotion: 'reduce',
    acceptDownloads: true,
  })
  page.setDefaultTimeout(6500)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const link = (name) => page.getByRole('link', { name, exact: true })
  const label = (name) => page.getByLabel(name, { exact: true })
  const closeDialog = async () => {
    await page.keyboard.press('Escape')
    await page.locator('dialog[open]').waitFor({ state: 'hidden' })
  }
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({
      path: join(dir, name + '.png'),
      animations: 'disabled',
      fullPage: ['board', 'board-en', 'dark'].includes(name),
    })
  }
  const count = async (n) =>
    page.waitForFunction((n) => document.querySelectorAll('.tool-card').length === n, n)
  const waitForStable = async () =>
    page.waitForFunction(
      () =>
        !document.querySelector('.connection .animate-spin') &&
        !document.querySelector('.card-bottom .animate-spin'),
    )
  const fit = async (width, height) => {
    await page.setViewportSize({ width, height })
    await page.waitForFunction((w) => innerWidth === w, width)
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    await page
      .waitForFunction(() => document.documentElement.scrollWidth <= innerWidth, null, {
        timeout: 1000,
      })
      .catch(() => {})
    const dims = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
    if (dims[0] > dims[1])
      console.error(
        await page.evaluate(() =>
          [...document.querySelectorAll('body *')]
            .filter(
              (node) => node.getBoundingClientRect().right > innerWidth && !node.closest('svg'),
            )
            .map((el) => [el.tagName, el.className, el.getBoundingClientRect().right])
            .slice(0, 25),
        ),
      )
    assert.ok(dims[0] <= dims[1], width + 'px layout overflow ' + dims.join('/'))
  }
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('request', (req) => {
    if (!req.url().startsWith(url + '/') && !req.url().startsWith('data:'))
      errors.push('Unexpected browser request: ' + req.url())
  })
  await page.goto(url)
  await count(5)
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())))
  await shot('board')
  const { copyright, version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.ok(readFileSync(join(root, 'README.md'), 'utf8').trimEnd().endsWith(copyright))
  const footer = page.getByRole('contentinfo')
  const notice = footer.locator('small')
  const about = page.locator('dialog .vault-about')
  async function checkNotice(english = false) {
    const text = await notice.innerText()
    if (english) assert.match(text, /^© 2026–2027 NOX\..*NOX name.*commercially.*permission\.$/)
    else assert.equal(text, copyright)
    await footer
      .getByRole('button', { name: english ? 'About Nox Vault' : '关于 Nox Vault' })
      .click()
    await about.waitFor()
    assert.equal(await about.locator('.body-copy').innerText(), text)
    assert.equal(await about.locator('.kai-hero span').innerText(), 'v' + version)
    await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())))
    const dialog = page.getByRole('dialog')
    await dialog.screenshot({
      path: join(dir, english ? 'about-en.png' : 'about.png'),
      animations: 'disabled',
    })
    for (const width of [320, 375, 390, 480, 555, 640]) {
      await fit(width, 690)
      const fits = await dialog
        .locator('.modal-body')
        .evaluate((el) => el.scrollWidth <= el.clientWidth)
      assert.ok(fits, 'Settings dialog overflows at ' + width)
    }
    await closeDialog()
    await fit(1440, 985)
    await page.evaluate(() => window.scrollTo(0, 0))
  }
  await checkNotice()
  const englishScreen = async (name) => {
    const left = await page.evaluate(() =>
      document.body.innerText
        .split('\n')
        .filter((s) => /[\u3400-\u9fff]/.test(s) && s.trim() !== '中文')
        .slice(0, 10),
    )
    assert.deepEqual(left, [], 'Untranslated UI on ' + name + ': ' + left.join(', '))
  }
  await button('Switch to English').click()
  await label('Quick capture input').waitFor()
  await page.reload()
  await count(5)
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())))
  await shot('board-en')
  await englishScreen('board')
  await checkNotice(true)
  for (const width of [320, 375, 390, 720, 765, 861, 1024, 1100, 1280, 1440]) await fit(width, 920)
  await fit(390, 844)
  await shot('mobile-en')
  await fit(1440, 985)
  await button('View Playwright details').click()
  await page.getByText('Evidence', { exact: true }).waitFor()
  await englishScreen('evidence')
  await button('Tool card & Skill').click()
  await page.getByText('Install and run', { exact: true }).waitFor()
  await englishScreen('card')
  await closeDialog()
  await button('Settings').click()
  await englishScreen('settings')
  await button('About').click()
  await about.waitFor()
  await englishScreen('about')
  await closeDialog()
  await link('Task Match').click()
  await button('Convert a batch of PDFs to Markdown').click()
  await page.locator('.match-result').first().waitFor()
  await englishScreen('match')
  await link('Connect').click()
  await page
    .getByText(/\[mcp_servers\.nox_vault\]/)
    .first()
    .waitFor()
  await link('Vault').click()
  await count(5)
  await button('切换至中文').click()
  await label('快速投喂内容').waitFor()
  console.log('✓ English UI, persisted language, 10 widths, settings, cards, recall and setup')
  assert.equal(calls.length, 0)
  await button('切换深色模式').click()
  await page.reload()
  await count(5)
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  await shot('dark')
  await button('设置').click()
  await button('关于').click()
  await about.waitFor()
  assert.equal(await about.locator('.body-copy').innerText(), copyright)
  await page
    .getByRole('dialog')
    .screenshot({ path: join(dir, 'about-dark.png'), animations: 'disabled' })
  await closeDialog()
  console.log('✓ README、页脚和设置中的 NOX 版权声明一致，双语和窄屏检查通过')
  await button('切换浅色模式').click()
  for (const width of [320, 375, 390, 720, 765, 1024, 1100, 1280, 1440]) await fit(width, 900)
  await fit(390, 844)
  await shot('mobile')
  await fit(1440, 945)
  await page.keyboard.press('Control+k')
  await label('搜索武器').fill('Playwright')
  await count(1)
  await page.keyboard.press('Escape')
  await count(5)
  await button('按场景筛选').click()
  await button('文档转换').last().waitFor()
  await page.locator('.dropdown-items').getByText('文档转换').click()
  await count(1)
  await button('清除筛选').click()
  await count(5)
  await button('列表视图').click()
  assert.equal(await page.locator('.list-line').count(), 5)
  await button('看板视图').click()
  await button('查看 Playwright 详情').click()
  await page.getByText('验真证据', { exact: true }).waitFor()
  await button('武器卡 & Skill').click()
  await page.getByText('安装与运行', { exact: true }).waitFor()
  await shot('runbook')
  const waiting = page.waitForEvent('download')
  await link('导出 SKILL.md').click()
  const downloaded = await waiting
  assert.equal(downloaded.suggestedFilename(), 'SKILL.md')
  assert.match(readFileSync(await downloaded.path(), 'utf8'), /armory-demo-playwright/)
  await label('同步客户端').selectOption('cursor')
  await button('同步 Skill').click()
  await page.getByText(/已写入/).waitFor()
  assert.ok(
    existsSync(join(home, 'profile', '.cursor', 'skills', 'armory-demo-playwright', 'SKILL.md')),
  )
  await button('编辑武器卡').click()
  await page.locator('[name="scenarios"]').fill('核查支付确认弹窗')
  await button('保存武器卡').click()
  await page.getByText('核查支付确认弹窗', { exact: true }).waitFor()
  await closeDialog()
  await link('任务召回').click()
  await label('任务描述').fill('核查支付确认弹窗')
  await button('匹配工具').click()
  await page.locator('.match-result h3').getByText('Playwright').waitFor()
  await label('任务描述').fill('把一批 PDF 转成 Markdown')
  await button('匹配工具').click()
  await page.locator('.match-result h3').getByText('MarkItDown').waitFor()
  await shot('recall')
  assert.equal(await notice.innerText(), copyright)
  await link('接入向导').click()
  assert.equal(await notice.innerText(), copyright)
  await page
    .getByText(/\[mcp_servers\.nox_vault\]/)
    .first()
    .waitFor()
  for (const [name, file] of [
    ['Claude Code', '.mcp.json'],
    ['Cursor', '~/.cursor/mcp.json'],
    ['Codex', '~/.codex/config.toml'],
  ]) {
    await button(name).click()
    await page.locator('.guide-steps').getByText(file, { exact: false }).first().waitFor()
  }
  await fit(375, 844)
  await fit(1440, 930)
  await link('武器库').click()
  await count(5)
  await button('设置').click()
  await button('截图识别').click()
  await button('本机 CLI').click()
  await page.getByText('已登录 ChatGPT', { exact: true }).waitFor()
  assert.equal(await label('API Key').count(), 0)
  const initialChecks = cliChecks
  await button('重新检测').click()
  await page.getByText('已登录 ChatGPT', { exact: true }).waitFor()
  assert.ok(cliChecks > initialChecks)
  await page.getByRole('switch', { name: '启用截图识别' }).click()
  await page
    .locator('dialog[open]')
    .screenshot({ path: join(dir, 'codex-cli.png'), animations: 'disabled' })
  await fit(375, 844)
  assert.ok(await page.locator('.cli-panel').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await fit(1440, 930)
  await button('文本验真').click()
  assert.equal(await button('兼容 API').getAttribute('aria-pressed'), 'true')
  await button('本机 CLI').click()
  await page.getByText('已登录 ChatGPT', { exact: true }).waitFor()
  await button('保存设置').click()
  await page.locator('dialog[open]').waitFor({ state: 'hidden' })
  await page
    .locator('input[type=file][accept*=image],input[type=file][accept*=png]')
    .first()
    .setInputFiles(screenshot)
  await button('确认发送给 Codex').waitFor()
  assert.ok((await page.locator('dialog[open]').innerText()).includes('ChatGPT'))
  await closeDialog()
  assert.equal(calls.length, 0)
  await button('设置').click()
  await button('截图识别').click()
  await page.getByText('已登录 ChatGPT', { exact: true }).waitFor()
  await button('兼容 API').click()
  await label('服务提供商').selectOption({ label: '本机模型' })
  console.log('✓ 两个 CLI 通道、登录检测、窄屏、截图确认和切回兼容 API')
  await button('保存设置').click()
  await page.locator('dialog[open]').waitFor({ state: 'hidden' })

  const transfer = async (event) => {
    const png = readFileSync(screenshot).toString('base64')
    await page.evaluate(
      ({ png, event }) => {
        const bytes = Uint8Array.from(atob(png), (ch) => ch.charCodeAt(0))
        const input = new DataTransfer()
        input.items.add(new File([bytes], 'example-post.png', { type: 'image/png' }))
        if (event === 'paste')
          window.dispatchEvent(
            new ClipboardEvent('paste', { clipboardData: input, bubbles: true, cancelable: true }),
          )
        else {
          window.dispatchEvent(
            new DragEvent('dragenter', { dataTransfer: input, cancelable: true }),
          )
          window.dispatchEvent(new DragEvent('drop', { dataTransfer: input, cancelable: true }))
        }
      },
      { png, event },
    )
    await button('识别并投喂').waitFor()
  }
  await transfer('drop')
  await closeDialog()
  await transfer('paste')
  await page.getByAltText('待识别截图').evaluate((el) => el.decode())
  await shot('vision')
  assert.equal(calls.length, 0, 'No images may leave before confirmation')
  await button('识别并投喂').click()
  await count(6)
  await page.getByRole('button', { name: '查看 DataQuill 详情' }).waitFor()
  await waitForStable()
  assert.equal(calls.filter(([, o]) => o.destination === 'model').length, 1)
  await button('查看 DataQuill 详情').click()
  await label('手动覆写状态').selectOption('reference')
  await page.getByText('手动指定', { exact: true }).waitFor()
  await button('重新验真').click()
  await page.getByText('手动指定', { exact: true }).waitFor({ state: 'hidden' })
  await page.locator('dialog .badge.ink-verified').waitFor()
  await closeDialog()
  await button('批量导入').click()
  await label('链接列表').fill(repo + '\n' + repo + '/tree/main\nhttps://demo.example.org/')
  await button('开始导入').click()
  await count(7)
  await button('批量导入').click()
  await button('X 书签 JSON').click()
  await label('选择书签文件').setInputFiles(join(root, 'examples', 'x-bookmarks.json'))
  await button('开始导入').click()
  await count(10)
  await waitForStable()
  await label('快速投喂内容').fill('待补充项目链接的本地文字收藏')
  await label('快速投喂内容').press('Enter')
  await count(11)
  await page.getByRole('button', { name: '查看 待补充项目链接的本地文字收藏 详情' }).click()
  await label('项目链接').fill('https://example.net/tool')
  await button('补充链接并验真').click()
  await page.locator('dialog .badge.ink-rejected').waitFor()
  await button('删除条目').click()
  await button('确认删除').click()
  await count(10)
  assert.deepEqual(errors, [])
  console.log('✓ Chromium 通过 · 9 种宽度 · 深浅色 · 搜索/筛选 · 列表 · 武器卡编辑/导出/同步')
  console.log('✓ 任务召回 · 三客户端配置 · 截图拖放与粘贴 · 批量导入 · 改状态/重验/补链接/删除')
  console.log('✓ 浏览器控制台零错误，页面未请求外部资源')
} catch (error) {
  if (page) await page.screenshot({ path: join(dir, 'failed.png') }).catch(() => {})
  throw error
} finally {
  await browser.close()
  await new Promise((resolve) => {
    server.close(resolve)
    server.closeAllConnections()
  })
  rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
}
