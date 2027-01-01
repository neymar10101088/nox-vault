// Seek the production jaw, face, food and CSS animations at a fixed frame rate. No screen or microphone recording.
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { chromium } from 'playwright'
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
const { outputFiles } = await build({
  stdin: {
    contents:
      "import React from 'react';import{renderToStaticMarkup}from'react-dom/server';import{Nox}from'./apps/web/src/desktop/Nox';module.exports=(props)=>renderToStaticMarkup(React.createElement(Nox,props))",
    resolveDir: process.cwd(),
  },
  platform: 'node',
  format: 'cjs',
  external: ['react', 'react-dom/server'],
  jsx: 'automatic',
  bundle: true,
  write: false,
  loader: { '.css': 'empty' },
})
const result = {}
new Function('module', 'require', outputFiles[0].text)(result, createRequire(import.meta.url))
const art = result.exports
const preview =
  'data:image/png;base64,' + readFileSync('examples/example-post.png').toString('base64')
const exe = process.env.ARMORY_CHROMIUM || chromium.executablePath()
const browser = await chromium.launch({
  headless: true,
  ...(existsSync(exe) ? { executablePath: exe } : {}),
})
const { outputFiles: motion } = await build({
  stdin: {
    contents: "export {bitePainter,biteClock} from './apps/web/src/desktop/bite'",
    resolveDir: process.cwd(),
  },
  platform: 'browser',
  format: 'iife',
  globalName: 'NoxMotion',
  bundle: true,
  write: false,
})
const only = process.env.NOX_STILLS === 'only'
const fps = 60
const dir = 'docs/screenshots'
mkdirSync(dir, { recursive: true })
const ff =
  !only &&
  spawn(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      String(fps),
      '-i',
      'pipe:0',
      '-filter_complex',
      '[0:v]split[high][gif];[gif]fps=50,scale=368:336:flags=lanczos,split[a][b];[a]palettegen=max_colors=224:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle[loop]',
      '-map',
      '[high]',
      '-an',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '16',
      '-movflags',
      '+faststart',
      join(dir, 'nox.mp4'),
      '-map',
      '[loop]',
      '-loop',
      '0',
      join(dir, 'nox.gif'),
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
  )
const finish = ff && once(ff, 'exit')
try {
  const page = await browser.newPage({
    viewport: { width: 368, height: 336 },
    deviceScaleFactor: 2,
  })
  const style = readFileSync('apps/web/src/desktop/nox.css', 'utf8')
  await page.route('https://local.invalid/brand/mascot.png', async (route) =>
    route.fulfill({ path: 'apps/web/public/brand/mascot.png', contentType: 'image/png' }),
  )
  await page.setContent(
    '<meta charset="utf-8"><base href="https://local.invalid/"><style>' +
      style +
      'body{margin:0;background:radial-gradient(ellipse at 50% 71%,#fff 4%,#f1eafe 68%,#e0d1ff);height:336px}main{width:246px;height:246px;position:absolute;top:75px;left:61px}aside{position:absolute;top:25px;left:50%;transform:translateX(-50%);text-align:center;white-space:nowrap;font:600 15px/38px "Microsoft YaHei UI",sans-serif;color:#402665;border:1px solid #e2d5fb;letter-spacing:.2px;padding:0 19px;border-radius:22px;box-shadow:0 4px 14px #1c397716;background:white}aside:after{content:"";width:10px;height:10px;position:absolute;bottom:-5px;left:calc(50% - 5px);background:white;transform:rotate(45deg)}</style><aside></aside><main></main>',
  )
  await page.addScriptTag({ content: motion[0].text })
  await page.evaluate(() => {
    window.bite = window.NoxMotion.biteClock()
  })
  const beats = [
    [0, 'idle', '嗨，我是 Nox', 'link'],
    [900, 'peek', '偷偷看一眼…', 'link'],
    [4000, 'hungry', '松开，喂给我！', 'link'],
    [5100, 'eating', '啊呜！', 'link'],
    [6667, 'happy', '收下啦，去验真！', 'link'],
    [8000, 'hover', '截图也可以哦', 'image'],
    [8850, 'eating', '啊呜！', 'image'],
    [10417, 'happy', '先核对，再入库', 'image'],
    [11700, 'idle', '嗨，我是 Nox', 'link'],
  ]
  let active
  for (let i = 0; i < 742; i++) {
    const t = (i * 1000) / fps
    const beat = beats.findLast((b) => b[0] <= t)
    if (active !== beat) {
      const before = active?.[1]
      active = beat
      const [_, mood, label, kind] = beat
      await page.evaluate(
        async ({ html, label, before, mood, t }) => {
          document.querySelector('main').innerHTML = html
          document.querySelector('aside').textContent = label
          const svg = document.querySelector('.nox-art')
          if ((mood === 'peek' || before === 'peek') && before) {
            svg.dataset.mood = before
            void getComputedStyle(svg.querySelector('.nox-crouch')).transform
            svg.dataset.mood = mood
          }
          const phase = ['eating', 'hungry'].includes(mood) ? mood : 'rest'
          if (phase === 'hungry' || (phase === 'eating' && before !== 'hungry'))
            window.windSince = t
          window.paint = window.NoxMotion.bitePainter(svg)
          window.bite.set(phase, t)
          for (const a of document.getAnimations()) a.pause()
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          )
        },
        {
          html: art({ mood, kind, preview: kind === 'image' ? preview : undefined }),
          label,
          before,
          mood,
          t,
        },
      )
    }
    const still = [
      12, 74, 98, 214, 244, 250, 256, 262, 268, 274, 282, 294, 305, 306, 307, 325, 337, 357, 367,
      377, 383, 390, 400, 535, 546, 554, 561, 567, 573, 589, 609, 632,
    ].includes(i)
    if (only && !still) continue
    await page.evaluate(
      ({ t, offset }) => {
        window.paint(window.bite.sample(t))
        for (const a of document.getAnimations()) {
          a.pause()
          a.currentTime = ['noxGust', 'noxWind'].includes(a.animationName)
            ? t - window.windSince
            : ['noxSway', 'noxBreath', 'noxTwinkle'].includes(a.animationName)
              ? t
              : t - offset
        }
      },
      { t, offset: (Math.ceil((beat[0] * fps) / 1000) * 1000) / fps },
    )
    if (still && process.env.NOX_STILLS)
      await page.screenshot({ path: '.qa/nox-pet-' + i + '.png' })
    if (ff && !ff.stdin.write(await page.screenshot())) await once(ff.stdin, 'drain')
  }
} finally {
  if (ff) ff.stdin.end()
  await browser.close()
}
if (finish && (await finish)[0] !== 0) throw Error('GIF 编码失败')
console.log(only ? '已导出关键帧' : '已导出 Nox 60fps MP4 和 50fps GIF')
