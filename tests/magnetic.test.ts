import { test } from 'node:test'
import assert from 'node:assert/strict'
import values from './wmm.json'
import { declination, decimalYear, magneticField } from '../packages/astronomy/magnetic'
import { seoul } from '../packages/astronomy'
test('WMM2025 reproduces the 100 official NOAA test values', () => {
  assert.equal(values.length, 100)
  for (const [year, km, lat, lon, decl, x, y, z] of values) {
    const b = magneticField(lat, lon, km, year)
    const label = [year, km, lat, lon].join(' ')
    assert.ok(
      Math.abs(b.north - x) < 0.005 && Math.abs(b.east - y) < 0.005 && Math.abs(b.down - z) < 0.005,
      label,
    )
    assert.ok(Math.abs(b.declination - decl) < 0.006, label)
  }
})
test('magnetic bearings turn into true bearings at the observing site', () => {
  assert.equal(decimalYear(new Date('2026-01-01T00:00:00Z')), 2026)
  assert.equal(decimalYear(new Date('2027-07-02T12:00:00Z')), 2027.5)
  const d = declination(seoul, new Date('2026-12-23T00:00:00Z'))
  console.log('Seoul declination degrees', d)
  assert.ok(d < -8.5 && d > -9.5)
  for (const lat of [-90, 90]) assert.ok(Number.isFinite(declination({ ...seoul, lat }, new Date())))
})
