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
  const furSurface = { roughness: .96 }
  const fur = material('#edb081', furSurface)
  const coat = material('#ffffff', { ...furSurface, vertexColors: true })
  const cream = material('#fff0d4', furSurface)
  const innerEar = material('#db9d93', furSurface)
  const nose = material('#cc827e', { roughness: .63 })
  const iris = material('#573328', { roughness: .45 })
  const pupil = material('#30201b', { roughness: .43 })
  const smile = material('#9e6555')
  const eyeLight = new T.MeshBasicMaterial({ color: '#ffe9d1' })
  const rocks = ['#827e70', '#918775', '#777268', '#99917e'].map(color => material(color, { flatShading: true }))
  const wood = material('#615040')
  const oval = new T.SphereGeometry(1, 28, 20)
  const rock = new T.DodecahedronGeometry(1, 1)
  const tube = new T.CylinderGeometry(1, 1, 1, 8)
  const honey = new T.Color('#efb486')
  const ginger = new T.Color('#bd7857')
  const undercoat = new T.Color('#fff0d5')
  const painted = new T.Color()
  function tabby(geometry: T.BufferGeometry, paint: (x: number, y: number, z: number, u: number) => number, blend: (y: number) => number = y => 1 - smooth(y, -0.77, -0.27)) {
    const vertices = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')
    const colors = new Float32Array(vertices.count * 3)
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i)
      const underside = blend(y) * .95
      painted.copy(honey).lerp(undercoat, underside).lerp(ginger, .63 * paint(x, y, z, uv.getX(i)) * (1 - underside * 0.91))
      painted.toArray(colors, i * 3)
    }
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
    return geometry
  }
  const torsoShape = tabby(new T.SphereGeometry(1, 56, 36), (x, y, z) => {
    const curve = z * 13 + Math.sin(y * 2.5 + z * 2) + Math.abs(x) * 1.6
    const flanks = smooth(Math.cos(curve), .35, .94) * smooth(y, -.42 + .26 * Math.sin(z * 8), -.11 + .26 * Math.sin(z * 8))
    return Math.max(flanks, .39 * smooth(y, .85, .99))
  })
  const faceShape = tabby(new T.SphereGeometry(1, 60, 48), (x, y, z) => {
    const cheekX = Math.abs(x)
    const bands = Math.cos((y + cheekX * 0.34) * 21)
    const cheek = smooth(cheekX, 0.43, 0.68) * (1 - smooth(y, 0.19, 0.50)) * smooth(y, -0.61, -0.43)
    const brow = smooth(y, 0.28, 0.51) * (1 - smooth(cheekX, 0.61, 0.75))
    const mMark = 1 - smooth(Math.abs(y - (0.55 + Math.abs(cheekX - 0.22) * 0.81)), 0.039, 0.103)
    const outerMark = (1 - smooth(Math.abs(cheekX - (0.38 + (y - 0.48) * 0.16)), 0.042, 0.10)) * smooth(y, 0.43, 0.61)
    return z < -0.40 ? Math.max(smooth(bands, 0.55, 0.93) * cheek, Math.max(mMark, outerMark) * brow) : 0.44 * smooth(Math.cos(x * 13 + z), 0.50, 0.96) * smooth(y, 0.28, 0.90)
  })
  function sculpt(g: T.BufferGeometry, deform: (x: number, y: number, z: number) => [number, number, number]) {
    const vertices = g.getAttribute('position')
    for (let i = 0; i < vertices.count; i++) vertices.setXYZ(i, ...deform(vertices.getX(i), vertices.getY(i), vertices.getZ(i)))
    g.computeVertexNormals()
    return g
  }
  sculpt(torsoShape, (x, y, z) => [
    x * (1 + .04 * Math.cos(z * 3)),
    y * (.99 + .04 * Math.cos(z * 2)) + .045 * z,
    z,
  ])
  sculpt(faceShape, (x, y, z) => [
    x * (1 + .11 * smooth(-y, -.10, .48) - .19 * smooth(-y, .60, .98)),
    y + .045 * Math.max(0, -z),
    z - .18 * smooth(-z, .48, 1) * Math.exp(-6 * x * x - 10 * (y + .38) ** 2),
  ])
  // One continuous profile per leg, from rounded shoulder or thigh through hock to toes.
  function legMesh(hind: boolean) {
    const stations = hind
      ? [[.066, .014, .024, .035], [.023, .023, .061, .086], [-.044, -.023, .053, .066], [-.093, -.029, .034, .043], [-.139, .018, .024, .029], [-.174, .004, .022, .026], [-.188, -.018, .030, .046], [-.208, -.023, .031, .044], [-.216, -.023, .010, .018]]
      : [[.059, .005, .022, .033], [.016, .006, .048, .061], [-.037, .007, .043, .048], [-.082, .019, .031, .035], [-.123, .008, .023, .027], [-.169, -.003, .022, .028], [-.185, -.018, .031, .046], [-.207, -.023, .030, .043], [-.216, -.024, .010, .019]]
    const spine = new T.CatmullRomCurve3(stations.map(([y, z, rx]) => new T.Vector3(y, z, rx)))
    const depth = new T.CatmullRomCurve3(stations.map(([y, , , rz]) => new T.Vector3(y, rz, 0)))
    const positions: number[] = [], uvs: number[] = [], faces: number[] = []
    const radial = 22, steps = 48
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const { x: y, y: z, z: rx } = spine.getPoint(t)
      const rz = depth.getPoint(t).y
      for (let j = 0; j <= radial; j++) {
        const a = j / radial * Math.PI * 2
        positions.push(rx * Math.cos(a), y, z + rz * Math.sin(a))
        uvs.push(j / radial, 1 - t)
        if (i < steps && j < radial) {
          const k = i * (radial + 1) + j
          faces.push(k, k + 1, k + radial + 1, k + 1, k + radial + 2, k + radial + 1)
        }
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
    g.setIndex(faces)
    g.computeVertexNormals()
    return tabby(g, (x, y, z) => smooth(Math.cos(y * 72 + z * 15 + x * 8 + (hind ? 2 : .6)), .44, .93) * .52, y => 1 - smooth(y, -.165, -.132))
  }
  const frontLeg = legMesh(false), hindLeg = legMesh(true)
  const earShell = sculpt(new T.SphereGeometry(1, 34, 26), (x, y, z) => {
    const taper = .90 - .42 * y
    return [x * taper + .14 * y, y, z * taper + .16 * y]
  })
  const noseShape = sculpt(new T.SphereGeometry(1, 32, 20), (x, y, z) => [x * (1 + .22 * y), y, z])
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
  shape(torso, torsoShape, coat, 0, 0.252, 0.025, 0.165, 0.149, 0.249)
  const neck = shape(torso, torsoShape, coat, 0, 0.275, -0.146, 0.125, 0.126, 0.126)
  neck.rotation.x = .32
  const head = new T.Group()
  head.position.set(0, 0.34, -0.19)
  cat.add(head)
  shape(head, faceShape, coat, 0, 0.014, -0.012, 0.143, 0.121, 0.125)
  shape(head, oval, cream, 0, -0.071, -0.110, 0.071, 0.033, 0.040)
  shape(head, noseShape, nose, 0, -0.032, -0.155, 0.016, .010, .009)
  const smileShape = new T.TubeGeometry(new T.CatmullRomCurve3([
    new T.Vector3(0, -.038, -.159), new T.Vector3(0, -.053, -.161),
    new T.Vector3(.012, -.061, -.164), new T.Vector3(.027, -.061, -.168),
    new T.Vector3(.042, -.054, -.167), new T.Vector3(.048, -.050, -.165),
  ]), 20, .0019, 6, false)
  const whiskers = new T.LineBasicMaterial({ color: '#ac7e63', transparent: true, opacity: .44 })
  const whiskerPositions: number[] = []
  const eyelids = [-1, 1].map(side => {
    const ear = shape(head, earShell, fur, side * .093, .112, .002, side * .060, .066, .040)
    ear.rotation.set(.16, -side * .22, -side * .22)
    shape(ear, earShell, innerEar, .015, -.05, -.55, .65, .68, .58)
    shape(head, oval, cream, side * .029, -.048, -.128, .043, .024, .041).rotation.z = side * .12
    shape(head, smileShape, smile, 0, 0, 0, side, 1, 1)
    for (let i = 0; i < 2; i++) {
      const root = new T.Vector3(side * .064, -.049 - i * .010, -.151)
      const tip = new T.Vector3(side * (.146 - i * .013), -.047 - i * .029, -.112)
      const curve = new T.QuadraticBezierCurve3(root, new T.Vector3(side * .108, root.y + .006, -.149), tip)
      const points = curve.getPoints(5)
      for (let j = 1; j < points.length; j++) whiskerPositions.push(...points[j - 1].toArray(), ...points[j].toArray())
    }
    const eye = new T.Group()
    eye.position.set(side * .061, .027, -.123)
    eye.rotation.set(-.05, -side * .34, 0)
    head.add(eye)
    shape(eye, oval, pupil, 0, 0, 0, .031, .035, .012)
    shape(eye, oval, iris, 0, -.001, -.005, .029, .032, .011)
    shape(eye, oval, pupil, -.002, .002, -.013, .017, .017, .006)
    shape(eye, oval, eyeLight, -.010, .012, -.019, .0057, .0057, .0022)
    shape(eye, oval, eyeLight, .010, -.011, -.016, .0024, .0024, .0011)
    return eye
  })
  const whiskerShape = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(whiskerPositions, 3))
  head.add(new T.LineSegments(whiskerShape, whiskers))
  const fan = new T.Shape()
  fan.moveTo(0, 0)
  fan.bezierCurveTo(-.014, .009, -.029, .013, -.034, .032)
  fan.quadraticCurveTo(-.029, .043, -.018, .038)
  fan.quadraticCurveTo(-.013, .048, -.003, .039)
  fan.lineTo(0, .031)
  fan.quadraticCurveTo(.006, .053, .018, .043)
  fan.quadraticCurveTo(.032, .047, .034, .032)
  fan.quadraticCurveTo(.029, .016, 0, 0)
  const ginkgoShape = new T.ShapeGeometry(fan, 9)
  const ginkgoColor = material('#b7ae43', { side: T.DoubleSide, roughness: 1 })
  const ginkgoLeaf = shape(head, ginkgoShape, ginkgoColor, .100, .094, -.070, 1.12, 1.12, 1.12)
  ginkgoLeaf.rotation.set(.10, -.36, -2.15)
  ginkgoLeaf.visible = false
  const legScale = .80
  const legHeight = .215 * legScale
  const feet = Array.from({ length: 4 }, (_, i) => {
    const leg = new T.Group()
    leg.position.set(i % 2 ? .084 : -.084, legHeight, i < 2 ? -.124 : .148)
    cat.add(leg)
    shape(leg, i < 2 ? frontLeg : hindLeg, coat, 0, 0, 0, 1.12, legScale, 1.05)
    return leg
  })
  const tail = new T.Group()
  tail.position.set(0, 0.256, 0.205)
  cat.add(tail)
  const tailCurve = new T.CatmullRomCurve3([
    new T.Vector3(0, 0, 0), new T.Vector3(.015, .039, .114), new T.Vector3(.012, .136, .198),
    new T.Vector3(-.022, .253, .200), new T.Vector3(-.077, .310, .146), new T.Vector3(-.111, .298, .092),
  ])
  const tailShape = new T.TubeGeometry(tailCurve, 56, .037, 14)
  const tailVertices = tailShape.getAttribute('position')
  for (let i = 0; i <= 56; i++) {
    const t = i / 56
    const center = tailCurve.getPointAt(t)
    const radius = (1 - t * .28) * (1 - .995 * smooth(t, .90, 1))
    for (let j = 0; j <= 14; j++) {
      const k = i * 15 + j
      tailVertices.setXYZ(k, lerp(center.x, tailVertices.getX(k), radius), lerp(center.y, tailVertices.getY(k), radius), lerp(center.z, tailVertices.getZ(k), radius))
    }
  }
  tailShape.computeVertexNormals()
  tabby(tailShape, (_x, _y, _z, u) => .81 * Math.max(smooth(Math.cos(u * 31 + .6), .26, .85), smooth(u, .89, .98)), () => 0)
  shape(tail, tailShape, coat, 0, 0, 0, 1, 1, 1)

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
    ginkgoLeaf.visible = false
    pebble.position.set(0.21, 0.13, 4.88)
    shine.position.set(0.21, 0.29, 4.88)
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
    head.position.y = 0.34 + torso.position.y * 0.82
    head.rotation.set(stage === 'notice' || stage === 'pebble' ? -0.28 : 0.04 * turnTowardPlayer, turn, 0.075 * turnTowardPlayer)
    const blink = reduced ? 0 : Math.max(0, 1 - Math.abs(((time + 4) % 5) - 0.31) / 0.27)
    for (const eye of eyelids) eye.scale.y = 1 - blink * 0.94
    tail.rotation.y = reduced ? 0 : Math.sin(time * 2.3) * (pace ? 0.24 : 0.065)
    tail.rotation.z = !reduced && stage === 'intro' && elapsed < 1.2 ? Math.sin(elapsed * Math.PI / 1.2) * 0.26 : 0
    feet.forEach((leg, i) => {
      const step = pace + (i === 0 || i === 3 ? 0 : Math.PI)
      leg.rotation.x = pace ? Math.sin(step) * (i < 2 ? .41 : .34) : 0
      leg.position.y = legHeight + (pace ? Math.max(0, Math.cos(step)) * .032 : 0)
      if (!reduced && jump > 0 && jump < 1) leg.rotation.x -= Math.sin(jump * Math.PI) * (i < 2 ? 0.72 : -0.52)
    })
  }
  return {
    stop, location, draw, stoneShape, wet,
    placeInPainting(catPosition: T.Vector3, stonePosition: T.Vector3, cameraYaw: number, progress: number, frame: GuideFrame) {
      cat.position.copy(catPosition)
      ginkgoLeaf.visible = true
      const towardViewer = Math.atan2(cat.position.x - camera.position.x, cat.position.z - camera.position.z)
      const atWall = frame.stage === 'intro' || (frame.stage === 'approach' && progress < stop * .86)
      const side = atWall ? -Math.PI / 2 - cameraYaw : -Math.PI * .77 - cameraYaw
      const lead = frame.stage === 'intro'
        ? smooth(frame.elapsed, 1.15, 1.60) * (1 - smooth(frame.elapsed, 2.53, 3.25))
        : frame.stage === 'approach' || frame.stage === 'onward' ? (frame.moving ? 1 - turnTowardPlayer : .05) : 0
      cat.rotation.y = side + wrapAngle(towardViewer - side) * .31 * (1 - lead)
      head.rotation.y = lerp(T.MathUtils.clamp(wrapAngle(towardViewer - cat.rotation.y), -1.36, 1.36), 0, lead)
      pebble.position.copy(stonePosition)
      pebble.visible &&= frame.stage === 'notice' || frame.stage === 'pebble' || frame.stage === 'inspect'
      shine.position.copy(pebble.position).add(new T.Vector3(0, .16, 0))
    },
    hit(x: number, y: number, bounds: DOMRect) {
      if (!pebble.visible) return false
      projected.copy(pebble.position).project(camera)
      return projected.z < 1 && Math.hypot(x - (bounds.left + (projected.x + 1) * bounds.width / 2), y - (bounds.top + (1 - projected.y) * bounds.height / 2)) < 29
    },
    dispose() {
      for (const g of [oval, earShell, noseShape, smileShape, rock, tube, torsoShape, faceShape, frontLeg, hindLeg, tailShape, stoneShape, whiskerShape, ginkgoShape]) g.dispose()
      for (const m of [fur, coat, cream, innerEar, nose, iris, pupil, smile, eyeLight, wood, wet, whiskers, ginkgoColor, ...rocks]) m.dispose()
    },
  }
}
