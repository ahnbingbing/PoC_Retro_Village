import { useEffect, useRef } from 'react'

// A small window around the illustrated cat, in original PNG pixels.
const patch = { x: 70, y: 154, w: 551, h: 444 }
const vertexSource = `
  attribute vec2 position;
  varying vec2 point;
  void main() {
    point = (position * vec2(1., -1.) + 1.) * .5;
    gl_Position = vec4(position, 0., 1.);
  }
`
const fragmentSource = `
  precision highp float;
  uniform sampler2D art;
  uniform float time;
  varying vec2 point;

  float weight(vec2 p, vec2 center, vec2 radius) {
    return 1. - smoothstep(.30, 1., length((p - center) / radius));
  }

  vec2 eyelid(vec2 p, vec2 center, float tilt, float blink) {
    vec2 q = p - center;
    float acrossLid = q.y - tilt * q.x;
    float grip = weight(vec2(q.x, acrossLid), vec2(0.), vec2(27., 20.));
    // Compress the eye toward its slanted eyelid using the original iris and fur pixels.
    return p + vec2(0., acrossLid * 3.0 * blink * grip);
  }

  void main() {
    vec2 original = vec2(${patch.x}., ${patch.y}.) + point * vec2(${patch.w}., ${patch.h}.);
    vec2 p = original;
    float breath = sin(time * 1.82);
    float sway = sin(time * 1.53 + .20) + .32 * sin(time * 2.18);
    p += vec2(sway * 12.5, sin(time * 1.64) * 6.) *
      weight(original, vec2(159., 217.), vec2(84., 88.));
    p.x += sway * 6.8 * weight(original, vec2(190., 294.), vec2(62., 90.));
    p.y += breath * 4.8 * weight(original, vec2(307., 365.), vec2(150., 83.));
    p.y += sin(time * 1.82 + .70) * 6.5 *
      weight(original, vec2(500., 486.), vec2(55., 57.));
    float nod = sin(time * .93 - .35);
    p += vec2(nod * 4.2, breath * 3.2) *
      weight(original, vec2(477., 291.), vec2(130., 123.));
    float twitchTime = mod(time + 3.4, 5.6);
    float twitch = sin(twitchTime * 22.) * (1. - smoothstep(.04, .42, twitchTime));
    p.x += twitch * 7. * weight(original, vec2(404., 238.), vec2(54., 63.));

    float blinkTime = mod(time + 4.7, 5.75);
    float blink = smoothstep(0., .17, blinkTime) * (1. - smoothstep(.20, .48, blinkTime));
    p = eyelid(p, vec2(459., 303.), -.22, blink);
    p = eyelid(p, vec2(514., 286.), -.22, blink);

    // Feather back into the untouched image well outside the cat.
    vec2 edge = min(point, 1. - point);
    float feather = smoothstep(0., .085, min(edge.x, edge.y));
    gl_FragColor = texture2D(art, mix(original, p, feather) / vec2(1672., 941.));
  }
`

export default function GinkgoMotion({ src, paused }: { src: string; paused: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pausedRef = useRef(paused)
  useEffect(() => { pausedRef.current = paused }, [paused])

  useEffect(() => {
    const canvas = canvasRef.current
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!canvas) return
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false })
    if (!gl) return
    const program = gl.createProgram()
    const vertices = gl.createBuffer()
    const texture = gl.createTexture()
    const vertex = gl.createShader(gl.VERTEX_SHADER)
    const fragment = gl.createShader(gl.FRAGMENT_SHADER)
    let request = 0, disposed = false, ready = false, elapsed = 0, previous: number | undefined
    const cleanup = () => {
      disposed = true
      cancelAnimationFrame(request)
      canvas.hidden = true
      gl.deleteTexture(texture)
      gl.deleteBuffer(vertices)
      gl.deleteProgram(program)
      gl.deleteShader(vertex)
      gl.deleteShader(fragment)
    }
    if (!program || !vertices || !texture || !vertex || !fragment) return cleanup
    gl.shaderSource(vertex, vertexSource)
    gl.shaderSource(fragment, fragmentSource)
    gl.compileShader(vertex)
    gl.compileShader(fragment)
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return cleanup
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const position = gl.getAttribLocation(program, 'position')
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
    const uniformTime = gl.getUniformLocation(program, 'time')
    gl.viewport(0, 0, patch.w, patch.h)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

    const render = (now: number) => {
      if (!pausedRef.current) elapsed += previous === undefined ? 0 : Math.min(.05, (now - previous) / 1000)
      if (!pausedRef.current || previous === undefined) {
        gl.uniform1f(uniformTime, elapsed)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      previous = now
      request = requestAnimationFrame(render)
    }
    function syncPreference() {
      cancelAnimationFrame(request)
      previous = undefined
      canvas!.hidden = preference.matches || !ready
      if (!canvas!.hidden) request = requestAnimationFrame(render)
    }
    function contextLost() {
      ready = false
      syncPreference()
    }
    const image = new Image()
    image.src = src
    image.decode().then(() => {
      if (disposed || gl.isContextLost()) return
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      ready = true
      syncPreference()
    }).catch(() => { /* The unmodified image is still visible underneath. */ })
    preference.addEventListener('change', syncPreference)
    canvas.addEventListener('webglcontextlost', contextLost)
    return () => {
      preference.removeEventListener('change', syncPreference)
      canvas.removeEventListener('webglcontextlost', contextLost)
      cleanup()
    }
  }, [src])

  return <canvas ref={canvasRef} hidden aria-hidden="true" width={patch.w} height={patch.h}
    className="pointer-events-none absolute"
    style={{ left: `${patch.x / 1672 * 100}%`, top: `${patch.y / 941 * 100}%`, width: `${patch.w / 1672 * 100}%`, height: `${patch.h / 941 * 100}%` }} />
}
