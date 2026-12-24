# 설계와 구현 범위

## 실행 구조

| 경로                   | 책임                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------- |
| apps/web               | React, TypeScript, Vite. 지도 조작, 정보 패널, 권한 요청, 사진 워커, Three.js 탐험 |
| apps/mobile            | 같은 빌드를 사용하는 Capacitor 8 Android 및 iOS 네이티브 프로젝트                  |
| packages/astronomy     | 카탈로그, J2000 회전, 태양계 위치, 천문 현상, 위성 및 혜성 계산, 자기 편각         |
| packages/sky-renderer  | 원근 투영, 지평선, 별자리 일러스트와 연결선, 라벨 충돌 처리 및 터치 판정           |
| packages/plate-solving | 픽셀 후보 추출, 별 배열 대조, 방향과 화각 추정                                     |
| services/api           | 계정 API와 로그인한 계정용 AI 가이드. PC에서는 Node HTTP와 내장 PostgreSQL 사용    |
| api, supabase          | Vercel에서 실행하는 API 진입점과 Supabase의 계정 테이블                            |
| scripts                | 데이터 준비, 기준값 수집, 라이선스와 아이콘, 오프라인 캐시, 앱 동기화 검사         |
| tests                  | 좌표 및 사진 검증, 센서 모의 입력, 브라우저 흐름                                   |

브라우저와 네이티브 앱에 공통으로 배포할 수 있는 정적 빌드를 선택했습니다. 천문 계산 및 이미지 분석은 브라우저 엔진 안에서 처리합니다. 기기에는 관측 기록을 저장하고, 서버에는 가입한 사람의 계정과 세션, 요청 횟수만 저장합니다. 서버가 없을 때도 별자리 지도와 3D 관측을 계속 사용할 수 있습니다.

빌드는 앱 코드와 React, three.js, 별 카탈로그를 서로 다른 청크로 나눕니다. three.js는 3D 탐험을 열 때, 혜성·유성우 자료는 첫 화면을 그린 뒤, 위성 궤도 계산기는 위성 레이어를 켤 때 불러옵니다. 사진 분석 워커는 카탈로그를 포함하지 않고 밝은 별 1,250개의 방향만 메시지로 받습니다. 청크 크기 경고 기준은 가장 큰 라이브러리인 three.js 바로 위인 600 kB입니다.

계정 API의 요청 처리는 `services/api/app.mjs` 하나입니다. PC에서는 `server.mjs`가 내장 PostgreSQL(PGlite)과, Vercel에서는 `api/index.mjs`가 Supabase와 연결합니다. 두 환경이 같은 SQL을 실행합니다. Vercel은 요청마다 다른 인스턴스를 쓸 수 있어 세션과 요청 횟수를 메모리가 아닌 데이터베이스에 저장합니다. 테이블은 Supabase의 공개 API에 노출되지 않는 `starweave` 스키마에 있고, 정책 없이 행 수준 보안을 켜서 서버의 접속 계정만 읽을 수 있습니다.

로그인 방식은 웹과 앱이 다릅니다. 웹은 API와 같은 주소에서 열리므로 스크립트가 읽을 수 없는 HttpOnly, SameSite=Strict 쿠키를 사용합니다. 앱 화면은 기기 안의 `https://localhost`(iOS는 `capacitor://localhost`)에서 열려 서버와 사이트가 다르고, 이 쿠키가 전송되지 않습니다. 앱은 로그인 응답으로 받은 토큰을 기기에 저장하고 Authorization 헤더로 보냅니다. 두 방식 모두 7일 동안 유효한 같은 세션이며 서버에는 해시만 남습니다. 앱, 같은 주소의 웹, `ALLOWED_ORIGINS`에 적은 웹 이외의 출처에서 온 요청은 거부합니다.

계정 API는 접속 주소마다 분당 40회로 요청을 제한합니다. 리버스 프록시 뒤에서는 모든 요청이 프록시 주소로 들어오므로 X-Forwarded-For에서 프록시가 덧붙인 접속자 주소를 읽습니다. PC에서는 `TRUST_PROXY`에 프록시 수를 지정하고, Vercel에서는 플랫폼이 기록한 주소를 사용합니다. 요청자가 임의로 넣은 앞쪽 주소는 사용하지 않습니다. AI 가이드는 운영자의 모델 비용이 들기 때문에 로그인한 계정만 사용할 수 있고, 계정마다 시간당 `GUIDE_LIMIT`회(기본 20회)로 제한합니다.

## 지도에 별이 표시되는 과정

