import { useEffect, useRef } from 'react'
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
]))

function Lodge({ x, z, small = false }: { x: number; z: number; small?: boolean }) {
  return <g transform={`translate(${x} ${z}) scale(${small ? 0.68 : 1})`}>
    <path d="M-3 0h6.3v3.5H-3Z" fill="#b78059" stroke="#795641" strokeWidth=".16" />
    <path d="M-3.2.1 0-2.9 3.6.1Z" fill="#544f45" stroke="#3d3d35" strokeWidth=".20" />
    <path d="M-2.25.65h1.1v1.65h-1.1Zm1.54 0h1.13v2.15H-.71Zm1.55 0h1.12V2.3H.84Z" fill="#f3dbab" />
    <path d="M-3.45 3.52h7.13" stroke="#8e664b" strokeWidth=".36" strokeLinecap="round" />
  </g>
}

function MapDrawing({ position, compact }: { position: TrailLocation; compact: boolean }) {
  const drawingBox = compact ? '-19 -31 37 51' : '-25 -30 50 49'
  return (
    <svg className={compact ? 'block h-full w-full sm:hidden' : 'hidden h-full w-full sm:block'}
      viewBox={drawingBox} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <path d="M-30-34h61v57h-61z" fill="#eee2c4" />
      <path d="M-27-14q10-16 25-15 10-2 33 7v13q-11 4-17 2-9-9-15-8-16 4-26 10ZM-29 7q16 1 20 6 5 4 11 7h-31Zm36 12q3-11 22-12v12Z" fill="#d7dab5" />
      <path d="M-29-23q12-4 15-6t21 0q9 2 22 4M-25-20q18-6 23-7t25 4M-24 14q8 1 13 5M12 17q5-6 14-6" stroke="#b2b28a" strokeWidth=".19" fill="none" />
      {trees.map(([x,z,scale], index) => <path key={index} d="m0-1.15.61.79H.39l.58.69H.22v.4h-.44v-.4h-.75l.58-.69h-.22Z"
        transform={`translate(${x} ${z}) scale(${scale})`} fill={['#60785d','#778a65','#4b6852'][index % 3]} />)}
      <path d="M-31-.6q10 1.2 18 2.7T2 1.5Q13-1.6 31 0" fill="none" stroke="#7ca3a0" strokeWidth="6.35" />
      <path d="M-29-1q11 1 18 2.7T2 1.1Q15-2.2 29-.3M-24 2.1q7 .3 11 1.6m23-.5q6-2 13-1.7" fill="none" stroke="#b6cfbb" strokeWidth=".25" />
      <path d="M0 18v-5Q.1 8-.54 5M1.05-1.75Q2-7-.7-9q-3.5-2-5.7-4.6t-.9-6.5Q-5-23-7.6-28M-.7-9q4 .3 7.3-.44M-4.2-11.4q-2 1.3-5.6 2.3"
        fill="none" stroke="#f8edce" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M0 18v-5Q.1 8-.54 5M1.05-1.75Q2-7-.7-9q-3.5-2-5.7-4.6t-.9-6.5Q-5-23-7.6-28M-.7-9q4 .3 7.3-.44M-4.2-11.4q-2 1.3-5.6 2.3"
        fill="none" stroke="#a48159" strokeWidth=".48" strokeLinecap="round" />
      {Array.from({ length: 9 }, (_, i) => <ellipse key={i} cx={-0.51 + i * .195} cy={4.88 - i * .8225} rx=".53" ry=".31" fill="#d9cbb1" stroke="#8c826b" strokeWidth=".13" />)}
      <Lodge x={8} z={-13.1} />
      <Lodge x={-12} z={-13.1} small />
      <rect x="-11.3" y="-8.8" width="3" height="2" rx=".14" fill="#a1b6a3" stroke="#647565" strokeWidth=".2" />
      <g fill="#3d493e" fontSize="1.6" fontWeight="600" textAnchor="middle">
        <text x="8" y="-17">명상원</text>
        <text x="-11.7" y="-16.5">숙소</text>
        <text x="-12.2" y="-5.7">다실</text>
        <text x="-8" y="-21">숲길</text>
      </g>
      <g transform={`translate(${position.x} ${position.z})`}>
        <path d="M1 0h1.3" stroke="#903d2a" strokeWidth=".22" />
        <rect x="2.1" y="-1.15" width="4.10" height="2.30" rx=".53" fill="#fff2d9" />
        <text x="4.15" y=".54" textAnchor="middle" fill="#813c2c" fontSize="1.6" fontWeight="700">여기</text>
        <circle r=".71" fill="#b43d2a" stroke="#fff" strokeWidth=".28" />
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
      <div className="flex max-h-full w-full max-w-2xl flex-col rounded-[22px] border border-[#ad9a72] bg-[#f5e8cb] p-3 shadow-2xl sm:p-5">
        <header className="flex items-center justify-between gap-2 px-1 pt-1 pb-3 sm:px-2">
          <h2 id="village-map-title" className="font-serif text-xl font-semibold tracking-tight sm:text-2xl">마을 지도</h2>
          <span className="text-sm text-[#574c3e]">숲속 리트리트</span>
        </header>
        <div className="h-[min(63svh,36rem)] min-h-40 overflow-hidden rounded-xl border border-[#c8b991] bg-[#eee2c4]">
          <MapDrawing position={position} compact />
          <MapDrawing position={position} compact={false} />
        </div>
        <p className="flex items-center gap-2 px-1 pt-3 pb-1 text-sm sm:px-2"><span aria-hidden="true" className="size-2.5 rounded-full bg-[#b43d2a] ring-2 ring-white" /> 지금 있는 곳 · <strong>{position.label}</strong></p>
      </div>
    </dialog>
  )
}
