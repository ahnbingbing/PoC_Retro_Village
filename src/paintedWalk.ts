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

// The first plate is the supplied concept with the painted cat, controls and pickup removed.
const ginkgo: Plate = {
  file: 'ginkgo-walk-clean.webp', width: 1672, height: 941, focus: [818, 487],
  wind: [[195, 114, 306, 163, 4.3], [538, 52, 324, 183, 4], [991, 38, 319, 148, 3.5], [48, 775, 166, 298, 4.5], [1597, 770, 171, 249, 4.6]],
  river: [
    'M858 463Q918 452 965 466L1006 480 1007 499 1053 517 1129 513 1214 505 1244 522 1167 533 1052 539 1015 568 920 594 863 601 817 566 845 538 939 540 959 516 923 497 890 487Z',
    'M1197 539L1272 536 1310 524 1397 517 1431 553 1510 572 1591 567 1665 582 1658 613 1570 645 1470 681 1491 712 1554 716 1522 764 1454 818 1384 805 1359 779 1292 753 1324 732 1299 706 1248 695 1211 664 1188 633 1167 605 1168 591 1230 585 1280 569 1249 555Z',
  ],
  light: [1328, 665, 247],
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
  for (const plate of [ginkgo, bank, creek, woods]) load(plate)

  function draw(progress: number, stop: number, yaw: number, pitch: number, step: number, frame: GuideFrame) {
    const phase = clamp(progress / stop, 0, 1)
    const onward = clamp((progress - stop) / (1 - stop), 0, 1)
    const pass = ease(onward, .085, .17)
    const enterWoods = ease(onward, .28, .43)
    const reachBank = ease(onward, .018, .085)
    const stages = [ginkgo, bank, creek, woods]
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
      const advance = ease(phase, .06, .98)
      const zoom = plate === ginkgo ? advance * .23 : plate === bank ? .04 + onward * .16 : plate === creek ? onward * .17 : onward * .24
      const scale = Math.max(width / plate.width, height / plate.height) * ((plate === ginkgo ? 1.015 : 1.045) + zoom)
      const focusX = plate === ginkgo ? mix(narrow ? 365 : plate.focus[0], narrow ? 1245 : 1084, advance)
        : mix(plate.focus[0], plate.width * .50, onward * .13)
      const focusY = plate === ginkgo ? mix(plate.focus[1], 666, advance) : plate.focus[1]
      const offsetX = clamp(width / 2 - focusX * scale - yaw * width * .085, width - plate.width * scale, 0)
      const offsetY = clamp(height / 2 - focusY * scale + pitch * height * .145 + step * height * .4, height - plate.height * scale, 0)
      const pin = (x: number, y: number, size: number): Anchor => ({ x: offsetX + x * scale, y: offsetY + y * scale, size: size * scale })
      ctx!.globalAlpha = opacity
      ctx!.setTransform(scale * ratio, 0, 0, scale * ratio, offsetX * ratio, offsetY * ratio)
      ctx!.drawImage(image, 0, 0, plate.width, plate.height)

      if (mask && time > 0) {
        ctx!.save()
        ctx!.clip(mask)
        // Refract the original brushwork in narrow staggered bands rather than replacing the creek.
        ctx!.globalAlpha = opacity * .60
        const start = plate === ginkgo ? 450 : 548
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
      const bankWalk = ease(phase, .80, 1)
      const anchor = plate === ginkgo
        ? pin(mix(335 + walk * 252, 794, leap) + bankWalk * 304,
          mix(552 - walk * 57, 662, leap) + bankWalk * 89 - inAir, mix(narrow ? 205 : 272, 204, leap))
        : plate === bank
            ? pin(581 + onward * 175, 775 - onward * 635 - inAir * .48, 140 - onward * 120)
            : plate === creek
              ? pin(867 - onward * 230, 569 - onward * 235, 90 - onward * 62)
              : pin(741 - onward * 165, 704 - onward * 216, 116 - onward * 60)
      const stone = plate === ginkgo ? pin(1353, 841, 56) : pin(narrow ? 766 : 736, 822, 22)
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
