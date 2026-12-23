import * as T from 'three'
import { createGuide, type GuideFrame } from './woodlandGuide'
import { createPaintedWalk } from './paintedWalk'

type GroundPoint = [number, number]
const forestTrail: GroundPoint[] = [[0, 13], [-0.1, 8], [-0.5, 5], [0.15, 2.5], [1.05, -1.75], [1.25, -5.5], [-0.7, -9], [-4.2, -11.4], [-7.4, -14.8], [-7.7, -18.2], [-5.9, -22.5], [-7.6, -28]]
const curveOf = (points: GroundPoint[]) => new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z)))
const nearBank = (x: number) => 4.65 + 0.45 * Math.sin(x * 0.35)
const farBank = (x: number) => -1.4 + 0.42 * Math.sin(x * 0.37 + 1)
export function createWoodland(surface: HTMLElement) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  const painted = createPaintedWalk(surface)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.domElement.setAttribute('aria-hidden', 'true')
  renderer.domElement.className = 'relative block h-full w-full'
  surface.append(renderer.domElement)

  const scene = new T.Scene()
  const sky = new T.Color('#ccd5d3')
  scene.background = sky
  scene.fog = new T.FogExp2('#becac4', 0.020)
  const camera = new T.PerspectiveCamera(57, 1, 0.065, 115)
  const ambient = new T.HemisphereLight('#e1edf5', '#675745', 1.52)
  const sun = new T.DirectionalLight('#ffe5c2', 2.74)
  sun.position.set(-14, 19, 7)
  sun.target.position.set(0, 0, -8)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 2.5
  Object.assign(sun.shadow.camera, { left: -20, right: 21, top: 26, bottom: -20, near: 1, far: 61 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00045
  sun.shadow.normalBias = 0.025
  scene.add(ambient, sun, sun.target)

  let seed = 1413
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const range = (lo: number, hi: number) => lo + random() * (hi - lo)
  const choose = <V,>(values: V[]) => values[Math.floor(random() * values.length)]
  const textures: T.Texture[] = []
  const materials: T.Material[] = []
  const geometries: T.BufferGeometry[] = []
  let hasRendered = false
  let disposed = false

  function texture(base: string, flecks: string[], style: 'soil' | 'water' | 'grain' | 'masonry' = 'soil') {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 512
    const context = canvas.getContext('2d')
    if (context) {
      context.fillStyle = base
      context.fillRect(0, 0, 512, 512)
      if (style === 'masonry') {
        for (let row = -1; row < 9; row++) {
          for (let column = -1; column < 7; column++) {
            const x = column * 86 + (row % 2) * 43
            const y = row * 64
            context.fillStyle = choose(flecks)
            context.beginPath()
            context.roundRect(x + 1.5, y + 2, 83, 60, range(2, 9))
            context.fill()
          }
        }
      }
      for (let i = 0; i < (style === 'soil' ? 15500 : 3350); i++) {
        context.fillStyle = choose(flecks)
        context.globalAlpha = range(0.11, 0.52)
        const x = range(0, 512)
        const y = range(0, 512)
        if (style === 'water') context.fillRect(x, y, range(3, 25), range(0.45, 2.4))
        else if (style === 'grain') context.fillRect(x, y, range(0.55, 4), range(15, 116))
        else {
          context.beginPath()
          context.ellipse(x, y, range(0.6, 5), range(0.5, 2.5), range(0, 3), 0, Math.PI * 2)
          context.fill()
        }
      }
    }
    const tile = new T.CanvasTexture(canvas)
    tile.colorSpace = T.SRGBColorSpace
    tile.wrapS = tile.wrapT = T.RepeatWrapping
    tile.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    textures.push(tile)
    return tile
  }

  function waterNormals() {
    const size = 128
    const data = new Uint8Array(size * size * 4)
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const x = i / size * Math.PI * 2
      const y = j / size * Math.PI * 2
      const dx = 0.14 * Math.cos(3 * x + 8 * y) + 0.10 * Math.cos(5 * x - 4 * y)
      const dy = 0.31 * Math.cos(3 * x + 8 * y) - 0.19 * Math.cos(5 * x - 4 * y) + 0.08 * Math.cos(x + 15 * y)
      const normalLength = Math.hypot(dx, dy, 1)
      const offset = (j * size + i) * 4
      data.set([128 + 127 * dx / normalLength, 128 + 127 * dy / normalLength, 128 + 127 / normalLength, 255], offset)
    }
    const map = new T.DataTexture(data, size, size)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.magFilter = T.LinearFilter
    map.minFilter = T.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.needsUpdate = true
    textures.push(map)
    return map
  }

  const material = (color: string, extra: T.MeshStandardMaterialParameters = {}) => {
    const result = new T.MeshStandardMaterial({ color, roughness: 0.89, ...extra })
    materials.push(result)
    return result
  }
  const mossMap = texture('#5d6943', ['#34432c', '#a39461', '#4a5940', '#857049', '#b6986e'])
  const dirtMap = texture('#af946f', ['#7f694d', '#dac6a5', '#655c43', '#beaa83', '#cab28e'])
  const moss = material('#ffffff', { map: mossMap, bumpMap: mossMap, bumpScale: 0.09, vertexColors: true })
  const dirt = material('#ffffff', { map: dirtMap, bumpMap: dirtMap, bumpScale: 0.055, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  const waterTile = texture('#477779', ['#9ca59a', '#a4bcac', '#294f57', '#799ca2', '#adc1ab'], 'water')
  waterTile.repeat.set(1, 0.62)
  const rippleMap = waterNormals()
  rippleMap.repeat.set(1.35, 1)
  const water = material('#a0c7c1', { map: waterTile, normalMap: rippleMap, normalScale: new T.Vector2(0.52, 0.67), roughness: 0.22, metalness: 0.11, transparent: true, opacity: 0.78 })
  const bed = material('#fff4df', { map: texture('#59614d', ['#46594d', '#a49273', '#817b5e', '#36473f']) })
  const grain = texture('#beb1a2', ['#726357', '#a39381', '#dfceac', '#a87c59', '#e4d8c4'], 'grain')
  const masonry = texture('#827774', ['#b8ad9f', '#b2a494', '#c6b49e', '#a49a91', '#bfb8ab'], 'masonry')
  const wood = material('#876753', { map: grain, bumpMap: grain, bumpScale: 0.045 })
  const cedar = material('#a37b60', { map: grain, bumpMap: grain, bumpScale: 0.028 })
  const dark = material('#35352e')
  const stone = material('#b3a091')
  const stoneWall = material('#e1d2bb', { map: masonry, bumpMap: masonry, bumpScale: 0.045 })
  const plaster = material('#d9c6b3')
  const roof = material('#494c52', { roughness: 0.56 })
  const glassCanvas = document.createElement('canvas')
  glassCanvas.width = 192
  glassCanvas.height = 192
  const reflection = glassCanvas.getContext('2d')
  if (reflection) {
    const sky = reflection.createLinearGradient(13, 0, 145, 190)
    sky.addColorStop(0, '#b9cecc')
    sky.addColorStop(0.34, '#899c94')
    sky.addColorStop(0.65, '#776d53')
    sky.addColorStop(1, '#ab8459')
    reflection.fillStyle = sky
    reflection.fillRect(0, 0, 192, 192)
    for (let i = 0; i < 12; i++) {
      const x = i * 21 + Math.sin(i * 7) * 8
      const height = 26 + ((i * 17) % 52)
      reflection.fillStyle = i % 2 ? '#53665e50' : '#4a605950'
      reflection.beginPath()
      reflection.moveTo(x, 101 - height)
      reflection.lineTo(x + 18, 108)
      reflection.lineTo(x - 15, 108)
      reflection.closePath()
      reflection.fill()
    }
    reflection.fillStyle = '#eaf1dc3b'
    reflection.beginPath()
    reflection.moveTo(16, 0)
    reflection.lineTo(96, 0)
    reflection.lineTo(37, 192)
    reflection.lineTo(2, 192)
    reflection.closePath()
    reflection.fill()
  }
  const glassMap = new T.CanvasTexture(glassCanvas)
  glassMap.colorSpace = T.SRGBColorSpace
  textures.push(glassMap)
  const glass = material('#e7d2b0', { map: glassMap, emissive: '#a0663e', emissiveIntensity: 0.23, roughness: 0.30, metalness: 0.13 })
  const roofEdge = material('#65646a')

  function geometry(g: T.BufferGeometry) {
    geometries.push(g)
    return g
  }
  const box = geometry(new T.BoxGeometry(1, 1, 1))
  function tintGeometry(g: T.BufferGeometry, tint: (x: number, y: number, z: number) => [number, number, number]) {
    const position = g.getAttribute('position')
    const colors: number[] = []
    for (let i = 0; i < position.count; i++) colors.push(...tint(position.getX(i), position.getY(i), position.getZ(i)))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    return g
  }
  const boulder = geometry(new T.IcosahedronGeometry(1, 3))
  const rockVertices = boulder.getAttribute('position')
  for (let i = 0; i < rockVertices.count; i++) {
    const x = rockVertices.getX(i), y = rockVertices.getY(i), z = rockVertices.getZ(i)
    const uneven = 1 + Math.sin(x * 7 + y * 4) * 0.065 + Math.sin(z * 11 - y * 6) * 0.035
    rockVertices.setXYZ(i, x * uneven, y * (0.985 + Math.sin(z * 7 + x * 4) * 0.035), z * uneven)
  }
  boulder.computeVertexNormals()
  tintGeometry(boulder, (x, y, z) => {
    const vein = Math.sin(15 * y + x * 8 - z * 5 + Math.sin(z * 12) * 0.75)
    const lichen = T.MathUtils.smoothstep(Math.sin(x * 10 + z * 3) * Math.cos(z * 8 - y * 3) + y * 0.46, 0.45, 0.81)
    const value = 0.79 + 0.14 * y + 0.08 * vein
    return [value * (1 - lichen * 0.15), value * (1 - lichen * 0.03), value * (1 - lichen * 0.23)]
  })
  const canopy = geometry(new T.LatheGeometry([
    [0, -.51], [.37, -.48], [.74, -.43], [.98, -.32], [.79, -.26], [.70, -.17], [.75, -.11],
    [.52, -.04], [.56, .03], [.36, .11], [.41, .17], [.26, .27], [.28, .31], [0, .53],
  ].map(([r, h]) => new T.Vector2(r,h)), 34))
  const crownVertices = canopy.getAttribute('position')
  for (let i = 0; i < crownVertices.count; i++) {
    const x = crownVertices.getX(i), y = crownVertices.getY(i), z = crownVertices.getZ(i)
    const a = Math.atan2(z, x)
    const branch = 1 + 0.21 * Math.cos(a * 6 + y * 7) + 0.11 * Math.cos(a * 11 + y * 13)
    crownVertices.setXYZ(i, x * branch + y * 0.075, y + 0.104 * (1 - y) * Math.sin(a * 6) * Math.min(1, Math.hypot(x, z)), z * branch)
  }
  canopy.computeVertexNormals()
  tintGeometry(canopy, (x, y, z) => {
    const needles = 0.78 + 0.19 * Math.sin(x * 18 + z * 21 + y * 10) + 0.19 * y + 0.11 * Math.hypot(x, z)
    return [needles * 1.03, needles * 1.08, needles * 0.94]
  })
  const trunk = geometry(new T.CylinderGeometry(0.33, 1, 1, 16, 5))
  const branchBark = trunk.getAttribute('position')
  for (let i = 0; i < branchBark.count; i++) {
    const x = branchBark.getX(i), y = branchBark.getY(i), z = branchBark.getZ(i)
    const a = Math.atan2(z, x)
    const scale = 1 + 0.14 * Math.cos(5 * a + 2 * y) + (1 - T.MathUtils.smoothstep(y, -0.5, -0.29)) * 0.35 * Math.cos(3 * a) ** 2
    branchBark.setXYZ(i, x * scale + (y + 0.5) * 0.19, y, z * scale)
  }
  trunk.computeVertexNormals()
  const shrub = geometry(new T.IcosahedronGeometry(1, 2))
  tintGeometry(shrub, (x, y, z) => {
    const tone = 0.82 + 0.16 * y + 0.13 * Math.sin(x * 21 + y * 9 + z * 17)
    return [tone * 1.06, tone * 1.04, tone * 0.87]
  })
  const fern = geometry(new T.BufferGeometry())
  const fronds: number[] = []
  const fernUVs: number[] = []
  const fernIndices: number[] = []
  const fernColors: number[] = []
  const ribs = 12, sections = 4
  for (let branch = 0; branch < 9; branch++) {
    const a = branch * 2.39996
    const c = Math.cos(a), s = Math.sin(a)
    const young = branch >= 6
    const reach = young ? .51 + (branch - 6) * .096 : .83 + .18 * Math.sin(branch * 4.2)
    const rise = young ? .73 + .10 * Math.sin(branch * 5) : .37 + .12 * Math.sin(branch * 3.1)
    const roll = .28 * Math.sin(branch * 3.7) + (young ? .56 : .16)
    const base = fronds.length / 3
    for (let i = 0; i <= ribs; i++) {
      for (let j = 0; j <= sections; j++) {
        const t = i / ribs, v = j / sections
        const width = (v - .5) * reach * .42
        const bend = Math.sin(t * 2.35)
        const lateral = width * Math.cos(roll + t * .22) + .095 * Math.sin(t * 2) * Math.sin(branch)
        fronds.push(
          t * reach * c - lateral * s,
          rise * bend + width * Math.sin(roll + t * .22) - Math.abs(width) * .21 * bend,
          t * reach * s + lateral * c,
        )
        fernUVs.push(t, v)
        const light = .77 + t * .20 + .10 * Math.sin(branch * 2.13)
        fernColors.push(light, light * (young ? 1.05 : 1), light * .84)
        if (i < ribs && j < sections) {
          const k = base + i * (sections + 1) + j
          fernIndices.push(k, k + 1, k + sections + 1, k + 1, k + sections + 2, k + sections + 1)
        }
      }
    }
  }
  fern.setAttribute('position', new T.Float32BufferAttribute(fronds, 3))
  fern.setAttribute('color', new T.Float32BufferAttribute(fernColors, 3))
  fern.setAttribute('uv', new T.Float32BufferAttribute(fernUVs, 2))
  fern.setIndex(fernIndices)
  fern.computeVertexNormals()
  const needles = material('#f4ffe7', { vertexColors: true })
  const pineBark = material('#ad9e8c', { map: grain, bumpMap: grain, bumpScale: 0.085 })
  const rock = material('#f1ede1', { flatShading: true, vertexColors: true })
  const foliage = material('#ffffff', { flatShading: true, vertexColors: true })
  const frondMap = new T.TextureLoader().load(`${import.meta.env.BASE_URL}art/woodland-frond.webp`, () => {
    if (disposed) return
    fernMaterial.visible = true
    // The first view can rest on a single frame while the player reads the guide.
    if (hasRendered) renderer.render(scene, camera)
  })
  frondMap.colorSpace = T.SRGBColorSpace
  frondMap.anisotropy = 4
  textures.push(frondMap)
  const fernMaterial = material('#ffffff', { map: frondMap, alphaTest: .35, side: T.DoubleSide, vertexColors: true, roughness: .78, visible: false })
  const grassMaterial = material('#ffffff', { side: T.DoubleSide, vertexColors: true })
  const grass = geometry(new T.BufferGeometry())
  const blades: number[] = []
  const bladeTints: number[] = []
  for (let i = 0; i < 8; i++) {
    const angle = i * 2.39996
    const dx = Math.cos(angle), dz = Math.sin(angle)
    const height = 0.32 + ((i * 5) % 7) * 0.095
    const lean = 0.24 + ((i * 73) % 10) * 0.034
    const start = [dz * .057, 0, -dx * .057]
    const end = [-dz * .057, 0, dx * .057]
    const midA = [dx * lean * .38 + dz * .039, height * .56, dz * lean * .38 - dx * .039]
    const midB = [dx * lean * .38 - dz * .039, height * .56, dz * lean * .38 + dx * .039]
    const tip = [dx * lean, height, dz * lean]
    blades.push(...start, ...end, ...midA, ...midA, ...end, ...midB, ...midA, ...midB, ...tip)
    for (const value of [.50, .53, .80, .80, .53, .74, .80, .74, 1.13]) bladeTints.push(value, value, value * .83)
  }
  grass.setAttribute('position', new T.Float32BufferAttribute(blades, 3))
  grass.setAttribute('color', new T.Float32BufferAttribute(bladeTints, 3))
  grass.computeVertexNormals()
  const fallenLeaf = geometry(new T.BufferGeometry())
  fallenLeaf.setAttribute('position', new T.Float32BufferAttribute([
    -.45, 0, -.18, -.16, .07, -.47, .045, .11, -.03,
    -.16, .07, -.47, .35, .025, -.13, .045, .11, -.03,
    .35, .025, -.13, .49, .01, .31, .045, .11, -.03,
    .49, .01, .31, -.19, .02, .41, .045, .11, -.03,
    -.19, .02, .41, -.45, 0, -.18, .045, .11, -.03,
  ], 3))
  fallenLeaf.computeVertexNormals()
  const leafLitter = material('#ffffff', { side: T.DoubleSide, flatShading: true })
  const placements: { [kind: string]: { x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number; color: string }[] } = {
    trunk: [], canopy: [], rock: [], leaf: [], fern: [], grass: [], litter: [],
  }
  function plant(kind: keyof typeof placements, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, yaw = range(-Math.PI, Math.PI)) {
    placements[kind].push({ x, y, z, sx, sy, sz, yaw, color })
  }

  function surfaceMesh(rows: number, columns: number, vertex: (i: number, j: number) => [number, number, number], m: T.Material, uvScale: number, feather = false) {
    const positions: number[] = []
    const uv: number[] = []
    const indices: number[] = []
    const colors: number[] = []
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) {
      const [x, y, z] = vertex(i / rows, j / columns)
      positions.push(x, y, z)
      uv.push(x * uvScale, -z * uvScale)
      if (feather) {
        const edge = Math.min(j, columns - j)
        const tone = 0.94 + 0.058 * Math.sin(x * 3.1 + z * 2.7)
        colors.push(tone, tone, tone, Math.min(1, edge / 1.6))
      } else if (m.vertexColors) {
        const variation = Math.sin(x * .98 + z * .47) * Math.cos(z * .79 - x * .26)
        const patch = Math.sin(z * 1.23 + x * .2) * Math.cos(x * 1.06 - z * .43)
        const shade = .89 + variation * .1 + patch * .07
        colors.push(shade + patch * .02, shade - patch * .015, shade - .045 + .035 * variation)
      }
      if (i < rows && j < columns) {
        const a = i * (columns + 1) + j
        indices.push(a, a + 1, a + columns + 1, a + 1, a + columns + 2, a + columns + 1)
      }
    }
    const g = geometry(new T.BufferGeometry())
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    if (colors.length) g.setAttribute('color', new T.Float32BufferAttribute(colors, feather ? 4 : 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    const mesh = new T.Mesh(g, m)
    mesh.receiveShadow = true
    scene.add(mesh)
    return mesh
  }

  const paths = [
    { points: [[0, 18], [0, 13], [-0.1, 8], [-0.48, 5.9], [-0.5, 4.78]] as GroundPoint[], width: 1.94, lift: 0.01 },
    { points: forestTrail.slice(4), width: 1.83, lift: 0.01 },
    { points: [[-0.65, -9], [2.8, -9.2], [6.65, -9.45]] as GroundPoint[], width: 1.49, lift: 0.017 },
    { points: [[-4.1, -11.4], [-6, -10.1], [-9.8, -9.1]] as GroundPoint[], width: 1.27, lift: 0.016 },
  ].map(path => ({ ...path, samples: curveOf(path.points).getSpacedPoints(80) }))
  const pathSamples = paths.flatMap(path => path.samples)
  const inClearing = (x: number, z: number, margin = 0) =>
    (x > 3.4 - margin && x < 12.35 + margin && z > -17.6 - margin && z < -9.35 + margin) ||
    (x > -15.2 - margin && x < -8.8 + margin && z > -16 - margin && z < -10.6 + margin) ||
    (x > -12 - margin && x < -7.4 + margin && z > -10.1 - margin && z < -5.3 + margin)
  function relief(x: number, z: number) {
    if (inClearing(x, z, 0.8)) return 0
    let distance = 20
    for (const p of pathSamples) {
      const d = (x - p.x) ** 2 + (z - p.z) ** 2
      if (d < distance) distance = d
    }
    const riverEdge = Math.max(z - nearBank(x), farBank(x) - z)
    const falloff = T.MathUtils.smoothstep(distance, 1.54, 10) * T.MathUtils.smoothstep(riverEdge, 0.12, 2.9)
    return falloff * (0.16 + 0.16 * Math.sin(x * 0.45 - z * 0.27) + 0.12 * Math.cos(z * 0.64 + x * 0.53))
  }
  const groundY = (x: number, z: number) => z >= nearBank(x)
    ? relief(x, z) - 0.32 * Math.pow(T.MathUtils.clamp((49 - z) / (49 - nearBank(x) + 0.15), 0, 1), 36)
    : relief(x, z) - 0.32 * Math.pow(T.MathUtils.clamp((66 + z) / (66 + farBank(x) + 0.16), 0, 1), 42)

  // Separate shoreline, shallow creek bed and water give the highlights real depth.
  surfaceMesh(64, 110, (i, j) => {
    const x = (j - 0.5) * 104
    const z = T.MathUtils.lerp(49, nearBank(x) - 0.15, i)
    return [x, relief(x, z) - 0.32 * Math.pow(i, 36), z]
  }, moss, 0.65)
  surfaceMesh(80, 110, (i, j) => {
    const x = (j - 0.5) * 104
    const z = T.MathUtils.lerp(farBank(x) + 0.16, -66, i)
    return [x, relief(x, z) - 0.32 * Math.pow(1 - i, 42), z]
  }, moss, 0.65)
  surfaceMesh(10, 84, (i, j) => {
    const x = (j - 0.5) * 104
    return [x, -0.36 - 0.49 * Math.sin(i * Math.PI), T.MathUtils.lerp(nearBank(x), farBank(x), i)]
  }, bed, 0.85)
  surfaceMesh(4, 68, (i, j) => {
    const x = (j - 0.5) * 104
    return [x, -0.34, T.MathUtils.lerp(nearBank(x), farBank(x), i)]
  }, water, 0.54)

  const route = curveOf(forestTrail)
  function makePath({ width, lift, samples: cache }: typeof paths[number]) {
    // Face the ribbon upwards; column positions follow the local trail normal.
    surfaceMesh(80, 8, (i, j) => {
      const index = Math.round(i * 80)
      const p = cache[index]
      const heading = cache[Math.min(80, index + 1)].clone().sub(cache[Math.max(0, index - 1)]).normalize()
      const shoulder = (j - 0.5) * width * (1 + 0.085 * Math.sin(index * 0.48) + 0.04 * Math.cos(index * 1.18))
      const x = p.x - heading.z * shoulder, z = p.z + heading.x * shoulder
      const base = z <= nearBank(x) && z >= farBank(x) ? -0.31 : groundY(x, z)
      return [x, base + lift + 0.013, z]
    }, dirt, 0.57, true)
  }
  paths.forEach(makePath)

  const crossingStones: typeof placements.rock = []
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    plant('rock', T.MathUtils.lerp(-0.51, 1.05, t) + Math.sin(i * 1.4) * 0.15, -0.16, T.MathUtils.lerp(4.88, -1.7, t),
      range(0.57, 0.76), range(0.17, 0.24), range(0.39, 0.52), choose(['#9f9885', '#a89e8b', '#b8a992']))
    crossingStones.push(placements.rock[placements.rock.length - 1])
  }
  for (let i = 0; i < 118; i++) {
    const x = range(-37, 37)
    const z = (random() < 0.5 ? nearBank(x) : farBank(x)) + range(-0.58, 0.58)
    if (Math.abs(x - 0.4) < 1.65) continue
    const size = range(0.13, 0.81)
    plant('rock', x, -0.23, z, size, size * range(0.45, 0.83), size * range(0.61, 1.2), choose(['#746c62', '#8f8d78', '#9b8c7d', '#68735c']))
  }
  for (let i = 0; i < 82; i++) {
    const x = range(-14, 16)
    const mix = range(0.08, 0.92)
    const z = T.MathUtils.lerp(nearBank(x), farBank(x), mix)
    const size = range(0.095, 0.34)
    plant('rock', x, -0.33 - 0.48 * Math.sin(mix * Math.PI), z, size, size * 0.62, size * 0.85, choose(['#70725d', '#939284', '#728574', '#a7a086']))
  }

  function board(parent: T.Object3D, m: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    const mesh = new T.Mesh(box, m)
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  function lodge(x: number, z: number, scale: number, guest = false) {
    const group = new T.Group()
    group.position.set(x, 0, z)
    group.scale.setScalar(scale)
    group.rotation.y = guest ? 0.14 : -0.17
    scene.add(group)
    board(group, stoneWall, 0, 0.21, 0, 7.6, 0.42, 5.5)
    board(group, guest ? plaster : stoneWall, 0, 1.46, 0, 7.1, 2.1, 5.1)
    board(group, guest ? plaster : wood, 0, 3.62, 0, 7.1, 2.24, 5.1)
    const gableShape = new T.Shape().moveTo(-3.55, 4.73).lineTo(0, 7.0).lineTo(3.55, 4.73).closePath()
    const gable = new T.Mesh(geometry(new T.ExtrudeGeometry(gableShape, { depth: 5.12, bevelEnabled: false })), guest ? plaster : wood)
    gable.position.z = -2.56
    gable.castShadow = true
    group.add(gable)
    for (const side of [-1, 1]) {
      const gabledRoof = board(group, roof, side * 1.97, 5.88, 0, 4.75, 0.16, 5.92)
      gabledRoof.rotation.z = -side * 0.565
      for (let i = 0; i < 16; i++) {
        const seam = board(group, roofEdge, side * (0.25 + i * 0.24), 7.21 - (0.25 + i * 0.24) * 0.634, 0, 0.023, 0.033, 5.9)
        seam.rotation.z = -side * 0.565
        seam.castShadow = false
      }
    }
    const windows = (xs: number[], y: number, w: number, h: number) => {
      for (const xx of xs) {
        board(group, dark, xx, y, 2.585, w + 0.15, h + 0.14, 0.13)
        board(group, glass, xx, y, 2.66, w, h, 0.035)
        board(group, dark, xx, y, 2.68, 0.032, h, 0.05).castShadow = false
        board(group, cedar, xx, y - h * 0.5, 2.68, w + 0.19, 0.045, 0.2).castShadow = false
      }
    }
    windows([-2.18, 0, 2.18], 3.61, guest ? 0.92 : 1.23, 1.18)
    windows([-2.24, 0, 2.24], 1.46, guest ? 0.95 : 2.08, guest ? 1.22 : 1.77)
    board(group, cedar, 0, 0.3, 3.12, 7.5, 0.2, 1.35)
    board(group, stone, 0, 0.13, 3.93, 4.4, 0.25, 0.61)
    if (!guest) {
      for (let i = 0; i < 26; i++) {
        board(group, cedar, i * 0.26 - 3.28, 3.62, 2.56, 0.044, 2.16, 0.045).castShadow = false
      }
      board(group, stone, 2.6, 6.24, -1.32, 0.43, 1.7, 0.62)
      board(group, wood, 1.52, 2.94, 2.95, 3.58, 0.17, 0.89)
      board(group, dark, 1.52, 3.61, 3.35, 3.57, 0.059, 0.07)
      for (let i = 0; i <= 10; i++) board(group, dark, -0.23 + i * 0.35, 3.29, 3.35, 0.035, 0.64, 0.045)
      for (let i = 0; i < 24; i++) {
        board(group, cedar, -3.57 + i * 0.31, 0.408, 3.14, 0.30, 0.025, 1.36).castShadow = false
      }
    }
  }
  lodge(7.65, -13.9, 1)
  lodge(-12.05, -13.35, 0.68, true)
  const tea = new T.Group()
  tea.position.set(-9.5, 0, -7.55)
  tea.rotation.y = 0.08
  scene.add(tea)
  board(tea, stone, 0, 0.12, 0, 3.65, 0.24, 3)
  board(tea, roof, 0, 2.34, 0, 3.95, 0.18, 3.2)
  for (const x of [-1.58, 1.58]) for (const z of [-1.32, 1.32]) board(tea, dark, x, 1.22, z, 0.12, 2.22, 0.12)
  board(tea, wood, 0, 0.49, 0, 1.28, 0.14, 0.58)
  board(tea, cedar, 0, 0.35, -0.72, 1.58, 0.32, 0.47)
  board(tea, cedar, 0, 0.35, 0.72, 1.58, 0.32, 0.47)

  const pines = ['#40563c', '#435b40', '#4e6444', '#354e3d', '#56684b', '#55684b']
  const birches = ['#957c43', '#b38a4e', '#b49657', '#876d41', '#9d7751']
  const understory = ['#607046', '#718056', '#566442', '#8d7a51', '#6e7450', '#866b47']
  const fernTones = ['#f3f7df', '#d6e6c3', '#e7ebce', '#fff4d1', '#cadbb4', '#eee1b6']
  const pathRoom = (x: number, z: number, radius: number) =>
    pathSamples.some(p => (x - p.x) ** 2 + (z - p.z) ** 2 < radius ** 2)
  const treeLocations: GroundPoint[] = []

  function tree(x: number, z: number, height: number, deciduous: boolean) {
    treeLocations.push([x, z])
    const base = groundY(x, z)
    const radius = height * range(0.021, 0.037)
    plant('trunk', x, base + height * 0.42, z, radius, height * 0.84, radius, choose(['#645647', '#594f42', '#705e4e', '#514940']))
    if (deciduous) {
      const color = choose(birches)
      for (let i = 0; i < 8; i++) {
        const a = i * 2.39
        const spread = i === 0 ? 0 : height * range(0.08, 0.16)
        const r = height * range(0.125, 0.205)
        plant('leaf', x + Math.cos(a) * spread, base + height * range(0.75, 1), z + Math.sin(a) * spread, r, r * range(0.68, 1.15), r, i < 4 ? color : choose(birches))
      }
    } else {
      const color = choose(pines)
      for (let i = 0; i < 4; i++) {
        const radius = height * (0.195 - i * 0.039)
        plant('canopy', x + range(-0.14, 0.14), base + height * (0.49 + i * 0.137), z + range(-0.14, 0.14), radius, height * range(0.31, 0.39), radius * range(0.83, 1.08), i < 3 ? color : choose(pines))
      }
    }
  }

  tree(-3.8, 9.1, 9.6, false)
  tree(4.7, 7, 8.7, true)
  tree(-4.2, -3.3, 9.7, false)
  tree(3.35, -6.7, 6.4, true)
  for (let i = 0; i < 430; i++) {
    const x = range(-46, 46)
    const z = range(-63, 24)
    if ((z > farBank(x) - 0.9 && z < nearBank(x) + 0.9) || inClearing(x, z) || pathRoom(x, z, 1.9)) continue
    if (x > -1.2 && x < 3 && z > -7 && z < 11) continue
    if (treeLocations.some(([tx, tz]) => (x - tx) ** 2 + (z - tz) ** 2 < 3.9)) continue
    tree(x, z, range(4.8, 13.5), random() < 0.27)
  }
  for (let i = 0; i < 1250; i++) {
    const x = range(-26, 24)
    const z = range(-37, 20)
    if ((z > farBank(x) - 0.05 && z < nearBank(x) + 0.06) || inClearing(x, z) || pathRoom(x, z, 1.0)) continue
    const size = range(0.065, 0.43)
    const ground = groundY(x, z)
    if (i % 3 === 0) plant('fern', x, ground + 0.012, z, size * 1.48, size * 1.5, size * 1.48, choose(fernTones))
    else plant('leaf', x, ground + size * 0.29, z, size * range(0.75, 1.5), size * range(0.48, 1.37), size, choose(understory))
    if (i % 6 === 0) plant('rock', x, ground - 0.035, z, size * 1.48, size * 0.58, size, choose(['#928976', '#83796d', '#7a775e']))
  }
  for (const [x, z, size] of [[-1.89, 9.5, 0.73], [1.56, 8.44, 0.72], [1.87, 7.67, 0.44], [-1.8, 6.1, 0.63], [2.2, -3.2, 0.66], [-0.1, -4.6, 0.49], [-4.3, -14.8, 0.59], [-9.1, -17.4, 0.58]]) {
    plant('fern', x, groundY(x, z) + 0.012, z, size, size, size, choose(fernTones))
  }
  const detailTrail = route.getSpacedPoints(165)
  for (let i = 2; i < detailTrail.length - 2; i++) {
    const p = detailTrail[i], prev = detailTrail[i - 1], next = detailTrail[i + 1]
    const length = Math.hypot(next.x - prev.x, next.z - prev.z)
    const rightX = -(next.z - prev.z) / length, rightZ = (next.x - prev.x) / length
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const offset = side * range(0.86, 3.3)
        const x = p.x + rightX * offset, z = p.z + rightZ * offset
        if ((z > farBank(x) && z < nearBank(x)) || inClearing(x, z, 0.05)) continue
        const s = range(.075, j === 0 ? .27 : .42)
        plant('grass', x, groundY(x, z) + .009, z, s * range(.78, 1.35), s * range(.74, 1.3), s, choose(['#677445','#78885a','#596d43','#9b9263','#534f35']))
      }
      const offset = side * range(0.35, 2.2)
      const x = p.x + rightX * offset, z = p.z + rightZ * offset
      if (z > farBank(x) - .11 && z < nearBank(x) + .1) continue
      const s = range(.042, .105)
      plant('litter', x, groundY(x, z) + .03, z, s, s, s * range(.9, 1.7), choose(['#9b7144','#baa074','#c28e45','#87604c','#754f34']))
    }
  }

  const proxy = new T.Object3D()
  const color = new T.Color()
  const instance = (placementsList: typeof placements[string], g: T.BufferGeometry, m: T.Material, shadows: boolean) => {
    const mesh = new T.InstancedMesh(g, m, placementsList.length)
    placementsList.forEach((p, i) => {
      proxy.position.set(p.x, p.y, p.z)
      proxy.scale.set(p.sx, p.sy, p.sz)
      proxy.rotation.set(0, p.yaw, 0)
      proxy.updateMatrix()
      mesh.setMatrixAt(i, proxy.matrix)
      mesh.setColorAt(i, color.set(p.color))
    })
    mesh.castShadow = shadows
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  instance(placements.trunk, trunk, pineBark, true)
  instance(placements.canopy, canopy, needles, true)
  instance(placements.rock, boulder, rock, true)
  instance(placements.leaf, shrub, foliage, true)
  instance(placements.fern, fern, fernMaterial, false)
  instance(placements.grass, grass, grassMaterial, false)
  instance(placements.litter, fallenLeaf, leafLitter, false)

  const environment = scene.children.filter(child => child !== ambient && child !== sun && child !== sun.target)
  const sceneBeforeGuide = new Set(scene.children)
  const guide = createGuide(scene, camera, route, groundY)
  // Only the guide's character and interactive pebble remain in front of the art.
  for (const child of scene.children) {
    if (!sceneBeforeGuide.has(child) && child instanceof T.Mesh && child.geometry !== guide.stoneShape) environment.push(child)
  }
  const jacket = material('#55766b', { roughness: 0.96 })
  const cuff = material('#d4c5a6', { roughness: 0.94 })
  const skin = material('#b98061', { roughness: 0.89 })
  const trousers = material('#45515a', { roughness: 0.98 })
  const leather = material('#4b382c', { roughness: 0.83 })
  const rubber = material('#302922', { roughness: 0.97 })
  const limb = geometry(new T.CylinderGeometry(0.77, 1, 1, 10))
  const rounded = geometry(new T.SphereGeometry(1, 12, 8))
  const vertical = new T.Vector3(0, 1, 0)
  const axis = new T.Vector3()
  const meshOf = (parent: T.Object3D, shape: T.BufferGeometry, m: T.Material) => {
    const mesh = new T.Mesh(shape, m)
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  function fit(mesh: T.Mesh, from: T.Vector3, to: T.Vector3, r: number) {
    axis.subVectors(to, from)
    mesh.position.copy(from).lerp(to, 0.5)
    mesh.scale.set(r, axis.length(), r)
    mesh.quaternion.setFromUnitVectors(vertical, axis.normalize())
  }

  scene.add(camera)
  const limbs = [-1, 1].map(side => {
    const upperSleeve = meshOf(camera, limb, jacket)
    const sleeve = meshOf(camera, limb, jacket)
    const sleeveEdge = meshOf(camera, limb, cuff)
    const hand = new T.Group()
    const palm = meshOf(hand, rounded, skin)
    palm.scale.set(0.039, 0.058, 0.028)
    const thumb = meshOf(hand, rounded, skin)
    thumb.position.set(-side * 0.029, -0.012, -0.011)
    thumb.rotation.z = -side * 0.36
    thumb.scale.set(0.016, 0.029, 0.018)
    const heldStone = meshOf(hand, guide.stoneShape, guide.wet)
    heldStone.scale.set(0.061, 0.043, 0.030)
    heldStone.position.set(-side * 0.032, 0.026, -0.028)
    heldStone.visible = false
    camera.add(hand)

    const thigh = meshOf(scene, limb, trousers)
    const shin = meshOf(scene, limb, trousers)
    const boot = new T.Group()
    const upper = meshOf(boot, rounded, leather)
    upper.scale.set(0.084, 0.091, 0.157)
    upper.position.set(0, 0.091, -0.068)
    const sole = meshOf(boot, rounded, rubber)
    sole.scale.set(0.088, 0.033, 0.16)
    sole.position.set(0, 0.039, -0.069)
    scene.add(boot)
    environment.push(thigh, shin, boot)
    return { side, upperSleeve, sleeve, sleeveEdge, hand, thumb, heldStone, thigh, shin, boot }
  })

  const aim = new T.Vector3()
  const distance = route.getLength()
  const handBase = new T.Vector3()
  const handCuff = new T.Vector3()
  const shoulder = new T.Vector3()
  const elbow = new T.Vector3()
  const handDirection = new T.Vector3()
  const foot = new T.Vector3()
  const hip = new T.Vector3()
  const knee = new T.Vector3()
  const ankle = new T.Vector3()
  const catPin = new T.Vector3()
  const stonePin = new T.Vector3()
  let viewWidth = 1, viewHeight = 1
  let paintedMode = false

  function placeAtPin(target: T.Vector3, pin: { x: number; y: number; size: number }, modelSize: number) {
    const aperture = Math.tan(T.MathUtils.degToRad(camera.fov / 2))
    const depth = modelSize * viewHeight / (2 * aperture * Math.max(1, pin.size))
    target.set((pin.x / viewWidth * 2 - 1) * depth * aperture * camera.aspect,
      (1 - pin.y / viewHeight * 2) * depth * aperture, -depth)
    return camera.localToWorld(target)
  }

  function draw(progress: number, yaw: number, pitch: number, stride: number, time: number, walking: boolean, frame: GuideFrame, illustration = false) {
    const position = route.getPointAt(progress)
    const ahead = route.getPointAt(Math.min(1, progress + 6.1 / distance))
    const behind = route.getPointAt(Math.max(0, progress - 1.8 / distance))
    const angle = Math.atan2(ahead.x - behind.x, -(ahead.z - behind.z))
    const bridge = T.MathUtils.smoothstep(position.z, -2.7, -1) * (1 - T.MathUtils.smoothstep(position.z, 4.4, 6.3))
    camera.position.set(position.x, 1.69 - 0.12 * bridge + stride, position.z)
    const look = angle + (illustration ? yaw * .31 : yaw)
    aim.set(position.x + Math.sin(look) * 6, camera.position.y - 0.49 + (illustration ? pitch * .25 : pitch) * 6, position.z - Math.cos(look) * 6)
    camera.lookAt(aim)
    camera.updateMatrixWorld()
    guide.draw(progress, frame)
    const composition = illustration ? painted.draw(progress, guide.stop, yaw, pitch, stride, frame) : null
    if (!!composition !== paintedMode) {
      paintedMode = !!composition
      painted.visible(paintedMode)
      scene.background = paintedMode ? null : sky
      renderer.setClearAlpha(paintedMode ? 0 : 1)
      for (const child of environment) child.visible = !paintedMode
      renderer.shadowMap.enabled = !paintedMode
      renderer.shadowMap.needsUpdate = true
    }
    if (composition) {
      guide.placeInPainting(placeAtPin(catPin, composition.cat, .55), placeAtPin(stonePin, composition.stone, .21), look, progress, frame)
    }

    const travel = progress * distance
    const gait = 1.36
    const verticalEdge = Math.tan(T.MathUtils.degToRad(camera.fov / 2))
    const screenEdge = camera.aspect * verticalEdge
    const down = T.MathUtils.smoothstep(-pitch, 0.32, 1.45)
    for (const { side, upperSleeve, sleeve, sleeveEdge, hand, thumb, heldStone, thigh, shin, boot } of limbs) {
      const step = travel / gait + (side === 1 ? 0.5 : 0)
      const phase = step % 1
      const armSwing = walking ? Math.sin(step * Math.PI * 2) : 0
      const forwardSwing = Math.max(0, armSwing)
      const handDepth = 0.75 + armSwing * 0.11
      handBase.set(side * screenEdge * handDepth * (0.88 - 0.06 * forwardSwing),
        -verticalEdge * handDepth * (1.25 - 0.33 * forwardSwing - 0.43 * down), -handDepth)
      handCuff.copy(handBase).add(new T.Vector3(side * 0.034, 0.055, 0.04))
      elbow.set(side * (screenEdge * 0.58 + 0.071), -verticalEdge * (0.67 - down * 0.12), -0.51 - armSwing * 0.035)
      shoulder.set(side * (screenEdge * 0.42 + 0.12), -verticalEdge * 0.73, -0.29)
      const inspect = side === 1 && frame.stage === 'inspect' ? frame.elapsed : -1
      const lift = inspect < 0 ? 0 : frame.reduced ? 1 : T.MathUtils.smoothstep(inspect, 0.40, 1.06) * (1 - T.MathUtils.smoothstep(inspect, 2.12, 2.86))
      if (lift) {
        handBase.lerp(new T.Vector3(Math.min(screenEdge * 0.18, 0.12), -0.19, -0.52), lift)
        handCuff.copy(handBase).add(new T.Vector3(0.053, -0.054, 0.039))
      }
      fit(upperSleeve, shoulder, elbow, 0.086)
      fit(sleeve, elbow, handCuff, 0.076)
      fit(sleeveEdge, handCuff, handBase, 0.056)
      handDirection.subVectors(handBase, handCuff).normalize()
      hand.position.copy(handBase).addScaledVector(handDirection, 0.038)
      hand.quaternion.setFromUnitVectors(vertical, handDirection)
      hand.rotateY(side * 0.52)
      heldStone.visible = inspect >= 0.56 && inspect <= 2.75
      const brush = !frame.reduced && inspect >= 1.10 && inspect <= 2.08 ? Math.sin(Math.PI * (inspect - 1.10) / 0.98) : 0
      thumb.position.y = -0.012 + 0.052 * brush
      heldStone.rotation.y = brush * 0.26

      const swingPhase = walking ? T.MathUtils.smoothstep(phase, 0.58, 1) : 0
      const footTravel = walking ? travel + (0.40 - phase * gait) + swingPhase * gait : travel + 0.13
      route.getPointAt(T.MathUtils.clamp(footTravel / distance, 0, 1), foot)
      foot.x += Math.cos(angle) * side * 0.105
      foot.z += Math.sin(angle) * side * 0.105
      let floor = groundY(foot.x, foot.z) + 0.023
      for (const stone of crossingStones) {
        const radius = ((stone.x - foot.x) / stone.sx) ** 2 + ((stone.z - foot.z) / stone.sz) ** 2
        if (radius < 1) floor = Math.max(floor, stone.y + stone.sy * Math.sqrt(1 - radius))
      }
      foot.y = floor + Math.sin(swingPhase * Math.PI) * 0.13
      boot.position.copy(foot)
      boot.rotation.set(-Math.sin(swingPhase * Math.PI) * 0.32, -angle, 0)
      hip.set(position.x + Math.cos(angle) * side * 0.113, camera.position.y - 0.72, position.z + Math.sin(angle) * side * 0.113)
      ankle.copy(foot).add(new T.Vector3(0, 0.14, 0))
      knee.copy(hip).lerp(ankle, 0.51).addScaledVector(new T.Vector3(Math.sin(angle), 0, -Math.cos(angle)), 0.12)
      fit(thigh, hip, knee, 0.105)
      fit(shin, knee, ankle, 0.08)
    }
    waterTile.offset.x = time * 0.045
    rippleMap.offset.set(time * 0.072, Math.sin(time * 0.75) * 0.028)
    if (!hasRendered) renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
    if (!hasRendered) renderer.shadowMap.autoUpdate = false
    hasRendered = true
  }
  return {
    distance,
    draw,
    tutorialStop: guide.stop,
    location: guide.location,
    hitsPebble: (x: number, y: number) => guide.hit(x, y, surface.getBoundingClientRect()),
    resize() {
      const { clientWidth: width, clientHeight: height } = surface
      if (!width || !height) return
      viewWidth = width
      viewHeight = height
      painted.resize(width, height)
      camera.aspect = width / height
      camera.fov = width < height ? 67 : 57
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    },
    dispose() {
      disposed = true
      painted.dispose()
      guide.dispose()
      geometries.forEach(g => g.dispose())
      materials.forEach(m => m.dispose())
      textures.forEach(t => t.dispose())
      sun.shadow.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
