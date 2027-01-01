import { t, applyLanguage } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import {
  imageLimit,
  type Delivery,
  type DesktopCommand,
  type DesktopEvent,
  type DesktopState,
  type SourceType,
} from '@armory/shared'
import { fileText } from '../api'
export function command(cmd: DesktopCommand) {
  void window.armoryDesk?.send(cmd).catch(() => {})
}
export function deskError(e: unknown) {
  return e instanceof Error ? t(e.message.replace(/^.*Error: /, '')) : t('操作未完成，请重试')
}
export function useDesktop(receive?: (event: DesktopEvent) => void) {
  const [state, set] = useState<DesktopState>()
  const fn = useRef(receive)
  fn.current = receive
  useEffect(() => {
    const bridge = window.armoryDesk
    if (!bridge) return
    return bridge.subscribe((event) => {
      if (event.type === 'state') {
        applyLanguage(event.state.language)
        set(event.state)
      }
      fn.current?.(event)
    })
  }, [])
  return state
}
export async function readPicture(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw new Error(t('请选择 PNG、JPEG 或 WebP 图片'))
  if (file.size > imageLimit) throw new Error(t('图片请控制在 8 MB 以内'))
  return fileText(file)
}
export async function fromTransfer(dt: DataTransfer): Promise<Delivery> {
  const file = dt.files[0]
  if (file && file.type.startsWith('image/')) return { image: await readPicture(file) }
  if (file && /\.url$/i.test(file.name) && file.size < 32768) {
    const link = (await file.text()).match(/^URL=(https?:\/\/[^\s]+)\s*$/im)?.[1]
    if (link) return { text: link }
  }
  const uri = dt
    .getData('text/uri-list')
    .split(/[\r\n]/)
    .filter((s) => /^https?:\/\//i.test(s))
    .join('\n')
  const text = (uri || dt.getData('text/plain')).trim()
  if (!text || /^(?:file:|data:|javascript:|blob:|[a-z]:\\|\\\\)/i.test(text))
    throw new Error(t('请拖入公开链接、文字或图片'))
  if (text.length > 160000) throw new Error(t('内容较长，请在看板批量导入'))
  return { text }
}
export function sourceKind(text: string): SourceType {
  return /(?:https?:\/\/|[\w-]+\.[a-z]{2,}\/|www\.)/i.test(text) ? 'link' : 'note'
}
