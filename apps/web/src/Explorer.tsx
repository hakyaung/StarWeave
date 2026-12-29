import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  A,
  physical,
  earth,
  blackHole,
  deep,
  stars,
  type Target,
  type Frame,
} from '../../../packages/astronomy'
import { stellar } from '../../../packages/astronomy/stellar'
import { nebulaVolume } from './Nebula'
import { tint } from '../../../packages/sky-renderer/look'
import { X, Pause, Play, Maximize, Plus, Minus, Info, RotateCcw } from 'lucide-react'
const modes = [
  '외형',
  '내부 구조',
  '지구와 비교',
  '태양계',
  '근처 항성',
  '우리 은하',
  '국부은하군',
  '우주 구조',
  '위성 궤도',
  '달 착륙지',
  '태양과 비교',
  '항성 진화',
]
const info = [
  '관측 자료 기반 텍스처 · 조명과 자전은 연출',
  '교육용 단면 · 층의 두께와 색은 설명용입니다.',
  '지구와 선택한 천체의 지름 비율을 맞췄어요.',
  '태양 중심 궤도 · Astronomy Engine',
  '100광년 이내의 밝은 별 · HYG 거리 자료',
  '나선팔과 중심 팽대부 · 교육용 모형',
  '은하의 상대적 배치는 설명용입니다.',
  '거대 구조의 필라멘트 · 개념도',
  '위성 위치와 주기 계산 · 크기 및 거리 축척 조정',
  'NASA · 아폴로 착륙 지점과 티코 충돌구',
  '왼쪽은 태양, 오른쪽은 선택한 항성입니다.',
  '태양과 비슷한 질량의 별 · 크기와 시간은 교육용으로 조정했습니다.',
]
function makeScene(host: HTMLDivElement, t: Target, mode: number, scale: boolean, when: Date, low: boolean) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(40, 1, 0.0001, 400)
  const renderer = new T.WebGLRenderer({ antialias: !low, alpha: true, logarithmicDepthBuffer: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1 : 2))
  host.appendChild(renderer.domElement)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.minDistance = 0.15
  controls.maxDistance = 85
  controls.enablePan = mode >= 3
  const root = new T.Group()
  scene.add(root)
  const key = new T.DirectionalLight(0xfff6e9, 3.3)
  key.position.set(-3, 2.4, 2.1)
  scene.add(key, new T.AmbientLight(0xabbfff, 0.26))
  const textures = new Map<string, T.Texture>()
  function map(id: string) {
    if (!textures.has(id)) {
      const tex = new T.TextureLoader().load('/maps/' + id + '.webp')
      tex.colorSpace = T.SRGBColorSpace
      tex.anisotropy = 4
      textures.set(id, tex)
    }
    return textures.get(id)!
  }
  let seed = 179
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const labels: { point: T.Vector3; el: HTMLSpanElement }[] = []
  const mixers: ((seconds: number, date: Date) => void)[] = []
  function cloud(
    parent: T.Object3D,
    n: number,
    sz: number,
    fn: (i: number) => [number, number, number, T.Color],
    alpha = 0.8,
  ) {
    const pos = [],
      colors = []
    for (let i = 0; i < n; i++) {
      const [x, y, z, color] = fn(i)
      pos.push(x, y, z)
      colors.push(color.r, color.g, color.b)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const points = new T.Points(
      g,
      new T.PointsMaterial({
        size: sz,
        vertexColors: true,
        transparent: true,
        opacity: alpha,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    parent.add(points)
    return points
  }
  cloud(scene, low ? 1800 : 6200, 0.19, () => {
    const p = new T.Vector3().randomDirection().multiplyScalar(110)
    return [p.x, p.y, p.z, new T.Color(0xaccfff).multiplyScalar(rnd())]
  })
  function mesh(parent: T.Object3D, g: T.BufferGeometry, mat: T.Material) {
    const obj = new T.Mesh(g, mat)
    parent.add(obj)
    return obj
  }
  function halo(parent: T.Object3D, r: number, color: string) {
    mesh(
      parent,
      new T.SphereGeometry(r, 64, 48),
      new T.ShaderMaterial({
        uniforms: { tint: { value: new T.Color(color) } },
        transparent: true,
        side: T.BackSide,
        blending: T.AdditiveBlending,
        depthWrite: false,
        vertexShader:
          'varying float fres; void main(){vec4 p=modelViewMatrix*vec4(position,1.);fres=1.-abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));gl_Position=projectionMatrix*p;}',
        fragmentShader:
          'uniform vec3 tint; varying float fres; void main(){gl_FragColor=vec4(tint,pow(fres,3.)*.86);}',
      }),
    )
  }
  function globe(parent: T.Object3D, id: string, r: number, cut = false, bv?: number) {
    const g = new T.Group()
    parent.add(g)
    const star = id === 'Sun' || !physical[id],
      mapped = star ? 'Sun' : id
    const color = star && bv !== undefined ? tint(bv) : '#ffffff'
    const material = star
      ? new T.MeshBasicMaterial({ map: map(mapped), color })
      : new T.MeshStandardMaterial({ map: map(mapped), roughness: 0.9 })
    if (star && bv !== undefined)
      material.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace(
          '#include <map_fragment>',
          'float k=texture2D(map,vMapUv).r; diffuseColor.rgb*=k*k*1.6;',
        )
      }
    const surface = mesh(g, new T.SphereGeometry(r, 96, 64, 0, cut ? Math.PI : Math.PI * 2), material)
    if (cut) {
      const gas = ['Saturn', 'Jupiter', 'Uranus', 'Neptune'].includes(id)
      for (const [fraction, col] of [
        [1, gas ? 0x8aacc5 : 0x6f4539],
        [0.95, gas ? 0x5368a7 : 0xc35423],
        [0.56, 0xf38a30],
        [0.24, 0xffde85],
      ]) {
        mesh(
          surface,
          new T.CircleGeometry(r * fraction, 100),
          new T.MeshBasicMaterial({ color: col, side: T.DoubleSide }),
        ).position.z = -r * (1 - fraction) * 0.01
      }
      surface.rotation.y = Math.PI + 0.35
    } else {
      mixers.push((sec) => {
        const spin = physical[id]?.[3]
        surface.rotation.y =
          mode === 9
            ? -Math.PI / 2
            : mode === 8 || mode === 3
              ? (sec * 2 * Math.PI * 24) / (spin || 24) - 1.1
              : sec * 0.15 * (spin < 0 ? -1 : 1) - 1.1
      })
      if (mode === 9 && id === 'Moon') {
        const sites: [string, number, number][] = [
          ['아폴로 11', 0.674, 23.473],
          ['12', -3.013, -23.422],
          ['14', -3.646, -17.472],
          ['15', 26.132, 3.633],
          ['16', -8.973, 15.501],
          ['17', 20.191, 30.766],
          ['티코 충돌구', -43.37, -11.32],
        ]
        for (const [title, lat, lon] of sites) {
          const point = new T.Vector3().setFromSphericalCoords(
            1.012,
            ((90 - lat) * Math.PI) / 180,
            (lon * Math.PI) / 180,
          )
          const marker = mesh(
            g,
            new T.SphereGeometry(0.012, 12, 8),
            new T.MeshBasicMaterial({ color: 0x77f8ff }),
          )
          marker.position.copy(point)
          const el = document.createElement('span')
          el.className = 'lunar'
          el.textContent = title
          if (title === '12') el.style.translate = '-120% -50%'
          host.appendChild(el)
          labels.push({ el, point })
        }
      }
      if (id === 'Moon' && mode !== 3 && mode !== 8 && material instanceof T.MeshStandardMaterial) {
        material.bumpMap = map('Moon')
        material.bumpScale = 0.008
      }
      if (id === 'Earth') {
        const cloud = mesh(
          g,
          new T.SphereGeometry(r * 1.01, 72, 52),
          new T.MeshStandardMaterial({
            alphaMap: map('cloud'),
            transparent: true,
            opacity: 0.78,
            depthWrite: false,
          }),
        )
        mixers.push((sec) => (cloud.rotation.y = sec * 0.17 - 1.1))
        halo(g, r * 1.04, '#469ff6')
      }
      if (star) {
        halo(g, r * 1.22, bv === undefined ? '#ff822a' : color)
        if (mode === 0) {
          const arc = mesh(
            g,
            new T.TorusGeometry(0.18 * r, 0.011 * r, 9, 52, Math.PI),
            new T.MeshBasicMaterial({ color: 0xff8544, transparent: true }),
          )
          arc.position.set(0, 0.98 * r, 0)
          mixers.push((sec) => {
            const pulse = Math.pow(0.5 + 0.5 * Math.sin(sec * 1.4), 3)
            arc.scale.set(1, 0.2 + pulse, 1)
            arc.rotation.y = sec * 0.23
            arc.material.opacity = 0.18 + 0.78 * pulse
          })
        }
        const plasma = cloud(
          g,
          10000,
          0.012,
          () => {
            const v = new T.Vector3().randomDirection().multiplyScalar(r * (1 + 0.085 * rnd() ** 5))
            return [v.x, v.y, v.z, new T.Color(color)]
          },
          0.46,
        )
        mixers.push((sec) => {
          plasma.rotation.y = sec * 0.19
          plasma.scale.setScalar(1 + 0.012 * Math.sin(sec * 3))
        })
      }
      if (id === 'Saturn') {
        const ring = new T.RingGeometry(r * 1.19, r * 2.28, 180, 4),
          uv = ring.attributes.uv,
          pos = ring.attributes.position
        for (let i = 0; i < uv.count; i++)
          uv.setXY(i, (Math.hypot(pos.getX(i), pos.getY(i)) / r - 1.19) / 1.09, 0.5)
        mesh(
          g,
          ring,
          new T.MeshBasicMaterial({
            map: map('ring'),
            side: T.DoubleSide,
            transparent: true,
            depthWrite: false,
          }),
        ).rotation.x = -Math.PI / 2
        g.rotation.z = -0.37
        g.rotation.x = 0.38
      }
    }
    return g
  }
  function galaxy(parent: T.Object3D, kind: string) {
    const galaxy = kind === '은하',
      cluster = kind === '성단' || kind === '성군'
    const pts = cloud(
      parent,
      low ? 9000 : 36000,
      cluster ? 0.014 : galaxy ? 0.014 : 0.059,
      (i) => {
        const r = rnd() ** 0.83 * 1.9,
          a = (i % 3) * 2.094 + r * 3 + (rnd() - 0.5) * (0.62 + 1.5 * rnd()),
          z = (rnd() + rnd() - 1) * (galaxy ? 0.1 + 0.4 * Math.exp(-r * 4) : 1.2)
        const col = new T.Color(r < 0.32 ? '#fff1c1' : rnd() > 0.48 ? '#70acff' : '#da93ff')
        if (cluster) {
          const v = new T.Vector3().randomDirection().multiplyScalar(r * r * 0.48)
          return [v.x, v.y, v.z, col]
        }
        return [r * Math.cos(a), z + (galaxy ? 0 : Math.sin(a * 2) * 0.51), r * Math.sin(a), col]
      },
      galaxy || cluster ? 0.73 : 0.065,
    )
    pts.rotation.x = galaxy ? 0.62 : 0.15
    return pts
  }
  function orbitLine(pts: T.Vector3[]) {
    root.add(
      new T.LineLoop(
        new T.BufferGeometry().setFromPoints(pts),
        new T.LineBasicMaterial({ color: 0x759ee8, transparent: true, opacity: 0.36 }),
      ),
    )
  }
  let extent = 1.38
  if (mode === 10 && stellar[t.id]) {
    const ratio = stellar[t.id].ratio,
      r = Math.max(1, ratio)
    globe(root, 'Sun', 1 / r).position.x = -(ratio + 0.2) / r
    globe(root, t.id, ratio / r, false, t.bv).position.x = 1.2 / r
    extent = (1.28 * (ratio + 1.3)) / r
  } else if (mode === 11) {
    const stage = document.createElement('span')
    stage.className = 'starStage'
    host.appendChild(stage)
    labels.push({ point: new T.Vector3(), el: stage })
    const star = globe(root, 'Sun', 1)
    const surface = star.children[0] as T.Mesh<T.SphereGeometry, T.MeshBasicMaterial>
    const shell = cloud(root, low ? 3000 : 11000, 0.018, () => {
      const p = new T.Vector3().randomDirection().multiplyScalar(0.9 + 0.4 * rnd())
      return [p.x, p.y, p.z, new T.Color(rnd() > 0.65 ? '#a99aff' : '#4fe5ff')]
    })
    let previous = ''
    mixers.push((sec) => {
      const age = ((sec % 22) + 22) % 22,
        giant = T.MathUtils.smoothstep(age, 4, 10),
        remnant = T.MathUtils.smoothstep(age, 11, 15)
      const phase = age < 4 ? '주계열성' : age < 11 ? '적색거성' : age < 17 ? '행성상 성운' : '백색왜성'
      if (previous !== phase) {
        stage.textContent = phase
        previous = phase
      }
      surface.material.color
        .copy(new T.Color('#fff3ce'))
        .lerp(new T.Color('#ff4326'), giant)
        .lerp(new T.Color('#d6faff'), remnant)
      star.scale.setScalar(0.46 + 0.65 * giant - 1.01 * remnant)
      shell.scale.setScalar(0.83 + remnant * 0.55 + (age - 11) * 0.03)
      shell.material.opacity = remnant * (1 - T.MathUtils.smoothstep(age, 16, 20)) * 0.85
      shell.rotation.y = sec * 0.1
    })
    extent = 1.68
  } else if (mode === 8) {
    const earthMode = t.id === 'Earth'
    globe(root, t.id, 0.42)
    const ids = earthMode ? (['Moon'] as const) : (['io', 'europa', 'ganymede', 'callisto'] as const)
    const position = (id: (typeof ids)[number], d: Date) => {
      const v = id === 'Moon' ? A.GeoMoon(d) : A.JupiterMoons(d)[id]
      const e = A.RotateVector(A.Rotation_EQJ_ECL(), new A.Vector(v.x, v.y, v.z, v.t))
      const vec = new T.Vector3(e.x, e.z, -e.y)
      return vec.setLength(earthMode ? 1.82 : 0.24 + Math.sqrt((vec.length() * A.KM_PER_AU) / 421700) * 0.92)
    }
    ids.forEach((id, i) => {
      const period = earthMode ? 27.32 : [1.769, 3.551, 7.155, 16.689][i]
      const sat =
        id === 'Moon'
          ? globe(root, 'Moon', 0.114)
          : mesh(
              root,
              new T.SphereGeometry(0.055, 28, 24),
              new T.MeshStandardMaterial({ color: [0xffc580, 0xe0dcbe, 0xb69d8b, 0xc4b7ac][i] }),
            )
      orbitLine(
        Array.from({ length: 110 }, (_, j) => position(id, new Date(+when + (j * 86400000 * period) / 110))),
      )
      mixers.push((_, date) => sat.position.copy(position(id, date)))
    })
    root.rotation.x = 0.46
    extent = 2.64
  } else if (mode === 3) {
    extent = 4.6
    const scaleAu = (p: T.Vector3) => p.multiplyScalar(scale ? 4 / 31 : 0.35 + 0)
    const place = (id: string, d: Date) => {
      const v = A.HelioVector(id as A.Body, d)
      const e = A.RotateVector(A.Rotation_EQJ_ECL(), new A.Vector(v.x, v.y, v.z, v.t))
      const p = new T.Vector3(e.x, e.z, -e.y)
      return scale ? scaleAu(p) : p.setLength(0.62 + Math.log(1 + p.length() * 2) * 0.84)
    }
    for (const [id, val] of Object.entries(physical)) {
      if (id === 'Moon') continue
      const planet = globe(
        root,
        id,
        scale
          ? ((val[1] / 2 / A.KM_PER_AU) * 4) / 31
          : id === 'Sun'
            ? 0.32
            : 0.035 + Math.sqrt(val[1] / 143000) * 0.1,
      )
      if (id === 'Sun') continue
      orbitLine(
        Array.from({ length: 180 }, (_, i) => place(id, new Date(+when + (val[4] * 86400000 * i) / 180))),
      )
      mixers.push((_, d) => planet.position.copy(place(id, d)))
    }
    root.rotation.x = 0.6
  } else if (mode === 4) {
    const near = stars.filter((s) => s.ly && s.ly < 100)
    cloud(root, near.length, 0.038, (i) => {
      const s = near[i],
        v = s.vec
      return [v[0] * s.ly! * 0.02, v[2] * s.ly! * 0.02, -v[1] * s.ly! * 0.02, new T.Color(tint(s.bv))]
    })
    globe(root, 'Sun', 0.06)
    extent = 2.2
  } else if (mode === 5) {
    galaxy(root, '은하')
    extent = 2.1
  } else if (mode === 6) {
    for (let k = 0; k < 6; k++) {
      const g = galaxy(root, '은하')
      g.position.set(Math.cos(k) * 1.2, 0.6 * Math.sin(k), Math.sin(k))
      g.scale.setScalar(k === 2 ? 0.38 : 0.16)
    }
    extent = 2.35
  } else if (mode === 7) {
    cloud(
      root,
      46000,
      0.012,
      (i) => {
        const x = rnd() * 4 - 2,
          y = Math.sin(x * (i % 7) * 0.8 + (i % 3)) * 1.32,
          z = Math.cos(x * 2 + (i % 5)) * 1.31
        return [x, y + rnd() * 0.13, z + rnd() * 0.09, new T.Color('#8baeff')]
      },
      0.4,
    )
    extent = 2.6
  } else if (mode === 2) {
    const k = physical[t.id][1] / physical.Earth[1],
      r = Math.max(1, k)
    globe(root, 'Earth', 1 / r).position.x = -(k + 0.2) / r
    globe(root, t.id, k / r).position.x = 1.2 / r
    extent = ((1.3 + k) / r) * (t.id === 'Saturn' ? 1.85 : 1.3)
  } else if (t.kind === '블랙홀') {
    mesh(root, new T.SphereGeometry(0.7, 96, 64), new T.MeshBasicMaterial({ color: 0x000000 }))
    halo(root, 0.76, '#ff903f')
    const disk = cloud(root, 46000, 0.018, () => {
      const a = rnd() * Math.PI * 2,
        r = 0.78 + 1.3 * rnd() ** 2
      return [
        r * Math.cos(a),
        0.034 * rnd(),
        r * Math.sin(a),
        new T.Color(r < 1 ? '#fff7da' : '#ff7621').multiplyScalar(1 + 0.64 * Math.cos(a)),
      ]
    })
    // A second, camera-facing image of the disk illustrates bending around the shadow.
    const arc = cloud(
      root,
      15000,
      0.011,
      () => {
        const a = rnd() * Math.PI,
          r = 0.74 + 0.28 * rnd() ** 2
        return [r * Math.cos(a), r * Math.sin(a) * 0.95, -0.12, new T.Color('#ffa54b')]
      },
      0.38,
    )
    mixers.push(() => arc.quaternion.copy(root.quaternion.clone().invert().multiply(camera.quaternion)))
    disk.rotation.x = 0.27
    disk.rotation.z = -0.22
    extent = 2.4
  } else if (t.kind === '별자리') {
    const center = new T.Vector3(...t.vec),
      q = new T.Quaternion().setFromUnitVectors(center, new T.Vector3(0, 0, -1))
    const geo = new T.Group()
    root.add(geo)
    for (const path of t.lines || []) {
      const pts = path.map((v) => new T.Vector3(...v).applyQuaternion(q))
      geo.add(
        new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0x92d4ff })),
      )
      for (const v of pts)
        mesh(
          geo,
          new T.SphereGeometry(0.008, 12, 8),
          new T.MeshBasicMaterial({ color: 0xfff7e2 }),
        ).position.copy(v)
    }
    const box = new T.Box3().setFromObject(geo)
    geo.position.sub(box.getCenter(new T.Vector3()))
    extent = box.getSize(new T.Vector3()).length() * 0.66
  } else if (!physical[t.id] && t.kind !== '항성') {
    if (t.kind === '성운') {
      const volume = nebulaVolume(low)
      volume.scale.setScalar(2.05)
      root.add(volume)
      mixers.push((sec) => (volume.material.uniforms.phase.value = sec * 0.35))
    }
    galaxy(root, t.kind)
    extent = 2.25
  } else {
    globe(root, t.id, 1, mode === 1, t.bv)
    if (t.id === 'Saturn') extent = 2.55
  }
  const size = () => {
    const w = host.clientWidth,
      h = host.clientHeight
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  size()
  const resize = new ResizeObserver(size)
  resize.observe(host)
  const dist = (extent * 2.9) / Math.min(camera.aspect, 1)
  camera.position.set(0, 0, dist)
  controls.saveState()
  let last = 0,
    seconds = 0
  const state = {
    play: true,
    speed: 1,
    zoom: (x: number) => camera.position.lerp(controls.target, 1 - x),
    reset: () => controls.reset(),
    dispose() {
      labels.forEach(({ el }) => el.remove())
      renderer.setAnimationLoop(null)
      resize.disconnect()
      controls.dispose()
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.Line || obj instanceof T.Points) {
          obj.geometry.dispose()
          obj.material.dispose()
        }
      })
      textures.forEach((tex) => tex.dispose())
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
  renderer.setAnimationLoop((ms) => {
    if (document.hidden || ms - last < (low ? 32 : 15)) return
    if (state.play) seconds += Math.min((ms - last) / 1000, 0.05) * state.speed
    last = ms
    const d = new Date(+when + seconds * 86400000)
    for (const fn of mixers) fn(seconds, d)
    if (mode === 9)
      for (const { point, el } of labels) {
        const p = point.clone().project(camera)
        el.style.left = (p.x + 1) * 50 + '%'
        el.style.top = (1 - p.y) * 50 + '%'
        el.hidden = camera.position.dot(point) < 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1
      }
    if (mode !== 3 && mode !== 2 && !physical[t.id] && t.kind !== '항성') root.rotation.y = seconds * 0.08
    controls.update()
    renderer.render(scene, camera)
  })
  return state
}
export default function Explorer({
  t,
  f,
  onClose,
  choose,
  low,
  details,
}: {
  t: Target
  f: Frame
  onClose: () => void
  choose: (t: Target) => void
  low: boolean
  details: () => void
}) {
  const ref = useRef<HTMLDivElement>(null),
    scene = useRef<ReturnType<typeof makeScene> | null>(null)
  const [mode, setMode] = useState(0),
    [playing, setPlaying] = useState(true),
    [speed, setSpeed] = useState(1),
    [scale, setScale] = useState(false),
    [error, setError] = useState(false)
  const [when] = useState(f.date)
  useEffect(() => {
    try {
      scene.current = makeScene(ref.current!, t, mode, scale, when, low)
      scene.current.play = playing
      scene.current.speed = speed
    } catch (e) {
      console.error(e)
      setError(true)
    }
    return () => scene.current?.dispose()
  }, [t.id, mode, scale, low])
  const targets = [earth, ...f.bodies, blackHole, deep[30], deep[41], deep[44], stars[0]]
  return (
    <div className="explorer sheetIn">
      <div className="spacehead">
        <div>
          <small>3D EXPLORER</small>
          <h1>{mode >= 3 ? modes[mode] : t.name}</h1>
        </div>
        <button className="round" title="상세 정보" onClick={details}>
          <Info />
        </button>
        {document.fullscreenEnabled && (
          <button
            className="round"
            title="전체 화면"
            onClick={() =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement.requestFullscreen?.()
            }
          >
            <Maximize />
          </button>
        )}
        <button className="round" title="닫기" onClick={onClose}>
          <X />
        </button>
      </div>
      <div className="viewport" ref={ref} />
      <div className="sceneTools rail">
        <button title="확대" onClick={() => scene.current?.zoom(0.8)}>
          <Plus />
        </button>
        <button title="축소" onClick={() => scene.current?.zoom(1.2)}>
          <Minus />
        </button>
        <button title="초기화" onClick={() => scene.current?.reset()}>
          <RotateCcw />
        </button>
        <button
          title={playing ? '멈춤' : '재생'}
          onClick={() => {
            if (scene.current) scene.current.play = !playing
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <button
          onClick={() => {
            const s = speed === 1 ? 5 : speed === 5 ? -1 : 1
            setSpeed(s)
            if (scene.current) scene.current.speed = s
          }}
        >
          {speed}×
        </button>
      </div>
      <div className="spaceFoot">
        <p>
          {error
            ? '이 기기에서 WebGL 2를 시작하지 못했습니다.'
            : mode === 0 && t.kind === '블랙홀'
              ? '빛의 휘어짐과 강착 원반을 설명하는 개념도'
              : mode === 0 && (!physical[t.id] || t.id === 'Sun')
                ? '교육용 3D 재구성 · 실제 관측 사진과 다릅니다'
                : info[mode]}{' '}
          {mode === 10 && stellar[t.id] && ' · ' + t.name + ' 지름은 태양의 ' + stellar[t.id].ratio + '배'}
          {(mode === 8 || mode === 3) && ' · 1×에서 초당 하루'}{' '}
          {mode === 3 && (
            <button className="text" onClick={() => setScale(!scale)}>
              <span>
                {scale ? '실제 축척 · 확대 필요' : '보기 편한 축척'} <span className="sign">⇄</span>
              </span>
            </button>
          )}
        </p>
        <div className="tabs">
          {modes.map((n, i) =>
            ((i === 1 || i === 2) && !physical[t.id]) ||
            (i === 2 && t.id === 'Earth') ||
            (i === 8 && !['Earth', 'Jupiter'].includes(t.id)) ||
            (i === 9 && t.id !== 'Moon') ||
            (i === 10 && !stellar[t.id]) ||
            (i === 11 && t.kind !== '항성' && t.id !== 'Sun') ? null : (
              <button className={mode === i ? 'active' : ''} key={n} onClick={() => setMode(i)}>
                {n}
              </button>
            ),
          )}
        </div>
        <div className="tabs planets">
          {targets.map((b) => (
            <button
              key={b.id}
              className={b.id === t.id && mode === 0 ? 'active' : ''}
              onClick={() => {
                choose(b)
                setMode(0)
              }}
            >
              {physical[b.id] && <i style={{ backgroundImage: 'url(/maps/' + b.id + '.webp)' }} />}
              {b.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
