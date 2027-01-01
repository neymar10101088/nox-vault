import { t } from './i18n'
import { useEffect, useRef, useState, type RefObject } from 'react'
import {
  ArrowUp,
  CloudOff,
  CornerDownLeft,
  FileJson,
  FileUp,
  ImagePlus,
  Link2,
  LoaderCircle,
  Settings2,
  Scan,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react'
import { imageLimit, localVision, visionTarget, type PublicSettings } from '@armory/shared'
import { api, explain, fileText, type IngestKind, type Notify } from './api'
import { Message, Modal } from './ui'
import { NoxScene } from './art'

type Mode = 'batch' | 'image' | 'json' | null
interface Props {
  input: RefObject<HTMLTextAreaElement | null>
  done: (id?: string) => void
  settings: PublicSettings | null
  openSettings: () => void
  notify: Notify
  blocked: boolean
}
export function Capture({ input, done, settings, openSettings, notify, blocked }: Props) {
  const [text, setText] = useState('')
  const [batch, setBatch] = useState('')
  const [mode, setMode] = useState<Mode>(null)
  const [tab, setTab] = useState<'links' | 'file'>('links')
  const [image, setImage] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [drag, setDrag] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const imageInput = useRef<HTMLInputElement>(null)
  const jsonInput = useRef<HTMLInputElement>(null)
  const model = settings?.vision
  const offline = settings?.offline && !localVision(model)
  const enabled = model?.enabled && !offline
  function close() {
    if (pending) return
    setMode(null)
    setError('')
    setImage('')
    setFile(null)
    setBatch('')
    setTab('links')
  }
  async function handleFile(chosen: File) {
    setDrag(false)
    if (pending) return
    setError('')
    if (/\.(json|js)$/i.test(chosen.name) || chosen.type === 'application/json') {
      if (chosen.size > 5 * 1024 * 1024) {
        notify(t('书签文件请控制在 5 MB 以内'), true)
        return
      }
      setTab('file')
      setFile(chosen)
      setMode('batch')
      return
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(chosen.type)) {
      notify(t('请选择 PNG、JPEG、WebP 截图或书签 JSON'), true)
      return
    }
    if (chosen.size > imageLimit) {
      notify(t('图片不能超过 8 MB'), true)
      return
    }
    try {
      const picture = await fileText(chosen)
      if (window.armoryDesk) {
        await window.armoryDesk.send({ action: 'feed', signal: { phase: 'bite', kind: 'image' } })
        await window.armoryDesk.send({ action: 'quick', data: { image: picture } })
        return
      }
      setImage(picture)
      setFile(chosen)
      setMode('image')
    } catch (e) {
      notify(explain(e), true)
    }
  }
  useEffect(() => {
    if (blocked || mode || pending) return
    let depth = 0
    const paste = (event: ClipboardEvent) => {
      const data = event.clipboardData
      if (!data) return
      const pic = Array.from(data.files).find((f) => f.type.startsWith('image/'))
      if (pic) {
        event.preventDefault()
        void handleFile(pic)
        return
      }
      if ((event.target as HTMLElement).closest?.('input,textarea,[contenteditable]')) return
      const body = data.getData('text/plain')
      if (body) {
        event.preventDefault()
        setText(body)
        input.current?.focus()
      }
    }
    const enter = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault()
        depth++
        setDrag(true)
      }
    }
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    const leave = () => {
      depth = Math.max(0, depth - 1)
      if (!depth) setDrag(false)
    }
    const drop = (e: DragEvent) => {
      const f = e.dataTransfer?.files[0]
      if (!f) return
      e.preventDefault()
      depth = 0
      setDrag(false)
      void handleFile(f)
    }
    window.addEventListener('paste', paste)
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('paste', paste)
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [blocked, mode, pending])
  async function submit(kind: IngestKind, content: string) {
    if (pending) return
    if (!content.trim()) {
      input.current?.focus()
      notify(t('先粘贴一个链接或一段帖子文字'), true)
      return
    }
    setPending(true)
    setError('')
    try {
      const receipt = await api.ingest(
        kind,
        content,
        kind === 'image' && model ? visionTarget(model) : undefined,
      )
      if (window.armoryDesk)
        void window.armoryDesk.send({
          action: 'feed',
          signal: {
            phase: 'done',
            kind:
              kind === 'image'
                ? 'image'
                : kind === 'text' && !/https?:/i.test(content)
                  ? 'note'
                  : 'link',
            added: receipt.added,
            skipped: receipt.skipped,
            duplicates: receipt.duplicates,
          },
        })
      const bits = [
        receipt.added ? t('已加入 ') + receipt.added + t(' 条，正在验真') : t('没有新增条目'),
        receipt.duplicates ? t('已去重 ') + receipt.duplicates + t(' 条') : '',
        receipt.skipped ? t('已跳过 ') + receipt.skipped + t(' 条') : '',
      ]
      notify(bits.filter(Boolean).join(' · '))
      setText('')
      close()
      done(receipt.added === 0 && receipt.ids.length === 1 ? receipt.ids[0] : undefined)
    } catch (e) {
      if (mode) setError(explain(e))
      else notify(explain(e), true)
    } finally {
      setPending(false)
    }
  }
  const expanded = text.includes('\n') || text.length > 82
  return (
    <>
      <section className="capture" aria-label={t('快速投喂')}>
        <NoxScene />
        <div className="capture-content">
          <h1>
            {t('投喂 Nox')}
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M10 3.5C11.6 10.2 12.2 10.7 18.5 12.4 12 14.1 11.5 14.7 10 21.3 8.4 14.8 7.9 14 1.5 12.4 8 10.6 8.4 10.1 10 3.5Z" />
              <path d="M18 0C18.9 3.7 19.5 4.1 23 5 19.5 5.9 19 6.4 18 10 17.1 6.5 16.6 5.9 13 5 16.6 4.1 17.1 3.5 18 0Z" />
            </svg>
          </h1>
          <form
            className={'quick-form' + (expanded ? ' expanded' : '')}
            onSubmit={(e) => {
              e.preventDefault()
              void submit('text', text)
            }}
          >
            <Link2 className="link-icon" size={21} strokeWidth={1.9} />
            <textarea
              aria-label={t('快速投喂内容')}
              rows={expanded ? 3 : 1}
              value={text}
              ref={input}
              disabled={pending}
              onChange={(e) => setText(e.target.value)}
              placeholder={t('粘贴 GitHub 链接、工具网址、X 帖子或截图…')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing && !e.shiftKey) {
                  e.preventDefault()
                  void submit('text', text)
                }
              }}
            />
            {text && (
              <button
                type="button"
                className="icon-btn reset"
                aria-label={t('清空投喂内容')}
                onClick={() => setText('')}
              >
                <X size={15} />
              </button>
            )}
            <button type="submit" className="primary feed" disabled={pending}>
              {pending ? (
                <LoaderCircle className="animate-spin" size={16} />
              ) : (
                <>
                  <span>{t('投喂')}</span>
                  <CornerDownLeft size={15} strokeWidth={2.3} />
                </>
              )}
            </button>
          </form>
          <div className="quick-actions">
            {window.armoryDesk && (
              <button onClick={() => void window.armoryDesk!.send({ action: 'snip' })}>
                <Scan size={16} />
                {t('框选截图')}
              </button>
            )}
            <button onClick={() => imageInput.current?.click()}>
              <ImagePlus size={16} />
              {t('上传截图')}
            </button>
            <span className="v-line" />
            <button onClick={() => setMode('batch')}>
              <FileUp size={16} />
              {t('批量导入')}
            </button>
            <span className="paste-hint">
              {t('支持拖入图片或')} <kbd>Ctrl</kbd>
              <span>+</span>
              <kbd>V</kbd> {t('粘贴')}
            </span>
          </div>
        </div>
        <input
          type="file"
          className="hidden"
          aria-label={t('选择截图')}
          ref={imageInput}
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void handleFile(f)
          }}
        />
        <input
          type="file"
          className="hidden"
          aria-label={t('选择书签文件')}
          ref={jsonInput}
          accept=".json,.js,application/json"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void handleFile(f)
          }}
        />
      </section>
      {drag && (
        <div className="drag-shade">
          <div>
            <UploadCloud size={40} />
            <strong>{t('松开以导入截图或书签')}</strong>
            <span>{t('PNG、JPEG、WebP 或 X 书签 JSON')}</span>
          </div>
        </div>
      )}
      {mode === 'batch' && (
        <Modal title={t('批量导入')} close={close}>
          <div className="modal-body form-stack">
            <div className="tabs">
              <button
                className={tab === 'links' ? 'selected' : ''}
                onClick={() => {
                  setTab('links')
                  setError('')
                }}
              >
                {t('链接列表')}
              </button>
              <button
                className={tab === 'file' ? 'selected' : ''}
                onClick={() => {
                  setTab('file')
                  setError('')
                }}
              >
                {t('X 书签 JSON')}
              </button>
            </div>
            {tab === 'links' ? (
              <textarea
                autoFocus
                className="field area"
                aria-label={t('链接列表')}
                placeholder={t(
                  '每行一个链接，例如\nhttps://github.com/microsoft/playwright\nhttps://example.com',
                )}
                rows={6}
                value={batch}
                onChange={(e) => setBatch(e.target.value)}
              />
            ) : (
              <button
                className="drop-field"
                onClick={() => jsonInput.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  const f = e.dataTransfer.files[0]
                  if (f) void handleFile(f)
                }}
              >
                <FileJson size={30} />
                <b>{file?.name || t('点击选择或拖入书签文件')}</b>
                <span>{file ? t('点击更换文件') : t('支持 .json、X 存档 .js，不超过 5 MB')}</span>
              </button>
            )}
            <p className="hint">
              {t('一次最多导入 500 条。仓库子路径、跟踪参数和重复的帖子会自动合并。')}
            </p>
            {error && <Message error>{error}</Message>}
          </div>
          <div className="modal-actions">
            <button className="secondary" onClick={close} disabled={pending}>
              {t('取消')}
            </button>
            <button
              className="primary"
              disabled={pending || (tab === 'links' ? !batch.trim() : !file)}
              onClick={async () => {
                try {
                  if (tab === 'file' && file) await submit('bookmarks', await file.text())
                  else await submit('batch', batch)
                } catch (e) {
                  setError(explain(e))
                }
              }}
            >
              {pending ? (
                <LoaderCircle className="animate-spin" size={16} />
              ) : (
                <ArrowUp size={16} />
              )}
              {t('开始导入')}
            </button>
          </div>
        </Modal>
      )}
      {mode === 'image' && (
        <Modal title={t('识别截图')} close={close}>
          <div className="modal-body form-stack">
            <div className="screenshot-preview">
              <img src={image} alt={t('待识别截图')} />
            </div>
            {enabled && model ? (
              <p className="hint flex gap-2">
                <ShieldCheck size={18} />
                {model.cli === 'codex' ? (
                  t(
                    '确认后，Codex CLI 将通过 ChatGPT 联网识别这张图并使用账号额度。临时图片用完即删，原图不写入数据库。',
                  )
                ) : (
                  <>
                    {t('确认后仅将这张截图发送至')} {new URL(model.baseUrl).host} {t('的')}{' '}
                    {model.model}
                    {t('。本地只保存识别出的项目资料，图片不会写入数据库。')}
                  </>
                )}
              </p>
            ) : (
              <div className="callout">
                <CloudOff size={19} />
                <p>
                  {offline ? t('离线模式无法访问此视觉服务。') : t('请先启用视觉模型。')}{' '}
                  {t('截图尚未发送。可配置本机模型，或使用支持图片输入的 API。')}
                </p>
              </div>
            )}
            {error && <Message error>{error}</Message>}
          </div>
          <div className="modal-actions">
            <button className="secondary" onClick={close} disabled={pending}>
              {t('取消')}
            </button>
            {enabled ? (
              <button
                className="primary"
                onClick={() => void submit('image', image)}
                disabled={pending}
              >
                {pending ? (
                  <LoaderCircle size={16} className="animate-spin" />
                ) : (
                  <Sparkles size={16} />
                )}
                {pending ? t('正在识别…') : model?.cli ? t('确认发送给 Codex') : t('识别并投喂')}
              </button>
            ) : (
              <button className="primary" onClick={openSettings}>
                <Settings2 size={16} />
                {t('配置视觉模型')}
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
