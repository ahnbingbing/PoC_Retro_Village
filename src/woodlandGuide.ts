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
  const fur = material('#d29350', { roughness: .98 })
  const coat = material('#ffffff', { roughness: .98, vertexColors: true })
  const cream = material('#ead4ae')
  const innerEar = material('#b08672')
  const nose = material('#845849', { roughness: .62 })
  const iris = material('#a8aa60', { roughness: .40 })
  const pupil = material('#211a16', { roughness: .29 })
  const rocks = ['#827e70', '#918775', '#777268', '#99917e'].map(color => material(color, { flatShading: true }))
  const wood = material('#615040')
  const oval = new T.SphereGeometry(1, 28, 20)
  const rock = new T.DodecahedronGeometry(1, 1)
  const tube = new T.CylinderGeometry(1, 1, 1, 8)
  const honey = new T.Color('#dd9d55')
  const ginger = new T.Color('#a15731')
  const undercoat = new T.Color('#f4ddb5')
  const painted = new T.Color()
  function tabby(geometry: T.BufferGeometry, paint: (x: number, y: number, z: number, u: number) => number, blend: (y: number) => number = y => 1 - smooth(y, -0.77, -0.27)) {
    const vertices = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')
    const colors = new Float32Array(vertices.count * 3)
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i)
      const underside = blend(y) * .95
      painted.copy(honey).lerp(undercoat, underside).lerp(ginger, paint(x, y, z, uv.getX(i)) * (1 - underside * 0.91))
      painted.multiplyScalar(.98 + .037 * Math.sin(x * 22 + z * 18 + y * 10) + .016 * Math.sin(x * 94 + z * 135 + 2 * Math.sin(y * 75)))
      painted.toArray(colors, i * 3)
    }
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
    return geometry
  }
  // The shoulder, neck, ribs, waist and haunch are cross sections of one surface.
  const profile = [
    [-.273,.369,.004,.006], [-.238,.369,.064,.066], [-.185,.348,.087,.090], [-.126,.333,.113,.106],
    [-.053,.322,.109,.101], [.031,.325,.093,.083], [.109,.331,.107,.094], [.174,.334,.107,.089],
    [.218,.341,.075,.064], [.249,.350,.036,.035], [.258,.354,.003,.003],
  ]
  const spine = new T.CatmullRomCurve3(profile.map(([z,y,w]) => new T.Vector3(z,y,w)), false, 'catmullrom', .5)
  const depths = new T.CatmullRomCurve3(profile.map(([z,,,h]) => new T.Vector3(z,h,0)), false, 'catmullrom', .5)
  const stripeMarks = [[-.149,.015,-.38,.45],[-.090,.012,-.64,.58],[-.021,.016,-.32,.79],[.048,.010,-.53,.50],[.126,.015,-.44,.57],[.191,.012,-.16,.67]]
  const torsoShape = new T.BufferGeometry()
  const skin: number[] = [], skinColor: number[] = [], skinFaces: number[] = []
  const rings = 84, sides = 64
  for (let i = 0; i <= rings; i++) {
    const p = spine.getPoint(i / rings), depth = depths.getPoint(i / rings).y
    for (let j = 0; j < sides; j++) {
      const a = j / sides * Math.PI * 2, up = Math.sin(a), flank = Math.cos(a)
      skin.push(p.z * flank, p.y + up * depth, p.x)
      let stripes = .48 * smooth(up, .91, .999)
      for (const [start,width,end,slant] of stripeMarks) {
        const sweep = (1 - up) * slant
        const center = start - .037 * sweep - .027 * Math.sin(sweep * 2.1) + .005 * Math.sin(a * 11 + start * 48)
        const taper = smooth(up, end, end + .26)
        const edge = width * (.49 + .61 * taper) + .0018 * Math.sin(a * 46 + start * 340)
        stripes = Math.max(stripes, (1 - smooth(Math.abs(p.x - center), edge * .36, edge * 1.25)) * taper * .83)
      }
      const bib = (1 - smooth(up, -.73, -.18 + .42 * (1 - smooth(p.x, -.2, -.08))))
      painted.copy(honey).lerp(undercoat, bib * .96).lerp(ginger, stripes * (1 - bib))
      painted.multiplyScalar(1 + .043 * Math.sin(a * 4 + p.x * 27) + .013 * Math.sin(a * 33 + p.x * 160))
      painted.toArray(skinColor, skinColor.length)
      if (i < rings) {
        const k = i * sides + j, n = i * sides + (j + 1) % sides
        skinFaces.push(k,n,k+sides,n,n+sides,k+sides)
      }
    }
  }
  torsoShape.setAttribute('position', new T.Float32BufferAttribute(skin, 3))
  torsoShape.setAttribute('color', new T.Float32BufferAttribute(skinColor, 3))
  torsoShape.setIndex(skinFaces)
  torsoShape.computeVertexNormals()
  const faceShape = tabby(new T.SphereGeometry(1, 100, 72), (x, y, z) => {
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
  sculpt(faceShape, (x, y, z) => [
    x * (1 + .10 * Math.exp(-9 * (y + .27) ** 2) - .29 * smooth(-y, .14, .92)),
    y + .057 * Math.max(0, -z),
    z - .27 * smooth(-z, .39, 1) * Math.exp(-9 * (Math.abs(x) - .23) ** 2 - 16 * (y + .41) ** 2),
  ])
  // One continuous profile per leg, from rounded shoulder or thigh through hock to toes.
  function legMesh(hind: boolean) {
    const stations = hind
      ? [[.064,.009,.015,.026],[.031,.009,.046,.065],[-.027,-.019,.038,.049],[-.070,-.025,.025,.037],[-.126,.020,.017,.024],[-.187,.013,.014,.019],[-.225,-.007,.019,.030],[-.243,-.019,.021,.033],[-.255,-.018,.002,.005]]
      : [[.054,.002,.013,.026],[.024,.002,.037,.043],[-.034,.004,.031,.037],[-.082,.016,.020,.025],[-.129,.011,.016,.019],[-.191,-.002,.014,.018],[-.224,-.007,.019,.029],[-.242,-.018,.021,.032],[-.255,-.018,.002,.005]]
    const spine = new T.CatmullRomCurve3(stations.map(([y, z, rx]) => new T.Vector3(y, z, rx)))
    const depth = new T.CatmullRomCurve3(stations.map(([y, , , rz]) => new T.Vector3(y, rz, 0)))
    const positions: number[] = [], uvs: number[] = [], faces: number[] = []
    const radial = 22, steps = 35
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
    return tabby(g, (x, y, z) => smooth(Math.cos(y * 80 + z * 31 + x * 26 + 1.9 * Math.sin(54 * y) + (hind ? 2 : .6)), .55, .94) * .68, y => 1 - smooth(y, -.248, -.210))
  }
  const frontLeg = legMesh(false), hindLeg = legMesh(true)
  const earShell = sculpt(new T.SphereGeometry(1, 34, 26), (x, y, z) => {
    const taper = .76 - .57 * y
    return [x * taper + .18 * y, y, z * taper + .27 * y]
  })
  const almond = sculpt(new T.SphereGeometry(1, 32, 20), (x, y, z) => [x, y * (1 - .29 * Math.abs(x)) + x * .17, z])
  function shape(parent: T.Object3D, geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    const part = new T.Mesh(geo, mat)
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    part.receiveShadow = true
    parent.add(part)
    return part
  }
  const pawSurfaces: T.Mesh[] = []
  for (let row = 0; row < 5; row++) for (let i = 0; i < 9; i++) {
    const z = 6.55 + i * 0.44 + (row % 2) * 0.13
    const part = shape(scene, rock, rocks[(i + row * 3) % rocks.length], -1.24 - (4 - row) * 0.024, 0.10 + row * 0.243, z, 0.238, 0.147, 0.275 + 0.024 * Math.sin(i + row))
    part.rotation.set(Math.sin(i + row * 3) * 0.18, row * 0.19, Math.sin(i * 4) * 0.14)
    if (row === 4) pawSurfaces.push(part)
  }
  const branch = shape(scene, tube, wood, -1.02, 0.79, 5.68, 0.095, 1.56, 0.095)
  branch.rotation.x = Math.PI / 2.12
  pawSurfaces.push(branch)
  shape(scene, rock, rocks[2], -1.57, 0.31, 5.42, 0.37, 0.52, 0.46)

  const cat = new T.Group()
  scene.add(cat)
  const torso = new T.Group()
  cat.add(torso)
  shape(torso, torsoShape, coat, 0, 0, 0, 1, 1, 1).frustumCulled = false
  const head = new T.Group()
  head.position.set(0, .388, -.213)
  cat.add(head)
  shape(head, faceShape, coat, 0, .004, -.004, .122, .101, .105)
  shape(head, almond, nose, 0, -.037, -.135, .014, .007, .006)
  shape(head, oval, nose, 0, -.047, -.135, .0018, .008, .002)
  const whiskers = new T.LineBasicMaterial({ color: '#c4a989', transparent: true, opacity: .48, depthWrite: false })
  const whiskerPositions: number[] = []
  const eyes = [-1, 1].map(side => {
    const ear = shape(head, earShell, fur, side * .078, .090, .010, side * .063, .070, .044)
    shape(ear, earShell, innerEar, .045, -.035, -.43, .64, .69, .60)
    for (let i = 0; i < 4; i++) {
      const root = new T.Vector3(side * (.043 + (i % 3) * .005), -.053 + i * .005, -.124)
      const tip = new T.Vector3(side * (.128 + .016 * Math.sin(i * .8)), -.079 + i * .018, -.091 + i * .003)
      const curve = new T.QuadraticBezierCurve3(root, new T.Vector3(side * .094, root.y + .004 + i * .004, -.136), tip)
      const points = curve.getPoints(5)
      for (let j = 1; j < points.length; j++) whiskerPositions.push(...points[j - 1].toArray(), ...points[j].toArray())
    }
    const eye = new T.Group()
    eye.position.set(side * .057, .021, -.094)
    eye.rotation.set(-.14, -side * .38, side * .18)
    head.add(eye)
    shape(eye, almond, pupil, 0, 0, 0, side * .024, .011, .009)
    shape(eye, almond, iris, 0, 0, -.005, side * .020, .0082, .006)
    const gaze = new T.Group()
    eye.add(gaze)
    shape(gaze, oval, pupil, 0, 0, -.010, .0044, .0078, .0029)
    shape(gaze, oval, cream, -.004, .003, -.012, .002, .0018, .0015)
    return { side, ear, eye, gaze }
  })
  const whiskerShape = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(whiskerPositions, 3))
  head.add(new T.LineSegments(whiskerShape, whiskers))
  const feet = Array.from({ length: 4 }, (_, i) => {
    const leg = new T.Group()
    leg.position.set(i % 2 ? .057 : -.057, .255, i < 2 ? -.132 : .146)
    cat.add(leg)
    const geo = (i < 2 ? frontLeg : hindLeg).clone()
    shape(leg, geo, coat, 0, 0, 0, 1, 1, 1).frustumCulled = false
    return { leg, geo, rest: (i < 2 ? frontLeg : hindLeg).getAttribute('position').array }
  })
  const tail = new T.Group()
  tail.position.set(0, .347, .181)
  cat.add(tail)
  const tailCurve = new T.CatmullRomCurve3([
    new T.Vector3(0, 0, 0), new T.Vector3(.009,.015,.104), new T.Vector3(-.007,.091,.207),
    new T.Vector3(-.027,.219,.254), new T.Vector3(-.065,.294,.226), new T.Vector3(-.082,.299,.176),
  ])
  const tailShape = new T.TubeGeometry(tailCurve, 56, .043, 14)
  const tailVertices = tailShape.getAttribute('position')
  for (let i = 0; i <= 56; i++) {
    const t = i / 56
    const center = tailCurve.getPointAt(t)
    const radius = (1 - t * .65) * (1 - .97 * smooth(t, .92, 1))
    for (let j = 0; j <= 14; j++) {
      const k = i * 15 + j
      tailVertices.setXYZ(k, lerp(center.x, tailVertices.getX(k), radius), lerp(center.y, tailVertices.getY(k), radius), lerp(center.z, tailVertices.getZ(k), radius))
    }
  }
  tailShape.computeVertexNormals()
  tabby(tailShape, (x, y, _z, u) => Math.max(smooth(Math.cos(u * 40 + 1.1 * Math.sin(u * 14) + x * 13 + y * 2), .26, .86) * smooth(u,.03,.22), smooth(u, .90, .98)) * .89, () => 0)
  shape(tail, tailShape, coat, 0, 0, 0, 1, 1, 1)
  const tailRest = tailVertices.array.slice()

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
  for (const support of pawSurfaces) support.updateMatrixWorld(true)
  const pawRay = new T.Raycaster(new T.Vector3(), new T.Vector3(0,-1,0), 0, .56)
  const contacts: T.Intersection[] = []
  const target = new T.Vector3()
  const joint = new T.Vector3()
  const neckPivot = new T.Vector3(0, .388, -.213)
  const bodyVertices = torsoShape.getAttribute('position')
  let turnTowardPlayer = 0
  let lastTime = 0
  let gaitWeight = 0
  let previousStage: GuideStage | undefined
  let previousYaw = 0
  let approachStart = 8.46
  let approachFacing = 0
  const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

  function draw(p: number, frame: GuideFrame) {
    const { stage, elapsed, time, reduced, pebbleTaken } = frame
    pebble.visible = !pebbleTaken || (stage === 'inspect' && elapsed < 0.56)
    shine.intensity = pebble.visible && (stage === 'notice' || stage === 'pebble') ? (reduced ? 0.19 : 0.23 + 0.085 * Math.sin(time * 2.6)) : 0
    let phase = 0
    let jump = 0
    let travel = 0
    let moving = false
    let lookBack = 1
    let peek = 0
    let crouch = 0
    cat.rotation.y = 0
    if (stage === 'intro') {
      const stroll = reduced ? 0 : smooth(elapsed, 1.72, 3.04)
      const lead = reduced ? 0 : smooth(elapsed, 1.31, 1.84) * (1 - smooth(elapsed, 3.02, 3.70))
      cat.position.set(-1.20, 1.21, 9.20 - stroll * 0.74)
      cat.rotation.y = lerp(-1.43, 0.02, lead)
      lookBack = 1 - smooth(elapsed, 1.11, 1.69) * (1 - smooth(elapsed, 3.05, 3.72))
      travel = stroll * .74
      moving = !reduced && elapsed > 1.60 && elapsed < 3.08
    } else if (stage === 'approach') {
      if (previousStage !== 'approach') {
        approachStart = previousStage === 'intro' ? cat.position.z : 8.46
        approachFacing = previousStage === 'intro' ? previousYaw : 0
      }
      phase = T.MathUtils.clamp(p / stop, 0, 1)
      jump = smooth(phase, 0.60, 0.86)
      peek = smooth(phase, .43, .57) * (1 - smooth(phase, .62, .72))
      crouch = .053 * peek + .036 * smooth(jump, .68, .94) * (1 - smooth(phase, .86, .97))
      const wallTravel = smooth(phase, 0, .61)
      cat.position.set(lerp(-1.19, -1.02, jump), lerp(1.21, .89, jump) + (!reduced ? .26 * Math.sin(jump * Math.PI) : 0), lerp(approachStart, 6.64, wallTravel) - 1.09 * jump)
      travel = (approachStart - 6.64) * wallTravel
      moving = frame.moving && phase < .58
      cat.rotation.y = approachFacing * (1 - smooth(phase,0,.19)) - 1.32 * smooth(phase,.85,1)
      lookBack = Math.max(
        (1 - smooth(phase,.39,.48)) * (frame.moving ? Math.max(1 - smooth(phase,.04,.21), smooth(phase,.25,.37)) : 1),
        smooth(phase,.86,.99),
      )
    } else if (stage === 'onward' || stage === 'memory' || stage === 'reflect') {
      const ahead = route.getPointAt(Math.min(1, p + 2.65 / distance))
      const next = route.getPointAt(Math.min(1, p + 3.15 / distance))
      const z = ahead.z - 0.36
      const crossing = z < 4.9 && z > -1.9
      const x = ahead.x - (crossing ? 0.17 : 0.84)
      const depart = smooth(p, stop, stop + 0.1)
      cat.position.set(lerp(-1.02, x, depart), lerp(0.89, crossing ? 0.055 : ground(x, z) + 0.01, depart), lerp(5.55, z, depart))
      cat.rotation.y = next.distanceToSquared(ahead) > 0.001 ? Math.atan2(ahead.x - next.x, ahead.z - next.z) : 0
      travel = p * distance
      moving = frame.moving && stage === 'onward' && p < 1
      lookBack = !moving ? 1 : smooth(Math.cos((p - stop) * distance * 1.42), .36, .93)
      if (stage !== 'onward') cat.rotation.y = -1.57
    } else {
      cat.position.set(-1.02, 0.89, 5.55)
      cat.rotation.y = -1.32
    }
    const elapsedTime = Math.min(0.12, Math.max(0, time - lastTime))
    lastTime = time
    const stageChanged = previousStage !== stage
    previousStage = stage
    const amount = 1 - Math.exp(-elapsedTime * 10)
    turnTowardPlayer = reduced || stageChanged ? lookBack : lerp(turnTowardPlayer, lookBack, amount)
    gaitWeight = reduced ? 0 : lerp(gaitWeight, moving ? 1 : 0, amount)
    if (stage === 'approach' && phase >= .58) gaitWeight *= 1 - smooth(phase,.58,.64)
    const toward = Math.atan2(cat.position.x - camera.position.x, cat.position.z - camera.position.z)
    const backAngle = wrapAngle(toward - cat.rotation.y)
    // Share a glance between the shoulders and the neck, while keeping the root on its route.
    if (stage === 'onward' || stage === 'approach') {
      cat.rotation.y += Math.sign(backAngle) * Math.max(0, Math.abs(backAngle) - 1.27) * turnTowardPlayer
    }
    previousYaw = cat.rotation.y
    const stride = .303
    const cycle = travel / stride
    const breath = reduced ? 0 : Math.sin(time * 2.25) * .009
    const bounce = Math.sin(cycle * Math.PI * 4) * .008 * gaitWeight
    const slope = reduced ? 0 : .064 * Math.sin(Math.PI * jump) * (jump - .35) * 4 + .029 * peek
    const sway = Math.sin(cycle * Math.PI * 2) * gaitWeight
    torso.position.y = bounce - (reduced ? 0 : crouch)
    head.position.set(sway * .006, neckPivot.y + torso.position.y - slope, neckPivot.z)
    const turn = T.MathUtils.clamp(wrapAngle(toward - cat.rotation.y), -1.51, 1.51) * turnTowardPlayer
    target.copy(camera.position)
    cat.updateMatrixWorld(true)
    cat.worldToLocal(target)
    const pitch = -Math.atan2(target.y - head.position.y, Math.hypot(target.x, target.z - head.position.z))
    const tilt = stage === 'intro' ? smooth(elapsed,.07,.44) * (1 - smooth(elapsed,.91,1.43)) : .31 * turnTowardPlayer
    head.rotation.set(
      T.MathUtils.clamp(pitch,-.24,.22) * turnTowardPlayer + (reduced ? 0 : .47 * peek) + (stage === 'pebble' || stage === 'notice' ? .16 : 0),
      turn, reduced ? 0 : -.12 * tilt,
      'YXZ',
    )
    // Bend the front of the continuous skin towards the skull. Sternum and
    // shoulders stay in place; the back rolls opposite the shoulder in stride.
    for (let i = 0; i < bodyVertices.count; i++) {
      const k = i * 3, x = skin[k], y = skin[k + 1], z = skin[k + 2]
      const blend = (1 - smooth(z,-.27,-.122)) ** 1.4 * .76
      joint.set(x - neckPivot.x, y - neckPivot.y, z - neckPivot.z).applyQuaternion(head.quaternion).add(neckPivot)
      bodyVertices.setXYZ(i, lerp(x,joint.x,blend)*(1+breath)+sway*z*.026, lerp(y,joint.y,blend)+(z/.25)*slope+(y-.29)*breath, lerp(z,joint.z,blend))
    }
    bodyVertices.needsUpdate = true
    torsoShape.computeVertexNormals()
    const blinkTime = stage === 'intro' && elapsed < 2 ? elapsed - 1.01 : ((time + .7) % 6.2) - 3.6
    const blink = reduced ? 0 : smooth(blinkTime,-.31,-.03) * (1 - smooth(blinkTime,.04,.35))
    head.updateWorldMatrix(true, true)
    for (const { side, ear, eye, gaze } of eyes) {
      eye.scale.y = 1 - blink * .94
      target.copy(camera.position)
      eye.worldToLocal(target)
      const eyeTurn = Math.atan2(target.x, Math.max(.35,-target.z))
      const eyePitch = Math.atan2(target.y * eye.scale.y, Math.max(.35,-target.z))
      gaze.position.set(T.MathUtils.clamp(eyeTurn * .012,-.006,.006) * turnTowardPlayer,T.MathUtils.clamp(eyePitch * .010,-.0028,.0028) * turnTowardPlayer,0)
      const tick = reduced ? 0 : Math.max(0, Math.cos(time * .99 + (side > 0 ? .86 : 3.52))) ** 21
      ear.rotation.set(.12 + side * .038 - tick * .13, -side * (.20 + tick * .28), -side * .15 - .06)
    }
    tail.position.y = .347 + torso.position.y + slope * .75
    for (let i = 0; i < tailVertices.count; i++) {
      const k = i * 3, t = Math.floor(i / 15) / 56, flex = t * t
      tailVertices.setXYZ(i, tailRest[k] + (reduced ? 0 : .040 * Math.sin(time * 1.35 - t * 2.2) - sway * .040) * flex, tailRest[k + 1] - flex * (slope * .7 - breath), tailRest[k + 2])
    }
    tailVertices.needsUpdate = true
    tailShape.computeVertexNormals()
    const offsets = [.24,.74,0,.50]
    feet.forEach(({ leg, geo, rest }, i) => {
      const front = i < 2
      const q = ((cycle + offsets[i]) % 1 + 1) % 1
      const stance = front ? .65 : .59
      const step = q < stance ? 0 : (q - stance) / (1 - stance)
      const longitudinal = (q < stance ? stride * (q - stance / 2) : stride * stance * (.5 - smooth(step,0,1))) * gaitWeight
      let pawLift = gaitWeight * (front ? .053 : .069) * Math.sin(step * Math.PI)
      let pawStride = longitudinal
      if (!reduced && jump > 0 && jump < 1) {
        const air = Math.sin(Math.PI * jump)
        pawStride += front ? -.106 * smooth(jump,.19,.79) * (1-smooth(jump,.83,1)) : .104 * air * (1 - smooth(jump,.62,.99))
        pawLift += (front ? .054 : .112) * air
      }
      let support = 0
      if (stage !== 'onward' && stage !== 'memory' && stage !== 'reflect') {
        target.set(leg.position.x, 0, leg.position.z + pawStride - .018)
        cat.localToWorld(target)
        pawRay.ray.origin.set(target.x, 1.47, target.z)
        contacts.length = 0
        pawRay.intersectObjects(pawSurfaces, false, contacts)
        if (contacts.length && (jump === 0 || jump > (front ? .70 : .9))) {
          const weight = jump === 0 ? 1 : smooth(jump, front ? .70 : .90, front ? .90 : 1)
          support = T.MathUtils.clamp(contacts[0].point.y - cat.position.y,-.18,.125) * weight
        }
      }
      const upper = torso.position.y + (front ? -.9 : .75) * slope + (front ? 1 : -1) * sway * .009
      const buffer = geo.getAttribute('position')
      for (let j = 0; j < buffer.count; j++) {
        const k = j * 3, y = rest[k + 1], down = 1 - smooth(y,-.241,.032)
        const knee = Math.sin(down * Math.PI)
        buffer.setXYZ(j,
          rest[k] + (front ? 1 : -1)*sway*.004*(1-down),
          y + lerp(upper, support + pawLift,down),
          rest[k+2] + pawStride * down + (front ? .52 : -.64) * pawLift * knee,
        )
      }
      buffer.needsUpdate = true
      geo.computeVertexNormals()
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
      for (const g of [oval, earShell, almond, rock, tube, torsoShape, faceShape, frontLeg, hindLeg, tailShape, stoneShape, whiskerShape]) g.dispose()
      for (const { geo } of feet) geo.dispose()
      for (const m of [fur, coat, cream, innerEar, nose, iris, pupil, wood, wet, whiskers, ...rocks]) m.dispose()
    },
  }
}
