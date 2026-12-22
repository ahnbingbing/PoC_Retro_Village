import { useEffect, useId, useRef } from 'react'
import type { TrailLocation } from './woodlandGuide'

export const mapButtonClass = 'absolute top-4 right-4 z-20 grid size-11 place-items-center rounded-full border shadow-lg sm:top-7 sm:right-8'

export function MapIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="size-[22px]" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16" />
  </svg>
}

const groves = [
  [-21,-27],[-18,-19],[-12,-25],[-2,-25],[8,-27],[16,-25],[21,-17],
  [-16,-12],[-13,-6],[-20,-7],[-7,-7],[1,-16],[4,-19],[15,-10],[19,-5],
  [-19,10],[-13,7],[-7,9],[7,9],[13,10],[19,8],[-12,15],[9,15],[18,16],
]
const trees = groves.flatMap(([x,z], cluster) => Array.from({ length: 8 }, (_, i) => [
  x + Math.sin((i + 2) * 2.39 + cluster) * (i * 0.39 + 0.65),
  z + Math.cos(i * 2.15 + cluster * 1.3) * (i * 0.40 + 0.65),
  0.66 + ((i * 5 + cluster * 3) % 6) * 0.10,
])).sort((a, b) => a[1] - b[1])

const trail = 'M0 22v-9Q.1 8-.54 5M1.05-1.75Q2-7-.7-9q-3.5-2-5.7-4.6t-.9-6.5Q-5-23-7.6-28M-.7-9q4 .3 7.3-.44M-4.2-11.4q-2 1.3-5.6 2.3'
const creek = 'M-34-6C-26-6-22-3-16 .4-11 3.2-4 2.0 1.5 1.65 10 .88 16-3.7 24-2.4 28-1.9 31-.5 35 0'
const currents = [
  'M-24-4.0q4 .9 8.1 3.0t7 1.7','M-19.5.9q4.8 2.9 10.2 2.8','M-8 1.05q3.8-.1 6.24-.57',
  'M2.9.38q5.5-.68 10.14-2.84','M6.8 2.8q5.1-1.24 9.2-2.61','M18.4-3.3q5.2-1.19 8.2.06',
]
const contours = [
  'M-30-25q11-3 14-5 4-2 11-1t13-1q8-1 19 1',
  'M-29-22q12-5 18-6t10-1q5 1 11-1t20 2',
  'M-30-19q11-4 17-7t13-1q7 1 11-1 5-2 16 1',
  'M-29-15q10-4 15-8t10-3q7 1 11 0 6-1 12 0t12 3',
  'M-29-11q6-.62 10-4t8-4m10-3q4 0 8-1t12.6 1',
  'M8-22c7-2 14 0 19 5m-17-2c6-1.5 13 .6 17 5',
  'M-30 4q8 2 10 5t14 4m-24-6q6 2 9 5t14 4m-23-5q6 1 8 4t10 4',
  'M6 17q6-4 9-7t15-2M7 19q8-5 10-6t13-2M11 21q6-4 9-5t10-2',
]

function Lodge({ x, z, small = false }: { x: number; z: number; small?: boolean }) {
  return <g transform={`translate(${x} ${z}) scale(${small ? 0.73 : 1.02})`} stroke="#5b5141" strokeWidth=".19" strokeLinejoin="round">
    <path d="m-3.8 2.44 5.3.7 4.85-1.74.02.64-4.79 1.8-5.39-.73Z" stroke="none" fill="#7f7758" opacity=".26" />
    <path d="m-3.35 1.9 4.94.76 4.02-1.59-.02.73-4.02 1.6-4.92-.75Z" fill="#b39672" />
    <path d="m-2.91-1.2 4.78.61-.25 3.15-4.51-.67Z" fill={small ? '#e9d4ab' : '#a16e49'} />
    <path d="m1.87-.59 3.33-1.39v3.17L1.62 2.56Z" fill={small ? '#b9a58b' : '#795a45'} />
    <path d="m-3.32-1.19 2.42-2.79 2.98 3.38-2.92-.3Z" fill="#52594d" />
    <path d="m-.90-3.98 3.7-1.28 2.75 3.23L2.08-.60Z" fill={small ? '#667263' : '#404b43'} />
    <path d="m-.26-4.20 2.94 3.40m-2.22-3.68 2.91 3.39m-2.28-3.59 2.92 3.34m-2.12-3.66 2.89 3.39" fill="none" stroke="#e7dcba" strokeWidth=".06" opacity=".5" />
    <path d="m-2.47-.55.72.105v.72l-.72-.105Zm1.28.19.70.10v.73l-.70-.11Zm1.26.19.70.10v.73l-.70-.11ZM-2.43.61l3.57.52-.05 1.04-3.51-.52Z" fill={small ? '#748477' : '#efd4a1'} />
    <path d="m-1.48.77.02 1.05m1.7-.83-.04 1.04M2.4.16l.68-.26v.75l-.68.26Zm1.43-.57.63-.24v.73l-.63.24Z" fill="#dbc799" />
  </g>
}

