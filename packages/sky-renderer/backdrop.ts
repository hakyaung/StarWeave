import { rad, xyz, type Vec } from '../astronomy/geometry'

// What lies behind the catalog stars: the night color, the Milky Way, the glow above the horizon and a
// fixed faint grain for stars too dim to identify. The graphics card computes every pixel, because
// doing it on the processor took a quarter of a second each time the view moved.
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
  galaxy: boolean
  stars: boolean
}
const grains = 39000
// Cells of the random lattice. A multiple of it spans 360° of galactic longitude, so there is no seam.
const cells = 106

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
uniform mat3 view;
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
    vec3 d = view * vec3(1., (p.x - area.x * .5) / focal, (area.y * .5 - p.y) / focal);
    // Galactic longitude and latitude in pixels of a map 2048 wide. The galactic center is at 1024.
    vec2 g = vec2(1024. - atan(d.y, d.x) * 325.95, atan(d.z, length(d.xy)) * 325.95);
    float b = abs(g.y);
    if (b < 290.) {
      vec2 n = g / 2048.;
      float m = texture(lattice, n).r * .54 + texture(lattice, n * 4.).r * .29 + texture(lattice, n * 12.).r * .17;
      float light = texture(map, vec2(n.x, .5 + g.y / 1024.)).b * 255.;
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
const speck = `#version 300 es
in vec3 star;
uniform mat3 view;
uniform vec2 zoom;
uniform float dpr;
out float side;
out float light;
void main() {
  vec3 p = star * view;
  gl_Position = vec4(p.yz * zoom, 0., p.x);
  side = (.48 + float(gl_VertexID % 8) * .13) * dpr;
  gl_PointSize = ceil(side) + 1.;
  light = .11 + .43 * pow(float(gl_VertexID * 7 % 101) / 100., 3.);
}`
// A point covers whole pixels. The part of each pixel inside the grain sets its strength.
const grain = `#version 300 es
precision highp float;
in float side;
in float light;
out vec4 color;
void main() {
  vec2 d = abs(gl_PointCoord - .5) * (ceil(side) + 1.);
  vec2 part = clamp((side + 1.) * .5 - d, 0., min(side, 1.));
  color = vec4(.851, .906, 1., light * part.x * part.y);
}`

export function createBackdrop(canvas: HTMLCanvasElement, onload: () => void) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false })
  // Without WebGL 2 the canvas stays empty and shows the plain gradient of its style.
  if (!gl) return () => {}
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const dust = new Float32Array(grains * 3)
  for (let i = 0; i < grains; i++) dust.set(xyz(random() * 360, Math.asin(random() * 2 - 1) / rad), i * 3)
  const noise = Uint8Array.from({ length: cells * cells }, () => random() * 256)
  const link = (vertex: string, fragment: string) => {
    const program = gl.createProgram()
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    return program
  }
  const inputs = (program: WebGLProgram) => {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost())
      console.error('Shader of the backdrop: ' + gl.getProgramInfoLog(program))
    return (name: string) => gl.getUniformLocation(program, name)
  }
  const texture = (unit: number, wrap: number) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
  }
  // Runs again when the system takes the graphics card away and gives it back.
  function start(gl: WebGL2RenderingContext) {
    const back = link(cover, sky),
      front = link(speck, grain)
    const a = inputs(back),
      b = inputs(front)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    texture(1, gl.REPEAT)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cells, cells, 0, gl.RED, gl.UNSIGNED_BYTE, noise)
    texture(0, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    // From a blob the browser decodes the picture without holding up the page.
    fetch('/maps/sky.webp')
      .then((response) => response.blob())
      .then((file) => createImageBitmap(file, { resizeWidth: 2048, resizeHeight: 1024 }))
      .then((image) => {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
        image.close()
        onload()
      })
      .catch(console.error)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, dust, gl.STATIC_DRAW)
    const star = gl.getAttribLocation(front, 'star')
    gl.enableVertexAttribArray(star)
    gl.vertexAttribPointer(star, 3, gl.FLOAT, false, 0, 0)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(back)
    gl.uniform1i(a('lattice'), 1)
    const at = {
      area: a('area'),
      dpr: a('dpr'),
      focal: a('focal'),
      view: a('view'),
      glow: a('glow'),
      galaxy: a('galaxy'),
      zoom: b('zoom'),
      grainView: b('view'),
      grainDpr: b('dpr'),
    }
    return (s: Scene) => {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.disable(gl.BLEND)
      gl.useProgram(back)
      gl.uniform2f(at.area, s.w, s.h)
      gl.uniform1f(at.dpr, s.dpr)
      gl.uniform1f(at.focal, s.focal)
      gl.uniformMatrix3fv(at.view, false, s.galactic.flat())
      gl.uniform2fv(at.glow, s.glow ?? [1e6, 2e6])
      gl.uniform1i(at.galaxy, Number(s.galaxy))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (!s.stars) return
      gl.enable(gl.BLEND)
      gl.useProgram(front)
      gl.uniform2f(at.zoom, (2 * s.focal) / s.w, (2 * s.focal) / s.h)
      gl.uniform1f(at.grainDpr, s.dpr)
      gl.uniformMatrix3fv(at.grainView, false, s.equatorial.flat())
      gl.drawArrays(gl.POINTS, 0, grains)
    }
  }
  let render = start(gl)
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault())
  canvas.addEventListener('webglcontextrestored', () => {
    render = start(gl)
    onload()
  })
  return (scene: Scene) => {
    const width = Math.round(scene.w * scene.dpr),
      height = Math.round(scene.h * scene.dpr)
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    render(scene)
  }
}
