import { regions, stars } from '../astronomy'
import { dot, type Vec } from '../astronomy/geometry'
import { pictures } from './art'
import { colors, fades, look, picture } from './look'

// Everything on the map that the graphics card draws: the night color, the Milky Way, the glow above the
// horizon and a fixed faint grain for stars too dim to identify. On top of them come the constellation
// pictures, the lines and the catalog stars. One by one these took the browser most of the time it has
// for a frame, so the map could not follow a drag.
type Scene = {
  // The map in CSS pixels, its device pixels per CSS pixel and its focal length.
  w: number
  h: number
  dpr: number
  focal: number
  // Unit vectors to the front, right and top of the view in J2000 and galactic coordinates.
  equatorial: Vec[]
  galactic: Vec[]
  // The height of the glow's upper and lower edge, or undefined without a horizon.
  glow?: [number, number]
  // Over the camera there are only pictures, lines and stars.
  camera: boolean
  galaxy: boolean
  art: boolean
  lines: boolean
  stars: boolean
  // Leaves out the stars without a halo.
  low: boolean
  selected: string
}
const grains = 39000
// Cells of the random lattice. A multiple of it spans 360° of galactic longitude, so there is no seam.
const cells = 106
// From the faintest to the brightest, which lies on top.
const points = [...stars].reverse()
const ids = regions.map((t) => t.id)
const segments = regions.flatMap((t) =>
  t.lines!.flatMap((line) => line.slice(1).map((end, i) => [...line[i], ...end, ids.indexOf(t.id)])),
)

