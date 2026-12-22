import { lazy, Suspense, useState } from 'react'
import Traveler from './Traveler'

const backdrop = `${import.meta.env.BASE_URL}art/village-woodland.webp`
const WoodlandWalk = lazy(() => import('./WoodlandWalk'))
const RetroWalk = lazy(() => import('./RetroWalk'))

const residents = [
  { name: 'cat-wall', x: 543, y: 383, scale: 0.65 },
  { name: 'dog-yellow', x: 1215, y: 471, scale: 0.7 },
  { name: 'caretaker', x: 793, y: 494, scale: 0.78 },
  { name: 'dog-black', x: 780, y: 714, scale: 0.9 },
  { name: 'dog-white', x: 598, y: 877, scale: 1.08 },
] as const

function Person({ caretaker }: { caretaker: boolean }) {
  return (
    <g>
      <path d="M-11-26 11-26 11-11 7-3 1-3-1-14-4-4-11-4Z" fill={caretaker ? '#5b5a55' : '#505c65'} />
      <path d="m-11-6 7 1 1 4-10 1-1-2Zm13 1 6 1 5 3-2 2L1 0Z" fill="#393b37" />
      <path d="m-8-43 7-2 11 3 7 14-6 5-4-7 2 9-13 1-10-4 2-9-3 7-6-4 5-10Z" fill={caretaker ? '#8c818b' : '#637e90'} />
      <path d="m-8-43 7-2 9 3-9 11-9 7-4-1 3-9-5 5-4-2 5-9Z" fill={caretaker ? '#b2a6aa' : '#91a9b1'} />
      <path d="m-6-45 5 5 7-5-1 5-8 8-3-4 3-4Z" fill="#f2e9d3" />
      <path d="m-19-29 4 2-2 5-4-2Zm34 1 2 2-1 5-4 1-1-4Z" fill="#d9ad83" />
      <path d="m-7-57 11-2 7 5-1 8-6 6-9-4-4-6Z" fill="#dfb58c" />
      <path d="m-11-55 5-7 10-1 7 5 1 6-4 5 1-6-4 2-9 1-2 5-5-4Z" fill={caretaker ? '#676355' : '#443c32'} />
      <path d="m-10-56 5-5 9-1 6 5-10 2-6 4Z" fill={caretaker ? '#8a8273' : '#5b4c3e'} />
      {caretaker
        ? <path d="m18-38 2 1-8 29 1 8L0 1l8-9Z" fill="#896441" />
        : <path d="m4-28 5 1 2 6-4 5-6-3 1-6Z" fill="#b67255" />}
    </g>
  )
}

const dogCoats = {
  'dog-white': ['#eee9d6', '#c7c4b3'],
  'dog-black': ['#454846', '#353b3c'],
  'dog-yellow': ['#c5955b', '#a77343'],
} as const

function Dog({ name }: { name: keyof typeof dogCoats }) {
  const [light, shade] = dogCoats[name]
  const resting = name === 'dog-yellow'
  return resting ? (
    <g>
      <path d="m-8-8-8 3-6-1-2 3 9 2 9-2 20 2 5-2-5-4Z" fill={shade} />
      <path d="m-13-3-2-5 5-5 11-2 8 3 8-1 6 5-2 4-9 1-4-2-7 3Z" fill={light} />
      <path d="m11-12 5-1 2 4-4 3Z" fill={shade} />
      <path d="m20-8 3 1-2 2-2-1Z" fill="#4b4238" />
    </g>
  ) : (
    <g>
      <path d="m-12-14-5-1-4-6 3-4 2 3-1 2 5 3Zm1 8-3 6-4-1 1-8ZM9-9l1 8h-4L4-8Z" fill={shade} />
      <path d="m-16-13 6-5 14 1 5-5 2-7 4 5 4-3 1 8 5 5-2 4-8 1-4 8-4 1 1-11-9 3-6-2-3 9-4-1 2-8Z" fill={light} />
      <path d="m-15-11 8 1 14-3 4-2 4 5-4 9-4 1 1-11-9 3-6-2-3 9-4-1 2-8Z" fill={shade} />
      <path d="m12-18 4 1-1 6-5 3-1-4Z" fill="#e1dbcc" opacity={name === 'dog-black' ? 1 : 0.4} />
      <path d="m19-19 2 1-1 2-2-1Zm4 4 2 1-1 2-2-1Z" fill="#303431" />
    </g>
  )
}

function Sprite({ name, x, y, scale }: (typeof residents)[number]) {
  return (
    <g data-sprite={name} transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="7" cy="1" rx="19" ry="5" fill="#373d2f" opacity=".28" />
      {name === 'caretaker' ? <Person caretaker />
        : name === 'cat-wall' ? (
          <g>
            <path d="M-9-6q-12 2-12-7 0-8-5-7" fill="none" stroke="#67645a" strokeWidth="3" strokeLinecap="round" />
            <path d="m-14-5 3-8 9-1 10 2 4-4 1-6 4 4 5-2 1 8-3 3-6-1-3 9H7l1-7-9 1-5 7h-3l1-5Z" fill="#777568" />
            <path d="m-12-11 7-3 11 2 4 1-7 3-11-1Z" fill="#a49b84" />
          </g>
        ) : <Dog name={name} />}
    </g>
  )
}

