export const hotkeys = {
  quick: ['Alt+Space', 'Ctrl+Shift+Space', 'Ctrl+Alt+Space', 'Ctrl+Alt+Q', 'Alt+Shift+Q', ''],
  snip: ['Ctrl+Alt+S', 'Alt+Shift+S', 'Ctrl+Alt+X', 'Ctrl+Shift+F8', ''],
} as const
export const petSizes = { small: 96, medium: 132, large: 174 } as const
export type PetFrame = 'body' | 'lowering' | 'peek' | 'expanded'
export type PetSize = keyof typeof petSizes
export type WindowRole = 'board' | 'quick' | 'pet'
export interface DesktopState {
  language: 'zh' | 'en'
  login: boolean
  installed: boolean
  visible: boolean
  size: PetSize
  motion: boolean
  quick: string
  snip: string
  version: string
  port: number
}
export type DesktopPatch = Partial<Omit<DesktopState, 'installed' | 'port' | 'version'>>
export type SourceType = 'image' | 'link' | 'note'
export type FeedSignal =
  | { phase: 'bite'; kind: SourceType }
  | { phase: 'done'; kind: SourceType; added: number; duplicates: number; skipped: number }
  | { phase: 'error'; message: string }
export type Delivery = { image: string } | { text: string } | { error: string }
export type DesktopEvent =
  | { type: 'state'; state: DesktopState }
  | { type: 'feed'; signal: FeedSignal }
  | { type: 'capture'; data?: Delivery }
  | { type: 'open'; target: 'board' | 'vision' | 'desktop' | 'setup' }
  | { type: 'forget' }
export type DesktopCommand =
  | {
      action:
        'state' | 'close' | 'menu' | 'snip' | 'reset' | 'demo' | 'move-start' | 'move' | 'move-end'
    }
  | { action: 'board'; target: 'board' | 'vision' | 'desktop' | 'setup' }
  | { action: 'quick'; data?: Delivery }
  | { action: 'resize'; height: number }
  | { action: 'pet-frame'; frame: PetFrame }
  | { action: 'configure'; patch: DesktopPatch }
  | { action: 'ocr'; image: string }
  | { action: 'feed'; signal: FeedSignal }
export interface DesktopBridge {
  role: WindowRole
  send(command: DesktopCommand): Promise<DesktopState>
  ocr(image: string): Promise<string>
  subscribe(listener: (event: DesktopEvent) => void): () => void
}
export function receiptMessage(counts: { added: number; duplicates: number; skipped: number }) {
  const { added, duplicates, skipped } = counts
  return (
    [
      added ? '已收下 ' + added + ' 条' : '',
      duplicates ? '已去重 ' + duplicates + ' 条' : '',
      skipped ? '跳过 ' + skipped + ' 条' : '',
    ]
      .filter(Boolean)
      .join(' · ') || '没有新条目'
  )
}
