import { type Target, type Frame, distance, direction, degree, physical, clock, transit } from './index'
export const temperatures: Record<string, number> = {
  Mercury: 167,
  Venus: 464,
  Earth: 15,
  Moon: -20,
  Mars: -65,
  Jupiter: -110,
  Saturn: -140,
  Uranus: -195,
  Neptune: -200,
}
export function temperature(t: Target) {
  if (t.id in temperatures) return temperatures[t.id] + ' °C'
  if (t.bv === undefined || !t.bv || t.bv < -0.32 || t.bv > 1.9) return ''
  const b = 0.92 * t.bv
  return '약 ' + Math.round((4600 * (1 / (b + 1.7) + 1 / (b + 0.62))) / 100) * 100 + ' K'
}
export function localGuide(t: Target, f: Frame, question: string, level: string) {
  const d = distance(t),
    p = f.position(t),
    tech = level === '전문가'
  const label = tech ? t.name + ' (' + t.id + ')' : t.name
  let text = ''
  if (/빛|얼마나 걸|몇 년|거리|멀어|광년/.test(question) && d) {
    const years = t.ly || 0
    const travel = years
      ? years.toFixed(1) + '년'
      : t.km! < 1e6
        ? (t.km! / 299792.458).toFixed(2) + '초'
        : (t.km! / 299792.458 / 60).toFixed(1) + '분'
    text = label + '에서 온 빛은 지구까지 약 ' + travel + '이 걸립니다. 거리는 ' + d + '입니다.'
    if (tech) text += ' 빛의 속도 299,792.458 km/s를 기준으로 한 근사입니다.'
  } else if (/고리/.test(question) && t.id === 'Saturn')
    text =
      '토성의 고리는 제각각 궤도를 따라 움직이는 수많은 얼음과 암석 조각입니다. 지구에서 보면 납작한 원반처럼 보입니다.'
  else if (/어디|보이|볼 수|찾아|방향|언제/.test(question) && t.id !== 'Earth') {
    text = label + '의 현재 위치는 ' + direction(p.az) + '쪽, 고도 ' + degree(p.alt) + '입니다.'
    if (p.alt < 0) {
      text += ' 지금은 지평선 아래에 있습니다.'
      const rise = t.kind === '위성' || t.kind === '혜성' ? null : transit(t, f)[0]
      if (rise) text += ' 다음에 뜨는 시각은 ' + clock(rise) + '입니다.'
    } else if (t.id === 'Sun') text += ' 태양을 직접 보지 마세요.'
    else if (f.position(f.bodies[0]).alt > 0) text += ' 해가 떠 있어 실제 관측은 어려울 수 있어요.'
    else text += ' 실제 관측은 구름과 주변 조명의 영향을 받아요.'
    if (tech) text += ' 진북 기준 방위각은 ' + degree(p.az) + '입니다.'
  } else if (/온도|뜨거|차가/.test(question) && temperature(t)) {
    text =
      label + '의 ' + (t.bv ? '색지수에서 추정한 유효 온도는 ' : '평균 온도는 ') + temperature(t) + '입니다.'
    if (tech && t.bv) text += ' B−V = ' + t.bv + ', Ballesteros 근사식을 사용했습니다.'
  } else if (/뭐|어떤|무슨|설명|소개|무엇/.test(question)) {
    text = label + ' · ' + t.kind + '입니다. ' + (physical[t.id]?.[6] || '')
    if (level !== '입문' && d) text += ' 거리는 ' + d + '입니다.'
    if (tech && t.mag !== undefined) text += ' 겉보기 등급은 ' + t.mag.toFixed(2) + '입니다.'
  }
  return text || '이 질문에 답할 자료가 부족합니다. 거리, 관측 방향 또는 천체의 특징을 물어보세요.'
}
