import { t, englishMode } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  Check,
  CornerDownLeft,
  ShieldCheck,
  LoaderCircle,
  Plus,
  Scan,
  ImagePlus,
  X,
  PanelsTopLeft,
  Link2,
  CloudOff,
  Settings2,
  ScanText,
  Sparkles,
} from 'lucide-react'
import {
  receiptMessage,
  visionTarget,
  localVision,
  type Delivery,
  type PublicSettings,
  type SourceType,
} from '@armory/shared'
import { api } from '../api'
import { command, deskError, fromTransfer, readPicture, sourceKind, useDesktop } from './useDesktop'
import { Nox, biteDuration, type Mood } from './Nox'

type Mode = 'text' | 'ocr' | 'image'
export function Quick() {
  const [draft, setDraft] = useState('')
  const [image, setImage] = useState('')
  const [recognized, setRecognized] = useState('')
  const [mode, choose] = useState<Mode>('text')
  const [recognizing, scanning] = useState(false)
  const [pending, setPending] = useState(false)
  const [drag, setDrag] = useState(false)
  const [message, tell] = useState('')
  const [error, fail] = useState('')
  const [modeError, warn] = useState('')
  const [mood, pose] = useState<Mood>('idle')
  const [kind, food] = useState<SourceType>('link')
  const [bite, nextBite] = useState(0)
  const [settings, settingsSet] = useState<PublicSettings>()
  const panel = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const generation = useRef(0)
  const pulse = useRef<number>(0)
  const closing = useRef<number>(0)
  const guard = useRef(false)
  const state = useDesktop((event) => {
    if (event.type === 'forget') clear()
    if (event.type === 'capture') {
      void refresh()
      if (event.data) load(event.data)
      else if (message) clear()
      focus()
    }
  })
  const text = mode === 'text' ? draft : recognized
  const editing = mode !== 'image'
  const model = settings?.vision
  const canSend = model?.enabled && (!settings?.offline || localVision(model))
  const locked = pending || !!message
  const disabled =
    locked || (mode === 'image' ? !canSend : !text.trim() || (mode === 'ocr' && recognizing))
  function focus() {
    requestAnimationFrame(() => input.current?.focus())
  }
  async function refresh() {
    try {
      settingsSet(await api.settings())
    } catch (e) {
      fail(deskError(e))
    }
  }
  function clear() {
    ++generation.current
    clearTimeout(pulse.current)
    clearTimeout(closing.current)
    guard.current = false
    setPending(false)
    setDraft('')
    setImage('')
    setRecognized('')
    scanning(false)
    choose('text')
    setDrag(false)
    fail('')
    warn('')
    tell('')
    pose('idle')
  }
  function remove() {
    ++generation.current
    setImage('')
    setRecognized('')
    scanning(false)
    fail('')
    warn('')
    choose('text')
    pose('idle')
    clearTimeout(pulse.current)
    focus()
  }
  function chew(next: SourceType) {
    clearTimeout(pulse.current)
    nextBite((id) => id + 1)
    pose('eating')
    food(next)
    pulse.current = window.setTimeout(
      () => pose(guard.current ? 'busy' : 'idle'),
      biteDuration(state?.motion),
    )
  }
  function load(data: Delivery) {
    if (guard.current) return
    clearTimeout(closing.current)
    tell('')
    fail('')
    warn('')
    if ('error' in data) {
      fail(data.error)
      return
    }
    if ('text' in data) {
      remove()
      setDraft(data.text)
      focus()
      return
    }
    const seq = ++generation.current
    const picture = data.image
    setImage(picture)
    setRecognized('')
    choose('ocr')
    scanning(true)
    chew('image')
    void window
      .armoryDesk!.ocr(picture)
      .then((result) => {
        if (generation.current === seq) setRecognized(result)
      })
      .catch((e) => {
        if (generation.current === seq) warn(deskError(e))
      })
      .finally(() => {
        if (generation.current === seq) {
          scanning(false)
          focus()
        }
      })
  }
  function close() {
    command({ action: 'close' })
  }
  useEffect(() => {
    const root = panel.current!
    const obs = new ResizeObserver(() => {
      command({ action: 'resize', height: root.offsetHeight + 44 })
    })
    obs.observe(root)
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) {
        e.preventDefault()
        close()
      }
    }
    const paste = (e: ClipboardEvent) => {
      if (!e.clipboardData || guard.current) return
      const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'))
      if (file) {
        e.preventDefault()
        void readPicture(file)
          .then((image) => load({ image }))
          .catch((e) => fail(deskError(e)))
      } else if (!(e.target instanceof HTMLTextAreaElement)) {
        const text = e.clipboardData.getData('text/plain')
        if (text) {
          e.preventDefault()
          load({ text })
        }
      }
    }
    window.addEventListener('keydown', key)
    window.addEventListener('paste', paste)
    window.addEventListener('focus', refresh)
    focus()
    return () => {
      obs.disconnect()
      window.removeEventListener('keydown', key)
      window.removeEventListener('paste', paste)
      window.removeEventListener('focus', refresh)
      clearTimeout(closing.current)
      clearTimeout(pulse.current)
    }
  }, [])
  async function submit() {
    if (disabled || guard.current) return
    guard.current = true
    const seq = ++generation.current
    const type = mode === 'text' ? sourceKind(text) : 'image'
    const content = mode === 'image' ? image : text
    setPending(true)
    fail('')
    chew(type)
    command({ action: 'feed', signal: { phase: 'bite', kind: type } })
    const min = new Promise<void>((resolve) =>
      setTimeout(resolve, biteDuration(state?.motion) + 20),
    )
    try {
      const receipt = await api.ingest(
        mode,
        content,
        mode === 'image' && model ? visionTarget(model) : undefined,
      )
      const { added, duplicates, skipped } = receipt
      command({ action: 'feed', signal: { phase: 'done', kind: type, added, duplicates, skipped } })
      await min
      if (seq !== generation.current) return
      clearTimeout(pulse.current)
      pose(added ? 'happy' : 'hover')
      tell(
        englishMode()
          ? added
            ? 'Saved ' + added
            : duplicates
              ? 'Already saved'
              : 'No new items'
          : receiptMessage(receipt),
      )
      closing.current = window.setTimeout(close, 1400)
    } catch (e) {
      if (seq !== generation.current) return
      clearTimeout(pulse.current)
      pose('oops')
      const why = deskError(e)
      fail(why)
      command({ action: 'feed', signal: { phase: 'error', message: t('没有收下，请看投喂窗口') } })
      void refresh()
    } finally {
      if (seq === generation.current) {
        guard.current = false
        setPending(false)
      }
    }
  }
  return (
    <div
      className="quick-stage"
      onDragEnter={(e) => {
        e.preventDefault()
        setDrag(true)
      }}
      onDragOver={(e) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget || !e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        void fromTransfer(e.dataTransfer)
          .then(load)
          .catch((e) => fail(deskError(e)))
      }}
    >
      <div
        ref={panel}
        className={'quick-card' + (drag ? ' dropping' : '') + (image ? ' has-image' : '')}
        aria-label={t('Nox 快速投喂')}
      >
        <div className="quick-title">
          <div className="miniature">
            <Nox
              mood={drag ? 'hungry' : mood}
              motion={state?.motion}
              kind={kind}
              preview={image}
              iteration={bite}
            />
          </div>
          <div className="quick-copy">
            <small>NOX VAULT</small>
            <h1>
              {drag
                ? t('松开，喂给我！')
                : message ||
                  (pending
                    ? mode === 'image'
                      ? t('正在识别截图…')
                      : t('正在收下…')
                    : image
                      ? t('收到了，看看这张图')
                      : t('快速投喂'))}
            </h1>
          </div>
          <button
            className="icon-btn"
            aria-label={t('打开武器库')}
            title={t('打开武器库')}
            onClick={() => command({ action: 'board', target: 'board' })}
          >
            <PanelsTopLeft size={17} />
          </button>
          <button
            className="icon-btn"
            aria-label={t('关闭投喂')}
            title={t('关闭 · Esc')}
            onClick={close}
          >
            <X size={18} />
          </button>
        </div>
        <div className="quick-main">
          {image && (
            <div className="read-method">
              <button
                className={mode === 'ocr' ? 'active' : ''}
                disabled={locked}
                onClick={() => {
                  choose('ocr')
                  fail('')
                  focus()
                }}
              >
                <ScanText size={15} />
                {t('本机文字识别')}
              </button>
              <button
                className={mode === 'image' ? 'active' : ''}
                disabled={locked}
                onClick={() => {
                  choose('image')
                  fail('')
                }}
              >
                <Sparkles size={15} />
                {t('视觉模型')}
              </button>
            </div>
          )}
          <div className="quick-entry">
            {image ? (
              <div className="quick-preview">
                <img src={image} alt={t('待确认截图')} draggable={false} />
                <button aria-label={t('移除截图')} onClick={remove} disabled={locked}>
                  <X size={14} />
                </button>
              </div>
            ) : (
              <Link2 className="quick-link" size={21} strokeWidth={1.85} />
            )}
            {editing ? (
              <textarea
                ref={input}
                aria-label={image ? t('识别结果') : t('输入链接或帖子')}
                disabled={locked || (!!image && recognizing)}
                value={text}
                rows={image ? 6 : text.length > 84 || text.includes('\n') ? 4 : 2}
                spellCheck={false}
                placeholder={
                  image
                    ? recognizing
                      ? t('正在本机提取文字…')
                      : t('在这里补充链接或说明…')
                    : t('粘贴链接、X 帖子或截图…')
                }
                onChange={(e) => {
                  if (mode === 'text') setDraft(e.target.value)
                  else setRecognized(e.target.value)
                  fail('')
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    void submit()
                  }
                }}
              />
            ) : (
              <div className="quick-model">
                {canSend && model ? (
                  <>
                    <ShieldCheck size={20} />
                    <strong>{model.cli ? 'Codex CLI · ChatGPT' : model.model}</strong>
                    <p>
                      {model.cli ? (
                        t('确认后，Codex 联网识别这张图并使用账号额度。')
                      ) : (
                        <>
                          {t('点击「确认发送」后，仅将这张图发至')} {new URL(model.baseUrl).host}。
                        </>
                      )}
                    </p>
                  </>
                ) : (
                  <>
                    <CloudOff size={18} />
                    <p>
                      {model?.enabled ? t('离线模式下不可用。') : t('未启用视觉模型。')}
                      {t('可直接使用本机文字识别。')}
                    </p>
                    <button
                      type="button"
                      onClick={() => command({ action: 'board', target: 'vision' })}
                    >
                      <Settings2 size={14} />
                      {t('配置视觉模型')}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          {(error || (mode === 'ocr' && modeError)) && (
            <div className="quick-error" role="alert">
              {error || modeError}
            </div>
          )}
          {image && (
            <p className="quick-privacy">
              <ShieldCheck size={14} />
              {mode === 'ocr'
                ? t('原图不上传。请核对文字，投喂后按当前设置验真。')
                : model?.cli
                  ? t('临时图片用完即删，原图不写入数据库。')
                  : t('截图仅用于本次识别，不写入本地数据库。')}
            </p>
          )}
        </div>
        <div className="quick-footer">
          <button
            disabled={locked}
            title={t('框选屏幕区域')}
            onClick={() => command({ action: 'snip' })}
          >
            <Scan size={17} />
            {t('框选截图')}
            {state?.snip && <kbd>{state.snip}</kbd>}
          </button>
          <button
            disabled={locked}
            onClick={() => fileInput.current?.click()}
            title={t('打开本地图片')}
          >
            <ImagePlus size={17} />
            {t('选图片')}
          </button>
          <input
            ref={fileInput}
            type="file"
            aria-label={t('选择投喂图片')}
            hidden
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (file)
                void readPicture(file)
                  .then((image) => load({ image }))
                  .catch((e) => fail(deskError(e)))
            }}
          />
          {message ? (
            <button
              className="primary"
              onClick={() => {
                clear()
                focus()
              }}
            >
              <Plus size={16} />
              {t('再喂一条')}
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              aria-label={mode === 'image' ? t('确认发送') : t('投喂')}
              disabled={disabled}
              onClick={() => void submit()}
            >
              {pending ? (
                <LoaderCircle className="animate-spin" size={16} />
              ) : mode === 'image' ? (
                <>
                  <ArrowUp size={15} />
                  {t('确认发送')}
                </>
              ) : (
                <>
                  {image ? <Check size={15} /> : null}
                  {t('投喂')}
                  <CornerDownLeft size={14} />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
