import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { createWoodland } from './woodlandScene'
import VillageMap, { MapIcon, mapButtonClass } from './VillageMap'
import type { GuideStage, TrailLocation } from './woodlandGuide'
import GinkgoMotion from './GinkgoMotion'

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value))
const photos = `${import.meta.env.BASE_URL}art/village-woodland.webp`
const originalArtwork = `${import.meta.env.BASE_URL}art/ginkgo-walk-original.png`
const defaultIllustrationMode = false
const grain = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="156" height="156" viewBox="0 0 156 156"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".81" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="156" height="156" filter="url(#g)"/></svg>')}")`
const memoryPrompt = '올해 혼자라고 느꼈던 순간, 너는 어떤 모습이었어?'
const visitKey = 'woodland-first-walk-completed'
const pebbleKey = 'woodland-pebble-picked-up'
const instructions = {
  keyboard: '엔터를 눌러 봐. 손으로 주울 수 있어.',
  mouse: '조약돌을 한 번 클릭해 봐.',
  touch: '조약돌을 톡 눌러 봐.',
} as const
type Input = keyof typeof instructions

function hasVisited() {
  try { return sessionStorage.getItem(visitKey) === '1' } catch { return false }
}

function hasPickedUpPebble() {
  try { return sessionStorage.getItem(pebbleKey) === '1' } catch { return false }
}

