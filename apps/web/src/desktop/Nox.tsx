import { useId, useRef, useLayoutEffect, type CSSProperties } from 'react'
import type { SourceType } from '@armory/shared'
import { biteClock, biteDuration, bitePainter } from './bite'
import './nox.css'
export { biteDuration } from './bite'

export const restDelay = 5000
export const lowerDuration = 540
export type Mood =
  'idle' | 'hover' | 'peek' | 'hungry' | 'eating' | 'happy' | 'oops' | 'moving' | 'busy'
interface Props {
  mood?: Mood
  kind?: SourceType
  motion?: boolean
  iteration?: number
  preview?: string
}
// Drawn as articulated parts. Each copy owns its paint servers so that several
// cats can animate independently in the same document and on mixed-DPI screens.
export function Nox({
  mood = 'idle',
  kind = 'link',
  motion = true,
  iteration = 0,
  preview,
}: Props) {
  const p = 'nox' + useId().replace(/\W/g, '')
  const paint = (key: string) => 'url(#' + p + key + ')'
  const phase = mood === 'hungry' || mood === 'eating' ? mood : 'rest'
  const happy = mood === 'happy'
  const peek = mood === 'peek'
  const look = mood === 'oops'
  const held = mood === 'moving'
  const busy = mood === 'busy'
  const stars = happy || mood === 'hover'
  const svg = useRef<SVGSVGElement>(null)
  const clock = useRef(biteClock())
  useLayoutEffect(() => {
    const el = svg.current
    const track = clock.current
    const now = performance.now()
    if (!el) return
    if (phase === 'rest' && !track.playing(now)) {
      track.set('rest', now)
      bitePainter(el)(track.sample(now + 320))
      return
    }
    const paint = bitePainter(el)
    track.set(phase, now)
    if (!motion || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      paint(track.sample(now + (phase === 'rest' ? 320 : 640)))
      return
    }
    let frame = 0
    function step(time: number) {
      paint(track.sample(time))
      if (track.playing(time)) frame = requestAnimationFrame(step)
    }
    step(now)
    return () => cancelAnimationFrame(frame)
  }, [phase, motion, iteration])
  useLayoutEffect(() => {
    // A layered Windows window otherwise redraws every refresh even for a few
    // pixels of drift. Sample only ambient loops. Reactions stay at full speed.
    const gap = peek ? 125 : mood === 'idle' ? 100 : mood === 'hover' || busy ? 64 : 0
    if (!gap || !motion || !svg.current || matchMedia('(prefers-reduced-motion: reduce)').matches)
      return
    const loops = svg.current
      .getAnimations({ subtree: true })
      .filter((a) => a instanceof CSSAnimation && a.effect?.getTiming().iterations === Infinity)
      .map((a) => ({ animation: a, offset: Number(a.currentTime || 0) }))
    if (!loops.length) return
    const origin = performance.now()
    for (const { animation } of loops) animation.pause()
    let handle: number | undefined
    function sample() {
      clearTimeout(handle)
      if (document.hidden) return
      const elapsed = performance.now() - origin
      for (const { animation, offset } of loops) animation.currentTime = offset + elapsed
      handle = window.setTimeout(sample, gap)
    }
    sample()
    document.addEventListener('visibilitychange', sample)
    return () => {
      clearTimeout(handle)
      document.removeEventListener('visibilitychange', sample)
      for (const { animation } of loops) if (animation.playState === 'paused') animation.play()
    }
  }, [mood, motion, peek, busy])

  const eating = mood === 'eating'
  const id = (key: string) => '#' + p + key
  const eyes = [
    { x: 456, pupil: peek ? 462 : 481 },
    { x: 798, pupil: peek ? 792 : 774 },
  ]
  return (
    <svg
      ref={svg}
      role="presentation"
      aria-hidden="true"
      className={'nox-art' + (motion ? '' : ' still')}
      style={{ '--bite': biteDuration() + 'ms', '--lower': lowerDuration + 'ms' } as CSSProperties}
      data-mood={mood}
      viewBox="-40 -58 1334 1358"
      fill="none"
    >
      <defs>
        <image
          id={p + 'fur'}
          href="/brand/mascot.png"
          width="1254"
          height="1254"
          preserveAspectRatio="xMidYMid meet"
        />
        <clipPath id={p + 'head'}>
          <path d="M0 0H1254V700L1000 699Q918 739 769 763L629 845Q486 762 347 753L215 695H0Z" />
        </clipPath>
        <clipPath id={p + 'jumper'}>
          <path d="M285 681Q425 727 603 797L880 720L976 690 967 792 894 903 979 1145 922 1254H185L225 920 223 754Z" />
        </clipPath>
        <clipPath id={p + 'tail'}>
          <path d="M936 852H1178V1190H889L940 1074 914 985Z" />
        </clipPath>
        <clipPath id={p + 'ledge'}>
          <rect className="nox-mask" x="-500" y="-500" width="2300" height="1812" />
        </clipPath>
        <clipPath id={p + 'paw'}>
          <path d="M380 1021C366 950 486 894 517 988C543 1079 387 1087 380 1021Z" />
        </clipPath>
        <g id={p + 'mitten'}>
          <use href={id('fur')} clipPath={paint('paw')} transform="translate(-450 -1010)" />
          <path
            d="M-66 5Q-53-35-8-37Q40-42 65-8"
            stroke="#d4acff"
            strokeWidth="7"
            strokeLinecap="round"
            opacity=".56"
          />
        </g>
        <linearGradient id={p + 'rim'}>
          <stop stopColor="#c8aaff" stopOpacity="0" />
          <stop offset=".14" stopColor="#cba9fc" />
          <stop offset=".5" stopColor="#f8f0ff" />
          <stop offset=".86" stopColor="#ba94f4" />
          <stop offset="1" stopColor="#bc8cf8" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={p + 'iris'} x2="0" y2="1">
          <stop stopColor="#259474" />
          <stop offset=".32" stopColor="#59edc0" />
          <stop offset="1" stopColor="#80ffdf" />
        </linearGradient>
        <radialGradient id={p + 'pupil'}>
          <stop stopColor="#251f2a" />
          <stop offset="1" stopColor="#0c0b10" />
        </radialGradient>
        <radialGradient id={p + 'lid'}>
          <stop stopColor="#292131" />
          <stop offset=".72" stopColor="#201927" />
          <stop offset="1" stopColor="#201828" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={p + 'blush'}>
          <stop stopColor="#ff80ac" stopOpacity=".95" />
          <stop offset="1" stopColor="#ef62ad" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={p + 'cavity'} x2="0" y2="1">
          <stop stopColor="#10091a" />
          <stop offset=".52" stopColor="#290b27" />
          <stop offset="1" stopColor="#b33368" />
        </linearGradient>
        <linearGradient id={p + 'tongue'} x2="0" y2="1">
          <stop stopColor="#f9689d" />
          <stop offset="1" stopColor="#ffadbe" />
        </linearGradient>
        <linearGradient id={p + 'glint'} x1="0" y1="0" x2=".75" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#dcd1ff" />
        </linearGradient>
        <radialGradient id={p + 'shade'}>
          <stop stopColor="#20123d" stopOpacity=".46" />
          <stop offset="1" stopColor="#23163d" stopOpacity="0" />
        </radialGradient>
        <path id={p + 'spark'} d="M0-60Q7-8 48 0Q7 9 0 60Q-10 8-48 0Q-12-6 0-60Z" />
        <clipPath id={p + 'snap'}>
          <rect x="-116" y="-76" width="232" height="152" rx="15" />
        </clipPath>
        <path
          className="nox-jaw"
          id={p + 'jaw'}
          d="M337 708C337 547 514 567 627 567S917 547 917 708C917 869 794 988 627 988S337 869 337 708Z"
        />
        <clipPath id={p + 'mouth'}>
          <use href={id('jaw')} />
        </clipPath>
      </defs>
      <ellipse className="nox-shadow" cx="620" cy="1224" rx="482" ry="64" fill={paint('shade')} />
      <g clipPath={paint('ledge')}>
        <g className="nox-crouch">
          <g className="nox-cat">
            <g className="nox-tail">
              <use href={id('fur')} clipPath={paint('tail')} />
            </g>
            <g className="nox-gulp">
              <use href={id('fur')} clipPath={paint('jumper')} />
            </g>
            <g className="nox-head">
              <g className="nox-face">
                <use href={id('fur')} clipPath={paint('head')} />
                {eyes.map(({ x, pupil }, i) => (
                  <g key={x}>
                    <ellipse cx={x} cy="486" rx="84" ry="79" fill={paint('iris')} />
                    <g className="nox-gaze">
                      <g className="nox-pupil" data-x={pupil}>
                        <ellipse cx={pupil} cy="481" rx="57" ry="60" fill={paint('pupil')} />
                        <circle cx={pupil + 19} cy="451" r="14" fill="white" />
                        <circle cx={pupil - 27} cy="506" r="5" fill="#fff" opacity=".64" />
                      </g>
                    </g>
                    <g className="nox-lid">
                      <ellipse cx={x} cy="486" rx="143" ry="136" fill={paint('lid')} />
                      <path
                        d={
                          happy
                            ? 'M' + (x - 68) + ' 500q68-88 136 0'
                            : 'M' + (x - 72) + ' 479q72 53 144 0'
                        }
                        stroke="#0e0a14"
                        strokeWidth="43"
                        strokeLinecap="round"
                      />
                      <path
                        d={
                          happy
                            ? 'M' + (x - 63) + ' 500q63-85 126 0'
                            : 'M' + (x - 63) + ' 479q63 45 126 0'
                        }
                        stroke="#77f7d6"
                        strokeWidth="21"
                        strokeLinecap="round"
                      />
                    </g>
                    {(stars || held) && (
                      <ellipse cx={i ? 860 : 394} cy="596" rx="72" ry="39" fill={paint('blush')} />
                    )}
                    {(look || held) && (
                      <path
                        d={i ? 'M733 345l126 44' : 'M395 389l121-44'}
                        stroke="#aea0be"
                        strokeWidth="20"
                        strokeLinecap="round"
                      />
                    )}
                  </g>
                ))}
                <g className="nox-flush" opacity="0">
                  <ellipse cx="295" cy="595" rx="82" ry="46" fill={paint('blush')} />
                  <ellipse cx="959" cy="595" rx="82" ry="46" fill={paint('blush')} />
                </g>
                <g className="nox-mouth" opacity="0">
                  <use href={id('jaw')} stroke="#25192e" strokeWidth="48" className="nox-lips" />
                  <use href={id('jaw')} stroke="#0f0917" strokeWidth="33" fill={paint('cavity')} />
                  <g clipPath={paint('mouth')}>
                    <ellipse cx="627" cy="697" rx="176" ry="112" fill="#120916" opacity=".58" />
                    <g className="nox-tongue">
                      <path
                        d="M374 968Q423 789 627 827Q819 784 891 969V1020H374Z"
                        fill={paint('tongue')}
                      />
                      <path
                        d="M476 889Q525 851 578 856"
                        stroke="#ffd2d8"
                        strokeWidth="19"
                        strokeLinecap="round"
                      />
                    </g>
                    <path
                      className="nox-teeth"
                      d="M405 559Q433 728 499 548M755 548Q821 728 849 559"
                      fill={paint('glint')}
                    />
                  </g>
                  <use href={id('jaw')} stroke="#f0a4d0" strokeWidth="8" opacity=".61" />
                </g>
                {happy && (
                  <g>
                    <path
                      d="M551 571Q609 598 630 560Q658 596 705 571Q701 664 630 666Q562 664 551 571"
                      fill="#330e28"
                      stroke="#110b17"
                      strokeWidth="15"
                    />
                    <path d="M578 630Q630 599 679 630Q627 692 578 630" fill={paint('tongue')} />
                  </g>
                )}
                {look && (
                  <path
                    d="M549 604Q627 525 713 604"
                    stroke="#0d0a14"
                    strokeWidth="25"
                    strokeLinecap="round"
                  />
                )}
              </g>
            </g>
            {stars && (
              <g stroke="#fff" strokeWidth="8" strokeLinejoin="round">
                <g className="nox-star">
                  <use href={id('spark')} x="125" y="225" fill="#ffc651" />
                  <use href={id('spark')} x="1135" y="743" fill="#86ffdc" />
                </g>
                <g className="nox-star late">
                  <use href={id('spark')} x="1111" y="206" fill="#6bf9d9" />
                  <use href={id('spark')} x="169" y="802" fill="#c194ff" />
                </g>
              </g>
            )}
            {happy && (
              <path
                className="nox-heart"
                d="M628 207Q466 105 520 44Q561-2 628 50Q703-2 739 47Q782 107 628 207"
                fill="#fa6f9c"
                stroke="#fff"
                strokeWidth="16"
              />
            )}
            {busy && (
              <g className="nox-star" fill="#69f5ce">
                {[0, 1, 2].map((i) => (
                  <circle key={i} cx={540 + i * 87} cy="220" r="25" />
                ))}
              </g>
            )}
            <g className="nox-breeze" opacity="0" strokeLinecap="round">
              {[false, true].map((mirror) => (
                <g
                  key={String(mirror)}
                  transform={mirror ? 'translate(1254 0) scale(-1 1)' : undefined}
                >
                  <path
                    className="nox-stream"
                    pathLength="1"
                    stroke="#83ffe0"
                    strokeWidth="22"
                    d="M22 750C159 674 254 759 476 747"
                  />
                  <path
                    className="nox-stream soft"
                    pathLength="1"
                    stroke="#fff"
                    strokeWidth="15"
                    d="M12 896Q186 778 457 774"
                  />
                  <path
                    className="nox-stream low"
                    pathLength="1"
                    stroke="#cca1ff"
                    strokeWidth="24"
                    d="M148 970Q223 852 417 810"
                  />
                  <g className="nox-dust">
                    <use
                      href={id('spark')}
                      fill="#96ffe4"
                      transform="translate(103 841) scale(.73)"
                    />
                    <circle cx="143" cy="659" r="15" fill="#fff" />
                    <circle cx="286" cy="903" r="19" fill="#eee3ff" />
                  </g>
                </g>
              ))}
            </g>
            {eating && (
              <g key={'morsel' + iteration} transform="translate(627 731)">
                <g className="nox-food">
                  <rect
                    x="-131"
                    y="-94"
                    width="262"
                    height="188"
                    rx="44"
                    fill={paint('glint')}
                    stroke="#baa0ff"
                    strokeWidth="9"
                  />
                  {kind === 'image' && preview ? (
                    <image
                      href={preview}
                      x="-116"
                      y="-76"
                      width="232"
                      height="152"
                      preserveAspectRatio="xMidYMid slice"
                      clipPath={paint('snap')}
                    />
                  ) : kind === 'image' ? (
                    <g>
                      <rect x="-95" y="-62" width="190" height="127" rx="16" fill="#946ae6" />
                      <path d="M-94 43L-41 0 3 31 49-18 94 29V59H-94" fill="#66f3ce" />
                      <circle cx="-43" cy="-28" r="17" fill="#fff" />
                    </g>
                  ) : kind === 'note' ? (
                    <path
                      d="M-76-33H72M-76 4H67M-76 41H9"
                      stroke="#7548d7"
                      strokeWidth="20"
                      strokeLinecap="round"
                    />
                  ) : (
                    <g
                      transform="rotate(-29)"
                      stroke="#723cdf"
                      strokeWidth="22"
                      strokeLinecap="round"
                    >
                      <path d="M-18-37h-34a37 37 0 0 0 0 74h34M18-37h34a37 37 0 0 1 0 74H18M-40 0h80" />
                    </g>
                  )}
                </g>
              </g>
            )}
          </g>
        </g>
      </g>
      <g className="nox-perch">
        <ellipse cx="627" cy="1216" rx="623" ry="43" fill={paint('shade')} />
        <rect x="0" y="1193" width="1254" height="22" rx="11" fill={paint('rim')} />
        <g transform="translate(298 1201) rotate(8) scale(1.32)">
          <use href={id('mitten')} />
        </g>
        <g transform="translate(956 1201) rotate(-8) scale(-1.32 1.32)">
          <use href={id('mitten')} />
        </g>
      </g>
    </svg>
  )
}
