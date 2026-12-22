import { useEffect, useState } from 'react'

type Point = readonly [number, number]
type Vec = readonly [number, number, number]

// Footfalls are registered to the visible tops of the stepping stones and to the trail.
const landscapeRoute: Point[] = [
  [614, 838], [653, 811], [689, 785], [731, 767], [771, 742],
  [808, 717], [849, 695], [885, 672], [919, 638], [941, 609],
  [962, 576], [930, 548], [890, 534], [853, 520], [818, 505],
]
const duration = 4900
const pitch = 0.62
const rise = Math.sqrt(1 - pitch ** 2)
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
]
const unit = (v: Vec): Vec => {
  const length = Math.hypot(...v) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}
const lerpPoint = (a: Point, b: Point, t: number): Point => [mix(a[0], b[0], t), mix(a[1], b[1], t)]
const camera: Vec = [0, rise, pitch]
const sun = unit([-0.55, -0.36, 0.76])

const colors = {
  coat: [102, 139, 126],
  cuffs: [213, 204, 172],
  trousers: [76, 87, 96],
  shoes: [69, 55, 46],
  skin: [205, 158, 119],
  hair: [78, 61, 48],
  bag: [164, 120, 73],
  flap: [191, 147, 96],
  straps: [106, 77, 56],
} satisfies Record<string, Vec>

function walkFrame(progress: number, route: readonly Point[], scale: number) {
  const last = route.length - 1
  const step = progress * (last + 1)
  const index = Math.min(last, Math.floor(step))
  const phase = clamp(step - index)
  const a = route[Math.max(0, index - 1)]
  const b = route[index]
  const c = route[Math.min(last, index + 1)]
  const position = lerpPoint(lerpPoint(a, b, 0.5), lerpPoint(b, c, 0.5), phase)
  const headingIn = index === 0 ? [c[0] - b[0], c[1] - b[1]] : [b[0] - a[0], b[1] - a[1]]
  const headingOut = index === last ? headingIn : [c[0] - b[0], c[1] - b[1]]
  const yaw = Math.atan2(mix(headingIn[1], headingOut[1], phase) / pitch, mix(headingIn[0], headingOut[0], phase))
  const size = scale * mix(1.12, 0.87, clamp((route[0][1] - position[1]) / (route[0][1] - route[last][1])))
  const gait = Math.min(1, step * 2, (last + 1 - step) * 2)

  function anchor(at: number, side: number): Point {
    const i = Math.max(0, Math.min(last, at))
    const p = route[i]
    const before = route[Math.max(0, i - 1)]
    const after = route[Math.min(last, i + 1)]
    const angle = Math.atan2((after[1] - before[1]) / pitch, after[0] - before[0])
    return [p[0] + Math.sin(angle) * side * 5 * size, p[1] - Math.cos(angle) * side * 5 * size * pitch]
  }

  function foot(side: number): Vec {
    const planted = (index % 2 === 0 ? -1 : 1) === side
    const glide = phase * phase * (3 - 2 * phase)
    const base = planted ? anchor(index, side) : lerpPoint(anchor(index - 1, side), anchor(index + 1, side), glide)
    const x = (base[0] - position[0]) / size
    const y = (base[1] - position[1]) / (pitch * size)
    return [
      Math.sin(yaw) * x - Math.cos(yaw) * y,
      Math.cos(yaw) * x + Math.sin(yaw) * y,
      2 + (planted ? 0 : 8 * Math.sin(Math.PI * phase) * gait),
    ]
  }

  return { position, yaw, size, feet: [foot(-1), foot(1)], swing: Math.cos(Math.PI * step) * gait }
}

