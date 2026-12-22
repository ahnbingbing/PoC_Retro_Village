import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { createWoodland } from './woodlandScene'

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value))
const photos = `${import.meta.env.BASE_URL}art/village-woodland.webp`
const labelFor = (progress: number) => progress < 0.18 ? '개울 앞' : progress < 0.36 ? '징검다리' : progress < 0.62 ? '마을 어귀' : '숲속 산책길'
const grain = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="156" height="156" viewBox="0 0 156 156"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".81" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="156" height="156" filter="url(#g)"/></svg>')}")`

export default function RetroWalk() {
  const surface = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const [walking, setWalking] = useState(false)
  const [finished, setFinished] = useState(false)
  const [location, setLocation] = useState('개울 앞')
  const [retro, setRetro] = useState(true)
  const motion = useRef({ progress: 0, yaw: 0, pitch: 0, walking: false, idle: 0 })
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)

  useEffect(() => {
    const element = surface.current
    if (!element) return
    let world: ReturnType<typeof createWoodland>
    try {
      world = createWoodland(element)
    } catch {
      setFailed(true)
      return
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const state = motion.current
    let prior = 0
    let request = 0
    let lastProgress = -1
    let lastYaw = 0
    let lastPitch = 0
    let wasWalking = false
    let clock = 0

    const render = () => {
      const bob = state.walking && !reduced.matches ? Math.sin(state.progress * world.distance * 12) * 0.028 : 0
      world.draw(state.progress, state.yaw, state.pitch, bob, clock, state.walking && !reduced.matches)
    }
    function frame(now: number) {
      const delta = prior ? clamp((now - prior) / 1000, 0, 0.055) : 0
      prior = now
      if (state.walking) {
        // Glassy water stays still when the camera is paused or motion is reduced.
        if (!reduced.matches) clock += delta
        state.progress = clamp(state.progress + delta * 1.95 / world.distance, 0, 1)
        state.idle += delta
        if (state.idle > 1.1) {
          state.yaw *= 1 - delta * 1.3
          state.pitch *= 1 - delta * 1.3
        }
        if (state.progress === 1) {
          state.walking = false
          setWalking(false)
          setFinished(true)
        }
      }
      if (state.progress !== lastProgress || state.yaw !== lastYaw || state.pitch !== lastPitch || wasWalking !== state.walking) {
        render()
        if (state.progress !== lastProgress) setLocation(labelFor(state.progress))
        lastProgress = state.progress
        lastYaw = state.yaw
        lastPitch = state.pitch
        wasWalking = state.walking
      }
      request = requestAnimationFrame(frame)
    }
    const observer = new ResizeObserver(() => {
      world.resize()
      render()
    })
    observer.observe(element)
    world.resize()
    render()
    request = requestAnimationFrame(frame)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(request)
      world.dispose()
    }
  }, [])

  function reset() {
    Object.assign(motion.current, { progress: 0, yaw: 0, pitch: 0, walking: false, idle: 0 })
    setWalking(false)
    setFinished(false)
  }

  function toggle() {
    if (failed) return
    const state = motion.current
    if (state.progress === 1) reset()
    state.walking = !state.walking
    state.idle = 0
    setWalking(state.walking)
  }

  function look(x: number, y: number) {
    const state = motion.current
    state.yaw = clamp(state.yaw + x, -1.36, 1.36)
    state.pitch = clamp(state.pitch + y, -1.58, 0.48)
    state.idle = 0
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (failed) return
    const state = motion.current
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      look(event.key === 'ArrowLeft' ? -0.13 : 0.13, 0)
    } else if (event.shiftKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      look(0, event.key === 'ArrowUp' ? 0.18 : -0.18)
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      state.walking = false
      state.progress = clamp(state.progress + (event.key === 'ArrowUp' ? 0.018 : -0.018), 0, 1)
      setWalking(false)
      setFinished(state.progress === 1)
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
    look((point.x - event.clientX) * 0.006, (event.clientY - point.y) * 0.005)
    point.x = event.clientX
    point.y = event.clientY
  }

  return (
    <section className="absolute inset-0 isolate overflow-hidden bg-[#28332c] text-[#fff4e7]" aria-label="3D 숲길 산책">
      <div
        ref={surface}
        tabIndex={failed ? undefined : 0}
        role="region"
        aria-label="숲길 1인칭 시야"
        aria-describedby="walk-help"
        className={`absolute inset-0 touch-none cursor-grab outline-none active:cursor-grabbing focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#f1c7b5] ${retro ? 'contrast-[.94] saturate-[.84] sepia-[.10]' : ''}`}
        onKeyDown={handleKeys}
        onPointerDown={beginDrag}
        onPointerMove={moveDrag}
        onLostPointerCapture={() => { drag.current = null }}
      />
      {retro && !failed && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[#db88a1]/24 mix-blend-soft-light" />
          <div className="absolute inset-0 opacity-[.13] mix-blend-overlay" style={{ backgroundImage: grain }} />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_44%,transparent_51%,#32283a30_100%)]" />
        </div>
      )}
      {failed ? (
        <div className="absolute inset-0 grid place-items-center bg-cover bg-center px-5" style={{ backgroundImage: `url("${photos}")` }}>
          <p className="rounded-xl bg-[#272c27] px-5 py-4 text-center text-sm">이 기기에서는 3D 산책을 열 수 없어요. 위의 ‘그림 산책’으로 같은 길을 둘러볼 수 있습니다.</p>
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-[#171c18]/90 to-transparent px-4 pt-16 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 sm:pb-8">
          <div className="mx-auto flex max-w-5xl flex-wrap items-end justify-between gap-4">
            <div>
              <p aria-live="polite" className="mb-1 text-sm font-medium tracking-wide text-[#f1d5c1]">{finished ? '숲길 안쪽에 도착했어요' : location}</p>
              <p id="walk-help" className="text-sm text-[#fff4e7]">드래그로 둘러보기 <span className="hidden sm:inline">· Shift + ↓로 발 보기</span></p>
            </div>
            <div className="pointer-events-auto flex w-full gap-2 sm:w-auto">
              <button aria-pressed={retro} onClick={() => setRetro(on => !on)}
                className={`min-h-11 flex-1 whitespace-nowrap rounded-full border px-3 text-sm font-medium text-[#fff4e7] sm:flex-none sm:px-4 ${retro ? 'border-[#e5bea8] bg-[#584239] hover:bg-[#6a5044]' : 'border-[#948678] bg-[#292c26] hover:bg-[#43483e]'}`}>
                레트로 필터
              </button>
              <button onClick={reset} className="min-h-11 flex-1 whitespace-nowrap rounded-full border border-[#948678] bg-[#292c26] px-3 text-sm font-medium text-[#fff4e7] hover:bg-[#43483e] sm:flex-none sm:px-4">
                처음으로
              </button>
              <button onClick={toggle} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#efd5c3] px-3 text-sm font-semibold text-[#332a26] hover:bg-[#ffe6d1] sm:min-w-32 sm:flex-none sm:px-5">
                <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 fill-current">
                  {walking ? <path d="M4 3h3v10H4zm5 0h3v10H9z" /> : <path d="M5 2.5 13 8l-8 5.5z" />}
                </svg>
                {walking ? '잠시 멈춤' : finished ? '다시 걷기' : '걷기'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
