import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { mkdirSync } from 'node:fs'

if (process.platform !== 'win32' || process.arch !== 'x64')
  throw new Error('桌面构建需要 Windows x64')
const windows = process.env.SystemRoot || 'C:\\Windows'
const framework = join(windows, 'Microsoft.NET', 'Framework64', 'v4.0.30319')
const out = resolve('apps/desktop/dist')
mkdirSync(out, { recursive: true })
const references = [
  'System.Runtime',
  'System.Runtime.WindowsRuntime',
  'System.Runtime.InteropServices.WindowsRuntime',
  'System.Threading.Tasks',
  'System.Collections',
  'System.IO',
  'System.Drawing',
  'System.Windows.Forms',
].map((n) => join(framework, n + '.dll'))
const metadata = ['Foundation', 'Media', 'Globalization', 'Graphics', 'Storage'].map((n) =>
  join(windows, 'System32', 'WinMetadata', 'Windows.' + n + '.winmd'),
)
execFileSync(
  join(framework, 'csc.exe'),
  [
    '/nologo',
    '/utf8output',
    '/codepage:65001',
    '/optimize+',
    '/target:winexe',
    '/platform:x64',
    '/out:' + join(out, 'ArmoryCapture.exe'),
    ...[...references, ...metadata].map((path) => '/reference:' + path),
    resolve('apps/desktop/windows/Capture.cs'),
  ],
  { windowsHide: true, stdio: 'inherit' },
)
console.log('已编译 Windows 框选与本地 OCR 组件')
