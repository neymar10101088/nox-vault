import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
if (process.platform !== 'win32') throw Error('Windows x64 only')
const dir = resolve('.qa')
mkdirSync(dir, { recursive: true })
const check = join(dir, 'capture-check.exe')
execFileSync(
  join(process.env.SystemRoot, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
  [
    '/nologo',
    '/utf8output',
    '/codepage:65001',
    '/platform:x64',
    '/out:' + check,
    '/reference:System.Drawing.dll',
    '/reference:System.Windows.Forms.dll',
    resolve('tests/windows-capture.cs'),
  ],
  { stdio: 'inherit', windowsHide: true },
)
execFileSync(check, [resolve('apps/desktop/dist/ArmoryCapture.exe')], {
  windowsHide: true,
  timeout: 30000,
  stdio: 'inherit',
})
