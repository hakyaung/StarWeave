import { useState } from 'react'
import { type Target } from '../../../packages/astronomy'
const bands = [
  ['DSS2/color', '가시광'],
  ['2MASS/color', '근적외선'],
  ['AllWISE/color', '중적외선'],
]
export default function SkyPhotos({ t }: { t: Target }) {
  const [band, setBand] = useState(''),
    [state, setState] = useState('')
  const query = new URLSearchParams({
    hips: 'CDS/P/' + band,
    width: '640',
    height: '480',
    fov: t.id === 'M31' ? '4' : t.kind === '별자리' ? '24' : t.kind === '항성' ? '.45' : '1.5',
    projection: 'TAN',
    coordsys: 'icrs',
    ra: String(t.ra),
    dec: String(t.dec),
    format: 'jpg',
  })
  const url = 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits?' + query
  return (
    <>
      <h3>관측 사진</h3>
      <p>
        파장을 선택하면 CDS의 HiPS2FITS에서 천체 주변의 관측 영상을 불러옵니다. 촬영 시기와 색상 표현은 관측
        자료에 따라 다릅니다.
      </p>
      <div className="wrap">
        {bands.map(([id, name]) => (
          <button
            key={id}
            className={band === id ? 'primary' : 'btn'}
            onClick={() => {
              if (band !== id) {
                setState('관측 자료를 가져오는 중…')
                setBand(id)
              }
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {state && <small>{state}</small>}
      {band && (
        <>
          <img
            className="survey"
            key={band}
            src={url}
            referrerPolicy="no-referrer"
            onLoad={() => setState('')}
            onError={() => setState('해당 관측 자료를 불러올 수 없습니다. 다른 파장을 선택해 보세요.')}
            alt={t.name + ' 주변 ' + band}
          />
          <small>{band} · HiPS2FITS / CDS, Strasbourg</small>
        </>
      )}
    </>
  )
}