1. 장치 시간 또는 사용자가 정한 시각, 위도·경도·고도로 관측자를 만듭니다. 행성과 달은 Astronomy Engine에서 광행차를 적용한 관측자 기준 J2000 좌표를 계산합니다.
2. 카탈로그 적경과 적위를 단위벡터로 바꾸고 관측 시각의 지평좌표 회전 행렬을 적용합니다. 로컬 좌표축은 북쪽, 서쪽, 천정입니다. 방위각은 북쪽부터 시계 방향입니다. 표시값은 대기 굴절을 적용하지 않습니다.
3. 센서 모드에서는 W3C 장치 방향과 화면 회전을 적용해 후면 카메라의 시선과 회전각을 계산합니다. 절대 방위나 iOS 나침반 값을 우선하고, 상대 방향만 받을 때에는 기준별 정렬을 안내합니다. 두 값은 자북 기준이므로 WMM2025로 계산한 관측지의 자기 편각을 더해 진북으로 바꿉니다. 서울은 서편 약 9°입니다. 각도의 0° 경계를 고려해 지수 평활을 적용합니다.
4. 보정한 긴 변 화각과 영상·화면 종횡비로 화면의 세로 화각을 구합니다. 별과 별자리 기준점을 원근 투영합니다. 별자리 그림은 3개 기준별을 고정하고 원근 왜곡을 줄이도록 그림을 삼각형 단위로 나눠 투영합니다.
5. 선택한 천체와 주요 천체 순서로 이름을 배치하고 겹치는 라벨은 숨깁니다. 별의 색은 색지수에 따른 근사입니다. 지형과 희미한 배경 입자는 시각적 연출입니다. 지평선 아래의 천체도 검색해 가상 시점으로 찾아갈 수 있습니다.
6. 별자리 88개에는 뱀자리의 떨어진 두 영역이 포함됩니다. 그림은 아르고호와 뱀주인 등 여러 영역을 함께 묘사한 85개입니다. 그림 원본과 별자리를 잇는 선은 서로 다른 카탈로그에서 왔으므로 연결 모양은 일부 다를 수 있습니다.

## 사진 측정

- 원본은 기기 안에서 긴 변 최대 1,440픽셀로 읽습니다. 평활화 후 이웃 픽셀의 밝기 및 분산을 이용해 점광원 후보를 추리고, 배경값을 뺀 밝기로 중심점을 계산합니다.
- EXIF 35mm 환산 초점거리 또는 수동 화각을 우선합니다. 자동 탐색은 일반 광각 사진을 대상으로 합니다. 밝은 두 별 사이의 각거리를 카탈로그 쌍과 비교하고 후보 회전을 다른 별들로 검증합니다.
- 1,250개 밝은 항성을 후보 목록으로 사용합니다. 일치한 별이 7개 미만이거나 일치 비율이 낮거나 해가 모호하거나 RMS 각오차가 0.29°를 넘으면 확정하지 않습니다. 표시 신뢰도는 휴리스틱이며 통계 확률이 아닙니다.
- 원본 위에서 청록색은 검출해 일치한 별, 노란색은 좌표로 예상한 심원천체와 태양계 천체입니다. 촬영 시각과 위치가 확인되는 경우에만 방향과 행성을 추정합니다. 시간대 정보가 없는 EXIF는 기기의 현지 시간대로 읽습니다.
- AR 촬영에서는 현재 관측 위치와 촬영 시각을 함께 사용합니다. 10개 이상이 일치하고 RMS가 0.15° 미만이면 해당 시각의 센서 방향과 측정 방향 차이 및 추정 화각을 적용할 수 있습니다. 센서 기준이 바뀌면 다시 보정해야 합니다.
- 일반 직선 투영 렌즈를 가정합니다. 어안 렌즈나 망원경의 좁은 시야, 좌우 반전, 구름, 심한 광공해, 추적 촬영으로 생긴 궤적은 지원 범위를 벗어날 수 있습니다.

## 데이터와 물리적 한계

