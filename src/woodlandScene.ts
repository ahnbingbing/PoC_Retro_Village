import * as T from 'three'

type GroundPoint = [number, number]
const forestTrail: GroundPoint[] = [[0, 13], [-0.1, 8], [-0.5, 5], [0.15, 2.5], [1.05, -1.75], [1.25, -5.5], [-0.7, -9], [-4.2, -11.4], [-7.4, -14.8], [-7.7, -18.2], [-5.9, -22.5], [-7.6, -28]]
const curveOf = (points: GroundPoint[]) => new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z)))
const nearBank = (x: number) => 4.65 + 0.45 * Math.sin(x * 0.35)
const farBank = (x: number) => -1.4 + 0.42 * Math.sin(x * 0.37 + 1)
const renderEdge = 512

export function createWoodland(surface: HTMLElement) {
  const renderer = new T.WebGLRenderer({ antialias: false, alpha: false })
  renderer.setPixelRatio(1)
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.domElement.setAttribute('aria-hidden', 'true')
  renderer.domElement.className = 'block h-full w-full [image-rendering:pixelated]'
  surface.append(renderer.domElement)

  const scene = new T.Scene()
  scene.background = new T.Color('#d7c9cd')
  scene.fog = new T.FogExp2('#d6bec4', 0.028)
  const camera = new T.PerspectiveCamera(57, 1, 0.065, 115)
  const ambient = new T.HemisphereLight('#fae7eb', '#66574f', 2.15)
  const sun = new T.DirectionalLight('#ffe3c8', 2.12)
  sun.position.set(-13, 22, 5)
  sun.target.position.set(0, 0, -8)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 24, bottom: -20, near: 1, far: 59 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00045
  sun.shadow.normalBias = 0.045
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

  function texture(base: string, flecks: string[], water = false) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const context = canvas.getContext('2d')
    if (context) {
      context.fillStyle = base
      context.fillRect(0, 0, 256, 256)
      for (let i = 0; i < (water ? 2200 : 6700); i++) {
        context.fillStyle = choose(flecks)
        context.globalAlpha = range(0.12, 0.6)
        const x = range(0, 256)
        const y = range(0, 256)
        if (water) context.fillRect(x, y, range(3, 23), range(0.45, 2.4))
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

  const material = (color: string, extra: T.MeshStandardMaterialParameters = {}) => {
    const result = new T.MeshStandardMaterial({ color, roughness: 0.89, ...extra })
    materials.push(result)
    return result
  }
  const moss = material('#ffffff', { map: texture('#69714a', ['#39482f', '#a99961', '#526443', '#87734b', '#c09b72']) })
  const dirt = material('#ffffff', { map: texture('#af926e', ['#836d53', '#dcc7a3', '#6c6346', '#beaa83', '#cab28e']), polygonOffset: true, polygonOffsetFactor: -2 })
  const waterTile = texture('#42696b', ['#79908e', '#8eb1a9', '#244c56', '#789fa3', '#a9bcac'], true)
  waterTile.repeat.set(1, 0.62)
  const water = material('#9fcac4', { map: waterTile, roughness: 0.27, metalness: 0.18 })
  const wood = material('#73503e')
  const cedar = material('#9c6d52')
  const dark = material('#35352e')
  const stone = material('#b3a091')
  const plaster = material('#d9c6b3')
  const roof = material('#494c52', { roughness: 0.56 })
  const glass = material('#aa8769', { emissive: '#9f6741', emissiveIntensity: 0.45, roughness: 0.26, metalness: 0.15 })
  const roofEdge = material('#65646a')

  function geometry(g: T.BufferGeometry) {
    geometries.push(g)
    return g
  }
  const box = geometry(new T.BoxGeometry(1, 1, 1))
  const boulder = geometry(new T.IcosahedronGeometry(1, 1))
  const canopy = geometry(new T.ConeGeometry(1, 1, 7, 3))
  const trunk = geometry(new T.CylinderGeometry(0.72, 1, 1, 7))
  const shrub = geometry(new T.IcosahedronGeometry(1, 0))
  const needles = material('#ffffff', { flatShading: true })
  const pineBark = material('#ffffff', { flatShading: true })
  const rock = material('#ffffff', { flatShading: true })
  const foliage = material('#ffffff', { flatShading: true })
  const placements: { [kind: string]: { x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number; color: string }[] } = {
    trunk: [], canopy: [], rock: [], leaf: [],
  }
  function plant(kind: keyof typeof placements, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, yaw = range(-Math.PI, Math.PI)) {
    placements[kind].push({ x, y, z, sx, sy, sz, yaw, color })
  }

  function surfaceMesh(rows: number, columns: number, vertex: (i: number, j: number) => [number, number, number], m: T.Material, uvScale: number) {
    const positions: number[] = []
    const uv: number[] = []
    const indices: number[] = []
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) {
      const [x, y, z] = vertex(i / rows, j / columns)
      positions.push(x, y, z)
      uv.push(x * uvScale, -z * uvScale)
      if (i < rows && j < columns) {
        const a = i * (columns + 1) + j
        indices.push(a, a + 1, a + columns + 1, a + 1, a + columns + 2, a + columns + 1)
      }
    }
    const g = geometry(new T.BufferGeometry())
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(indices)
    g.computeVertexNormals()
    const mesh = new T.Mesh(g, m)
    mesh.receiveShadow = true
    scene.add(mesh)
    return mesh
  }

  // The creek is a separate lower surface between the wooded banks.
  surfaceMesh(24, 68, (i, j) => {
    const x = (j - 0.5) * 104
    return [x, -0.32 * Math.pow(i, 36), T.MathUtils.lerp(49, nearBank(x) - 0.15, i)]
  }, moss, 0.65)
  surfaceMesh(28, 68, (i, j) => {
    const x = (j - 0.5) * 104
    return [x, -0.32 * Math.pow(1 - i, 42), T.MathUtils.lerp(farBank(x) + 0.16, -66, i)]
  }, moss, 0.65)
  surfaceMesh(4, 68, (i, j) => {
    const x = (j - 0.5) * 104
    return [x, -0.34, T.MathUtils.lerp(nearBank(x), farBank(x), i)]
  }, water, 0.54)

  const route = curveOf(forestTrail)
  const pathSamples: T.Vector3[] = []
  function makePath(points: GroundPoint[], width: number, height = 0.009) {
    const curve = curveOf(points)
    const cache = curve.getSpacedPoints(80)
    pathSamples.push(...cache)
    // Face the ribbon upwards; column positions follow the local trail normal.
    surfaceMesh(80, 6, (i, j) => {
      const index = Math.round(i * 80)
      const p = cache[index]
      const heading = cache[Math.min(80, index + 1)].clone().sub(cache[Math.max(0, index - 1)]).normalize()
      const shoulder = (j - 0.5) * width * (1 + 0.085 * Math.sin(index * 0.48) + 0.04 * Math.cos(index * 1.18))
      return [p.x - heading.z * shoulder, height, p.z + heading.x * shoulder]
    }, dirt, 0.57)
  }
  makePath([[0, 18], [0, 13], [-0.1, 8], [-0.48, 5.9], [-0.5, 4.78]], 1.62, 0.01)
  makePath(forestTrail.slice(4), 1.53, 0.01)
  makePath([[-0.65, -9], [2.8, -9.2], [6.65, -9.45]], 1.25, 0.017)
  makePath([[-4.1, -11.4], [-6, -10.1], [-9.8, -9.1]], 1.08, 0.016)

  for (let i = 0; i < 9; i++) {
    const t = i / 8
    plant('rock', T.MathUtils.lerp(-0.51, 1.05, t) + Math.sin(i * 1.4) * 0.15, -0.16, T.MathUtils.lerp(4.88, -1.7, t),
      range(0.57, 0.76), range(0.17, 0.24), range(0.39, 0.52), choose(['#9f9885', '#a89e8b', '#b8a992']))
  }
  for (let i = 0; i < 118; i++) {
    const x = range(-37, 37)
    const z = (random() < 0.5 ? nearBank(x) : farBank(x)) + range(-0.58, 0.58)
    if (Math.abs(x - 0.4) < 1.65) continue
    const size = range(0.13, 0.81)
    plant('rock', x, -0.23, z, size, size * range(0.45, 0.83), size * range(0.61, 1.2), choose(['#746c62', '#8f8d78', '#9b8c7d', '#68735c']))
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
    board(group, stone, 0, 0.21, 0, 7.6, 0.42, 5.5)
    board(group, guest ? plaster : stone, 0, 1.46, 0, 7.1, 2.1, 5.1)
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
  const clearForBuilding = (x: number, z: number) =>
    (x > 3.65 && x < 12.1 && z > -17.4 && z < -9.4) ||
    (x > -15.2 && x < -8.8 && z > -16 && z < -10.6) ||
    (x > -12 && x < -7.4 && z > -10.1 && z < -5.3)
  const pathRoom = (x: number, z: number, radius: number) =>
    pathSamples.some(p => (x - p.x) ** 2 + (z - p.z) ** 2 < radius ** 2)
  const treeLocations: GroundPoint[] = []

  function tree(x: number, z: number, height: number, deciduous: boolean) {
    treeLocations.push([x, z])
    const radius = height * range(0.021, 0.037)
    plant('trunk', x, height * 0.42, z, radius, height * 0.84, radius, choose(['#645647', '#594f42', '#705e4e', '#514940']))
    if (deciduous) {
      const color = choose(birches)
      for (let i = 0; i < 8; i++) {
        const a = i * 2.39
        const spread = i === 0 ? 0 : height * range(0.08, 0.16)
        const r = height * range(0.125, 0.205)
        plant('leaf', x + Math.cos(a) * spread, height * range(0.75, 1), z + Math.sin(a) * spread, r, r * range(0.68, 1.15), r, i < 4 ? color : choose(birches))
      }
    } else {
      const color = choose(pines)
      for (let i = 0; i < 4; i++) {
        const radius = height * (0.195 - i * 0.039)
        plant('canopy', x + range(-0.14, 0.14), height * (0.49 + i * 0.137), z + range(-0.14, 0.14), radius, height * range(0.31, 0.39), radius * range(0.83, 1.08), i < 3 ? color : choose(pines))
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
    if ((z > farBank(x) - 0.9 && z < nearBank(x) + 0.9) || clearForBuilding(x, z) || pathRoom(x, z, 1.9)) continue
    if (x > -1.2 && x < 3 && z > -7 && z < 11) continue
    if (treeLocations.some(([tx, tz]) => (x - tx) ** 2 + (z - tz) ** 2 < 3.9)) continue
    tree(x, z, range(4.8, 13.5), random() < 0.27)
  }
  for (let i = 0; i < 1250; i++) {
    const x = range(-26, 24)
    const z = range(-37, 20)
    if ((z > farBank(x) - 0.05 && z < nearBank(x) + 0.06) || clearForBuilding(x, z) || pathRoom(x, z, 0.9)) continue
    const size = range(0.065, 0.43)
    plant('leaf', x, size * 0.29, z, size * range(0.75, 1.5), size * range(0.48, 1.37), size, choose(understory))
    if (i % 6 === 0) plant('rock', x, -0.035, z, size * 1.48, size * 0.58, size, choose(['#928976', '#83796d', '#7a775e']))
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

  let hasRendered = false
  const aim = new T.Vector3()
  const distance = route.getLength()
  function draw(progress: number, yaw: number, pitch: number, stride: number, time: number) {
    const position = route.getPointAt(progress)
    const ahead = route.getPointAt(Math.min(1, progress + 6.1 / distance))
    const behind = route.getPointAt(Math.max(0, progress - 1.8 / distance))
    const angle = Math.atan2(ahead.x - behind.x, -(ahead.z - behind.z)) + yaw
    const bridge = T.MathUtils.smoothstep(position.z, -2.7, -1) * (1 - T.MathUtils.smoothstep(position.z, 4.4, 6.3))
    camera.position.set(position.x, 1.69 - 0.12 * bridge + stride, position.z)
    aim.set(position.x + Math.sin(angle) * 6, camera.position.y - 0.49 + pitch * 6, position.z - Math.cos(angle) * 6)
    camera.lookAt(aim)
    waterTile.offset.x = time * 0.062
    if (!hasRendered) renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
    if (!hasRendered) renderer.shadowMap.autoUpdate = false
    hasRendered = true
  }
  return {
    distance,
    draw,
    resize() {
      const { clientWidth: width, clientHeight: height } = surface
      if (!width || !height) return
      camera.aspect = width / height
      camera.fov = width < height ? 67 : 57
      camera.updateProjectionMatrix()
      // Resize the drawing buffer, not the UI; the CSS canvas still fills its container.
      const scale = Math.min(1, renderEdge / Math.max(width, height))
      renderer.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)), false)
    },
    dispose() {
      geometries.forEach(g => g.dispose())
      materials.forEach(m => m.dispose())
      textures.forEach(t => t.dispose())
      sun.shadow.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