function MapDrawing({ position, compact }: { position: TrailLocation; compact: boolean }) {
  const id = useId()
  const drawingBox = compact ? '-18 -32 36 51' : '-32 -32 64 51'
  const [left, right] = compact ? [-17.32, 17.32] : [-31.32, 31.32]
  return (
    <svg className={compact ? 'block h-full w-full md:hidden' : 'hidden h-full w-full md:block'}
      viewBox={drawingBox} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-paper`} cx=".40" cy=".43" r=".70">
          <stop stopColor="#f5e9c9" /><stop offset="1" stopColor="#e3d2a6" />
        </radialGradient>
        <linearGradient id={`${id}-water`} x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#648d89" /><stop offset=".53" stopColor="#82a9a1" /><stop offset="1" stopColor="#a3bcb0" />
        </linearGradient>
        <pattern id={`${id}-grain`} width="3.7" height="3.2" patternUnits="userSpaceOnUse">
          <path d="M.55.74h.36M2.83.25l.18.07M1.7 1.74l.29-.05M.29 2.62h.14m2.7.17.29-.08" stroke="#7a654c" strokeWidth=".06" opacity=".42" />
          <path d="m1.28.53.42-.12m.41 2.19.42.02" stroke="#fff8e2" strokeWidth=".08" opacity=".7" />
        </pattern>
        <clipPath id={`${id}-frame`}><rect x={left} y="-31.32" width={right - left} height="49.64" rx=".28" /></clipPath>
      </defs>
      <rect x="-33" y="-33" width="66" height="54" fill={`url(#${id}-paper)`} />
      <g clipPath={`url(#${id}-frame)`}>
        <path d="M-31-16q8-12 23-15 9-1 17 1 17-1 23 7v14q-9 5-15 2-3-6-9-9-3-2-5-5-6 3-7 .5-4-2-9 3-5 3-9 6.5l-9 3Zm2 22q12 .4 18 5 6 3 8 9h-27Zm35 14q6-10 14-12 6-2 11-1v15Z" fill="#c3c9a2" />
        <path d="M-31-29q8-.2 15-3h16q-3 4-8 7-5-1-12 4-6 4-12 4Zm38-3h26v14q-7-2-12-7t-10-3ZM-31 12q11 2 17 8h-17Zm50 7q7-7 14-7v8Z" fill="#9eae8b" opacity=".44" />
        {contours.map((line, index) => <path key={line} d={line} fill="none" stroke={index % 3 ? '#9b9d77' : '#788766'} strokeWidth={index % 3 ? '.11' : '.16'} opacity=".68" />)}
        {trees.map(([x,z,scale], index) => (
          <g key={index} transform={`translate(${x} ${z}) scale(${scale})`}>
            <ellipse cy=".42" cx=".25" rx=".74" ry=".24" fill="#535d44" opacity=".16" />
            <path d="M0-.68V.53" stroke="#67533d" strokeWidth=".137" strokeLinecap="round" />
            {index % 7 === 0 ? (
              <path d="M0-1.03q.37-.12.51.38.32.07.28.36.14.31-.26.42-.26.22-.52.02-.37.18-.62-.06-.28-.09-.21-.36-.02-.3.35-.36.06-.35.47-.40Z" fill="#858b5d" stroke="#59694f" strokeWidth=".075" />
            ) : (
              <path d="M0-1.28.36-.73.24-.73.54-.28.38-.29.72.21Q0 .44-.72.21l.33-.50-.16.01.30-.45h-.12Z"
                fill={['#55715a','#718465','#45644e','#647d5e'][index % 4]} stroke="#3f5e49" strokeWidth=".064" />
            )}
            <path d="M0-.96-.23-.63-.08-.66-.34-.24-.12-.29-.39.09" fill="none" stroke="#e1dfb5" strokeWidth=".06" opacity=".56" />
          </g>
        ))}
        <path d={creek} fill="none" stroke="#817d62" strokeWidth="6.76" opacity=".45" />
        <path d={creek} fill="none" stroke="#d9d7b3" strokeWidth="6.35" />
        <path d={creek} fill="none" stroke={`url(#${id}-water)`} strokeWidth="5.88" />
        {currents.map(line => <path key={line} d={line} fill="none" stroke="#e1e4c3" strokeWidth=".16" strokeLinecap="round" opacity=".64" />)}
        <path d={trail} fill="none" stroke="#f4e5bf" strokeWidth="1.45" strokeLinecap="round" />
        <path d={trail} fill="none" stroke="#97734f" strokeWidth=".53" strokeLinecap="round" />
        <path d={trail} fill="none" stroke="#f5e4be" strokeWidth=".14" strokeLinecap="round" opacity=".8" />
        {Array.from({ length: 9 }, (_, i) => (
          <g key={i} transform={`translate(${-0.51 + i * .195} ${4.88 - i * .8225}) rotate(${Math.sin(i * 2.1) * 13})`}>
            <path d="M-.51.24-.64-.09-.22-.32l.56.04.31.27-.22.36-.66.03Z" fill="#77785f" opacity=".5" />
            <path d="M-.56.02-.49-.18-.13-.31l.47.02.23.21-.17.26-.65.04Z" fill={i % 2 ? '#e2d3af' : '#d0c4a6'} stroke="#8b8166" strokeWidth=".07" />
          </g>
        ))}
        <Lodge x={8} z={-12.1} />
        <Lodge x={-12.35} z={-12.6} small />
        <g stroke="#646e58" strokeWidth=".18" strokeLinejoin="round">
          <path d="m-13.01-7.65 3.33.55 1.68-.63v1.29l-1.68.73-3.33-.54Z" fill="#a3b09a" />
          <path d="m-13.24-7.69 1.66-1.18 3.77.94-1.76 1.03Z" fill="#647f73" />
          <path d="m-12.11-7.47.03 1.36m1.04-1.18.03 1.34m1.29-1.1v1.35" stroke="#ece0bd" />
        </g>
        <rect x="-33" y="-33" width="66" height="54" fill={`url(#${id}-grain)`} />
      </g>
      <rect x={left} y="-31.32" width={right - left} height="49.64" rx=".28" fill="none" stroke="#a0936e" strokeWidth=".12" />
      <g transform={`translate(${right - 2.9} -27.6)`} fill="#52654e">
        <circle r="1.52" fill="#f0e1b9" stroke="#9c9471" strokeWidth=".1" />
        <path d="m0-1.22.34.9.88.32-.88.31L0 1.15l-.31-.84-.89-.31.89-.32Z" fill="none" stroke="#52654e" strokeWidth=".09" />
        <path d="M0-1.2.32-.01H0Z" /><path d="M0 1.12-.3 0H0Z" />
      </g>
      <g fill="#314337" stroke="#f0e2be" strokeWidth=".31" paintOrder="stroke" fontSize="1.72" fontWeight="700" textAnchor="middle" strokeLinejoin="round">
        <text x="9.45" y="-18">명상원</text>
        <text x="-11.7" y="-17.9">숙소</text>
        <text x="-10.8" y="-4.88">다실</text>
        <text x="-8" y="-21.5">숲길</text>
        <text x="7.3" y="4.30" fill="#344d47">개울</text>
      </g>
      <g transform={`translate(${position.x} ${position.z})`}>
        <path d="M1 0h1.25" stroke="#a24c37" strokeWidth=".20" />
        <rect x="1.95" y="-1.12" width="4.30" height="2.24" rx=".91" fill="#f9eac7" stroke="#a66c4c" strokeWidth=".1" />
        <text x="4.10" y=".54" textAnchor="middle" fill="#783927" fontSize="1.57" fontWeight="700">여기</text>
        <circle r="1.12" fill="#ad462d" opacity=".20" />
        <circle r=".71" fill="#b43d2a" stroke="#fff9ea" strokeWidth=".28" />
      </g>
    </svg>
  )
}

export default function VillageMap({ position, onClose }: { position: TrailLocation; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  return (
    <dialog ref={dialog} aria-labelledby="village-map-title" onCancel={event => { event.preventDefault(); onClose() }}
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none place-items-center overflow-auto bg-[#202a20]/90 px-3 pt-16 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-[#33443a] backdrop:bg-[#202a20]/70 open:grid sm:px-12">
      <button type="button" autoFocus onClick={onClose} aria-label="마을 지도 닫기"
        className={`${mapButtonClass} border-[#a19576] bg-[#f5e8cb] text-[#3b493d] hover:bg-[#ffefd1]`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="m6 6 12 12m0-12L6 18" /></svg>
      </button>
      <div className="flex max-h-full w-full max-w-[29rem] flex-col rounded-2xl border border-[#ae9a70] bg-[#eee0ba] p-3 shadow-[0_18px_75px_#121b14aa] sm:p-4 md:max-w-[46rem]">
        <header className="flex items-end justify-between gap-2 border-[#bfae86] px-1 pt-1 pb-3 sm:px-2">
          <div>
            <p className="text-sm font-medium tracking-wide text-[#625438]">숲속 리트리트 안내소</p>
            <h2 id="village-map-title" className="mt-1 font-serif text-2xl font-semibold tracking-tight text-[#34443a] sm:text-[1.75rem]">마을 지도</h2>
          </div>
          <svg aria-hidden="true" viewBox="0 0 36 28" fill="none" className="mb-1 size-9 shrink-0 text-[#637159]" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
            <path d="m12 2 5 7h-2l5 6h-4l5 6H3l5-6H4l5-6H7Zm0 19v5m13-18 4 6h-2l4 5h-3l4 5H19m6 0v2" />
          </svg>
        </header>
        <div className="h-[min(64svh,38rem)] min-h-36 overflow-hidden rounded-[7px] border border-[#ad9b73] bg-[#e9dcb5]">
          <MapDrawing position={position} compact />
          <MapDrawing position={position} compact={false} />
        </div>
        <p className="flex items-center gap-2 px-1 pt-3 pb-1 text-sm sm:px-2"><span aria-hidden="true" className="size-2.5 rounded-full bg-[#b43d2a] ring-2 ring-[#fff7e0]" /> 지금 있는 곳 <span aria-hidden="true">·</span> <strong>{position.label}</strong></p>
      </div>
    </dialog>
  )
}
