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
  const furSurface = { roughness: 1 }
  const fur = material('#dd9a54', furSurface)
  const coat = material('#ffffff', { ...furSurface, vertexColors: true })
  const innerEar = material('#d29273', furSurface)
  const nose = material('#ba7461', { roughness: .89 })
  const iris = material('#ac763b', { roughness: .95 })
  const irisEdge = material('#6a452b', { roughness: .97 })
  const pupil = material('#342419', { roughness: .95 })
  const smile = material('#855440')
  const eyeLight = material('#e4c69c', { roughness: 1 })
  const rocks = ['#827e70', '#918775', '#777268', '#99917e'].map(color => material(color, { flatShading: true }))
  const wood = material('#615040')
  const oval = new T.SphereGeometry(1, 28, 20)
  const rock = new T.DodecahedronGeometry(1, 1)
  const tube = new T.CylinderGeometry(1, 1, 1, 8)
  const honey = new T.Color('#e8a558')
  const ginger = new T.Color('#a96432')
  const undercoat = new T.Color('#f9e2b8')
  const painted = new T.Color()
  function tabby(geometry: T.BufferGeometry, paint: (x: number, y: number, z: number, u: number) => number,
    blend: (y: number, x: number, z: number, u: number) => number = y => 1 - smooth(y, -.64, -.28), frequency = 1) {
    const vertices = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')
    const colors = new Float32Array(vertices.count * 3)
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i)
      const u = uv.getX(i)
      const stroke = Math.sin((x * 43 + y * 42 + z * 103) * frequency + Math.sin((y * 11 - z * 10) * frequency) * 1.9)
      const wash = Math.sin((x * 10 - z * 17) * frequency) * Math.sin(y * 15 * frequency + .4)
      const underside = blend(y + stroke * .025 / frequency, x, z, u)
      // Irregular pigment and tapered edges sit in the color, not in a shiny surface or noisy bump.
      const marking = paint(x, y, z + stroke * .019 / frequency, u)
      painted.copy(honey).lerp(ginger, T.MathUtils.clamp(marking * (.90 + .08 * stroke + .05 * wash), 0, 1))
        .lerp(undercoat, underside * .98).multiplyScalar(1 + stroke * .027 + wash * .046)
      painted.toArray(colors, i * 3)
    }
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
    return geometry
  }
  const flankBrush = [
    [-.82, -.28, -.15, .13], [-.59, .03, -.38, .12], [-.34, .16, -.52, .14],
    [-.03, .21, -.61, .13], [.25, .18, -.31, .14], [.49, .09, -.55, .15], [.72, -.04, -.25, .11],
  ]
  const torsoShape = tabby(new T.SphereGeometry(1, 96, 70), (x, y, z) => {
    const side = z + x * .047
    let marking = 0
    for (const [center, rake, end, width] of flankBrush) {
      const wetEdge = side - (center - rake * y + .08 * y * y)
      const radius = width * (.40 + .60 * smooth(y, end, .65))
      const endBrush = smooth(y, end + .045 * Math.sin(side * 31 + x * 12), end + .26)
      marking = Math.max(marking, (1 - smooth(Math.abs(wetEdge), radius * .40, radius)) * endBrush)
    }
    return marking
  }, (y, x, z) => Math.max(1 - smooth(y, -.53 + .05 * Math.sin(z * 21), -.34),
    smooth(-z, .52, .86) * (1 - smooth(Math.abs(x), .18, .52)) * (1 - smooth(y, .55, .88))))
  const faceShape = tabby(new T.SphereGeometry(1, 88, 62), (x, y, z) => {
    const side = Math.abs(x)
    const cheek = smooth(side, .39, .65) * (1 - smooth(y, .07, .28)) * smooth(y, -.61, -.41)
    const cheekStroke = smooth(Math.cos((y + side * .55) * 20), .3, .94) * cheek
    const brow = smooth(y, .27, .55) * (1 - smooth(y, .81, .97))
    const marks = [[0, -.08], [.32, .20]]
    const forehead = marks.reduce((mark, [center, angle]) =>
      Math.max(mark, (1 - smooth(Math.abs(side - center - angle * (y - .55)), .022, .107)) * brow), 0)
    return z < -.36 ? Math.max(cheekStroke, forehead) : .58 * smooth(Math.cos(x * 13 + z), .38, .96) * smooth(y, .25, .72)
  }, (y, x, z) => Math.max(1 - smooth(y, -.66, -.43), smooth(-z, .42, .81) * (1 - smooth(y, -.33 + Math.abs(x) * .12, -.20 + Math.abs(x) * .12))))
  function sculpt(g: T.BufferGeometry, deform: (x: number, y: number, z: number) => [number, number, number]) {
    const vertices = g.getAttribute('position')
    for (let i = 0; i < vertices.count; i++) vertices.setXYZ(i, ...deform(vertices.getX(i), vertices.getY(i), vertices.getZ(i)))
    g.computeVertexNormals()
    return g
  }
  sculpt(torsoShape, (x, y, z) => [
    x * (.94 + .12 * Math.sin(z * 2.65) ** 2 - .10 * smooth(-z, .61, 1)),
    y * (.92 + .12 * Math.cos((z + .18) * 3.6)) + .57 * smooth(-z, .44, 1) + .14 * smooth(z, .1, .81),
    z - .09 * smooth(-z, .44, 1),
  ])
  const faceX = .120, faceY = .103, faceDepth = .119, faceLift = .017, faceInset = -.012
  const cheekWidth = (y: number) => .99 + .11 * Math.exp(-((y + .26) ** 2) * 8) - .28 * smooth(-y, .50, .99)
  const noseBridge = (x: number, y: number, z: number) =>
    .34 * smooth(-z, .39, .97) * Math.exp(-5.5 * x * x - 12 * (y + .38) ** 2)
  sculpt(faceShape, (x, y, z) => [
    x * cheekWidth(y), y, z - noseBridge(x, y, z),
  ])
  function faceSurface(x: number, y: number, relief = 0) {
    const ny = (y - faceLift) / faceY
    const nx = x / (faceX * cheekWidth(ny))
    const nz = -Math.sqrt(Math.max(0, 1 - ny * ny - nx * nx))
    return faceInset + (nz - noseBridge(nx, ny, nz)) * faceDepth - relief
  }
  // One continuous profile per leg, from rounded shoulder or thigh through hock to toes.
  function legMesh(hind: boolean) {
    const stations = hind
      ? [[.066, .014, .024, .035], [.023, .023, .061, .086], [-.044, -.023, .053, .066], [-.093, -.029, .034, .043], [-.139, .018, .024, .029], [-.174, .004, .022, .026], [-.188, -.018, .030, .046], [-.208, -.023, .031, .044], [-.216, -.023, .010, .018]]
      : [[.059, .005, .022, .033], [.016, .006, .048, .061], [-.037, .007, .043, .048], [-.082, .019, .031, .035], [-.123, .008, .023, .027], [-.169, -.003, .022, .028], [-.185, -.018, .031, .046], [-.207, -.023, .030, .043], [-.216, -.024, .010, .019]]
    const spine = new T.CatmullRomCurve3(stations.map(([y, z, rx]) => new T.Vector3(y, z, rx)))
    const depth = new T.CatmullRomCurve3(stations.map(([y, , , rz]) => new T.Vector3(y, rz, 0)))
    const positions: number[] = [], uvs: number[] = [], faces: number[] = []
    const radial = 30, steps = 62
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
    return tabby(g, (x, y, z) => smooth(Math.cos(y * 78 + z * 18 + x * 11 + Math.sin(y * 31)), .28, .91) * .82,
      y => 1 - smooth(y, -.175, -.133), 8)
  }
  const frontLeg = legMesh(false), hindLeg = legMesh(true)
  const earShell = sculpt(new T.SphereGeometry(1, 34, 26), (x, y, z) => {
    const taper = .86 - .57 * y
    return [x * taper + .20 * y, y, z * taper + .15 * y]
  })
  const noseShape = sculpt(new T.SphereGeometry(1, 32, 20), (x, y, z) => [x * (1 + .22 * y), y, z])
  const eyeShape = sculpt(new T.SphereGeometry(1, 36, 24), (x, y, z) =>
    [x, y * (1 - .40 * Math.abs(x)) + x * .14 - .1 * x * x, z])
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
  shape(torso, torsoShape, coat, 0, .296, .013, .129, .115, .288)
  const head = new T.Group()
  const headHeight = .382
  head.position.set(0, headHeight, -.224)
  cat.add(head)
  shape(head, faceShape, coat, 0, faceLift, faceInset, faceX, faceY, faceDepth)
  shape(head, noseShape, nose, 0, -.025, faceSurface(0, -.025, .002), .014, .008, .006)
  const mouthStroke = [[0, -.030], [0, -.041], [.007, -.048], [.018, -.051], [.030, -.049], [.039, -.045]]
  const smileShape = new T.TubeGeometry(new T.CatmullRomCurve3(mouthStroke.map(([x, y]) =>
    new T.Vector3(x, y, faceSurface(x, y, .001)))), 20, .0013, 6, false)
  const whiskers = new T.LineBasicMaterial({ color: '#ead2a7', transparent: true, opacity: .68 })
  const whiskerPositions: number[] = []
  const eyelids = [-1, 1].map(side => {
    const ear = shape(head, earShell, fur, side * .079, .105, .008, side * .051, .072, .031)
    ear.rotation.set(.12, -side * .19, -side * .21)
    shape(ear, earShell, innerEar, .015, -.024, -.50, .64, .70, .54)
    shape(head, smileShape, smile, 0, 0, 0, side, 1, 1)
    for (let i = 0; i < 3; i++) {
      const x = side * (.043 + i * .004), y = -.036 - i * .006
      const root = new T.Vector3(x, y, faceSurface(x, y, .001))
      const tip = new T.Vector3(side * (.151 - i * .011), -.027 - i * .031, -.107)
      const curve = new T.QuadraticBezierCurve3(root, new T.Vector3(side * .100, root.y + .010, -.149), tip)
      const points = curve.getPoints(5)
      for (let j = 1; j < points.length; j++) whiskerPositions.push(...points[j - 1].toArray(), ...points[j].toArray())
    }
    const eye = new T.Group()
    eye.position.set(side * .053, .032, faceSurface(side * .053, .032, .001))
    eye.rotation.set(-.065, -side * .43, 0)
    head.add(eye)
    shape(eye, eyeShape, pupil, 0, .001, -.001, side * .029, .019, .008)
    shape(eye, eyeShape, irisEdge, 0, -.001, -.004, side * .025, .016, .007)
    shape(eye, oval, iris, -side * .002, -.002, -.011, .0135, .0125, .0045)
    shape(eye, oval, pupil, -side * .002, 0, -.014, .0086, .0098, .003)
    shape(eye, oval, eyeLight, -.005, .006, -.017, .0026, .0025, .0014)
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
  const ginkgoLight = new T.Color('#dcc46a'), ginkgoShade = new T.Color('#82883c')
  const leafPoints = ginkgoShape.getAttribute('position')
  const leafColors: number[] = []
  for (let i = 0; i < leafPoints.count; i++) {
    const x = leafPoints.getX(i), y = leafPoints.getY(i)
    const ray = Math.sin(Math.atan2(x, y + .002) * 40)
    painted.copy(ginkgoShade).lerp(ginkgoLight, .23 + .56 * smooth(y, 0, .041) + ray * .14)
    leafColors.push(painted.r, painted.g, painted.b)
    leafPoints.setZ(i, .005 * Math.cos(x * 66) * smooth(y, 0, .030))
  }
  ginkgoShape.setAttribute('color', new T.Float32BufferAttribute(leafColors, 3))
  ginkgoShape.computeVertexNormals()
  const ginkgoColor = material('#ffffff', { side: T.DoubleSide, vertexColors: true, roughness: 1 })
  const ginkgoLeaf = shape(head, ginkgoShape, ginkgoColor, .092, .102, -.066, 1.10, 1.10, 1.10)
  ginkgoLeaf.rotation.set(.10, -.36, -2.15)
  const legScale = 1.18
  const legHeight = .215 * legScale
  const feet = Array.from({ length: 4 }, (_, i) => {
    const leg = new T.Group()
    leg.position.set(i % 2 ? .077 : -.077, legHeight, i < 2 ? -.167 : .174)
    cat.add(leg)
    shape(leg, i < 2 ? frontLeg : hindLeg, coat, 0, 0, 0, .99, legScale, .96)
    return leg
  })
  const tail = new T.Group()
  tail.position.set(0, .321, .239)
  cat.add(tail)
  const tailCurve = new T.CatmullRomCurve3([
    new T.Vector3(0, 0, 0), new T.Vector3(.015, .043, .110), new T.Vector3(.022, .151, .167),
    new T.Vector3(.004, .260, .158), new T.Vector3(-.042, .327, .191),
    new T.Vector3(-.087, .325, .235), new T.Vector3(-.117, .289, .249),
  ])
  const tailSteps = 68, tailRings = 20
  const tailShape = new T.TubeGeometry(tailCurve, tailSteps, .040, tailRings)
  const tailVertices = tailShape.getAttribute('position')
  for (let i = 0; i <= tailSteps; i++) {
    const t = i / tailSteps
    const center = tailCurve.getPointAt(t)
    const radius = (1 - t * .25 + .30 * smooth(t, .72, .92)) * Math.sqrt(1 - .999 * smooth(t, .90, 1))
    for (let j = 0; j <= tailRings; j++) {
      const k = i * (tailRings + 1) + j
      tailVertices.setXYZ(k, lerp(center.x, tailVertices.getX(k), radius), lerp(center.y, tailVertices.getY(k), radius), lerp(center.z, tailVertices.getZ(k), radius))
    }
  }
  tailShape.computeVertexNormals()
  tabby(tailShape, (x, y, z, u) => .87 * smooth(Math.cos(u * 29 + x * 10 + y * 7 + z * 2), .04, .89),
    (_y, x, _z, u) => smooth(u + .057 * x, .80, .94), 5)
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
    head.position.y = headHeight + torso.position.y * 0.82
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
      for (const g of [oval, earShell, noseShape, eyeShape, smileShape, rock, tube, torsoShape, faceShape, frontLeg, hindLeg, tailShape, stoneShape, whiskerShape, ginkgoShape]) g.dispose()
      for (const m of [fur, coat, innerEar, nose, iris, irisEdge, pupil, smile, eyeLight, wood, wet, whiskers, ginkgoColor, ...rocks]) m.dispose()
    },
  }
}
