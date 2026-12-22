import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value))
const art = `${import.meta.env.BASE_URL}art/`
const stops = [
  { file: 'walk-bank.webp', label: '개울 앞', description: '햇빛이 드는 흙길 너머로 푸른 개울과 징검다리가 보입니다.', focus: [755, 625] },
  { file: 'walk-creek.webp', label: '징검다리', description: '발 앞의 넓은 돌을 물결이 감싸고, 건너편 숲길 오른쪽에 2층 산장이 보입니다.', focus: [801, 640] },
  { file: 'walk-woods.webp', label: '숲길 입구', description: '고사리와 이끼가 덮인 큰 나무 사이로 흙길이 굽이집니다.', focus: [678, 595] },
] as const
const ripples = [
  [[85, 594, 75], [327, 608, 65], [452, 634, 94], [552, 671, 88], [506, 714, 64], [963, 625, 105], [1126, 655, 92], [1208, 683, 98], [1104, 726, 80], [1356, 633, 75]],
  [[68, 608, 95], [286, 647, 83], [386, 702, 99], [491, 753, 83], [369, 810, 82], [212, 839, 73], [1010, 642, 113], [1187, 682, 127], [1351, 709, 97], [1104, 758, 85], [1250, 815, 106], [1220, 879, 77]],
]
const end = stops.length
const secondsPerStop = 4.1

function ease(x: number) {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}

