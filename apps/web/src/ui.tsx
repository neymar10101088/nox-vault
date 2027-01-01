import { t } from './i18n'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  Check,
  Copy as CopyGlyph,
  LoaderCircle,
  X,
  CircleCheck,
  TriangleAlert,
  ChevronDown,
} from 'lucide-react'
import { explain, type Notify } from './api'

export function Modal({
  title,
  children,
  close,
  variant = '',
  kicker,
}: {
  title: string
  children: ReactNode
  close: () => void
  variant?: string
  kicker?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    const leave = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => {
      el.close()
      document.documentElement.style.overflow = leave
    }
  }, [])
  return (
    <dialog
      className={'modal ' + variant}
      ref={ref}
      aria-labelledby={id}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="modal-inner">
        <div className="modal-heading">
          <div>
            {kicker && <small>{kicker}</small>}
            <h2 id={id}>{title}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={close} aria-label={t('关闭')}>
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Dropdown({
  button,
  label,
  children,
  buttonClass = 'secondary',
  align = 'right',
  active = false,
}: {
  button: ReactNode
  label: string
  children: (close: () => void) => ReactNode
  buttonClass?: string
  align?: 'right' | 'left'
  active?: boolean
}) {
  const [open, set] = useState(false)
  const [up, setUp] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const click = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) set(false)
    }
    const keyboard = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        set(false)
        root.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', click, true)
    document.addEventListener('keydown', keyboard)
    return () => {
      document.removeEventListener('pointerdown', click, true)
      document.removeEventListener('keydown', keyboard)
    }
  }, [open])
  return (
    <div
      className="dropdown"
      ref={root}
      onBlur={(e) => {
        if (e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) set(false)
      }}
    >
      <button
        type="button"
        className={buttonClass + (active || open ? ' active' : '')}
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => {
          const b = root.current!.getBoundingClientRect()
          setUp(innerHeight - b.bottom < 230 && b.top > 280)
          set(!open)
        }}
      >
        {button}
      </button>
      {open && (
        <div className={`dropdown-items ${align} ${up ? 'up' : ''}`}>
          {children(() => set(false))}
        </div>
      )}
    </div>
  )
}
export function Select<T extends string>({
  value,
  set,
  options,
  label,
  disabled,
}: {
  value: T
  set: (value: T) => void
  options: { value: T; label: string }[]
  label: string
  disabled?: boolean
}) {
  return (
    <div className="select-shell">
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => set(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={15} />
    </div>
  )
}
export function Busy() {
  return (
    <span className="busy" role="status">
      <LoaderCircle size={18} className="animate-spin" />
      {t('加载中')}
    </span>
  )
}
export function Message({ error, children }: { error?: boolean; children: ReactNode }) {
  return (
    <div className={'message ' + (error ? 'error' : '')} role={error ? 'alert' : 'status'}>
      {error ? <TriangleAlert size={16} /> : <CircleCheck size={16} />}
      <div>{children}</div>
    </div>
  )
}
export function Copy({
  text,
  label = t('复制'),
  notify,
}: {
  text: string
  label?: string
  notify?: Notify
}) {
  const [copied, set] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (copied) {
      const t = setTimeout(() => set(false), 1700)
      return () => clearTimeout(t)
    }
  }, [copied])
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      set(true)
      setError('')
    } catch (e) {
      notify?.(explain(e), true)
      setError(t('请手动复制'))
    }
  }
  return (
    <button className="copy" type="button" onClick={copy} title={label}>
      {copied ? <Check size={14} /> : <CopyIcon />}
      {copied ? t('已复制') : error || label}
    </button>
  )
}
function CopyIcon() {
  return <CopyGlyph size={14} />
}
export function CodeBox({ title, content }: { title: string; content: string }) {
  return (
    <div className="code-box">
      <div>
        <span>{title}</span>
        <Copy text={content} />
      </div>
      <pre>
        <code>{content}</code>
      </pre>
    </div>
  )
}