- [Astronomy Engine](https://github.com/cosinekitty/astronomy)에서 행성과 달, 출몰, 박명, 일식과 월식, 위성 위치를 계산합니다. 밝은 항성은 J2000 고정 좌표이며 별의 개별 고유 운동은 생략했습니다.
- [D3-Celestial](https://github.com/ofrohn/d3-celestial)의 별 5,044개와 메시에 천체 110개, 별자리 연결선과 이름을 가공했습니다. [HYG 4.1](https://github.com/astronexus/HYG-Database)에서 일치하는 4,938개 별의 거리, 분광형과 절대등급을 따로 저장했습니다. 항성 온도는 제공 가능한 B−V 색지수로 계산한 [Ballesteros 근사](https://www.physics.smu.edu/scalise/P3374fa19/WhiteDwarfsFa17.pdf)입니다.
- 행성 자료는 [NASA Planetary Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/)를 사용합니다. 가스행성의 평균 온도는 단단한 표면 온도로 해석할 수 없습니다. [Solar System Scope](https://www.solarsystemscope.com/textures/)의 텍스처를 WebP로 변환했습니다. 달 지형은 명암을 이용한 시각화입니다. 좌표는 [NASA 착륙지 자료](https://www.nasa.gov/wp-content/uploads/2023/10/south-pole.pdf)와 [티코 충돌구](https://science.nasa.gov/3d-resources/moon-tycho/)를 참고합니다.
- 태양 지름 대비 비율은 [시리우스 A](https://arxiv.org/abs/astro-ph/0306604), [프로키온 A와 센타우루스자리 알파 A·B](https://arxiv.org/abs/astro-ph/0312068), [아크투루스](https://arxiv.org/abs/1109.4425) 연구에 근거합니다. 3D 비교에서 항성의 표면은 색지수에 따른 교육용 표현입니다. [태양과 비슷한 질량의 별](https://science.nasa.gov/sun/facts/)의 진화는 단계별 개념을 나타냅니다. 각 단계의 크기와 지속 시간을 조정했습니다.
- 성운은 3차원 밀도장에서 시선 방향으로 발광과 투과율을 누적합니다. 지구에서 관측한 실제 영상은 천체 상세 정보의 파장별 사진에서 구분해 볼 수 있습니다.
- [Stellarium Modern](https://github.com/Stellarium/stellarium/tree/master/skycultures/modern)의 그림과 기준점은 별도 라이선스를 유지합니다. 원본 저작자와 재배포 조건은 앱의 출처 및 라이선스 화면에서 열 수 있습니다.
- [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/)에서 2024~2031년 핼리·엥케 혜성의 날짜별 지구 중심 좌표를 가져와 선형 보간합니다. 근접 통과 시의 빠른 변화나 관측지 시차에 따른 오차가 있습니다. [CelesTrak](https://celestrak.org/) 정거장 그룹은 요청 시 불러오며 TLE 기준 5일 이내에만 SGP4로 처리합니다. 지평선 위에 있다고 햇빛을 반사하며 보인다는 의미는 아닙니다.
- 자기 편각은 [NOAA NCEI와 영국지질조사국의 World Magnetic Model 2025](https://www.ncei.noaa.gov/products/world-magnetic-model) 12차 계수로 계산합니다. NCEI가 공개한 시험값 100개와 비교해 검사합니다. 2025~2030년용 모델이므로 다음 모델이 나오면 계수를 바꿔야 합니다. 지역 자기 이상과 기기 주변의 자기장 간섭은 반영하지 않습니다.
- 주된 유성우 복사점은 [국제유성기구의 2026년 달력](https://www.imo.net/files/meteor-shower/cal2026.pdf)에서 극대기 부근의 대표 위치를 사용합니다. 일별 이동은 반영하지 않습니다.
- [CDS HiPS2FITS](https://alasky.cds.unistra.fr/hips-image-services/hips2fits)에서 선택한 천체의 관측 영상만 요청합니다. [Open-Meteo](https://open-meteo.com/en/docs)는 현재 날씨용입니다. 추천 시각은 태양 고도와 밝은 천체의 수를 기준으로 산출합니다. 광공해는 현장 자가 평가로 분리했습니다.

## 데이터 갱신

일반 빌드는 커밋된 카탈로그와 자산을 읽으며 별도의 외부 조회가 필요 없습니다. 데이터 갱신 시에는 작업 사본에서 아래 절차를 수행하고 결과와 원자료의 라이선스 변경을 검토합니다.

1. `node scripts/sources.mjs`로 임시 원본을 준비합니다. 이미 있는 파일은 재사용합니다. HYG v4.1의 `hyg/CURRENT/hygdata_v41.csv`를 `.cache/hyg.csv`로 준비합니다.
2. `node scripts/catalog.mjs`와 `node scripts/hyg.mjs`를 순서대로 실행합니다. 두 번째 명령이 별 거리 목록과 저작자 표시를 추가합니다.
3. 별자리 그림은 `node scripts/illustrations.mjs`, 혜성은 `node scripts/comets.mjs`, 독립 기준 좌표는 `node scripts/reference.mjs`로 갱신합니다.
4. 자기 편각 모델은 [NCEI 계수 페이지](https://www.ncei.noaa.gov/products/world-magnetic-model/wmm-coefficients)의 `WMM2025COF.zip`에서 `WMM.COF`와 `WMM2025_TestValues.txt`를 꺼내 `.cache`에 두고 `node scripts/wmm.mjs`로 변환합니다. 새 모델이면 파일 이름과 화면의 모델 표기도 함께 바꿉니다.
5. `npm.cmd run check`와 `npm.cmd run mobile`로 다시 검증합니다. 실제 관측 사진과 개인 계정 DB는 버전 관리에 포함하지 않습니다.
