import { chromium } from 'playwright'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const base = 'apps/desktop/windows'
const executablePath = process.env.ARMORY_CHROMIUM || chromium.executablePath()
const browser = await chromium.launch(existsSync(executablePath) ? { executablePath } : {})
try {
  const page = await browser.newPage({ viewport: { width: 280, height: 280 } })
  await page.setContent(
    '<style>body{margin:0}</style>' + readFileSync(join(base, 'icon.svg'), 'utf8'),
  )
  await page.evaluate(() => document.querySelector('svg').removeAttribute('height'))
  const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]
  const header = Buffer.alloc(6 + 16 * sizes.length)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(sizes.length, 4)
  const parts = [header]
  let pos = header.length
  for (const [idx, size] of sizes.entries()) {
    await page.evaluate(
      (size) => document.querySelector('svg').setAttribute('width', String(size)),
      size,
    )
    const data = await page.screenshot({
      type: 'png',
      omitBackground: true,
      clip: { x: 0, y: 0, width: size, height: size },
    })
    const off = 6 + idx * 16
    header[off] = header[off + 1] = size % 256
    header.writeUInt16LE(1, off + 4)
    header.writeUInt16LE(32, off + 6)
    header.writeUInt32LE(data.length, off + 8)
    header.writeUInt32LE(pos, off + 12)
    pos += data.length
    parts.push(data)
    if (size === 64) writeFileSync(join(base, 'tray.png'), data)
  }
  writeFileSync(join(base, 'armory.ico'), Buffer.concat(parts))
} finally {
  await browser.close()
}
