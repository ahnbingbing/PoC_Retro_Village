import * as T from 'three'

export type GuideStage = 'intro' | 'approach' | 'notice' | 'pebble' | 'inspect' | 'onward' | 'memory' | 'reflect'
export type GuideFrame = { stage: GuideStage; elapsed: number; time: number; reduced: boolean }
export type TrailLocation = { x: number; z: number; label: string }

const smooth = T.MathUtils.smoothstep
const lerp = T.MathUtils.lerp

export function createGuide(scene: T.Scene, camera: T.PerspectiveCamera, route: T.CatmullRomCurve3, ground: (x: number, z: number) => number) {
  const distance = route.getLength()
  const stop = route.getSpacedPoints(500).findIndex(p => p.z <= 8.55) / 500
  const location = (progress: number): TrailLocation => {
    const { x, z } = route.getPointAt(progress)
    return { x, z, label: z > 4.7 ? '개울 앞' : z > -1.65 ? '징검다리' : z > -12 ? '마을 어귀' : '숲길' }
  }
  const material = (color: string, settings: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ color, roughness: 0.87, ...settings })
  const fur = material('#a17959')
  const dark = material('#624a3d')
  const cream = material('#d7bc91')
  const eyes = material('#40382a')
  const rocks = ['#827e70', '#918775', '#777268', '#99917e'].map(color => material(color, { flatShading: true }))
  const wood = material('#615040')
  const oval = new T.SphereGeometry(1, 12, 9)
  const wedge = new T.ConeGeometry(1, 1, 4)
  const rock = new T.DodecahedronGeometry(1, 1)
  const tube = new T.CylinderGeometry(1, 1, 1, 8)
  function shape(parent: T.Object3D, geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    const part = new T.Mesh(geo, mat)
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    part.receiveShadow = true
    parent.add(part)
    return part
  }
  for (let row = 0; row < 5; row++) for (let i = 0; i < 9; i++) {
    const z = 6.55 + i * 0.44 + (row % 2) * 0.13
    const part = shape(scene, rock, rocks[(i + row * 3) % rocks.length], -1.24 - (4 - row) * 0.024, 0.10 + row * 0.243, z, 0.238, 0.147, 0.275 + 0.024 * Math.sin(i + row))
    part.rotation.set(Math.sin(i + row * 3) * 0.18, row * 0.19, Math.sin(i * 4) * 0.14)
  }
  const branch = shape(scene, tube, wood, -1.02, 0.79, 5.68, 0.095, 1.56, 0.095)
  branch.rotation.x = Math.PI / 2.12
  shape(scene, rock, rocks[2], -1.57, 0.31, 5.42, 0.37, 0.52, 0.46)

  const cat = new T.Group()
  scene.add(cat)
  const body = shape(cat, oval, fur, 0, 0.255, 0, 0.137, 0.137, 0.28)
  shape(cat, oval, cream, 0, 0.205, -0.166, 0.105, 0.104, 0.122)
  const head = new T.Group()
  head.position.set(0, 0.35, -0.243)
  cat.add(head)
  shape(head, oval, fur, 0, 0.01, -0.012, 0.134, 0.117, 0.121)
  shape(head, oval, cream, 0, -0.038, -0.11, 0.074, 0.043, 0.038)
  shape(head, oval, dark, 0, -0.020, -0.147, 0.023, 0.014, 0.013)
  const eyelids = [-1, 1].map(side => {
    const ear = shape(head, wedge, dark, side * 0.09, 0.111, 0.006, 0.065, 0.135, 0.053)
    ear.rotation.z = -side * 0.25
    return shape(head, oval, eyes, side * 0.064, 0.026, -0.113, 0.021, 0.015, 0.01)
  })
  const feet = Array.from({ length: 4 }, (_, i) => {
    const leg = new T.Group()
    leg.position.set(i % 2 ? 0.083 : -0.083, 0.215, i < 2 ? -0.163 : 0.166)
    cat.add(leg)
    shape(leg, oval, fur, 0, -0.091, 0, 0.043, 0.111, 0.047)
    shape(leg, oval, cream, 0, -0.194, -0.019, 0.041, 0.025, 0.059)
    return leg
  })
  const tail = new T.Group()
  tail.position.set(0, 0.267, 0.23)
  cat.add(tail)
  const tailMiddle = shape(tail, oval, fur, 0, 0.057, 0.10, 0.039, 0.045, 0.147)
  tailMiddle.rotation.x = -0.51
  const tip = shape(tail, oval, dark, 0, 0.152, 0.208, 0.033, 0.092, 0.042)
  tip.rotation.x = 0.34

  const stoneShape = new T.IcosahedronGeometry(1, 2)
  const colors: number[] = []
  const vertices = stoneShape.getAttribute('position')
  const tint = new T.Color()
  for (let i = 0; i < vertices.count; i++) {
    const stripe = Math.sin(vertices.getY(i) * 14 + vertices.getX(i) * 3 + Math.sin(vertices.getZ(i) * 4))
    tint.set(stripe > 0.57 ? '#e0c6a1' : stripe < -0.9 ? '#6e695f' : '#a8a08b')
    colors.push(tint.r, tint.g, tint.b)
  }
  stoneShape.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const wet = material('#fff7ec', { vertexColors: true, roughness: 0.32, metalness: 0.12 })
  const pebble = shape(scene, stoneShape, wet, 0.21, 0.13, 4.88, 0.105, 0.055, 0.081)
  pebble.rotation.z = 0.16
  shape(scene, rock, rocks[1], 0.23, -0.015, 4.86, 0.29, 0.113, 0.25)
  const shine = new T.PointLight('#ffe0ab', 0, 0.68, 2)
  shine.position.copy(pebble.position).y += 0.16
  scene.add(shine)
  const projected = new T.Vector3()

  function draw(p: number, frame: GuideFrame) {
    const { stage, elapsed, time, reduced } = frame
    const inspect = stage === 'inspect' ? elapsed : -1
    pebble.visible = inspect < 0.56 || inspect > 2.75
    shine.intensity = stage === 'notice' || stage === 'pebble' ? (reduced ? 0.19 : 0.23 + 0.085 * Math.sin(time * 2.6)) : 0
    let phase = 0
    let jump = 0
    let pace = 0
    let turn = Math.PI - 0.13
    let dip = 0
    cat.rotation.y = 0
    if (stage === 'intro') {
      const stroll = reduced ? 0 : smooth(elapsed, 0.8, 1.85) * 0.48
      cat.position.set(-1.19, 1.203, 8.95 - stroll)
      pace = !reduced && elapsed > 0.8 && elapsed < 1.85 ? stroll * 20 : 0
      if (pace) turn = Math.PI - 1.68 * Math.sin(Math.PI * smooth(elapsed, 0.8, 1.85))
    } else if (stage === 'approach') {
      phase = T.MathUtils.clamp(p / stop, 0, 1)
      jump = smooth(phase, 0.60, 0.86)
      dip = Math.sin(Math.PI * smooth(phase, 0.48, 0.62)) * 0.055
      cat.position.set(lerp(-1.19, -1.02, jump), lerp(1.203, 0.89, jump) + (!reduced ? 0.43 * Math.sin(jump * Math.PI) : 0), lerp(8.46, 6.64, smooth(phase, 0, 0.61)) - 1.09 * jump)
      pace = !reduced && phase < 0.86 ? phase * 45 : 0
      turn = lerp(-0.24, Math.PI - 0.27, smooth(phase, 0.83, 1))
    } else if (stage === 'onward' || stage === 'memory' || stage === 'reflect') {
      const ahead = route.getPointAt(Math.min(1, p + 2.65 / distance))
      const next = route.getPointAt(Math.min(1, p + 3.15 / distance))
      const z = ahead.z - 0.36
      const x = ahead.x - 0.54
      const crossing = z < 4.9 && z > -1.9
      const depart = smooth(p, stop, stop + 0.1)
      cat.position.set(lerp(-1.02, x, depart), lerp(0.89, crossing ? 0.055 : ground(x, z) + 0.01, depart), lerp(5.55, z, depart))
      cat.rotation.y = next.distanceToSquared(ahead) > 0.001 ? Math.atan2(ahead.x - next.x, ahead.z - next.z) : 0
      pace = !reduced && stage === 'onward' && p < 1 ? p * distance * 18 : 0
      turn = stage === 'onward' ? -0.22 : Math.PI - 0.37
    } else {
      cat.position.set(-1.02, 0.89, 5.55)
      turn = stage === 'notice' || stage === 'pebble' ? Math.PI - 0.72 : Math.PI - 0.22
    }
    body.position.y = 0.255 - (reduced ? 0 : dip)
    head.rotation.set(stage === 'notice' || stage === 'pebble' ? -0.28 : 0, turn, 0)
    const blink = reduced ? 0 : Math.max(0, 1 - Math.abs(((time + 4) % 5) - 0.31) / 0.27)
    for (const eye of eyelids) eye.scale.y = 0.015 * (1 - blink * 0.94)
    tail.rotation.y = reduced ? 0 : Math.sin(time * 2.3) * (pace ? 0.24 : 0.065)
    tip.rotation.z = !reduced && stage === 'intro' && elapsed < 1.2 ? Math.sin(elapsed * Math.PI / 1.2) * 0.40 : 0
    feet.forEach((leg, i) => {
      leg.rotation.x = pace ? Math.sin(pace + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.44 : 0
      if (!reduced && jump > 0 && jump < 1) leg.rotation.x -= Math.sin(jump * Math.PI) * (i < 2 ? 0.72 : -0.52)
    })
  }
  return {
    stop, location, draw, stoneShape, wet,
    hit(x: number, y: number, bounds: DOMRect) {
      projected.copy(pebble.position).project(camera)
      return projected.z < 1 && Math.hypot(x - (bounds.left + (projected.x + 1) * bounds.width / 2), y - (bounds.top + (1 - projected.y) * bounds.height / 2)) < 29
    },
    dispose() {
      for (const g of [oval, wedge, rock, tube, stoneShape]) g.dispose()
      for (const m of [fur, dark, cream, eyes, wood, wet, ...rocks]) m.dispose()
    },
  }
}
