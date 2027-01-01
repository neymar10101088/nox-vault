// The same clock drives the jaw, the face and the food. A drop continues the
// inhalation already in flight, even if it lands on the first drag frame.
export const biteDuration = (motion = true) => (motion ? 1560 : 380)
export type BitePhase = 'rest' | 'hungry' | 'eating'
interface Pose {
  wide: number
  open: number
  nod: number
  puff: number
  wind: number
}
const rest: Pose = { wide: 0, open: 0, nod: 0, puff: 0, wind: 0 }
const clamp = (t: number) => Math.max(0, Math.min(1, t))
function ease(t: number, a: number, b: number) {
  const x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
function bell(t: number, a: number, b: number, c: number) {
  return ease(t, a, b) * (1 - ease(t, b, c))
}
export function biteClock() {
  let start = 0,
    drop = 0,
    changed = -Infinity
  let phase: BitePhase = 'rest'
  let from = rest
  function sample(now: number): Pose {
    if (
      (phase === 'rest' && now - changed >= 310) ||
      (phase === 'eating' && now - drop >= biteDuration())
    )
      return rest
    const t = now - start
    const bite = phase === 'eating' ? now - drop : -1
    const enter = ease(t, 0, 210)
    const relax = phase === 'rest' ? 1 - ease(now - changed, 0, 310) : 1 - enter
    const impulse = phase === 'rest' ? 0 : 1 - relax * clamp(from.open + from.wide)
    const close = 1 - ease(bite, 950, 1320)
    const breath = ease(t, 500, 820) * Math.sin(((t - 530) * Math.PI) / 560)
    const pull = bell(bite, 420, 800, 1110)
    const wide = ease(t, 48, 474) + 0.047 * bell(t, 320, 467, 655) + 0.024 * breath + 0.067 * pull
    const open = ease(t, 92, 567) + 0.055 * bell(t, 419, 552, 770) - 0.028 * breath + 0.083 * pull
    const nod =
      21 * bell(t, 0, 123, 290) -
      (30 * ease(t, 140, 555) + 8 * breath + 24 * pull) * close +
      39 * bell(bite, 1050, 1270, 1440) -
      12 * bell(bite, 1310, 1440, 1560)
    return {
      wide: from.wide * relax + impulse * wide * (1 - ease(bite, 1000, 1385)),
      open: from.open * relax + impulse * open * close,
      nod: from.nod * relax + impulse * nod,
      puff: from.puff * relax + impulse * bell(bite, 1060, 1260, 1520),
      wind: from.wind * relax + impulse * ease(t, 260, 590) * (1 - ease(bite, 826, 1070)),
    }
  }
  return {
    set(next: BitePhase, now: number) {
      if (next !== 'rest' && (phase === 'rest' || phase === 'eating')) {
        from = sample(now)
        start = now
      }
      if (next === 'rest') from = sample(now)
      if (next === 'eating') drop = now
      changed = now
      phase = next
    },
    sample,
    playing(now: number) {
      return phase === 'hungry' || now - changed < (phase === 'eating' ? biteDuration() : 310)
    },
  }
}

// Paint only during a reaction. The upper lip stays beneath the nose while the
// corners spread ahead of the chin. Tongue and teeth have separate anchors.
export function bitePainter(svg: SVGSVGElement) {
  const part = (name: string) => svg.querySelector<SVGElement>('.nox-' + name)!
  const face = part('face'),
    jaw = part('jaw'),
    mouth = part('mouth')
  const lips = part('lips'),
    teeth = part('teeth'),
    tongue = part('tongue')
  const breeze = part('breeze'),
    blush = part('flush'),
    gulp = part('gulp')
  const pupils = svg.querySelectorAll<SVGElement>('.nox-pupil')
  const transform = (el: SVGElement, v: string) => el.setAttribute('transform', v)
  const alpha = (el: SVGElement, v: number) => el.setAttribute('opacity', String(clamp(v)))
  return ({ wide, open, nod, puff, wind }: Pose) => {
    const top = 578 - 4 * open
    const height = 10 + 415 * open
    const w = 67 + 219 * wide
    const mid = top + height * (0.16 + 0.27 * open)
    const bottom = top + height
    const side = mid + (bottom - mid) * 0.6
    const arch = top - 12 * (1 - open)
    jaw.setAttribute(
      'd',
      `M627 ${top}
      C${627 + w * 0.53} ${arch} ${627 + w} ${arch} ${627 + w} ${mid}
      C${627 + w} ${side} ${627 + w * 0.57} ${bottom} 627 ${bottom}
      C${627 - w * 0.57} ${bottom} ${627 - w} ${side} ${627 - w} ${mid}
      C${627 - w} ${arch} ${627 - w * 0.53} ${arch} 627 ${top}Z`,
    )
    alpha(mouth, ease(open, 0.005, 0.11))
    alpha(lips, ease(open, 0.14, 0.58))
    alpha(blush, 0.8 * wide + puff)
    alpha(breeze, wind)
    transform(
      face,
      `translate(627 ${530 + nod}) scale(${1 + 0.038 * wide + 0.086 * puff} ${1 + 0.026 * open - 0.038 * puff}) translate(-627 -530)`,
    )
    transform(
      gulp,
      `translate(627 1150) scale(${1 + 0.026 * puff} ${1 + 0.021 * open - 0.038 * puff}) translate(-627 -1150)`,
    )
    transform(teeth, `translate(627 ${top}) scale(${w / 286} ${open}) translate(-627 -567)`)
    transform(
      tongue,
      `translate(627 ${bottom}) scale(${w / 286} ${open * (1 - 0.055 * wind)}) translate(-627 -988)`,
    )
    for (const eye of pupils) {
      const x = Number(eye.dataset.x)
      transform(
        eye,
        `translate(${x} ${481 + open * 6}) scale(${1 - 0.17 * open}) translate(${-x} -481)`,
      )
    }
  }
}
