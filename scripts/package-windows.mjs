import { build } from 'esbuild'
import { createPackage, getRawHeader } from '@electron/asar'
import { flipFuses, FuseV1Options as F, FuseVersion } from '@electron/fuses'
import { NtExecutable, NtExecutableResource, Resource, Data } from 'resedit'
import {
  mkdirSync,
  existsSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  readdirSync,
  statSync,
  mkdtempSync,
  rmSync,
} from 'node:fs'
import { join, resolve, dirname, relative, basename } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'

if (process.platform !== 'win32' || process.arch !== 'x64')
  throw new Error('请使用 Windows x64 打包')
const root = resolve('.')
const assets = resolve('apps/desktop/windows')
const { version, copyright } = JSON.parse(readFileSync('package.json'))
const out = resolve('releases')
const work = resolve('.qa')
const hash = (value) => createHash('sha256').update(value).digest('hex')
const electron = resolve('node_modules/electron/dist')
const bin = resolve('node_modules/node-win-x64/bin/node.exe')
if (
  hash(readFileSync(bin)) !==
  '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcB38e'.toLowerCase()
)
  throw new Error('Node.js 文件校验未通过')
function compiler() {
  const search = [
    process.env.MAKENSIS,
    join(process.env.ProgramFiles || 'C:/Program Files', 'NSIS', 'makensis.exe'),
    join(process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)', 'NSIS', 'makensis.exe'),
  ]
  const cache = join(process.env.LOCALAPPDATA, 'electron-builder', 'Cache')
  if (existsSync(cache))
    for (const folder of readdirSync(cache)
      .filter((s) => /^nsis-\d/.test(s))
      .sort()
      .reverse()) {
      const base = join(cache, folder)
      search.push(join(base, 'makensis.exe'))
      for (const sub of readdirSync(base))
        if (/^nsis-\d/.test(sub)) search.push(join(base, sub, 'makensis.exe'))
    }
  const program = search.find((v) => v && existsSync(v))
  if (!program) throw new Error('需要 NSIS 3。请将 MAKENSIS 指向 makensis.exe。')
  return program
}
function copy(from, to) {
  mkdirSync(dirname(to), { recursive: true })
  if (statSync(from).isDirectory()) {
    for (const entry of readdirSync(from)) copy(join(from, entry), join(to, entry))
  } else copyFileSync(from, to)
}
function notices(dest) {
  const data = [
    'Nox Vault • Third-party notices',
    'Electron and Chromium notices are in the application directory. Node.js notices are in Node-LICENSE.txt.',
  ]
  const packages = JSON.parse(readFileSync('package-lock.json')).packages
  for (const [folder, pkg] of Object.entries(packages)) {
    if (
      !folder.startsWith('node_modules/') ||
      pkg.dev ||
      pkg.link ||
      !existsSync(folder) ||
      folder === 'node_modules/node-win-x64'
    )
      continue
    const licenses = readdirSync(folder).filter((f) => /^(licen[cs]e|copying)/i.test(f))
    for (const f of licenses)
      if (statSync(join(folder, f)).isFile())
        data.push(
          folder.slice(13) + ' @ ' + pkg.version + '\n' + readFileSync(join(folder, f), 'utf8'),
        )
  }
  writeFileSync(join(dest, 'NOTICES.txt'), data.join('\n\n=================================\n\n'))
}
async function identify(archive, exe) {
  const binary = NtExecutable.from(readFileSync(join(electron, 'electron.exe')), {
    ignoreCert: true,
  })
  const r = NtExecutableResource.from(binary)
  const ico = Data.IconFile.from(readFileSync(join(assets, 'armory.ico')))
  const groups = Resource.IconGroupEntry.fromEntries(r.entries)
  for (const group of groups)
    Resource.IconGroupEntry.replaceIconsForResource(
      r.entries,
      group.id,
      group.lang,
      ico.icons.map((item) => item.data),
    )
  for (const vi of Resource.VersionInfo.fromEntries(r.entries)) {
    const [major, minor, patch] = version.split('.').map(Number)
    vi.setFileVersion(major, minor, patch, 0, 1033)
    vi.setProductVersion(major, minor, patch, 0, 1033)
    vi.setStringValues(
      { lang: 1033, codepage: 1200 },
      {
        FileDescription: 'Nox Vault',
        ProductName: 'Nox Vault',
        CompanyName: 'Nox Vault',
        InternalName: 'Nox Vault',
        OriginalFilename: 'NoxVault.exe',
        LegalCopyright: copyright,
      },
    )
    vi.outputToResourceEntries(r.entries)
  }
  const data = Buffer.from(
    JSON.stringify([
      {
        file: 'resources\\app.asar',
        alg: 'sha256',
        value: hash(getRawHeader(archive).headerString),
      },
    ]),
  )
  r.entries.push({
    type: 'INTEGRITY',
    id: 'ELECTRONASAR',
    lang: 1033,
    codepage: 0,
    bin: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  })
  r.outputResource(binary)
  writeFileSync(exe, Buffer.from(binary.generate()))
  await flipFuses(exe, {
    version: FuseVersion.V1,
    [F.RunAsNode]: false,
    [F.EnableCookieEncryption]: true,
    [F.EnableNodeOptionsEnvironmentVariable]: false,
    [F.EnableNodeCliInspectArguments]: false,
    [F.OnlyLoadAppFromAsar]: true,
    [F.EnableEmbeddedAsarIntegrityValidation]: true,
    [F.GrantFileProtocolExtraPrivileges]: false,
  })
}
async function pack(stage) {
  const core = join(stage, 'app')
  const dist = join(stage, 'windows')
  const resources = join(dist, 'resources')
  const runtime = join(resources, 'runtime')
  const appArchive = join(resources, 'app.asar')
  const exe = join(dist, 'NoxVault.exe')
  const nsis = compiler()
  for (const dest of [core, dist, resources, runtime]) mkdirSync(dest, { recursive: true })
  console.log('打包桌面程序与本地服务')
  for (const entry of readdirSync(electron)) {
    if (['resources', 'version', 'electron.exe', 'locales'].includes(entry)) continue
    copy(join(electron, entry), join(dist, entry))
  }
  for (const lang of ['zh-CN', 'zh-TW', 'en-US'])
    copy(join(electron, 'locales', lang + '.pak'), join(dist, 'locales', lang + '.pak'))
  writeFileSync(
    join(core, 'package.json'),
    JSON.stringify({
      name: 'nox-vault',
      productName: 'Nox Vault',
      version,
      main: 'main.js',
      type: 'module',
    }),
  )
  await build({
    entryPoints: ['apps/desktop/dist/main.js'],
    outfile: join(core, 'main.js'),
    treeShaking: true,
    platform: 'node',
    format: 'esm',
    target: 'node24',
    bundle: true,
    external: ['electron'],
  })
  copy('apps/desktop/dist/preload.cjs', join(core, 'preload.cjs'))
  await createPackage(core, appArchive)
  await identify(appArchive, exe)
  copy('apps/desktop/dist/ArmoryCapture.exe', join(resources, 'ArmoryCapture.exe'))
  for (const file of ['armory.ico', 'tray.png', 'Node-LICENSE.txt'])
    copy(join(assets, file), join(resources, file))
  notices(resources)
  copy(bin, join(runtime, 'node.exe'))
  writeFileSync(
    join(runtime, 'package.json'),
    JSON.stringify({ name: 'nox-vault-runtime', version, type: 'module' }),
  )
  copy('apps/web/dist', join(runtime, 'apps/web/dist'))
  copy('skills/nox-vault/SKILL.md', join(runtime, 'skills/nox-vault/SKILL.md'))
  copy('AGENTS_SNIPPET.md', join(runtime, 'AGENTS_SNIPPET.md'))
  await build({
    entryPoints: [
      'apps/server/dist/resident.js',
      'apps/server/dist/install.js',
      'apps/mcp/dist/index.js',
    ],
    outbase: '.',
    outdir: runtime,
    treeShaking: true,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node24',
    banner: {
      js: "import { createRequire as __makeRequire } from 'node:module';const require = __makeRequire(import.meta.url);",
    },
    legalComments: 'inline',
    minifyWhitespace: true,
  })
  await build({
    entryPoints: ['scripts/connect-codex.mjs'],
    outfile: join(runtime, 'scripts', 'connect-codex.mjs'),
    platform: 'node',
    target: 'node24',
    format: 'esm',
    bundle: true,
    legalComments: 'inline',
    minifyWhitespace: true,
  })
  const list = readdirSync(dist, { recursive: true })
  if (
    list.some(
      (f) =>
        /(?:^|[\\/])(?:settings\.json|desktop\.json|\.env|data|compiled-skills|node_modules|\.qa|.*\.sqlite.*)(?:[\\/]|$)/i.test(
          f,
        ) || /["$\r\n]/.test(f),
    )
  )
    throw new Error('安装内容异常')
  const files = list.filter((f) => statSync(join(dist, f)).isFile())
  const dirs = list.filter((f) => !files.includes(f)).sort((a, b) => b.length - a.length)
  const size = files.reduce((s, f) => s + statSync(join(dist, f)).size, 0)
  const manifest = join(stage, 'uninstall.nsh')
  writeFileSync(
    manifest,
    [
      ...files.map((f) => 'Delete "$INSTDIR\\' + f + '"'),
      ...dirs.map((f) => 'RMDir "$INSTDIR\\' + f + '"'),
    ].join('\r\n') + '\r\n',
  )
  console.log('验证安装包内的 FTS5、MCP 和 HTTP 服务')
  execFileSync(
    process.execPath,
    ['--disable-warning=ExperimentalWarning', resolve('scripts/runtime-check.mjs'), runtime],
    { stdio: 'inherit', windowsHide: true },
  )
  if (process.argv.includes('--unpacked')) {
    writeFileSync(join(work, 'last-runtime.txt'), dist)
    console.log(dist)
    return
  }
  const name = 'NoxVault-' + version + '-Setup-x64.exe'
  const installer = join(out, name)
  console.log('生成中文 Windows 安装向导（' + files.length + ' 个文件）')
  execFileSync(
    nsis,
    [
      '/V2',
      '/INPUTCHARSET',
      'UTF8',
      '/DVERSION=' + version,
      '/DCOPYRIGHT=' + copyright,
      '/DOUTPUT=' + installer,
      '/DSOURCE=' + dist,
      '/DSIZE_KB=' + Math.ceil(size / 1024),
      '/DASSETS=' + assets,
      '/DMANIFEST=' + manifest,
      join(assets, 'installer.nsi'),
    ],
    { stdio: 'inherit', windowsHide: true, timeout: 600000 },
  )
  const digest = hash(readFileSync(installer))
  writeFileSync(installer + '.sha256', digest + '  ' + name + '\n')
  writeFileSync(
    join(work, 'package-files.json'),
    JSON.stringify(
      Object.fromEntries(files.map((f) => [f, hash(readFileSync(join(dist, f)))])),
      null,
      2,
    ),
  )
  console.log(relative(root, installer), statSync(installer).size, 'bytes\nSHA-256', digest)
}
mkdirSync(work, { recursive: true })
mkdirSync(out, { recursive: true })
const stage = mkdtempSync(join(work, 'win-build-'))
try {
  await pack(stage)
} finally {
  if (
    !process.argv.includes('--unpacked') &&
    dirname(stage) === work &&
    /^win-build-[a-zA-Z0-9]{6}$/.test(basename(stage))
  )
    rmSync(stage, { recursive: true, force: true, maxRetries: 4 })
}