const cover = `#version 300 es
void main() {
  gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.);
}`
const sky = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 area;
uniform float dpr;
uniform float focal;
uniform mat3 galactic;
uniform vec2 glow;
uniform bool galaxy;
uniform sampler2D map;
uniform sampler2D lattice;
out vec4 color;
const vec3 night[3] = vec3[](vec3(4, 8, 25), vec3(9, 19, 49), vec3(16, 29, 68));
const vec4 tones[5] = vec4[](
  vec4(25, 58, 180, 0), vec4(36, 76, 224, 35), vec4(76, 113, 236, 82),
  vec4(147, 138, 255, 122), vec4(255, 188, 172, 186)
);
const float stops[5] = float[](0., .44, .73, .9, 1.);
void main() {
  vec2 p = vec2(gl_FragCoord.x / dpr, area.y - gl_FragCoord.y / dpr);
  float t = p.y / area.y * 2.;
  vec3 c = mix(mix(night[0], night[1], min(t, 1.)), night[2], max(t - 1., 0.));
  if (galaxy) {
    vec3 d = galactic * vec3(1., (p.x - area.x * .5) / focal, (area.y * .5 - p.y) / focal);
    // Galactic longitude and latitude in pixels of a map 2048 wide. The galactic center is at 1024.
    vec2 g = vec2(1024. - atan(d.y, d.x) * 325.95, atan(d.z, length(d.xy)) * 325.95);
    float b = abs(g.y);
    if (b < 290.) {
      vec2 n = g / 2048.;
      float m = texture(lattice, n).r * .54 + texture(lattice, n * 4.).r * .29 + texture(lattice, n * 12.).r * .17;
      // The picture leaves out the rows far from the plane. It has 584 of 1024.
      float light = texture(map, vec2(n.x, .5 + g.y / 584.)).r * 255.;
      float q = exp(b * -.013) * (.25 + m * m) * 32. + min(75., light * 1.7) * (.55 + m);
      c += q * vec3(.81 + .45 * m, .95, 1.64) * smoothstep(290., 270., b);
    }
  }
  t = (p.y - glow.x) / (glow.y - glow.x);
  vec4 tone = tones[0];
  for (int i = 0; i < 4; i++)
    tone = mix(tone, tones[i + 1], clamp((t - stops[i]) / (stops[i + 1] - stops[i]), 0., 1.));
  c = mix(c, tone.rgb, tone.a / 255.);
  // Less than one step of brightness, to hide the bands of a dark gradient.
  c += fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5;
  color = vec4(c / 255., 1.);
}`
// The other shapes are rectangles in CSS pixels around a direction. Behind the viewer they are left out.
// Four vertices in a row belong to one shape. As instances, thousands of them would be slow where there is
// no graphics card.
const place = `#version 300 es
uniform mat3 view;
uniform vec2 area;
uniform float dpr;
uniform float focal;
vec2 corner() {
  return vec2(gl_VertexID & 1, gl_VertexID >> 1 & 1) * 2. - 1.;
}
vec4 place(vec3 p, vec2 shift) {
  return p.x < .02 ? vec4(0., 0., 2., 1.) : vec4((p.yz * focal + shift * p.x) * 2. / area, 0., p.x);
}
`
const speck = `${place}
flat out float side;
flat out float light;
out vec2 at;
float random(int n) {
  uint k = uint((gl_VertexID & ~3) + n) * 747796405u + 2891336453u;
  k = ((k >> ((k >> 28u) + 4u)) ^ k) * 277803737u;
  return float((k >> 22u) ^ k) / 4294967296.;
}
void main() {
  float z = random(0) * 2. - 1., a = random(1) * 6.28319;
  side = (.48 + floor(random(2) * 8.) * .13) * dpr;
  light = .11 + .43 * pow(random(3), 3.);
  // Whole pixels around the grain. The part of each pixel inside it sets its strength.
  at = corner() * (ceil(side) + 1.) * .5;
  gl_Position = place(vec3(vec2(cos(a), sin(a)) * sqrt(1. - z * z), z) * view, at / dpr);
}`
const grain = `#version 300 es
precision highp float;
flat in float side;
flat in float light;
in vec2 at;
out vec4 color;
void main() {
  vec2 part = clamp((side + 1.) * .5 - abs(at), 0., min(side, 1.));
  color = vec4(.851, .906, 1., 1.) * light * part.x * part.y;
}`
const sheet = `${place}
uniform mat3 sheet;
out vec2 at;
void main() {
  at = corner() * .5 + .5;
  vec3 p = sheet * vec3(1., at) * view;
  gl_Position = vec4(p.yz * focal * 2. / area, 0., p.x);
}`
// The drawings are bright on black. Taken as an amount of white, the black disappears over any background.
const drawing = `#version 300 es
precision highp float;
uniform sampler2D map;
uniform float light;
in vec2 at;
out vec4 color;
void main() {
  color = vec4(texture(map, at).r * light);
}`
const rule = `${place}
layout(location = 0) in vec3 from;
layout(location = 1) in vec3 to;
layout(location = 2) in float region;
uniform float chosen;
uniform vec4 tone;
flat out vec4 ink;
flat out float width;
out float side;
void main() {
  vec3 a = from * view, b = to * view;
  vec2 start = a.yz / a.x * focal, end = b.yz / b.x * focal, along = normalize(end - start + 1e-5);
  ink = region == chosen ? vec4(.494, .953, 1., 1.) : tone;
  width = (region == chosen ? 2. : 1.05) * dpr;
  side = corner().x * (width * .5 + 1.);
  vec2 p = (corner().y < 0. ? start : end) + vec2(-along.y, along.x) * side / dpr;
  gl_Position = min(a.x, b.x) < .025 ? vec4(0., 0., 2., 1.) : vec4(p * 2. / area, 0., 1.);
}`
const line = `#version 300 es
precision highp float;
flat in vec4 ink;
flat in float width;
in float side;
out vec4 color;
void main() {
  color = vec4(ink.rgb, 1.) * ink.a * clamp((width + 1.) * .5 - abs(side), 0., min(width, 1.));
}`
const point = `${place}
layout(location = 0) in vec3 star;
layout(location = 1) in vec3 size;
layout(location = 2) in vec3 kind;
uniform vec3 colors[6];
uniform float least;
uniform int chosen;
flat out vec3 disc;
flat out vec3 tone;
flat out vec2 flags;
out vec2 at;
void main() {
  disc = size;
  tone = colors[int(kind.x)];
  flags = kind.yz;
  at = corner() * (max(size.x, size.y) + 1. / dpr);
  gl_Position = place(size.y < least && gl_VertexID >> 2 != chosen ? vec3(-1.) : star * view, at);
}`
const star = `#version 300 es
precision highp float;
uniform float dpr;
// The radius, the reach of the halo and the strength of the disc.
flat in vec3 disc;
flat in vec3 tone;
// Whether the disc is white and whether the star has rays.
flat in vec2 flags;
in vec2 at;
out vec4 color;
const vec2 fades[${fades.length}] = vec2[](${fades.map(([at, light]) => `vec2(${at}, ${light})`)});
void main() {
  float d = length(at), light = 0.;
  if (disc.y > 0.) {
    light = 1.;
    for (int i = 1; i < ${fades.length}; i++)
      light = mix(light, fades[i].y, clamp((d / disc.y - fades[i - 1].x) / (fades[i].x - fades[i - 1].x), 0., 1.));
  }
  if (flags.y > 0.)
    for (int i = 0; i < 2; i++) {
      vec2 ray = 1. / (i == 0 ? vec2(disc.x * 3.4, .68) : vec2(.68, disc.x * 4.2));
      light += (1. - light) * .733 * clamp((1. - dot(abs(at), ray)) / length(ray) * dpr + .5, 0., 1.);
    }
  float core = disc.z * clamp((disc.x - d) * dpr + .5, 0., 1.);
  color = vec4(tone, 1.) * light * (1. - core) + vec4(flags.x > 0. ? vec3(1., .996, 1.) : tone, 1.) * core;
}`

export function createBackdrop(canvas: HTMLCanvasElement, onload: () => void) {
  // The Milky Way keeps the clouds that this seed gives it.
  let seed = 1439678118
  const noise = Uint8Array.from(
    { length: cells * cells },
    () => (seed = (seed * 16807) % 2147483647) / 8388608,
  )
  const rows = points.map((t) => {
    const { radius, halo, light, shade, white, rays } = look(t)
    return [...t.vec, radius, halo, light, shade, Number(white), Number(rays)]
  })
  const palette = colors.flatMap((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255))

  let starts = 0
  // Runs again when the system takes the graphics card away and gives it back.
  function start(gl: WebGL2RenderingContext, done: (draw?: (s: Scene) => void) => void) {
    if (gl.isContextLost()) return
    const current = ++starts
    const texture = (across: number = gl.CLAMP_TO_EDGE, down: number = gl.CLAMP_TO_EDGE) => {
      const it = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, it)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, across)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, down)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      return it
    }
    const corners = gl.createBuffer()
    // Draws a number of shapes. Each one can have a row of values, which are the same for its four vertices.
    const shapes = (count: number, rows: number[][] = [], sizes: number[] = []) => {
      const it = gl.createVertexArray(),
        width = sizes.reduce((a, b) => a + b, 0),
        values = new Float32Array(rows.length * 4 * width)
      rows.forEach((row, i) => [0, 1, 2, 3].forEach((k) => values.set(row, (i * 4 + k) * width)))
      gl.bindVertexArray(it)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, corners)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW)
      let offset = 0
      sizes.forEach((size, i) => {
        gl.enableVertexAttribArray(i)
        gl.vertexAttribPointer(i, size, gl.FLOAT, false, width * 4, offset * 4)
        offset += size
      })
      gl.bindVertexArray(null)
      return () => {
        gl.bindVertexArray(it)
        gl.drawElements(gl.TRIANGLES, count * 6, gl.UNSIGNED_INT, 0)
        gl.bindVertexArray(null)
      }
    }
    const programs = [
      [cover, sky],
      [speck, grain],
      [sheet, drawing],
      [rule, line],
      [point, star],
    ].map((sources) => {
      const program = gl.createProgram()
      sources.forEach((source, i) => {
        const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        gl.attachShader(program, shader)
      })
      gl.linkProgram(program)
      return program
    })
    // The browser prepares the programs beside the page. Asking for a result too early would stop the page.
    const compiling = gl.getExtension('KHR_parallel_shader_compile')
    const wait = () => {
      if (gl.isContextLost()) return
      if (compiling && programs.some((p) => !gl.getProgramParameter(p, compiling.COMPLETION_STATUS_KHR)))
        return void requestAnimationFrame(wait)
      const broken = programs.find((p) => !gl.getProgramParameter(p, gl.LINK_STATUS))
      if (broken) console.error('Shader of the map: ' + gl.getProgramInfoLog(broken))
      done(broken ? undefined : prepare())
    }
    function prepare() {
      const [night, dust, art, lines, dots] = programs.map((program) => {
        const inputs = Array.from({ length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) }, (_, i) => {
          const { name, type } = gl.getActiveUniform(program, i)!
          return { name: name.replace('[0]', ''), type, at: gl.getUniformLocation(program, name) }
        })
        // Takes the program into use with the values that belong to its inputs.
        return (values: Record<string, number[]>) => {
          gl.useProgram(program)
          for (const { name, type, at } of inputs) {
            const value = values[name]
            if (!value) continue
            if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(at, false, value)
            else if (type === gl.FLOAT_VEC4) gl.uniform4fv(at, value)
            else if (type === gl.FLOAT_VEC3) gl.uniform3fv(at, value)
            else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, value)
            else if (type === gl.FLOAT) gl.uniform1fv(at, value)
            else gl.uniform1iv(at, value)
          }
        }
      })
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, corners)
      const order = Uint32Array.from(
        { length: grains * 6 },
        (_, i) => ((i / 6) | 0) * 4 + [0, 1, 2, 2, 1, 3][i % 6],
      )
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW)
      const drawDust = shapes(grains),
        drawLines = shapes(segments.length, segments, [3, 3, 1]),
        drawPoints = shapes(rows.length, rows, [3, 3, 3])
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.activeTexture(gl.TEXTURE1)
      texture(gl.REPEAT, gl.REPEAT)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cells, cells, 0, gl.RED, gl.UNSIGNED_BYTE, noise)
      gl.activeTexture(gl.TEXTURE0)
      const map = texture(gl.REPEAT)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1))
      const load = (path: string, it: WebGLTexture, then?: () => void) =>
        picture(path)
          .then((image) => {
            // The graphics card may have been taken away in the meantime.
            if (current !== starts || gl.isContextLost()) return
            gl.bindTexture(gl.TEXTURE_2D, it)
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, image)
            image.close()
            then?.()
            onload()
          })
          .catch(console.error)
      load('/maps/milkyway.webp', map)
      // The pictures of the constellations arrive when they are first in view.
      const drawings = new Map<string, WebGLTexture | undefined>()
      const drawing = (path: string) => {
        if (!drawings.has(path)) {
          drawings.set(path, undefined)
          const it = texture()
          load(path, it, () => {
            gl.generateMipmap(gl.TEXTURE_2D)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
            drawings.set(path, it)
          })
        }
        return drawings.get(path)
      }
      // Colors are multiplied by their strength, as the page expects them where the camera shows through.
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      return (s: Scene) => {
        const view = { area: [s.w, s.h], dpr: [s.dpr], focal: [s.focal], view: s.equatorial.flat() }
        gl.viewport(0, 0, canvas.width, canvas.height)
        if (s.camera) gl.clear(gl.COLOR_BUFFER_BIT)
        else {
          gl.disable(gl.BLEND)
          gl.bindTexture(gl.TEXTURE_2D, map)
          const galaxy = [Number(s.galaxy)]
          night({
            ...view,
            galactic: s.galactic.flat(),
            glow: s.glow ?? [1e6, 2e6],
            galaxy,
            map: [0],
            lattice: [1],
          })
          gl.drawArrays(gl.TRIANGLES, 0, 3)
        }
        gl.enable(gl.BLEND)
        if (s.stars && !s.camera) {
          dust(view)
          drawDust()
        }
        if (s.art) {
          const field = Math.atan(Math.hypot(s.w, s.h) / 2 / s.focal)
          for (const { id, file, center, reach, sheet } of pictures) {
            if (Math.acos(dot(s.equatorial[0], center)) > field + reach) continue
            const it = drawing('/' + file)
            if (!it) continue
            gl.bindTexture(gl.TEXTURE_2D, it)
            art({ ...view, sheet: sheet.flat(), light: [id === s.selected ? 0.84 : 0.44], map: [0] })
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
          }
        }
        if (s.lines) {
          lines({
            ...view,
            chosen: [ids.indexOf(s.selected)],
            tone: s.camera ? [0.565, 0.827, 1, 0.74] : [0.502, 0.686, 1, 0.533],
          })
          drawLines()
        }
        const chosen = [points.findIndex((t) => t.id === s.selected)]
        if (!s.stars && chosen[0] < 0) return
        dots({ ...view, colors: palette, chosen, least: [s.stars ? (s.low ? 0.1 : 0) : 1e9] })
        drawPoints()
      }
    }
    wait()
  }
  // Undefined while the programs are not ready, and false when the other canvas has to help out.
  let draw: ((s: Scene) => void) | undefined | false
  const ready = (result?: (s: Scene) => void) => {
    draw = result ?? false
    onload()
  }
  const open = () => {
    clearTimeout(late)
    painted.disconnect()
    const gl = canvas.getContext('webgl2', { antialias: false, depth: false })
    if (!gl) return ready()
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      ready()
    })
    canvas.addEventListener('webglcontextrestored', () => start(gl, ready))
    start(gl, ready)
  }
  // The graphics card is busy until the page is on the screen for the first time. Opening it earlier would
  // hold up both for up to half a second.
  const painted = new PerformanceObserver((list) => {
    if (list.getEntriesByName('first-contentful-paint').length) open()
  })
  painted.observe({ type: 'paint', buffered: true })
  const late = setTimeout(open, 2000)
  return (scene: Scene) => {
    if (draw === false) return false
    const width = Math.round(scene.w * scene.dpr),
      height = Math.round(scene.h * scene.dpr)
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    draw?.(scene)
    return true
  }
}
