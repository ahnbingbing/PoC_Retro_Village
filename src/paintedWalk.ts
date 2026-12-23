import type { GuideFrame } from './woodlandGuide'

type Patch = readonly [x: number, y: number, width: number, height: number, strength: number]
type Point = readonly [number, number]
type Plate = {
  file: string
  width: number
  height: number
  focus: Point
  wind: readonly Patch[]
  river?: readonly string[]
  light?: readonly [number, number, number]
}

// Coordinates refer to the untouched source paintings, not the viewport.
const village: Plate = {
  file: 'village-woodland.webp', width: 1536, height: 1024, focus: [726, 529],
  wind: [[82, 82, 266, 182, 3], [403, 113, 236, 190, 2], [950, 373, 133, 135, 2.4], [345, 768, 237, 188, 4], [1052, 892, 410, 221, 4.7]],
  river: [
    'M149 641Q274 674 340 656Q474 638 579 665L838 679L616 784Q565 800 479 770L388 745 280 704Z',
    'M931 695Q1072 707 1226 736L1536 781V1004L1410 973 1242 907 1090 889 975 849 854 839 753 812Q802 741 931 695Z',
  ],
  light: [821, 750, 370],
}
const portrait: Plate = {
  file: 'village-portrait.webp', width: 768, height: 1792, focus: [367, 864],
  wind: [[109, 95, 207, 171, 4], [702, 681, 143, 209, 3], [127, 1196, 243, 268, 4], [628, 1360, 251, 335, 4.5]],
  river: [
    'M84 869Q188 914 332 934L366 953L338 1028 327 1087Q270 1107 197 1061L95 1059Z',
    'M462 949Q539 960 645 961L768 1001 722 1124 622 1141 516 1157 460 1117 466 1055Z',
  ],
  light: [277, 1003, 173],
}
const bank: Plate = {
  file: 'walk-bank.webp', width: 1536, height: 1024, focus: [775, 627],
  wind: [[130, 171, 285, 199, 4.5], [1489, 440, 123, 173, 3], [298, 798, 393, 194, 4.4], [1373, 835, 298, 239, 4]],
  river: [
    'M0 550Q216 581 365 566L492 590 765 598Q668 676 634 731L627 763 526 766 351 713 278 650 173 626 103 654 0 640Z',
    'M871 604Q1106 605 1332 598L1536 580V668L1426 666 1312 713 1230 735 1214 807 1113 799 991 752 876 732 862 704 842 669Z',
  ],
  light: [241, 610, 269],
}
const creek: Plate = {
  file: 'walk-creek.webp', width: 1536, height: 1024, focus: [784, 630],
  wind: [[149, 77, 312, 147, 4.5], [1438, 446, 178, 173, 3]],
  river: [
    'M0 560Q178 612 414 593L698 603 686 646 665 685 620 724 634 776 685 819 596 880 486 928 359 1024H0Z',
    'M913 607L1226 628 1536 639V1024H1083L961 912 885 873 845 827 950 795 980 752 958 706 936 673Z',
  ],
  light: [156, 731, 299],
}
const woods: Plate = {
  file: 'walk-woods.webp', width: 1536, height: 1024, focus: [702, 596],
  wind: [[181, 638, 310, 225, 5], [1086, 632, 315, 228, 4.5], [1468, 347, 190, 167, 3.5]],
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (x: number, start: number, end: number) => {
  const t = clamp((x - start) / (end - start), 0, 1)
  return t * t * (3 - 2 * t)
}
type Anchor = { x: number; y: number; size: number }

export function createPaintedWalk(surface: HTMLElement) {
  const canvas = document.createElement('canvas')
  canvas.className = 'pointer-events-none absolute inset-0 h-full w-full'
  canvas.setAttribute('aria-hidden', 'true')
  canvas.hidden = true
  surface.append(canvas)
  const ctx = canvas.getContext('2d', { alpha: false })
  const assets = new Map<Plate, { image: HTMLImageElement; mask?: Path2D; patches: HTMLCanvasElement[] }>()
  let width = 1, height = 1, ratio = 1, disposed = false

  function load(plate: Plate) {
    const image = new Image()
    image.decoding = 'async'
    image.src = `${import.meta.env.BASE_URL}art/${plate.file}`
    image.decode().then(() => {
      if (disposed) return
      const mask = plate.river ? new Path2D() : undefined
      for (const path of plate.river ?? []) mask?.addPath(new Path2D(path))
      const patches = plate.wind.map(([x, y, w, h]) => {
        const cutout = document.createElement('canvas')
        cutout.width = w
        cutout.height = h
        const paint = cutout.getContext('2d')
        if (paint) {
          paint.translate(w / 2, h / 2)
          paint.scale(w / 2, h / 2)
          const feather = paint.createRadialGradient(0, 0, .2, 0, 0, 1)
          feather.addColorStop(0, 'white')
          feather.addColorStop(.64, 'rgba(255,255,255,.82)')
          feather.addColorStop(1, 'transparent')
          paint.fillStyle = feather
          paint.fillRect(-1, -1, 2, 2)
          paint.setTransform(1, 0, 0, 1, 0, 0)
          paint.globalCompositeOperation = 'source-in'
          paint.drawImage(image, w / 2 - x, h / 2 - y, plate.width, plate.height)
        }
        return cutout
      })
      assets.set(plate, { image, mask, patches })
    }).catch(() => { /* The existing 3D view remains visible if the illustration is unavailable. */ })
  }
  for (const plate of [village, portrait, bank, creek, woods]) load(plate)

  function draw(progress: number, stop: number, yaw: number, pitch: number, step: number, frame: GuideFrame) {
    const first = width / height < .72 && assets.has(portrait) ? portrait : village
    const phase = clamp(progress / stop, 0, 1)
    const onward = clamp((progress - stop) / (1 - stop), 0, 1)
    const pass = ease(onward, .06, .16)
    const enterWoods = ease(onward, .28, .43)
    const reachBank = ease(phase, .61, .90)
    const stages = [first, bank, creek, woods]
    const travel = enterWoods > 0 ? 2 + enterWoods : pass > 0 ? 1 + pass : reachBank
    const index = Math.floor(travel)
    let base = index
    while (base >= 0 && !assets.has(stages[base])) base--
    if (!ctx || base < 0) return null
    const second = stages[index + 1]
    const blend = base === index && second && assets.has(second) ? travel - index : 0
    const time = frame.reduced ? 0 : frame.time
    const catStroll = frame.reduced ? 0 : ease(frame.elapsed, 1.4, 2.6)
    const leap = ease(phase, .59, .87)

    function paint(plate: Plate, opacity: number) {
      const asset = assets.get(plate)!
      const { image, mask, patches } = asset
      const narrow = width / height < .72
      const zoom = plate === first ? phase * .19 : plate === bank ? .04 + onward * .16 : plate === creek ? onward * .17 : onward * .24
      const scale = Math.max(width / plate.width, height / plate.height) * (1.045 + zoom)
      const focusX = mix(plate.focus[0], plate.width * .50, plate === first ? phase * .52 : onward * .13)
      const offsetX = clamp(width / 2 - focusX * scale - yaw * width * .085, width - plate.width * scale, 0)
      const offsetY = clamp(height / 2 - plate.focus[1] * scale + pitch * height * .145 + step * height * .4, height - plate.height * scale, 0)
      const pin = (x: number, y: number, size: number): Anchor => ({ x: offsetX + x * scale, y: offsetY + y * scale, size: size * scale })
      ctx!.globalAlpha = opacity
      ctx!.setTransform(scale * ratio, 0, 0, scale * ratio, offsetX * ratio, offsetY * ratio)
      ctx!.drawImage(image, 0, 0, plate.width, plate.height)

      if (mask && time > 0) {
        ctx!.save()
        ctx!.clip(mask)
        // Refract the original brushwork in narrow staggered bands rather than replacing the creek.
        ctx!.globalAlpha = opacity * .60
        const start = plate === portrait ? 855 : plate === village ? 630 : 548
        for (let y = start; y < plate.height; y += 7) {
          const drift = 2.2 * Math.sin(y * .095 - time * 2.1) + 1.1 * Math.sin(y * .238 - time * 3.0)
          ctx!.drawImage(image, 0, y, plate.width, Math.min(7, plate.height - y), drift, y, plate.width, Math.min(7, plate.height - y))
        }
        if (plate.light) {
          const [cx, cy, spread] = plate.light
          ctx!.fillStyle = '#fff0c7'
          for (let i = 0; i < 38; i++) {
            const drift = ((i * .61803 + time * (.046 + (i % 5) * .004)) % 1 - .5) * 2
            const y = cy + Math.sin(i * 25.17) * spread * .29 + Math.sin(time * 1.63 + i) * 1.2
            const glow = Math.max(0, Math.sin(time * 2.2 + i * 2.36)) ** 2
            ctx!.globalAlpha = opacity * (1 - Math.abs(drift)) * glow * .46
            ctx!.beginPath()
            ctx!.ellipse(cx + drift * spread, y, 1.5 + glow * (2 + i % 5), .46 + glow * .58, -.045, 0, Math.PI * 2)
            ctx!.fill()
          }
        }
        ctx!.restore()
      }
      if (!frame.reduced) plate.wind.forEach(([x, y, w, h, strength], i) => {
        const gust = .58 * Math.sin(time * 1.28 + i * 1.7) + .29 * Math.sin(time * 2.28 + i)
        const parallax = yaw * strength * 2.3
        ctx!.globalAlpha = opacity * .9
        ctx!.drawImage(patches[i], x - w / 2 + gust * strength + parallax, y - h / 2 + Math.sin(time * 1.1 + i) * strength * .36)
      })

      const walk = frame.stage === 'intro' ? catStroll * .43 : .43 + ease(phase, 0, .62) * .57
      const inAir = frame.reduced ? 0 : Math.sin(leap * Math.PI) * 54
      const anchor = plate === portrait
        ? pin(mix(139 + walk * 85, 275, leap), mix(479 + walk * 3, 585, leap) - inAir, mix(83, 117, leap))
        : plate === village
          ? pin(mix(442 + walk * 153, 662, leap), mix(386 - walk * 3, 494, leap) - inAir, mix(65, 112, leap))
          : plate === bank
            ? pin(581 + onward * 175, 775 - onward * 635 - inAir * .48, 140 - onward * 120)
            : plate === creek
              ? pin(867 - onward * 230, 569 - onward * 235, 90 - onward * 62)
              : pin(741 - onward * 165, 704 - onward * 216, 116 - onward * 60)
      const stone = plate === bank ? pin(narrow ? 766 : 736, 822, 22) : plate === portrait ? pin(431, 1156, 25) : pin(694, 837, 22)
      return { anchor, stone }
    }

    const from = paint(stages[base], 1)
    const to = blend > 0 ? paint(second, blend) : from
    const interpolate = (a: Anchor, b: Anchor): Anchor => ({ x: mix(a.x, b.x, blend), y: mix(a.y, b.y, blend), size: mix(a.size, b.size, blend) })
    const cat = interpolate(from.anchor, to.anchor)
    const stone = interpolate(from.stone, to.stone)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    function shadow(anchor: Anchor, pebble = false) {
      const rx = anchor.size * (pebble ? .68 : .56), ry = rx * .19
      ctx!.save()
      ctx!.translate(anchor.x, anchor.y + ry * .19)
      ctx!.scale(rx, ry)
      const gradient = ctx!.createRadialGradient(0, 0, .1, 0, 0, 1)
      gradient.addColorStop(0, `rgba(31,24,13,${pebble ? .53 : .48})`)
      gradient.addColorStop(1, 'transparent')
      ctx!.globalAlpha = !pebble && leap > 0 && leap < 1 ? .36 : 1
      ctx!.fillStyle = gradient
      ctx!.fillRect(-1, -1, 2, 2)
      ctx!.restore()
    }
    shadow(cat)
    if (!frame.pebbleTaken && (frame.stage === 'notice' || frame.stage === 'pebble')) shadow(stone, true)
    return { cat, stone }
  }

  return {
    draw,
    visible: (visible: boolean) => { canvas.hidden = !visible },
    resize(w: number, h: number) {
      width = w; height = h
      ratio = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
    },
    dispose() { disposed = true; assets.clear(); canvas.remove() },
  }
}
