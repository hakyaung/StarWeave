import { localGuide, temperature } from '../packages/astronomy/guide'
import { pictures } from '../packages/sky-renderer/art'
import anchors from '../packages/sky-renderer/anchors.json'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { frame, seoul, stars, transit, regions, initialView } from '../packages/astronomy'
import { cometList } from '../packages/astronomy/tracks'
import { satellites } from '../packages/astronomy/satellites'
import { closeApproaches } from '../packages/astronomy/observing'
import {
  attitude,
  delta,
  dot,
  unit,
  wrap,
  xyz,
  rotate,
  verticalField,
  type Vec,
} from '../packages/astronomy/geometry'
test('all 89 regions have finite vertices', () => {
  for (const region of regions)
    for (const line of region.lines!)
      for (const v of line) {
        assert.ok(v.every(Number.isFinite))
        assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-6)
      }
})
test('location, poles and all-sky directions remain finite', () => {
  const d = new Date('2026-08-15T00:00:00Z')
  for (const lat of [-90, 0, 90]) {
    const sky = frame(d, { ...seoul, lat })
    assert.ok(Number.isFinite(initialView(sky).az))
    assert.ok(Number.isFinite(sky.position(stars[0]).alt))
  }
  const local = frame(d, seoul)
  const polaris = stars.find((t) => t.id === 'HIP 11767')!
  assert.ok(Math.abs(local.position(polaris).alt - seoul.lat) < 1.5)
  assert.ok(transit(polaris, local).every((v) => v === undefined))
  const axis = rotate(local.rotation, xyz(0, 90))
  assert.ok(Math.abs(axis[2] - Math.sin((seoul.lat * Math.PI) / 180)) < 0.01)
})
test('display rotation, compass seam and cardinal directions', () => {
  assert.ok(Math.abs(verticalField(70, 1080, 1920, 0.45) - 70) < 1e-6)
  assert.ok(verticalField(70, 1920, 1080, 2) < 42)
  assert.equal(delta(1 - 359), 2)
  assert.equal(wrap(-10), 350)
  assert.equal(attitude(180, 90, 0, 0).az, 180)
  assert.ok(Math.abs(attitude(0, 90, 0, 90).roll + 90) < 1e-6)
  assert.equal(attitude(0, 0, 0, 0).alt, -90)
})
test('no extrapolation beyond ephemerides', () => {
  assert.deepEqual(cometList(new Date('2035-01-01')), [])
  assert.deepEqual(cometList(new Date('2000-01-01')), [])
  const d = new Date('2026-11-14T02:18:00Z'),
    scene = frame(d, seoul)
  assert.ok(cometList(d).length === 2)
  assert.ok(cometList(d).every((t) => t.vec.every(Number.isFinite)))
  assert.deepEqual(satellites(scene, 'unavailable'), [])
  const events = closeApproaches(scene)
  assert.ok(events.every((e) => +e.date > +d && +e.date < +d + 90 * 86400000))
})
test('85 illustrations cover their anchor stars', () => {
  assert.equal(pictures.length, 85)
  const vec = new Map(stars.map((t) => [t.id, t.vec]))
  let covered = 0
  for (const { id, sheet, center, reach } of pictures) {
    const { size, anchors: points } = anchors.find((t) => t.id === id)!
    assert.ok(reach > 0 && reach < Math.PI / 2, id)
    assert.ok(Math.abs(Math.hypot(...center) - 1) < 1e-6)
    for (const { pos, hip } of points) {
      const star = vec.get('HIP ' + hip)
      if (!star) continue
      const [corner, right, down] = sheet
      const point = unit(
        corner.map((n, i) => n + (right[i] * pos[0]) / size[0] + (down[i] * pos[1]) / size[1]) as Vec,
      )
      assert.ok(dot(point, star) > 1 - 1e-9, id + ' HIP ' + hip)
      covered++
    }
  }
  assert.equal(covered, 252)
})
test('offline guide distinguishes unavailable quantities', () => {
  const scene = frame(new Date('2026-12-19T12:00:00Z'), seoul)
  const moon = scene.bodies.find((t) => t.id === 'Moon')!
  assert.equal(temperature(moon), '-20 °C')
  assert.match(localGuide(stars[0], scene, '빛이 몇 년 걸려요?', '입문'), /8.6년/)
  assert.match(localGuide(moon, scene, '알 수 없는 질문', '입문'), /자료가 부족/)
})