export default function RetroWalk() {
  const surface = useRef<HTMLDivElement>(null)
  const worldRef = useRef<ReturnType<typeof createWoodland> | null>(null)
  const mapButton = useRef<HTMLButtonElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const memoryDialog = useRef<HTMLDialogElement>(null)
  const [failed, setFailed] = useState(false)
  const [artworkFailed, setArtworkFailed] = useState(false)
  const [walking, setWalking] = useState(false)
  const [retro, setRetro] = useState(!defaultIllustrationMode)
  const [illustration, setIllustration] = useState(defaultIllustrationMode)
  const illustrationMode = useRef(defaultIllustrationMode)
  const [stage, setStage] = useState<GuideStage>('intro')
  const [cue, setCue] = useState(false)
  const [returning, setReturning] = useState(hasVisited)
  const [input, setInput] = useState<Input>(() => window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse')
  const [map, setMap] = useState<TrailLocation | null>(null)
  const [menu, setMenu] = useState(false)
  const [help, setHelp] = useState(false)
  const motion = useRef({ progress: 0, destination: 0, yaw: 0, pitch: 0, walking: false, idle: 0, stage: 'intro' as GuideStage, elapsed: 0, mapOpen: false, returning, pebbleTaken: hasPickedUpPebble() })
  const drag = useRef<{ id: number; x: number; y: number; startX: number; startY: number; moved: boolean } | null>(null)
  const lastAction = useRef(-Infinity)

  function transition(next: GuideStage) {
    const current = motion.current
    current.stage = next
    current.elapsed = 0
    setStage(next)
    setCue(false)
  }

  function walk(enabled: boolean) {
    motion.current.walking = enabled
    motion.current.idle = 0
    if (!enabled) motion.current.destination = motion.current.progress
    setWalking(enabled)
  }

  function arrive() {
    const state = motion.current
    if (state.stage !== 'approach' && state.stage !== 'onward') return
    if (state.stage === 'approach' && (state.returning || state.pebbleTaken)) {
      walk(false)
      transition('onward')
      return
    }
    walk(false)
    if (state.stage === 'approach') transition('notice')
    else {
      transition('memory')
      try { sessionStorage.setItem(visitKey, '1') } catch { /* Keeps the demo usable with blocked storage. */ }
    }
  }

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
    worldRef.current = world
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const state = motion.current
    let prior = 0
    let request = 0
    let clock = 0
    let lastDraw = -Infinity

    const render = () => {
      const bob = state.walking && !reduced.matches ? Math.sin(state.progress * world.distance * 12) * 0.028 : 0
      world.draw(state.progress, state.yaw, state.pitch, bob, clock, state.walking && !reduced.matches, {
        stage: state.stage, elapsed: state.elapsed, time: clock, reduced: reduced.matches, pebbleTaken: state.pebbleTaken, moving: state.walking,
      }, illustrationMode.current)
    }
    function frame(now: number) {
      const delta = prior ? clamp((now - prior) / 1000, 0, 0.16) : 0
      prior = now
      if (!state.mapOpen && state.stage !== 'reflect') {
        if (!reduced.matches) clock += delta
        state.elapsed += delta
        if (state.walking) {
          const end = state.stage === 'approach' ? world.tutorialStop : 1
          const remaining = state.destination - state.progress
          const step = delta * 1.95 / world.distance
          state.progress = Math.abs(remaining) <= step ? state.destination : state.progress + Math.sign(remaining) * step
          state.idle += delta
          if (state.idle > 1.1) {
            state.yaw *= 1 - delta * 1.3
            state.pitch *= 1 - delta * 1.3
          }
          if (state.progress >= end) arrive()
          else if (Math.abs(state.progress - state.destination) < 0.00001) walk(false)
        }
        if (state.stage === 'notice' && state.elapsed > 1.45) transition('pebble')
        if ((state.stage === 'pebble' || state.stage === 'inspect') && state.elapsed > 0.85) setCue(true)
        if (state.stage === 'inspect' && state.elapsed > 3.10) {
          transition('onward')
        }
        if (now - lastDraw >= (state.walking || drag.current ? 0 : 32)) {
          render()
          lastDraw = now
        }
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
      worldRef.current = null
    }
  }, [])

  function reset() {
    const returningNow = hasVisited() || motion.current.stage === 'memory' || motion.current.stage === 'reflect'
    Object.assign(motion.current, { progress: 0, destination: 0, yaw: 0, pitch: 0, returning: returningNow })
    setReturning(returningNow)
    transition('intro')
    walk(false)
    setMenu(false)
    surface.current?.focus()
  }

  function useAction(skip = false) {
    if (failed || !worldRef.current || motion.current.mapOpen || performance.now() - lastAction.current < 340) return
    const state = motion.current
    lastAction.current = performance.now()
    if (state.stage === 'approach' || state.stage === 'onward') {
      if (state.walking) walk(false)
    } else if (state.stage === 'pebble') {
      if (!skip) {
        state.pebbleTaken = true
        try { sessionStorage.setItem(pebbleKey, '1') } catch { /* The scene still remembers for this run. */ }
      }
      transition(skip ? 'onward' : 'inspect')
    } else if (state.stage === 'memory') {
      transition('reflect')
    }
  }

  function moveAlongTrail(meters: number, inputKind: Input) {
    const world = worldRef.current
    const current = motion.current
    if (failed || menu || !world || current.mapOpen) return
    setInput(inputKind)
    if (current.stage === 'intro' && meters > 0) transition('approach')
    if (current.stage !== 'approach' && current.stage !== 'onward') return
    const limit = current.stage === 'approach' ? world.tutorialStop : 1
    current.destination = clamp(current.progress + meters / world.distance, 0, limit)
    if (Math.abs(current.destination - current.progress) > 0.00001) walk(true)
  }

  useEffect(() => {
    if (stage === 'reflect') memoryDialog.current?.showModal()
  }, [stage])

  function look(x: number, y: number) {
    const state = motion.current
    state.yaw = clamp(state.yaw + x, illustrationMode.current ? -.88 : -1.36, illustrationMode.current ? .88 : 1.36)
    state.pitch = clamp(state.pitch + y, illustrationMode.current ? -.82 : -1.58, .48)
    state.idle = 0
  }

  useEffect(() => {
    const handleKeys = (event: KeyboardEvent) => {
      if (failed || map || menu || stage === 'reflect') return
      const current = motion.current
      if ((event.code === 'Space' || event.key === 'Enter') && event.repeat) {
        event.preventDefault()
        return
      }
      const onInteractive = event.target instanceof Element && event.target.closest('button,textarea,input,summary,[contenteditable]')
      if (onInteractive && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        look(event.key === 'ArrowLeft' ? -0.13 : 0.13, 0)
      } else if (event.shiftKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        look(0, event.key === 'ArrowUp' ? 0.18 : -0.18)
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        setInput('keyboard')
        if (event.key === 'ArrowUp' && current.stage === 'pebble' && !event.repeat) useAction(true)
        else moveAlongTrail(event.key === 'ArrowUp' ? 1.02 : -1.02, 'keyboard')
      } else if (event.code === 'Space' || event.key === 'Enter') {
        setInput('keyboard')
        useAction()
      } else return
      event.preventDefault()
    }
    window.addEventListener('keydown', handleKeys)
    return () => window.removeEventListener('keydown', handleKeys)
  })

  function beginDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || drag.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false }
    setInput(event.pointerType === 'touch' ? 'touch' : 'mouse')
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const point = drag.current
    if (point?.id !== event.pointerId) return
    if (!point.moved && Math.hypot(point.startX - event.clientX, point.startY - event.clientY) < 7) return
    point.moved = true
    look((point.x - event.clientX) * 0.006, (event.clientY - point.y) * 0.005)
    point.x = event.clientX
    point.y = event.clientY
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const point = drag.current
    if (point?.id !== event.pointerId) return
    drag.current = null
    if (point.moved || Math.hypot(point.startX - event.clientX, point.startY - event.clientY) >= 7) return
    if (motion.current.stage === 'pebble') {
      if (worldRef.current?.hitsPebble(event.clientX, event.clientY)) useAction()
      return
    }
    if (event.clientY < event.currentTarget.getBoundingClientRect().top + event.currentTarget.clientHeight * 0.42) return
    moveAlongTrail(2.65, event.pointerType === 'touch' ? 'touch' : 'mouse')
  }

  function openMap() {
    const current = motion.current
    if (!worldRef.current || current.stage === 'reflect') return
    walk(false)
    current.mapOpen = true
    setMenu(false)
    setMap(worldRef.current.location(current.progress))
  }

  function closeMap() {
    motion.current.mapOpen = false
    lastAction.current = performance.now()
    setMap(null)
    requestAnimationFrame(() => mapButton.current?.focus())
  }

  function closeMemory() {
    transition('memory')
    requestAnimationFrame(() => surface.current?.focus())
  }

  const speech = stage === 'intro' ? returning ? '또 왔구나. 같이 걸을래?' : '나를 따라와 볼래?'
    : stage === 'notice' ? '잠깐, 저기 반짝이는 거 보여?'
    : stage === 'pebble' ? cue ? instructions[input] : '예쁜 조약돌이네.'
    : stage === 'inspect' && cue ? '물에 젖으니까 줄무늬가 보이네.'
    : stage === 'approach' && walking ? '저 돌다리 너머에 내가 좋아하는 자리가 있어.'
    : stage === 'memory' ? `여기서 잠깐 쉬자. ${memoryPrompt}` : null
  const canAdvance = stage === 'intro' || stage === 'approach' || stage === 'onward'
  const paintedIntro = illustration && stage === 'intro' && !artworkFailed
  const action = stage === 'pebble' ? '줍기' : stage === 'memory' ? '기억 꺼내기' : walking ? '멈추기' : null

  return (
    <section className="absolute inset-0 isolate overflow-hidden bg-[#28332c] text-[#fff4e7]" aria-label={illustration ? '2.5D 원화 숲길 산책' : '3D 숲길 산책'}>
      <div
        ref={surface}
        tabIndex={failed || paintedIntro ? undefined : 0}
        role="region"
        aria-label="숲길 1인칭 시야"
        aria-describedby="walk-help"
        className={`absolute inset-0 touch-none cursor-grab outline-none active:cursor-grabbing focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#f1c7b5] ${retro ? 'contrast-[.94] saturate-[.84] sepia-[.10]' : ''}`}
        onPointerDown={beginDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onLostPointerCapture={() => { drag.current = null }}
      />
      {retro && !failed && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[#db88a1]/24 mix-blend-soft-light" />
          <div className="absolute inset-0 opacity-[.13] mix-blend-overlay" style={{ backgroundImage: grain }} />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_44%,transparent_51%,#32283a30_100%)]" />
        </div>
      )}
      <p id="walk-help" className="sr-only">위아래 방향키로 앞뒤로 걷거나 화면 아래의 길을 클릭해 앞으로 가요. 드래그나 좌우 방향키로 둘러보고, Shift + 위아래 방향키로 시선 높이를 바꿔요.</p>
      {paintedIntro && (
        <div className="absolute inset-0 z-10 grid place-items-center overflow-hidden bg-[#292a22]">
          <div aria-hidden="true" className="pointer-events-none absolute -inset-12 bg-cover bg-center blur-[35px]"
            style={{ backgroundImage: `url("${originalArtwork}")` }} />
          <div className="relative aspect-[1672/941] w-[min(100%,177.68svh)]">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-full h-full origin-center -scale-y-100 bg-cover bg-top blur-[14px] [mask-image:linear-gradient(to_bottom,black,transparent_57%)]"
              style={{ backgroundImage: `url("${originalArtwork}")` }} />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full h-full origin-center -scale-y-100 bg-cover bg-bottom blur-[14px] [mask-image:linear-gradient(to_top,black,transparent_57%)]"
              style={{ backgroundImage: `url("${originalArtwork}")` }} />
            <img src={originalArtwork} alt="은행잎이 드리운 숲, 왼쪽 돌담 위의 은행이와 오른쪽 개울과 유리 건물이 그려진 원화" width={1672} height={941}
              draggable={false} onError={() => setArtworkFailed(true)} className="relative block size-full" />
            <GinkgoMotion src={originalArtwork} paused={!!map} />
            {!failed && <>
              <button ref={mapButton} type="button" aria-label="마을 지도" aria-haspopup="dialog" onClick={openMap}
                className="absolute left-[95.87%] top-[7.01%] size-[5.1%] min-h-11 min-w-11 -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff2d9]"
                style={{ width: '5.1%', height: '9.1%', left: 'min(95.87%, calc(100% - 22px))', top: 'max(7.01%, 22px)' }} />
              <button type="button" aria-label="나를 따라와 볼래? 앞으로 걷기" aria-keyshortcuts="ArrowUp"
                onClick={event => {
                  moveAlongTrail(2.65, event.detail === 0 ? 'keyboard' : window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse')
                  requestAnimationFrame(() => surface.current?.focus())
                }}
                className="absolute left-1/2 top-[90.75%] h-[9%] min-h-11 w-[38%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff2d9]" />
            </>}
            {failed && <p className="absolute inset-x-3 top-full mt-3 rounded-xl bg-[#272c27] px-4 py-3 text-center text-sm">걷기 모드에는 WebGL이 필요해요.</p>}
          </div>
        </div>
      )}
      {failed && !paintedIntro ? (
        <div className="absolute inset-0 grid place-items-center bg-cover bg-center px-5" style={{ backgroundImage: `url("${photos}")` }}>
          <p className="rounded-xl bg-[#272c27] px-5 py-4 text-center text-sm">고양이와 함께 걷는 장면에는 WebGL이 필요해요. 지원하는 브라우저에서 다시 열어 주세요.</p>
        </div>
      ) : !failed && (
        <>
          {!paintedIntro && <div className="absolute top-4 left-4 z-20 sm:top-7 sm:left-8"
            onKeyDown={event => { if (event.key === 'Escape' && menu) { setMenu(false); menuButton.current?.focus() } }}>
            <button ref={menuButton} type="button" aria-label="산책 메뉴" aria-expanded={menu} aria-controls="walk-menu"
              onClick={() => { setMenu(!menu); setHelp(false) }}
              className="grid size-11 place-items-center rounded-full border border-[#91836c] bg-[#272e25] shadow-lg hover:bg-[#3b4637]">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>
            </button>
            {menu && <div id="walk-menu" className="mt-2 grid w-[min(15rem,calc(100vw-2rem))] rounded-2xl border border-[#8a806a] bg-[#272e25] p-1.5 text-sm shadow-xl">
              <button type="button" aria-pressed={illustration} className="flex min-h-11 items-center justify-between rounded-xl px-3 text-left hover:bg-[#404d3e]"
                onClick={() => {
                  illustrationMode.current = !illustrationMode.current
                  setIllustration(illustrationMode.current)
                  Object.assign(motion.current, { yaw: 0, pitch: 0 })
                  setMenu(false)
                  menuButton.current?.focus()
                }}>2.5D 원화 배경 <span>{illustration ? '켜짐' : '꺼짐'}</span></button>
              <button type="button" aria-pressed={retro} className="flex min-h-11 items-center justify-between rounded-xl px-3 text-left hover:bg-[#404d3e]" onClick={() => setRetro(on => !on)}>레트로 필터 <span>{retro ? '켜짐' : '꺼짐'}</span></button>
              <button type="button" className="min-h-11 rounded-xl px-3 text-left hover:bg-[#404d3e]" onClick={reset}>처음으로</button>
              <button type="button" aria-expanded={help} className="min-h-11 rounded-xl px-3 text-left hover:bg-[#404d3e]" onClick={() => setHelp(!help)}>조작 도움말</button>
              {help && <p className="px-3 pt-1 pb-3 leading-relaxed text-[#f5e7d0]">↑/↓로 앞뒤로 걷거나 화면 아래의 길을 눌러 앞으로 가요. 드래그로 둘러보고, Shift + ↑/↓로 위아래를 봐요.</p>}
            </div>}
          </div>}
          {!paintedIntro && stage !== 'reflect' && <button ref={mapButton} type="button" aria-label="마을 지도" aria-haspopup="dialog"
            onClick={openMap} className={`${mapButtonClass} border-[#91836c] bg-[#272e25] text-[#faebd0] hover:bg-[#3b4637]`}><MapIcon /></button>}
          {!paintedIntro && !map && stage !== 'reflect' && <>
            <div className={`absolute left-4 max-w-[min(16rem,calc(100vw-2rem))] sm:left-8 sm:max-w-80 ${stage === 'intro' || stage === 'approach' ? 'top-[27%]' : 'top-[32%]'}`} aria-live="polite">
              {speech && <p className="pointer-events-none rounded-[14px] rounded-bl-sm border border-[#b4a886]/65 bg-[#272e25]/95 px-3.5 py-2.5 text-sm leading-relaxed text-[#fff1d7] shadow-md sm:text-base">{speech}</p>}
              {stage === 'pebble' && <button type="button" onClick={() => useAction(true)} className="mt-1 min-h-11 rounded-xl bg-[#272e25]/95 px-3 text-sm text-[#fff1d7] underline underline-offset-4 hover:bg-[#3b4637]">그냥 지나가기</button>}
            </div>
            {(action || canAdvance) && <div className="pointer-events-none absolute inset-x-0 bottom-[max(1.2rem,calc(env(safe-area-inset-bottom)+0.75rem))] flex justify-center px-4 sm:bottom-8">
              {!action ? <button type="button" aria-label="앞으로 걷기" aria-keyshortcuts="ArrowUp"
                onClick={event => moveAlongTrail(2.65, event.detail === 0 ? 'keyboard' : window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse')}
                className="pointer-events-auto grid size-11 place-items-center rounded-full border border-[#f4e0ba] bg-[#272e25]/95 text-[#ffedc8] shadow-lg hover:bg-[#465142] focus-visible:outline-[#fff2d9]">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m5.5 12 6.5-6.5 6.5 6.5M12 6v13" /></svg>
              </button> :
              <button type="button" aria-keyshortcuts="Space Enter" onPointerDown={event => setInput(event.pointerType === 'touch' ? 'touch' : 'mouse')}
                onClick={event => { if (event.detail === 0) setInput('keyboard'); useAction() }}
                className="pointer-events-auto inline-flex min-h-11 items-center justify-center gap-3 rounded-full border border-[#f5d7b4] bg-[#f1debf] px-6 py-2.5 text-sm font-semibold text-[#302b22] shadow-[0_3px_24px_#161b16a0] hover:bg-[#ffeed4] focus-visible:outline-[#fff2d9]">
                {action}
              </button>}
            </div>}
          </>}
          {map && <VillageMap position={map} onClose={closeMap} />}
          {stage === 'reflect' && <dialog ref={memoryDialog} aria-labelledby="first-memory"
            onCancel={event => { event.preventDefault(); closeMemory() }}
            className="m-auto w-[min(25rem,calc(100%-2rem))] rounded-3xl border border-[#c5a87c] bg-[#f3e6cb] p-6 text-[#342e25] shadow-2xl backdrop:bg-[#1d251c]/65 sm:p-8">
            <h2 id="first-memory" className="font-serif text-xl leading-snug">{memoryPrompt}</h2>
            <p className="mt-3 text-sm leading-relaxed">지금은 마음속으로만 떠올려도 좋아요.</p>
            <button autoFocus type="button" onClick={closeMemory} className="mt-5 min-h-11 rounded-full bg-[#38483b] px-5 text-sm font-semibold text-[#fff2d9] hover:bg-[#495c4b]">숲길로 돌아가기</button>
          </dialog>}
        </>
      )}
    </section>
  )
}
