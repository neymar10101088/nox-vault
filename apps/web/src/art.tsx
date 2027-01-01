import type { Preview } from '@armory/shared'
import { Box, Globe2, NotebookPen } from 'lucide-react'

import { Link2, Image as Picture, Music2 } from 'lucide-react'
export function Brand() {
  return <img className="nox-mark" alt="" src="/brand/nox.svg" width={40} height={40} />
}
export function GitHub({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 .6a11.7 11.7 0 0 0-3.7 22.8c.59.11.8-.26.8-.57v-2.17c-3.25.71-3.94-1.38-3.94-1.38-.53-1.35-1.3-1.71-1.3-1.71-1.06-.72.08-.71.08-.71 1.17.08 1.79 1.2 1.79 1.2 1.04 1.79 2.74 1.27 3.41.97.11-.75.41-1.27.75-1.56-2.6-.3-5.33-1.3-5.33-5.78 0-1.28.46-2.32 1.2-3.14-.12-.3-.52-1.49.12-3.1 0 0 .99-.32 3.22 1.2a11.2 11.2 0 0 1 5.85 0c2.24-1.52 3.22-1.2 3.22-1.2.65 1.61.24 2.8.12 3.1.75.82 1.2 1.86 1.2 3.14 0 4.49-2.73 5.48-5.34 5.77.42.36.8 1.08.8 2.17v3.2c0 .32.2.7.8.58A11.7 11.7 0 0 0 12 .6Z" />
    </svg>
  )
}

export function ProjectLogo({ entry }: { entry: Pick<Preview, 'name' | 'url' | 'kind' | 'id'> }) {
  const key = entry.url?.toLowerCase() || ''
  if (key.endsWith('github.com/firecrawl/firecrawl'))
    return (
      <span className="project-logo fire" aria-hidden="true">
        <svg viewBox="0 0 40 40">
          <path
            fill="#ff571e"
            d="M19 2h4v4h4v5h4v6h3v4h3v10h-4v4h-6v3H13v-3H7v-4H3V20h4v-5h4V9h3v6h3v-5h2Z"
          />
          <path fill="#ff8e32" d="M12 17v6h4v-4h4v-5h3V9h2v11h5v8h3v3h-4v4H13v-3H7v-9h2v-6Z" />
          <path fill="#ffda61" d="M21 21h4v5h3v6h-4v4h-8v-3h-3v-7h3v3h3v-5h2Z" />
        </svg>
      </span>
    )
  if (key.endsWith('github.com/microsoft/playwright'))
    return (
      <span className="project-logo playwright" aria-hidden="true">
        <svg viewBox="0 0 48 48">
          <g transform="rotate(13 16 27)">
            <path fill="#e64c3c" d="M3 11Q14 17 28 13L28 24Q27 38 16 43Q4 40 3 27Z" />
            <path fill="#b6332b" d="M16 15q6 0 12-2v11q-1 14-12 19Z" />
            <path
              fill="white"
              d="M6 22q3-5 8 0-4 4-8 0m12 0q4-5 8 0-4 4-8 0M9 34q6-11 14 0-6-4-14 0"
            />
          </g>
          <g transform="rotate(-13 31 20)">
            <path fill="#35b64b" d="M15 4Q31 11 46 4L46 20Q45 34 31 39Q17 35 15 19Z" />
            <path fill="#229b3e" d="M31 8q9 0 15-4v16q-1 14-15 19Z" />
            <path
              fill="white"
              d="M18 17q5-6 11 0-6 4-11 0m15 0q5-6 10 0-5 4-10 0M21 24q10 5 20 0-10 15-20 0"
            />
          </g>
        </svg>
      </span>
    )
  if (key.endsWith('github.com/microsoft/markitdown'))
    return (
      <span className="project-logo markdown" aria-hidden="true">
        <svg
          viewBox="0 0 40 40"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinejoin="round"
        >
          <rect x="2.5" y="8" width="35" height="24" rx="3.5" />
          <path d="M8 26V14h.5l5.7 7.4L20 14h.5v12M29 13v12m-4.5-4.5L29 25l4.5-4.5" />
        </svg>
      </span>
    )
  if (key === 'https://v0.dev/' || key === 'https://v0.app/')
    return (
      <span className="project-logo v0" aria-hidden="true">
        <svg
          viewBox="0 0 40 40"
          stroke="white"
          fill="none"
          strokeWidth="3.5"
          strokeLinejoin="round"
        >
          <path d="m3 13 11 14V13m6 0h12q4 0 4 4v10M20 13v10q0 4 4 4h12M20 27l15-14" />
        </svg>
      </span>
    )
  if (entry.id === 'demo-autogpt-lite')
    return (
      <span className="project-logo broken">
        <GitHub size={27} />
      </span>
    )
  if (entry.kind === 'x') return <span className="project-logo v0">𝕏</span>
  if (entry.kind === 'text')
    return (
      <span className="project-logo note">
        <NotebookPen size={23} />
      </span>
    )
  const letter = entry.name.trim().slice(0, 1).toUpperCase()
  return (
    <span className={'project-logo generic hue-' + (entry.id.charCodeAt(0) % 5)}>
      {letter || (entry.kind === 'github' ? <Box /> : <Globe2 />)}
    </span>
  )
}

export function NoxScene() {
  return (
    <div className="nox-scene" aria-hidden="true">
      <svg className="nox-orbit" viewBox="0 0 520 256" fill="none" preserveAspectRatio="none">
        <ellipse
          cx="303"
          cy="157"
          rx="247"
          ry="77"
          transform="rotate(-17 303 157)"
          stroke="currentColor"
          strokeWidth="1.2"
        />
        <ellipse
          cx="310"
          cy="135"
          rx="261"
          ry="102"
          transform="rotate(20 310 135)"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="3 7"
        />
        <path
          d="M102 32Q105 47 119 49Q105 51 102 67Q99 51 85 49Q99 47 102 32M121 157Q123 169 135 171Q123 173 121 185Q119 173 107 171Q119 169 121 157M465 84Q469 105 485 107Q468 111 465 130Q461 110 446 107Q461 103 465 84"
          fill="white"
        />
        <circle cx="179" cy="34" r="5.5" fill="#8cfae3" />
        <circle cx="87" cy="220" r="4" fill="#a867ec" />
        <circle cx="470" cy="191" r="6.5" stroke="white" strokeWidth="2.2" />
      </svg>
      <div className="nox-photo">
        <img className="day-cat" src="/brand/portrait.png" alt="" draggable={false} />
        <img className="night-cat" src="/brand/mascot.png" alt="" draggable={false} />
      </div>
      <div className="nox-token chain">
        <Link2 size={26} strokeWidth={2.45} />
      </div>
      <div className="nox-token snap">
        <Picture size={20} strokeWidth={2.25} />
      </div>
      <Music2 className="nox-note" size={23} strokeWidth={2.7} />
    </div>
  )
}