function travelerMesh({ yaw, feet, swing }: ReturnType<typeof walkFrame>) {
  const faces: { points: string; fill: string; depth: number }[] = []
  const sin = Math.sin(yaw)
  const cos = Math.cos(yaw)
  const rotate = ([x, y, z]: Vec): Vec => [x * sin + y * cos, -x * cos + y * sin, z]
  const bob = -1.3 * Math.abs(swing)

  function plane(points: Vec[], color: Vec) {
    const vertices = points.map(rotate)
    const normal = unit(cross(sub(vertices[1], vertices[0]), sub(vertices[2], vertices[0])))
    if (dot(camera, normal) <= 0) return
    const light = 0.74 + Math.max(0, dot(normal, sun)) * 0.37 + Math.max(0, normal[2]) * 0.09
    faces.push({
      points: vertices.map(([x, y, z]) => `${x.toFixed(2)},${(y * pitch - z * rise).toFixed(2)}`).join(' '),
      fill: `rgb(${color.map(channel => Math.round(channel * light)).join(',')})`,
      depth: vertices.reduce((depth, vertex) => depth + dot(camera, vertex), 0) / vertices.length,
    })
  }

  function link(a: Vec, b: Vec, ra: Point, rb: Point, color: Vec, sides = 6) {
    const axis = unit(sub(b, a))
    const across = unit(cross(Math.abs(axis[1]) > 0.92 ? [0, 0, 1] : [0, 1, 0], axis))
    const other = cross(axis, across)
    const ring = (center: Vec, radii: Point): Vec[] => Array.from({ length: sides }, (_, i) => {
      const angle = (i + 0.5) * 2 * Math.PI / sides
      const x = Math.cos(angle) * radii[0]
      const y = Math.sin(angle) * radii[1]
      return [center[0] + x * across[0] + y * other[0], center[1] + x * across[1] + y * other[1], center[2] + x * across[2] + y * other[2]]
    })
    const lower = ring(a, ra)
    const upper = ring(b, rb)
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      plane([lower[i], lower[j], upper[j], upper[i]], color)
    }
    plane([...lower].reverse(), color)
    plane(upper, color)
  }

  for (const [i, ankle] of feet.entries()) {
    const side = i === 0 ? -1 : 1
    const hip: Vec = [side * 5.8, 0, 34 + bob]
    const knee: Vec = [mix(hip[0], ankle[0], 0.56), ankle[1] * 0.44 + 3.5, mix(hip[2], ankle[2], 0.48)]
    link([ankle[0], ankle[1] + 1.8, ankle[2] - 1.8], [ankle[0], ankle[1] + 1.8, ankle[2] + 3], [4, 6.7], [3.6, 5.8], colors.shoes)
    link(ankle, knee, [3.1, 3.4], [4.5, 4.1], colors.trousers)
    link(knee, hip, [4.6, 4.1], [5.2, 5.2], colors.trousers)

    const arm = side * swing
    const hand: Vec = [side * 14, -arm * 10 + 1, 33 + bob + Math.abs(arm) * 2]
    const elbow: Vec = [side * 14, arm * -4 - 2, 41 + bob]
    link(hand, [hand[0], hand[1] - 0.2, hand[2] + 4], [2.4, 2.5], [2.7, 2.7], colors.skin)
    link([hand[0], hand[1], hand[2] + 3], elbow, [3, 3], [3.8, 3.7], colors.coat)
    link(elbow, [side * 10, 0, 53 + bob], [3.9, 3.7], [4.4, 4.6], colors.coat)
  }

  link([0, 0, 30 + bob], [0, 0, 44 + bob], [12.3, 7.7], [9.8, 6.4], colors.coat, 8)
  link([0, 0, 43 + bob], [0, 0.8, 54 + bob], [10, 6.5], [12.8, 7.5], colors.coat, 8)
  link([0, 0.5, 53 + bob], [0, 1, 58 + bob], [7.4, 5.7], [5.6, 5], colors.cuffs, 8)
  link([0, 1.8, 56 + bob], [0, 2.4, 67 + bob], [4.9, 4.7], [7.8, 6.7], colors.skin, 8)
  link([0, 0.5, 62 + bob], [0, 0.8, 71 + bob], [7.8, 7.1], [6.9, 6.2], colors.hair, 8)
  link([0, 0.8, 71 + bob], [0, 1.4, 74 + bob], [6.9, 6.2], [3, 3.6], colors.hair, 8)
  link([0, -4, 57 + bob], [0, -4, 65 + bob], [6.8, 3.5], [7.4, 4.5], colors.hair, 8)
  for (const side of [-1, 1]) {
    link([side * 8, -6, 39 + bob], [side * 8, -6, 53 + bob], [1.4, 1.4], [1.4, 1.4], colors.straps, 4)
  }
  link([0, -9, 35 + bob], [0, -9, 50 + bob], [8, 4.8], [8.4, 4.8], colors.bag, 8)
  link([0, -10.2, 45.5 + bob], [0, -9, 51.5 + bob], [8.6, 4.8], [8.3, 4.6], colors.flap, 8)

  return faces.sort((a, b) => a.depth - b.depth)
}

export default function Traveler({ animate, route = landscapeRoute, scale = 1 }: { animate: boolean; route?: readonly Point[]; scale?: number }) {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    if (!animate) return
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let request = 0
    let start: number | undefined

    function tick(now: number) {
      start ??= now
      const elapsed = clamp((now - start) / duration)
      setProgress(elapsed)
      if (elapsed < 1) request = requestAnimationFrame(tick)
    }

    function reduceMotion() {
      if (preference.matches) cancelAnimationFrame(request)
    }

    if (!preference.matches) request = requestAnimationFrame(tick)
    preference.addEventListener('change', reduceMotion)
    return () => {
      cancelAnimationFrame(request)
      preference.removeEventListener('change', reduceMotion)
    }
  }, [animate])

  const pose = walkFrame(animate ? progress : 0, route, scale)
  const faces = travelerMesh(pose)
  return (
    <g data-sprite="traveler" transform={`translate(${pose.position.join(' ')}) scale(${pose.size})`}>
      <ellipse cx="8" cy="3" rx="18" ry="5.5" transform="rotate(11 8 3)" fill="#252a24" opacity=".28" />
      {faces.map(({ points, fill }, i) => <polygon key={i} points={points} fill={fill} stroke={fill} strokeWidth=".25" strokeLinejoin="round" />)}
    </g>
  )
}
