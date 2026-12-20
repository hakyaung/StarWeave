import { test } from 'node:test'
import assert from 'node:assert/strict'
import data from './horizons.json'
import { frame, groups, regions, stars, deep, forecast, seoul, transit } from '../packages/astronomy/index'
import { attitude, camera, xyz } from '../packages/astronomy/geometry'
for (const row of data)
  test('JPL Horizons ' + row.body, () => {
    const scene = frame(new Date(row.time), { ...row, height: 0, name: 'test' })
    const p = scene.position(scene.bodies.find((t) => t.id === row.body)!)
    console.log(row.body, 'error degrees', p.az - row.az, p.alt - row.alt)
    assert.ok(Math.abs(p.az - row.az) < 0.02 && Math.abs(p.alt - row.alt) < 0.02)
  })
test('catalog completeness', () => {
  assert.equal(groups.length, 88)
  assert.equal(regions.filter((r) => r.id === 'Ser').length, 2)
  assert.ok(regions.every((r) => r.lines?.length))
  assert.equal(deep.length, 110)
  assert.equal(stars.length, 5044)
})
test('rear camera and perspective', () => {
  const p = attitude(0, 90, 0, 0)
  assert.equal(p.az, 0)
  assert.ok(Math.abs(p.alt) < 1e-6)
  const c = camera({ ...p, fov: 60 }, 800, 600)
  assert.ok(c.project(xyz(-20, 0))![0] > 400)
  assert.ok(c.project(xyz(0, 20))![1] < 300)
  assert.equal(c.project(xyz(180, 0)), null)
  assert.equal(attitude(270, 90, 0, 0).az, 90)
})
test('usable viewing window', () => {
  const f = frame(new Date('2026-12-19T11:00Z'), seoul)
  assert.ok(forecast(f).list.length > 1)
  assert.ok(transit(stars[0], f)[0])
})
