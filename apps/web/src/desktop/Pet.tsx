import { t } from '../i18n'
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Ellipsis, Plus, Scan, PanelsTopLeft } from 'lucide-react'
import { petSizes, type Delivery, type FeedSignal, type SourceType } from '@armory/shared'
import { api } from '../api'
import { Nox, biteDuration, lowerDuration, restDelay, type Mood } from './Nox'
import { useDesktop, command, fromTransfer, deskError, sourceKind } from './useDesktop'

type Animation = {
  mood: Mood
  kind: SourceType
  label?: string
  preview?: string
  iteration: number
}
const empty: Animation = { mood: 'idle', kind: 'link', iteration: 0 }
export function Pet() {
  const [hover, setHover] = useState(false)
  const [hungry, setHungry] = useState(false)
  const [moving, setMoving] = useState(false)
  const [peek, setPeek] = useState(false)
  const lastTouch = useRef(0)
  const [action, setAction] = useState<Animation>(empty)
  const serial = useRef(0)
  const hold = useRef(0)
  const timer = useRef<number>(0)
  const finish = useRef<number>(0)
  const hoverTimer = useRef<number>(0)
  const hungryTimer = useRef<number>(0)
  const pointer = useRef<{ x: number; y: number; moving: boolean } | null>(null)
  const busy = useRef(false)
  const state = useDesktop((event) => {
    if (event.type === 'feed') signal(event.signal)
  })
  const duration = biteDuration(state?.motion)
  function wake() {
    lastTouch.current = performance.now()
    setPeek(false)
  }
  useEffect(() => {
    if (peek || moving || hungry || action.mood !== 'idle') return
    lastTouch.current = performance.now()
    let handle: number
    function settle() {
      const left = restDelay - (performance.now() - lastTouch.current)
      if (
        left > 0 ||
        pointer.current ||
        busy.current ||
        document.querySelector('.pet-tools:hover')
      ) {
        handle = window.setTimeout(settle, left > 0 ? left : 750)
        return
      }
      setHover(false)
      setPeek(true)
    }
    handle = window.setTimeout(settle, restDelay)
    return () => clearTimeout(handle)
  }, [peek, moving, hungry, action.mood])
  function expectFood() {
    wake()
    setHungry(true)
    clearTimeout(hungryTimer.current)
    hungryTimer.current = window.setTimeout(() => setHungry(false), 800)
  }
  function animate(kind: SourceType, preview?: string) {
    wake()
    clearTimeout(timer.current)
    clearTimeout(finish.current)
    hold.current = performance.now() + duration
    setAction({ mood: 'eating', kind, iteration: ++serial.current, preview })
    timer.current = window.setTimeout(() => setAction(empty), duration + 40)
  }
  function signal(s: FeedSignal) {
    wake()
    if (s.phase === 'bite') {
      animate(s.kind)
      return
    }
    if (s.phase === 'done' && (!hold.current || performance.now() > hold.current + 1800))
      animate(s.kind)
    const left = Math.max(0, hold.current - performance.now())
    clearTimeout(timer.current)
    clearTimeout(finish.current)
    finish.current = window.setTimeout(() => {
      const duplicate = s.phase === 'done' && !s.added && s.duplicates
      const label =
        s.phase === 'error'
          ? s.message
          : duplicate
            ? t('已经收藏过啦')
            : s.skipped
              ? t('收下 ') + s.added + t(' 条，跳过 ') + s.skipped + t(' 条')
              : s.added === 1
                ? t('收下啦，去验真！')
                : t('收下 ') + s.added + t(' 条啦！')
      setAction({
        kind: s.phase === 'done' ? s.kind : 'note',
        mood: s.phase === 'error' ? 'oops' : duplicate ? 'hover' : 'happy',
        label,
        iteration: ++serial.current,
      })
      timer.current = window.setTimeout(() => setAction(empty), s.phase === 'error' ? 4500 : 2440)
      hold.current = 0
    }, left)
  }
  useEffect(() => {
    const cancel = () => {
      if (pointer.current?.moving) command({ action: 'move-end' })
      setHungry(false)
      setHover(false)
      setMoving(false)
      pointer.current = null
    }
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('blur', cancel)
      for (const id of [timer, finish, hoverTimer, hungryTimer]) clearTimeout(id.current)
    }
  }, [])
  const expanded = Boolean(hover || hungry || action.label || action.mood === 'eating' || moving)
  useLayoutEffect(() => {
    if (!peek) {
      command({ action: 'pet-frame', frame: expanded ? 'expanded' : 'body' })
      return
    }
    // Keep all of the moving silhouette visible until the cat reaches the ledge.
    const still = state?.motion === false || matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!still) command({ action: 'pet-frame', frame: 'lowering' })
    const handle = window.setTimeout(
      () => command({ action: 'pet-frame', frame: 'peek' }),
      still ? 0 : lowerDuration + 50,
    )
    return () => clearTimeout(handle)
  }, [expanded, peek, state?.motion])
  async function handle(data: Delivery) {
    if (busy.current) return
    if ('error' in data) throw new Error(data.error)
    if ('image' in data) {
      animate('image', data.image)
      command({ action: 'quick', data })
      return
    }
    const kind = sourceKind(data.text)
    if (kind === 'note') {
      animate(kind)
      command({ action: 'quick', data })
      return
    }
    busy.current = true
    animate(kind)
    try {
      const { added, duplicates, skipped } = await api.ingest('text', data.text)
      signal({ phase: 'done', kind, added, duplicates, skipped })
    } finally {
      busy.current = false
    }
  }
  function end(event: PointerEvent<HTMLDivElement>, canceled = false) {
    const start = pointer.current
    if (!start) return
    pointer.current = null
    event.currentTarget.releasePointerCapture(event.pointerId)
    if (start.moving) command({ action: 'move-end' })
    else if (!canceled) command({ action: 'quick' })
    setMoving(false)
  }
  const mood = moving
    ? 'moving'
    : hungry
      ? 'hungry'
      : action.mood !== 'idle'
        ? action.mood
        : hover
          ? 'hover'
          : peek
            ? 'peek'
            : 'idle'
  const d = petSizes[state?.size || 'medium']
  const showTools = hover && !hungry && !action.label && action.mood !== 'eating' && !moving
  const label = hungry ? t('松开，喂给我！') : action.label
  return (
    <div
      className="pet-surface"
      aria-label={t('Nox · 桌面猫咪')}
      onMouseEnter={() => {
        wake()
        clearTimeout(hoverTimer.current)
        setHover(true)
      }}
      onMouseMove={(e) => {
        if (!e.movementX && !e.movementY) return
        wake()
        if (!hover && !moving) setHover(true)
      }}
      onMouseLeave={() => {
        clearTimeout(hoverTimer.current)
        hoverTimer.current = window.setTimeout(() => setHover(false), 230)
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        wake()
        command({ action: 'menu' })
      }}
      onDragEnter={(e) => {
        e.preventDefault()
        expectFood()
      }}
      onDragOver={(e) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        expectFood()
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget || !e.currentTarget.contains(e.relatedTarget as Node)) setHungry(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        wake()
        clearTimeout(hungryTimer.current)
        setHover(false)
        void fromTransfer(e.dataTransfer)
          .then((data) => {
            setHungry(false)
            return handle(data)
          })
          .catch((e) => {
            setHungry(false)
            signal({ phase: 'error', message: deskError(e) })
          })
      }}
    >
      {showTools ? (
        <div className="pet-tools">
          <button
            title={t('框选截图')}
            aria-label={t('框选截图')}
            onClick={() => command({ action: 'snip' })}
          >
            <Scan size={17} />
          </button>
          <button
            title={t('快速投喂')}
            aria-label={t('快速投喂')}
            onClick={() => command({ action: 'quick' })}
          >
            <Plus size={19} />
          </button>
          <button
            title={t('打开武器库')}
            aria-label={t('打开武器库')}
            onClick={() => command({ action: 'board', target: 'board' })}
          >
            <PanelsTopLeft size={16} />
          </button>
          <button
            title={t('更多选项')}
            aria-label={t('更多选项')}
            onClick={() => command({ action: 'menu' })}
          >
            <Ellipsis size={18} />
          </button>
        </div>
      ) : (
        label && (
          <div role="status" className={'pet-label ' + (action.mood === 'oops' ? 'error' : '')}>
            {label}
          </div>
        )
      )}
      <div
        className="pet-figure"
        style={{ width: d, height: d }}
        role="button"
        tabIndex={0}
        aria-label={t('点击投喂，拖动 Nox 可移动位置')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            wake()
            command({ action: 'quick' })
          }
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          wake()
          e.currentTarget.setPointerCapture(e.pointerId)
          pointer.current = { x: e.screenX, y: e.screenY, moving: false }
          command({ action: 'move-start' })
        }}
        onPointerMove={(e) => {
          const down = pointer.current
          if (!down) {
            const bounds = e.currentTarget.getBoundingClientRect()
            e.currentTarget.style.setProperty(
              '--look-x',
              ((e.clientX - bounds.x) / bounds.width - 0.5) * 9 + 'px',
            )
            e.currentTarget.style.setProperty(
              '--look-y',
              ((e.clientY - bounds.y) / bounds.height - 0.5) * 6 + 'px',
            )
            return
          }
          if (!down.moving && Math.hypot(e.screenX - down.x, e.screenY - down.y) < 4) return
          down.moving = true
          setMoving(true)
          command({ action: 'move' })
        }}
        onPointerLeave={(e) => {
          e.currentTarget.style.removeProperty('--look-x')
          e.currentTarget.style.removeProperty('--look-y')
        }}
        onPointerUp={(e) => end(e)}
        onPointerCancel={(e) => end(e, true)}
      >
        <Nox
          mood={mood}
          motion={state?.motion}
          iteration={action.iteration}
          kind={action.kind}
          preview={action.preview}
        />
      </div>
    </div>
  )
}
