import * as T from 'three'

export type GuideStage = 'intro' | 'approach' | 'notice' | 'pebble' | 'inspect' | 'onward' | 'memory' | 'reflect'
export type GuideFrame = { stage: GuideStage; elapsed: number; time: number; reduced: boolean; pebbleTaken: boolean; moving: boolean }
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
  const fur = material('#dba252')
  const coat = material('#ffffff', { vertexColors: true, roughness: 0.92 })
  const dark = material('#92572d')
  const cream = material('#f1d7a4')
  const innerEar = material('#c79784')
  const iris = material('#b7a665')
  const pupil = material('#302a22')
  const rocks = ['#827e70', '#918775', '#777268', '#99917e'].map(color => material(color, { flatShading: true }))
  const wood = material('#615040')
  const oval = new T.SphereGeometry(1, 18, 13)
  const wedge = new T.ConeGeometry(1, 1, 4)
  const rock = new T.DodecahedronGeometry(1, 1)
  const tube = new T.CylinderGeometry(1, 1, 1, 8)
  const honey = new T.Color('#e0aa58')
  const ginger = new T.Color('#a96332')
  const undercoat = new T.Color('#f1d49c')
  const painted = new T.Color()
  function tabby(geometry: T.BufferGeometry, paint: (x: number, y: number, z: number, u: number) => number, belly = true) {
    const vertices = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')
    const colors = new Float32Array(vertices.count * 3)
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i)
      const underside = belly ? (1 - smooth(y, -0.78, -0.30)) * 0.93 : 0
      painted.copy(honey).lerp(undercoat, underside).lerp(ginger, paint(x, y, z, uv.getX(i)) * (1 - underside * 0.91))
      painted.multiplyScalar(0.96 + 0.035 * Math.sin(x * 81 + z * 145) + 0.025 * Math.cos(y * 97 - x * 38))
      painted.toArray(colors, i * 3)
    }
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
    return geometry
  }
  const torsoShape = tabby(new T.SphereGeometry(1, 56, 36), (x, y, z) => {
    const curve = z * 17.5 + Math.sin(y * 4.5 + z * 5) * 1.16 + Math.abs(x) * 1.6
    return smooth(Math.cos(curve), 0.54, 0.90) * smooth(y, -0.60 + 0.14 * Math.sin(z * 17), -0.31)
  })
  const faceShape = tabby(new T.SphereGeometry(1, 60, 48), (x, y, z) => {
    const cheekX = Math.abs(x)
    const bands = Math.cos((y + cheekX * 0.34) * 21)
    const cheek = smooth(cheekX, 0.38, 0.60) * (1 - smooth(y, 0.25, 0.56)) * smooth(y, -0.53, -0.41)
    const brow = smooth(y, 0.28, 0.51) * (1 - smooth(cheekX, 0.61, 0.75))
    const mMark = 1 - smooth(Math.abs(y - (0.55 + Math.abs(cheekX - 0.22) * 0.81)), 0.039, 0.103)
    const outerMark = (1 - smooth(Math.abs(cheekX - (0.38 + (y - 0.48) * 0.16)), 0.042, 0.10)) * smooth(y, 0.43, 0.61)
    return z < -0.40 ? Math.max(smooth(bands, 0.55, 0.93) * cheek, Math.max(mMark, outerMark) * brow) : 0.44 * smooth(Math.cos(x * 13 + z), 0.50, 0.96) * smooth(y, 0.28, 0.90)
  })
  const legShape = tabby(new T.SphereGeometry(1, 24, 20), (_x, y) => smooth(Math.cos(y * 13.5), 0.64, 0.93), false)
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
  const torso = new T.Group()
  cat.add(torso)
  shape(torso, torsoShape, coat, 0, 0.278, 0.025, 0.126, 0.123, 0.287)
  shape(torso, oval, cream, 0, 0.231, -0.184, 0.091, 0.089, 0.108)
  const head = new T.Group()
  head.position.set(0, 0.35, -0.243)
  cat.add(head)
  shape(head, faceShape, coat, 0, 0.01, -0.014, 0.135, 0.109, 0.122)
  shape(head, oval, cream, 0, -0.058, -0.086, 0.070, 0.030, 0.044)
  shape(head, wedge, innerEar, 0, -0.026, -0.151, 0.019, 0.025, 0.009).rotation.z = Math.PI
  const whiskers = new T.LineBasicMaterial({ color: '#ddc097', transparent: true, opacity: 0.70 })
  const whiskerPositions: number[] = []
  const eyelids = [-1, 1].map(side => {
    const ear = shape(head, wedge, fur, side * 0.090, 0.125, -0.003, 0.066, 0.155, 0.050)
    ear.rotation.z = -side * 0.19
    const inner = shape(head, wedge, innerEar, side * 0.09, 0.125, -0.026, 0.044, 0.117, 0.026)
    inner.rotation.z = ear.rotation.z
    shape(head, oval, cream, side * 0.039, -0.044, -0.112, 0.043, 0.023, 0.035)
    for (let i = 0; i < 3; i++) {
      whiskerPositions.push(side * .062, -.046 + i * .011, -.139, side * (.154 + i * .013), -.063 + i * .028, -.122)
    }
    const eye = new T.Group()
    eye.position.set(side * 0.068, 0.025, -0.112)
    eye.rotation.y = -side * 0.28
    head.add(eye)
    shape(eye, oval, pupil, 0, 0, 0, 0.027, 0.014, 0.009)
    shape(eye, oval, iris, 0, 0, -0.007, 0.021, 0.011, 0.006)
    shape(eye, oval, pupil, 0, 0, -0.011, 0.008, 0.012, 0.003)
    shape(eye, oval, cream, -0.007, 0.005, -0.014, 0.004, 0.004, 0.002)
    return eye
  })
  const whiskerShape = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(whiskerPositions, 3))
  head.add(new T.LineSegments(whiskerShape, whiskers))
  const feet = Array.from({ length: 4 }, (_, i) => {
    const leg = new T.Group()
    leg.position.set(i % 2 ? 0.083 : -0.083, 0.215, i < 2 ? -0.163 : 0.166)
    cat.add(leg)
    shape(leg, legShape, coat, 0, -0.069, i < 2 ? 0 : -0.019, i < 2 ? 0.042 : 0.056, 0.081, 0.052)
    shape(leg, legShape, coat, 0, -0.148, i < 2 ? -0.007 : 0.008, 0.031, 0.059, 0.033)
    shape(leg, oval, cream, 0, -0.197, -0.026, 0.036, 0.021, 0.055)
    return leg
  })
  const tail = new T.Group()
  tail.position.set(0, 0.267, 0.23)
  cat.add(tail)
  const tailCurve = new T.CatmullRomCurve3([
    new T.Vector3(0, 0, 0), new T.Vector3(0.011, 0.037, 0.134), new T.Vector3(-0.011, 0.15, 0.235),
    new T.Vector3(-0.045, 0.28, 0.239), new T.Vector3(-0.078, 0.333, 0.192),
  ])
  const tailShape = tabby(new T.TubeGeometry(tailCurve, 34, 0.026, 9), (_x, _y, _z, u) => smooth(Math.cos(u * 38), 0.24, 0.78), false)
  const tailTip = tailCurve.getPoint(1)
  shape(tail, tailShape, coat, 0, 0, 0, 1, 1, 1)
  shape(tail, oval, dark, tailTip.x, tailTip.y, tailTip.z, 0.029, 0.031, 0.036)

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
  let turnTowardPlayer = 0
  let lastTime = 0
  const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

  function draw(p: number, frame: GuideFrame) {
    const { stage, elapsed, time, reduced, pebbleTaken } = frame
    pebble.visible = !pebbleTaken || (stage === 'inspect' && elapsed < 0.56)
    shine.intensity = pebble.visible && (stage === 'notice' || stage === 'pebble') ? (reduced ? 0.19 : 0.23 + 0.085 * Math.sin(time * 2.6)) : 0
    let phase = 0
    let jump = 0
    let pace = 0
    let turn = -1.08
    let dip = 0
    cat.rotation.y = 0
    if (stage === 'intro') {
      const stroll = reduced ? 0 : smooth(elapsed, 1.4, 2.6)
      const lead = reduced ? 0 : smooth(elapsed, 1.01, 1.55) * (1 - smooth(elapsed, 2.42, 3.02))
      cat.position.set(-1.20, 1.21, 9.20 - stroll * 0.74)
      cat.rotation.y = lerp(-1.60, 0.02, lead)
      turn = lerp(-1.09, -0.14, lead)
      pace = !reduced && elapsed > 1.40 && elapsed < 2.60 ? stroll * 20 : 0
    } else if (stage === 'approach') {
      phase = T.MathUtils.clamp(p / stop, 0, 1)
      jump = smooth(phase, 0.60, 0.86)
      dip = Math.sin(Math.PI * smooth(phase, 0.48, 0.62)) * 0.055
      cat.position.set(lerp(-1.19, -1.02, jump), lerp(1.203, 0.89, jump) + (!reduced ? 0.43 * Math.sin(jump * Math.PI) : 0), lerp(8.46, 6.64, smooth(phase, 0, 0.61)) - 1.09 * jump)
      pace = !reduced && frame.moving && phase < 0.86 ? phase * 45 : 0
      const glance = smooth(phase, 0.82, 1)
      cat.rotation.y = lerp(0, -1.32, glance)
      turn = lerp(-0.18, -1.30, glance)
    } else if (stage === 'onward' || stage === 'memory' || stage === 'reflect') {
      const ahead = route.getPointAt(Math.min(1, p + 2.65 / distance))
      const next = route.getPointAt(Math.min(1, p + 3.15 / distance))
      const z = ahead.z - 0.36
      const crossing = z < 4.9 && z > -1.9
      const x = ahead.x - (crossing ? 0.17 : 0.84)
      const depart = smooth(p, stop, stop + 0.1)
      cat.position.set(lerp(-1.02, x, depart), lerp(0.89, crossing ? 0.055 : ground(x, z) + 0.01, depart), lerp(5.55, z, depart))
      cat.rotation.y = next.distanceToSquared(ahead) > 0.001 ? Math.atan2(ahead.x - next.x, ahead.z - next.z) : 0
      pace = !reduced && frame.moving && stage === 'onward' && p < 1 ? p * distance * 18 : 0
      turn = stage === 'onward' ? -0.13 + Math.sin(p * distance * 1.05) * 0.23 : -1.09
      if (stage !== 'onward') cat.rotation.y = -1.57
    } else {
      cat.position.set(-1.02, 0.89, 5.55)
      cat.rotation.y = -1.32
      turn = stage === 'notice' || stage === 'pebble' ? -1.36 : -1.16
    }
    const walkingBeat = Math.cos(p * distance * 1.49)
    const approachGlance = stage === 'approach' && (phase < 0.47 || phase >= 0.84)
    const showFace = (stage === 'onward' || approachGlance) && (!frame.moving || walkingBeat > 0.12)
    const elapsedTime = Math.min(0.12, Math.max(0, time - lastTime))
    lastTime = time
    turnTowardPlayer = reduced ? Number(showFace) : lerp(turnTowardPlayer, Number(showFace), 1 - Math.exp(-elapsedTime * 9))
    if (stage === 'onward' || stage === 'approach') {
      const towardPlayer = Math.atan2(cat.position.x - camera.position.x, cat.position.z - camera.position.z)
      const relative = wrapAngle(towardPlayer - cat.rotation.y)
      const bodyHalfTurn = T.MathUtils.clamp(relative * 0.66, -1.85, 1.85) * turnTowardPlayer
      cat.rotation.y += bodyHalfTurn
      turn = lerp(turn, T.MathUtils.clamp(relative - bodyHalfTurn, -1.50, 1.50), turnTowardPlayer)
    }
    torso.position.y = reduced ? 0 : (pace ? Math.sin(pace * 2) * 0.012 : 0) - dip
    head.position.y = 0.35 + torso.position.y * 0.82
    head.rotation.set(stage === 'notice' || stage === 'pebble' ? -0.28 : 0.04 * turnTowardPlayer, turn, 0.075 * turnTowardPlayer)
    const blink = reduced ? 0 : Math.max(0, 1 - Math.abs(((time + 4) % 5) - 0.31) / 0.27)
    for (const eye of eyelids) eye.scale.y = 1 - blink * 0.94
    tail.rotation.y = reduced ? 0 : Math.sin(time * 2.3) * (pace ? 0.24 : 0.065)
    tail.rotation.z = !reduced && stage === 'intro' && elapsed < 1.2 ? Math.sin(elapsed * Math.PI / 1.2) * 0.26 : 0
    feet.forEach((leg, i) => {
      leg.rotation.x = pace ? Math.sin(pace + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.44 : 0
      if (!reduced && jump > 0 && jump < 1) leg.rotation.x -= Math.sin(jump * Math.PI) * (i < 2 ? 0.72 : -0.52)
    })
  }
  return {
    stop, location, draw, stoneShape, wet,
    hit(x: number, y: number, bounds: DOMRect) {
      if (!pebble.visible) return false
      projected.copy(pebble.position).project(camera)
      return projected.z < 1 && Math.hypot(x - (bounds.left + (projected.x + 1) * bounds.width / 2), y - (bounds.top + (1 - projected.y) * bounds.height / 2)) < 29
    },
    dispose() {
      for (const g of [oval, wedge, rock, tube, torsoShape, faceShape, legShape, tailShape, stoneShape, whiskerShape]) g.dispose()
      for (const m of [fur, coat, dark, cream, innerEar, iris, pupil, wood, wet, whiskers, ...rocks]) m.dispose()
    },
  }
}