export default function WoodlandWalk() {
  const [failed, setFailed] = useState<number[]>([])
  const [walking, setWalking] = useState(false)
  const [progress, setProgress] = useState(0)
  const [reduced, setReduced] = useState(false)
  const [look, setLook] = useState({ x: 0, y: 0 })
  const cursor = useRef(0)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(preference.matches)
    update()
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (!walking) return
    let frame = 0
    let previous = 0
    let painted = 0
    function advance(now: number) {
      const delta = previous ? clamp((now - previous) / 1000, 0, 0.08) : 0
      previous = now
      cursor.current = Math.min(end, cursor.current + delta / secondsPerStop)
      if (now - painted >= 24 || cursor.current === end) {
        setProgress(cursor.current)
        painted = now
      }
      if (cursor.current < end) frame = requestAnimationFrame(advance)
      else setWalking(false)
    }
    frame = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(frame)
  }, [walking])

  const shot = Math.min(stops.length - 1, Math.floor(progress))
  const blend = shot === stops.length - 1 || reduced ? 0 : ease((progress - shot - 0.73) / 0.27)
  const current = blend >= 0.5 ? shot + 1 : shot
  const finished = progress >= end

  function seek(stop: number) {
    cursor.current = clamp(stop, 0, stops.length - 1)
    setProgress(cursor.current)
    setWalking(false)
    setLook({ x: 0, y: 0 })
  }

  function toggle() {
    if (cursor.current === end) seek(0)
    setWalking(!walking)
  }

  function nudge(x: number, y: number) {
    setLook(previous => ({
      x: clamp(previous.x + x, -35, 35),
      y: clamp(previous.y + y, -22, 22),
    }))
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      nudge(event.key === 'ArrowLeft' ? 12 : -12, 0)
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      seek(current + (event.key === 'ArrowUp' ? 1 : -1))
    } else if (event.code === 'Space') {
      if (!event.repeat) toggle()
    } else return
    event.preventDefault()
  }

  function beginDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || drag.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const point = drag.current
    if (point?.id !== event.pointerId) return
    nudge((event.clientX - point.x) * 0.28, (event.clientY - point.y) * 0.23)
    point.x = event.clientX
    point.y = event.clientY
  }

  return (
    <section className="absolute inset-0 overflow-hidden bg-[#28332c] text-[#fff4e7]" aria-label="1인칭 숲길 산책">
      <div
        tabIndex={0}
        role="region"
        aria-label="숲길 1인칭 시야"
        aria-describedby="walk-help"
        className="absolute inset-0 touch-none cursor-grab overflow-hidden outline-none after:pointer-events-none after:absolute after:inset-0 active:cursor-grabbing focus-visible:after:border-2 focus-visible:after:border-[#f1c7b5]"
        onKeyDown={handleKeys}
        onPointerDown={beginDrag}
        onPointerMove={moveDrag}
        onLostPointerCapture={() => { drag.current = null }}
      >
        {stops.map(({ file, description, focus: [fx, fy] }, i) => {
          const opacity = i === shot ? 1 : i === shot + 1 ? blend : 0
          const position = clamp(progress - i, 0, 1)
          const zoom = 1.065 + (reduced ? 0 : 0.095 * ease(position))
          const time = reduced ? 0 : progress * secondsPerStop
          const drift = reduced ? 0 : Math.sin(position * Math.PI * 2) * 3
          return (
            <svg key={file} className="pointer-events-none absolute inset-0 block h-full w-full" viewBox="0 0 1536 1024" preserveAspectRatio="xMidYMid slice"
              role="img" aria-hidden={i !== current ? true : undefined} aria-label={description} style={{ opacity }}>
              <g transform={`translate(${fx + look.x} ${fy + look.y + drift}) scale(${zoom}) translate(${-fx} ${-fy})`}>
                <image href={`${art}${failed.includes(i) ? 'village-woodland.webp' : file}`} width="1536" height="1024"
                  onError={() => setFailed(previous => previous.includes(i) ? previous : [...previous, i])} />
                {!failed.includes(i) && ripples[i]?.map(([x, y, length], j) => (
                  <path key={j} d={`M${x} ${y}q${length / 4} -2 ${length / 2} 0t${length / 2} 0`} fill="none" stroke="#dcecdf" strokeWidth={j % 3 === 0 ? 2.2 : 1.4} strokeLinecap="round"
                    opacity={0.05 + 0.11 * (0.5 + 0.5 * Math.sin(time * 2.3 + j * 1.9))}
                    transform={`translate(${Math.sin(time * 1.6 + j * 1.8) * 12} ${Math.cos(time * 1.1 + j) * 2})`} />
                ))}
              </g>
            </svg>
          )
        })}
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#ec659f]/20 mix-blend-soft-light" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-[#171c18]/90 via-[#171c18]/45 to-transparent px-4 pt-14 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 sm:pb-8">
          <div className="mx-auto flex max-w-5xl flex-wrap items-end justify-between gap-3 sm:gap-4">
            <div>
              <p aria-live="polite" className="mb-1 text-sm font-medium tracking-wide text-[#f1d5c1]">{failed.includes(current) ? '장면을 불러오지 못해 마을 전경을 표시합니다.' : finished ? '숲길 입구에 도착했어요' : stops[current].label}</p>
              <p id="walk-help" className="text-sm text-[#fff4e7]">드래그해 시선 옮기기 <span className="hidden sm:inline">· 위아래 방향키로 장면 이동</span></p>
            </div>
            <div className="pointer-events-auto flex w-full gap-2 sm:w-auto">
              <button onClick={() => seek(0)} className="min-h-11 flex-1 rounded-full border border-[#948678] bg-[#292c26] px-4 text-sm font-medium text-[#fff4e7] hover:bg-[#43483e] sm:flex-none">
                처음으로
              </button>
              <button onClick={toggle} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#efd5c3] px-5 text-sm font-semibold text-[#332a26] hover:bg-[#ffe6d1] sm:min-w-32 sm:flex-none">
                <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 fill-current">
                  {walking ? <path d="M4 3h3v10H4zm5 0h3v10H9z" /> : <path d="M5 2.5 13 8l-8 5.5z" />}
                </svg>
                {walking ? '잠시 멈춤' : finished ? '다시 걷기' : '걷기'}
              </button>
            </div>
            <div role="group" aria-label="산책 장면 선택" className="pointer-events-auto flex w-full flex-wrap gap-1">
              {stops.map(({ label }, i) => (
                <button key={label} onClick={() => seek(i)} aria-pressed={current === i}
                  className={`min-h-11 rounded-full border px-3 text-sm font-medium ${current === i ? 'border-[#eac5b0] bg-[#493b34] text-[#fff4e7]' : 'border-[#766b60] bg-[#242923] text-[#fff4e7] hover:bg-[#43483e]'}`}>
                  {i + 1}. {label}
                </button>
              ))}
            </div>
          </div>
        </div>
    </section>
  )
}
