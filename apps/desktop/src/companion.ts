import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { app } from 'electron'
import { join, resolve } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { imageLimit } from '@armory/shared'

export const runtime = app.isPackaged
  ? join(process.resourcesPath, 'runtime')
  : resolve(import.meta.dirname, '../../..')
const nativePath = app.isPackaged
  ? join(process.resourcesPath, 'ArmoryCapture.exe')
  : join(import.meta.dirname, 'ArmoryCapture.exe')
export const iconPath = app.isPackaged
  ? join(process.resourcesPath, 'armory.ico')
  : join(import.meta.dirname, '../windows/armory.ico')
export const nodePath = app.isPackaged
  ? join(runtime, 'node.exe')
  : join(runtime, 'node_modules/node-win-x64/bin/node.exe')

export class Companion {
  private server?: ChildProcess
  private operations = new Map<string, ChildProcess>()
  constructor(
    private home: string,
    private died: () => void,
  ) {}
  async start(requested?: number) {
    return new Promise<number>((yes, no) => {
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        ARMORY_HOME: this.home,
        ARMORY_PORT: String(requested ?? (app.isPackaged ? 4317 : process.env.ARMORY_PORT || 0)),
      }
      delete env.NODE_OPTIONS
      delete env.NODE_PATH
      delete env.ELECTRON_RUN_AS_NODE
      const child = (this.server = spawn(
        nodePath,
        ['--disable-warning=ExperimentalWarning', join(runtime, 'apps/server/dist/resident.js')],
        {
          cwd: runtime,
          env,
          windowsHide: true,
          stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
        },
      ))
      child.stderr?.on('data', (data) => {
        if (!ready) console.error(String(data).slice(-700))
      })
      let ready = false
      const timer = setTimeout(() => {
        if (!ready) child.kill()
      }, 20000)
      child.once('message', (msg) => {
        const data = msg as { port: number; ready: boolean }
        if (data.ready && Number.isInteger(data.port) && data.port > 0) {
          clearTimeout(timer)
          ready = true
          yes(data.port)
        }
      })
      child.once('error', (error) => {
        clearTimeout(timer)
        no(error)
      })
      child.once('exit', () => {
        clearTimeout(timer)
        if (this.server !== child) return
        this.server = undefined
        if (ready) this.died()
        else no(new Error('无法启动本地数据服务'))
      })
    })
  }
  stop() {
    const child = this.server
    this.server = undefined
    if (child?.connected) child.send('quit', () => {})
    for (const op of this.operations.values()) op.kill()
  }
  private capture(action: 'ocr' | 'snip' | 'snip-en', input?: Buffer) {
    const previous = this.operations.get(action)
    if (previous && action !== 'ocr') throw new Error('上一次操作尚未完成')
    if (previous) previous.kill()
    return new Promise<Buffer>((yes, no) => {
      const child = execFile(
        nativePath,
        [action],
        {
          windowsHide: true,
          encoding: 'buffer',
          timeout: action === 'ocr' ? 18000 : 126000,
          maxBuffer: 9 * 1024 * 1024,
        },
        (error, out) => {
          if (this.operations.get(action) === child) this.operations.delete(action)
          if (!error) yes(out)
          else if (error.code === 2 && action !== 'ocr') yes(Buffer.alloc(0))
          else
            no(
              new Error(
                action === 'ocr'
                  ? error.code === 3
                    ? '没有识别到文字，请手动填写'
                    : '本机 OCR 暂不可用，请检查 Windows 语言包或手动填写'
                  : error.code === 4
                    ? '截图太大，请缩小框选范围'
                    : '截图失败，请重试或使用 Ctrl+V 粘贴截图',
              ),
            )
        },
      )
      this.operations.set(action, child)
      child.stdin?.on('error', () => {})
      child.stdin?.end(input)
    })
  }
  async snip(english = false) {
    await pause(150)
    const result = await this.capture(english ? 'snip-en' : 'snip')
    if (!result.length) return ''
    return (
      'data:image/' + (result[0] === 137 ? 'png' : 'jpeg') + ';base64,' + result.toString('base64')
    )
  }
  async ocr(image: string) {
    if (
      typeof image !== 'string' ||
      image.length > 11200000 ||
      !/^data:image\/(png|jpeg|webp);base64,/.test(image)
    )
      throw new Error('不支持的图片')
    const bytes = Buffer.from(image.slice(image.indexOf(',') + 1), 'base64')
    if (bytes.length > imageLimit) throw new Error('图片请控制在 8 MB 以内')
    const out = await this.capture('ocr', bytes)
    return normalizeOcr(out.toString('utf8')).slice(0, 12000)
  }
}
function normalizeOcr(text: string) {
  return text
    .split('\n')
    .map((line) => {
      const s = line.trim().replace(/(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff，。！？、])/g, '')
      return s.replace(
        /(?:https?\s*[:：]\s*\/\s*\/|(?:www|github|twitter|x)\s*[.·。．])[\w.\s:：·。．/?=&#%-]+/gi,
        (part) =>
          part
            .replace(/[·。．]/g, '.')
            .replace(/：/g, ':')
            .replace(/\s*([:.\/?&=#])\s*/g, '$1'),
      )
    })
    .filter(Boolean)
    .join('\n')
}
