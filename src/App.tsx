import { useState } from 'react'

const backdrop = `${import.meta.env.BASE_URL}art/village-clean.png`

const inks: Record<string, string> = {
  k: '#302e29', b: '#554139', h: '#362b26', s: '#b47650', p: '#edba8f',
  i: '#f6ead2', w: '#fff8e7', g: '#aa9c87', c: '#d2c4ad', d: '#6e7166',
  j: '#343c37', t: '#496c65', m: '#72988a', r: '#994d3e', a: '#d29850',
  o: '#ad6e39', l: '#edbe78', e: '#696951',
}

const residents = [
  { name: 'traveler', x: 354, y: 855, pixel: 1.75, art: [
    '.....hhh....', '....hhhhh...', '....hpphp...', '....hpspp...', '.....ssp....',
    '....iiit....', '...immtti...', '..pmmtttp...', '..p.tttrp...', '....ittr....',
    '...cittar...', '...ciittr...', '...dddjjj...', '...dd.jj....', '...kk.kkk...',
  ] },
  { name: 'caretaker', x: 660, y: 625, pixel: 1.5, art: [
    '.....hh.....', '....hhhh....', '....hpss....', '....hppp....', '.....ps.....',
    '....ccee....', '...ccceee...', '...cceep.pb.', '...eee.ppb..', '...eeed.b...',
    '....ddj.b...', '....djjb....', '....djjb....', '....kk.oa...', '......oaaa..',
  ] },
  { name: 'dog-white', x: 387, y: 865, pixel: 1.7, art: [
    '..iw........ww..', '.iww.......wiww.', '.wi.......cwwiw.', '..iw.....iwwkic.',
    '...cwwwwwwwwiwk.', '...wwwwwwwwcww..', '...cwwwwwwc.....', '...gw.iw.wi.....',
    '...ci..c.cw.....',
  ] },
  { name: 'dog-black', x: 667, y: 731, pixel: 1.6, art: [
    '.kj.............', '..jk.....k..k...', '...jj...kj.kk...', '..jjjjjjjjjjk...',
    '..kjjjjjjdjkk...', '..kjjjjkkcjjkk..', '..kjkk...icjkk..', '..kk.....kj..kk.',
    '.kk......kk.....',
  ] },
  { name: 'dog-yellow', x: 1185, y: 432, pixel: 1.6, art: [
    '.......llll.....', '......laaaal....', '...laalaolaao...', '..laaaaaaolkk...', 
    '..oaaaaaaaal....', '.oaaooooalaoaa..', '...oooooooo.....',
  ] },
  { name: 'cat-wall', x: 1164, y: 676, pixel: 1.35, art: [
    '..ddd...........', '.d..dd......k.k.', '.....d.....dkkk.', '.....d...dddedd.',
    '.....dddddddkki.', '......dddddd....', '......k..d.k....', '......k..k.k....',
  ] },
]

function Sprite({ name, x, y, pixel, art }: (typeof residents)[number]) {
  return (
    <g data-sprite={name} transform={`translate(${x} ${y})`}>
      <ellipse cx="2" cy="0.5" rx={art[0].length * pixel * 0.47} ry={pixel * 1.45} fill="#392f23" opacity=".29" />
      <g shapeRendering="crispEdges" transform={`scale(${pixel}) translate(${-art[0].length / 2} ${-art.length})`}>
        {art.flatMap((row, y) => [...row].map((ink, x) => (
          inks[ink] ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={inks[ink]} /> : null
        )))}
      </g>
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
      <path d="M989 406h265v28H989zm33-54h193v55h-193zM259 769h23v80h-23zm142 0h23v80h-23z" fill="#815d43"/>
      <path d="M978 354q48-20 65-54h156q16 35 64 54ZM229 773q26-17 35-42h157q12 25 34 42Z" fill="#292d29"/>
    </g>
  )
}

export default function App() {
  const [imageUnavailable, setImageUnavailable] = useState(false)

  return (
    <main className="relative isolate grid h-svh min-h-0 place-items-center overflow-hidden bg-[#f4efdf]" aria-label="한 해의 앞뒤">
      {!imageUnavailable && (
        <div
          aria-hidden="true"
          className="absolute -inset-10 -z-10 scale-105 bg-cover bg-center opacity-55 blur-2xl"
          style={{ backgroundImage: `url("${backdrop}")` }}
        />
      )}
      <svg
        className="block h-full w-full [@media(max-aspect-ratio:5/4)]:h-auto [@media(min-aspect-ratio:19/10)]:w-auto"
        viewBox="0 0 1536 1024"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-labelledby="village-title village-description"
        lang="ko"
      >
        <title id="village-title">한 해의 앞뒤 · 가을 아침의 명상마을</title>
        <desc id="village-description">
          안개 낀 산 아래, 산문에서 시작된 돌길이 징검다리를 건너 햇빛이 드는 명상원 마루로 이어집니다.
          여행자와 흰둥이는 산문에, 검둥이는 징검다리에, 누렁이는 마루 밑에 있습니다. 마당에는 보살님이, 돌담에는 고양이가 있습니다.
        </desc>
        {imageUnavailable
          ? <FallbackLandscape />
          : <image href={backdrop} width="1536" height="1024" onError={() => setImageUnavailable(true)} />}
        {residents.map(sprite => <Sprite key={sprite.name} {...sprite} />)}
      </svg>
    </main>
  )
}
