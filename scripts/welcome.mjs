// Local brand artwork, rendered into the 24-bit NSIS welcome panel.
import { chromium } from 'playwright'
import { existsSync, writeFileSync, readFileSync } from 'node:fs'
const pic =
  'data:image/png;base64,' + readFileSync('apps/web/public/brand/mascot.png').toString('base64')
const exe = process.env.ARMORY_CHROMIUM || chromium.executablePath()
const browser = await chromium.launch(existsSync(exe) ? { executablePath: exe } : {})
try {
  const page = await browser.newPage()
  const w = 328,
    h = 628
  const data = await page.evaluate(
    async ({ w, h, svg }) => {
      const bot = new Image()
      bot.src = svg
      await bot.decode()
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const g = canvas.getContext('2d')
      const grad = g.createLinearGradient(30, 0, 190, h)
      grad.addColorStop(0, '#1e1037')
      grad.addColorStop(0.46, '#7140b7')
      grad.addColorStop(1, '#d5adff')
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#ffffff33'
      for (let a = 10; a < w; a += 23)
        for (let b = 12; b < h; b += 23) {
          g.beginPath()
          g.arc(a, b, 1.3, 0, 7)
          g.fill()
        }
      for (let i = 0; i < 3; i++) {
        g.strokeStyle = '#ffffff33'
        g.lineWidth = 1.6
        g.beginPath()
        g.ellipse(w / 2, h * 0.62, 218 + i * 53, 88 + i * 21, -0.43, 0, 7)
        g.stroke()
      }
      g.textAlign = 'center'
      g.fillStyle = 'white'
      g.font = '700 40px Segoe UI'
      g.fillText('Nox Vault', w / 2, 103)
      g.fillStyle = '#88efde'
      g.font = '600 16px Segoe UI'
      g.fillText('P E R S O N A L    T O O L S', w / 2, 141)
      g.drawImage(bot, 8, 180, w - 16, w - 16)
      const input = g.getImageData(0, 0, w, h).data
      const bytes = new Uint8Array(w * h * 3)
      for (let y = 0; y < h; ++y)
        for (let x = 0; x < w; ++x) {
          const src = (y * w + x) * 4,
            dst = ((h - y - 1) * w + x) * 3
          bytes[dst] = input[src + 2]
          bytes[dst + 1] = input[src + 1]
          bytes[dst + 2] = input[src]
        }
      return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))
    },
    { w, h, svg: pic },
  )
  const pixels = Buffer.from(data, 'base64')
  const head = Buffer.alloc(54)
  head.write('BM')
  for (const [offset, value] of [
    [2, 54 + pixels.length],
    [10, 54],
    [14, 40],
    [18, w],
    [22, h],
    [34, pixels.length],
  ])
    head.writeUInt32LE(value, offset)
  head.writeUInt16LE(1, 26)
  head.writeUInt16LE(24, 28)
  writeFileSync('apps/desktop/windows/welcome.bmp', Buffer.concat([head, pixels]))
} finally {
  await browser.close()
}