function FallbackLandscape() {
  return (
    <g>
      <rect width="1536" height="1024" fill="#f4efdf" />
      <path d="M0 238 195 116 354 209 648 91 918 217 1195 126 1536 260V1024H0Z" fill="#c2cac0"/>
      <path d="M0 345 229 240 415 330 781 217 946 335 1232 205 1536 302V1024H0Z" fill="#a7b6a8"/>
      <path d="M0 547Q295 366 551 555T1033 463Q1280 312 1536 331V1024H0Z" fill="#79876b"/>
      <path d="M432 582Q590 726 841 761T1510 1024" fill="none" stroke="#8ba8a3" strokeWidth="110"/>
      <path d="M176 1024Q255 888 592 765T868 551Q953 463 1110 437" fill="none" stroke="#efe0be" strokeWidth="47"/>
      <path d="M868 551Q776 479 669 498T457 455Q421 428 469 388" fill="none" stroke="#efe0be" strokeWidth="24"/>
      <path d="M965 326 1103 212 1241 326v120H965Z" fill="#815d43"/>
      <path d="m951 330 152-133 152 133-14 11-138-121-138 121Z" fill="#394449"/>
      <path d="M987 376h232v60H987zm38-61h36v42h-36zm60 0h36v42h-36zm60 0h36v42h-36z" fill="#e0c49a"/>
    </g>
  )
}

function Panorama() {
  const [imageUnavailable, setImageUnavailable] = useState(false)

  return (
    <div className="absolute inset-0 isolate grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center overflow-hidden bg-[#98ab8b]">
      {!imageUnavailable && (
        <div
          aria-hidden="true"
          className="absolute -inset-10 -z-10 scale-105 bg-cover bg-center opacity-55 blur-2xl"
          style={{ backgroundImage: `url("${backdrop}")` }}
        />
      )}
      <svg
        className="block h-full w-full [@media(min-aspect-ratio:19/10)]:w-auto [@media(max-width:640px),(max-aspect-ratio:5/4),(pointer:coarse)]:h-[min(100svh,66.6667vw)] [@media(max-width:640px),(max-aspect-ratio:5/4),(pointer:coarse)]:w-[min(100vw,150svh)]"
        viewBox="0 0 1536 1024"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-labelledby="village-title village-description"
        lang="ko"
      >
        <title id="village-title">한 해의 앞뒤 · 가을 아침의 명상마을</title>
        <desc id="village-description">
          옅은 분홍빛이 감도는 숲속 마을입니다. 징검다리를 건넌 흙길은 오른쪽의 2층 명상원과 왼쪽의 숲속 산책길로 갈라집니다. 유리 다실과 흰색 숙소 뒤로 높은 나무 사이를 굽이치는 길이 보입니다.
          여행자가 징검다리를 건너 숲길 입구로 걸어갑니다. 흰둥이는 입구에, 검둥이는 징검다리에, 누렁이는 명상원 데크에 있습니다. 마당에는 보살님이, 돌담에는 고양이가 있습니다.
        </desc>
        {imageUnavailable
          ? <FallbackLandscape />
          : <image href={backdrop} width="1536" height="1024" onError={() => setImageUnavailable(true)} />}
        {residents.map(sprite => <Sprite key={sprite.name} {...sprite} />)}
        <Traveler animate={!imageUnavailable} />
      </svg>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#ec659f]/24 mix-blend-soft-light" />
    </div>
  )
}

export default function App() {
  const [view, setView] = useState<'retro' | 'walk' | 'panorama'>('retro')
  const views = [['retro', '3D 산책'], ['walk', '그림 산책'], ['panorama', '마을 전경']] as const
  return (
    <main className="relative isolate h-svh min-h-0 overflow-hidden bg-[#29352e]" aria-label="한 해의 앞뒤">
      {view !== 'panorama' ? (
        <Suspense fallback={<div aria-label="숲길 산책 장면 준비 중" className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url("${backdrop}")` }} />}>
          {view === 'retro' ? <RetroWalk /> : <WoodlandWalk />}
        </Suspense>
      ) : <Panorama />}
      <div role="group" aria-label="보기 선택" className="absolute top-4 left-4 z-10 flex gap-1 rounded-full border border-[#786e63] bg-[#242923] p-1 text-sm shadow-lg sm:top-7 sm:left-8">
        {views.map(([id, label]) => (
          <button key={id} onClick={() => setView(id)} aria-pressed={view === id}
            className={view === id
              ? 'min-h-11 rounded-full bg-[#efd5c3] px-3 font-semibold text-[#332a26] sm:px-4'
              : 'min-h-11 rounded-full px-3 font-medium text-[#fff4e7] hover:bg-[#42473e] sm:px-4'}>
            {label}
          </button>
        ))}
      </div>
    </main>
  )
}
