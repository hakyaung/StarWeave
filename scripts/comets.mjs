import { writeFileSync } from 'node:fs'
const result = []
for (const [id, name, en] of [
  ['1P', '핼리 혜성', 'Halley'],
  ['2P', '엥케 혜성', 'Encke'],
]) {
  const params = new URLSearchParams({
    format: 'json',
    COMMAND: "'DES=" + id + ";CAP;'",
    OBJ_DATA: 'NO',
    CENTER: "'500@399'",
    START_TIME: "'2024-01-01'",
    STOP_TIME: "'2032-01-01'",
    STEP_SIZE: "'1 d'",
    QUANTITIES: "'1'",
    CSV_FORMAT: 'YES',
    ANG_FORMAT: 'DEG',
  })
  const url = 'https://ssd.jpl.nasa.gov/api/horizons.api?' + params
  const j = await (await fetch(url)).json()
  if (!j.result?.includes('$$SOE')) throw Error(JSON.stringify(j).slice(0, 450))
  const pos = j.result
    .split('$$SOE')[1]
    .split('$$EOE')[0]
    .trim()
    .split('\n')
    .map((r) => r.split(',').slice(3, 5).map(Number))
  console.log(id, pos.length, pos[0])
  result.push({ id, name, en, pos, url })
}
writeFileSync('packages/astronomy/comets.json', JSON.stringify(result))
