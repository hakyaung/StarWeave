# StarWeave · 스타위브

휴대폰이 향하는 방향의 별자리를 계산하고, 밤하늘 사진 속 별을 대조하고, 선택한 천체를 3D로 탐색하는 한국어 우선 앱입니다. 브라우저와 iOS, Android가 하나의 관측 화면과 천문 계산 코드를 사용합니다.

## 로컬 실행

Windows PowerShell과 Node.js 24에서 작업했습니다. 배포 환경도 Node 24를 사용합니다. 새로 받은 소스에서는 다음 명령을 프로젝트 루트에서 실행합니다.

```powershell
npm.cmd ci
npm.cmd run dev
```

[개발 서버](http://127.0.0.1:5173)에서 지도와 계정 API를 함께 이용합니다. 배포 빌드와 오프라인 동작을 확인할 때는 아래 명령을 사용합니다.

```powershell
npm.cmd run build
npm.cmd start
```

[로컬 미리보기](http://127.0.0.1:4173)는 같은 PC에서만 열립니다. 두 실행 방식 모두 기본적으로 4488번 포트를 사용하므로 동시에 실행하지 마세요. 이미 빌드한 작업 폴더에서는 `npm.cmd start`만 실행해도 됩니다. 서버 종료는 Ctrl+C입니다.

## 관측 시작

1. 왼쪽 위의 도시를 눌러 GPS, 도시 또는 좌표로 관측지를 정합니다. 첫 실행은 서울입니다. 표시 시각과 입력은 기기 시간대를 따릅니다.
2. 지도를 드래그하거나 방향키를 누르세요. 두 손가락이나 휠로 확대할 수 있습니다. 왼쪽 레이어에서 별자리 일러스트와 천구 좌표선 등을 선택합니다.
3. 화면의 별 또는 천체 이름을 누르거나 `/`를 눌러 검색합니다. 지평선 아래의 대상은 가상 지도에서만 탐색하세요.
4. **AR 관측**은 HTTPS 또는 로컬 보안 컨텍스트, 후면 카메라, 방향 센서가 필요합니다. 나침반이 알려 주는 자북 방위는 관측지의 자기 편각(WMM2025)만큼 보정해 진북 기준으로 표시합니다. 기준별을 검색하고 화면 중앙에 실제 별을 맞춘 뒤 중앙 정렬을 누릅니다. 관측 설정에서 카메라 긴 변의 화각을 조절하세요. AR 촬영 결과에서 10개 이상의 별이 일치하고 RMS 각오차가 0.15°보다 작으면 사진으로 방향과 화각을 보정할 수 있습니다. 카메라 위 표시는 계산한 예측 위치입니다. 태양을 직접 관측하지 마세요.
5. **사진 분석**은 카메라 촬영과 파일 선택을 지원합니다. AR 오른쪽의 촬영 버튼은 오버레이가 없는 프레임을 분석합니다. 하늘색 표시는 매칭된 별, 노란색은 카탈로그로 투영한 위치입니다. 식별 결과 버튼을 눌러 3D 탐험으로 이동할 수 있습니다.
6. **3D 탐험**에서는 드래그로 회전하고 핀치로 확대합니다. 하단 모드 목록은 좌우로 스크롤됩니다. 지구와 목성에는 위성 궤도, 달에는 착륙지 보기가 있습니다. 시리우스처럼 지름 자료를 갖춘 별을 선택하면 태양과 비교할 수 있습니다. 궤도 모드의 1×는 1초당 하루입니다. 외형 모드의 회전은 관찰용입니다.
7. 상단의 시계로 날짜와 재생 속도를 조절합니다. 관측 후보와 천문 현상은 **오늘의 하늘**에서 봅니다. 웹에서는 캘린더 파일, 앱에서는 기기 알림을 사용합니다.
8. 상세 정보에서 관측 일지를 저장합니다. 사진과 관측 일지는 이 브라우저 또는 앱의 로컬 데이터이며 계정 간 동기화되지 않습니다. 다른 사람과 기기를 공유할 때는 설정에서 기록을 지우세요.

## 실행 환경과 개인정보

기본 관측 기능은 외부 키가 필요 없습니다. 설정을 바꾸려면 루트의 `.env.example`을 `.env`로 복사합니다. 저장소에 실제 키를 넣지 마세요.

| 설정                              | 용도                                                                                                                                                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PORT, DB_DIR                      | 계정 API 포트와 내장 PostgreSQL의 저장 폴더. 기본 저장 위치는 .cache/db                                                                                                                              |
| DATABASE_URL                      | 외부 PostgreSQL 주소. 비워 두면 내장 PostgreSQL을 사용                                                                                                                                               |
| GUIDE_MODEL, GUIDE_KEY, GUIDE_URL | AI 가이드의 모델명과 서버 전용 키. GUIDE_URL을 비워 두면 Vercel AI Gateway를 사용하고, 다른 서버를 쓰려면 Chat Completions 호환 서버의 전체 엔드포인트를 넣습니다                                    |
| GUIDE_LIMIT                       | 계정별 시간당 AI 질문 수. 기본값은 20                                                                                                                                                                |
| VITE_API_URL                      | 앱이 사용할 서버의 HTTPS 주소. 앱을 빌드할 때 읽습니다                                                                                                                                               |
| ALLOWED_ORIGINS                   | API 앞에 다른 포트의 웹 서버를 둘 때 허용할 웹의 Origin 목록                                                                                                                                         |
| COOKIE_SECURE                     | PC의 API를 HTTPS로 서비스할 때 1로 설정                                                                                                                                                              |
| TRUST_PROXY                       | PC의 API를 리버스 프록시 뒤에서 실행할 때 앞에 있는 프록시 수. 보통 1입니다. 설정하면 X-Forwarded-For에서 접속자 주소를 읽어 요청 제한을 접속자별로 적용합니다. 프록시 없이 실행할 때는 0으로 두세요 |

웹은 자신과 같은 주소의 `/api`를 사용합니다. 앱은 `VITE_API_URL`의 서버를 사용합니다. VITE 접두사가 있는 값은 앱에 그대로 포함되므로 비밀 키를 넣지 마세요. Vercel에 배포할 때 필요한 설정은 [배포 안내](docs/deploy.md)에 있습니다.

- 위치는 로컬에 저장합니다. 날씨 버튼을 눌러야만 위경도를 소수점 두 자리로 반올림해 Open-Meteo에 요청합니다.
- 사진은 웹 워커에서 분석합니다. 업로드 API는 없습니다. 사용자가 저장한 분석 사진과 관측 기록은 IndexedDB에 남습니다.
- 기기 해설은 카탈로그를 이용합니다. AI 가이드는 로그인한 계정에서만 쓸 수 있고 계정마다 시간당 질문 수를 제한합니다. 질문을 보내면 질문과 천체 정보가 설정된 서버로 전송됩니다. AI 모델을 설정하지 않았거나 사용할 수 없으면 기기 해설로 전환합니다.
- 온라인 관측 사진, 위성, 날씨는 요청 시 네트워크가 필요합니다. 웹에서 최초 설치와 캐시 저장이 끝나면 기본 지도, 자료, 3D 텍스처와 분석 워커를 오프라인에서 사용할 수 있습니다.

## 앱 빌드

```powershell
npm.cmd run mobile
```

`.env`의 `VITE_API_URL`을 앱의 서버로 정해 웹을 빌드하고 `apps/mobile/android`와 `apps/mobile/ios`에 동기화합니다. 주소가 없으면 멈춥니다. 이 단계로 APK나 IPA가 생성되지는 않습니다.

- Android는 JDK 21, SDK Platform 36, Build Tools 36.0.0을 사용합니다. Gradle은 PC에 설치된 JDK 21을 찾아 실행하므로 Android Studio에 포함된 JDK와 별도로 설치되어 있어야 합니다. `ANDROID_HOME`이 비어 있으면 `apps/mobile/android/local.properties`에서 `sdk.dir`을 실제 SDK 폴더로 지정합니다. 예를 들어 이 PC에서는 `sdk.dir=C\:/Program Files (x86)/Android/android-sdk`입니다. 이 파일은 Git에서 제외합니다.
- Windows에서는 `apps/mobile/android`에서 `.\gradlew.bat :app:assembleDebug :app:testDebugUnitTest :app:lintDebug`로 빌드와 검사를 실행합니다. 결과물은 `app/build/outputs/apk/debug/app-debug.apk`입니다. 첫 실행 시 Gradle과 Robolectric이 라이브러리 및 테스트용 Android 프레임워크를 내려받습니다. 승인된 테스트 기기가 연결된 경우 `.\gradlew.bat :app:connectedDebugAndroidTest`로 기기 테스트를 실행할 수 있습니다.
- iOS는 macOS에서 Xcode로 `apps/mobile/ios/App/App.xcodeproj`를 열고 Swift 패키지와 서명 팀을 확인한 뒤 기기에서 실행합니다.
- 웹 화면을 수정한 뒤에는 다시 동기화합니다. 캐시된 웹 빌드와 개인 서명 키는 Git에서 제외합니다.

### 배포 전에 에뮬레이터에서 확인

PC에서 실행한 API로 앱의 로그인과 AI 가이드를 시험할 수 있습니다.

1. AI 가이드까지 시험하려면 `.env`에 `GUIDE_MODEL`과 `GUIDE_KEY`를 넣습니다. 키는 Vercel 대시보드의 AI Gateway에서 만듭니다. 비워 두면 로그인만 시험할 수 있습니다.
2. 다음 명령을 실행하고 창을 열어 둡니다.

   ```powershell
   npm.cmd run mobile:emulator
   npm.cmd run api
   ```

3. Android Studio를 설치하고 `apps/mobile/android`를 엽니다. SDK 위치가 다르다는 창이 나오면 `Use Android Studio's SDK`를 고릅니다. 없는 SDK 구성 요소는 첫 빌드에서 내려받습니다.
4. Device Manager에서 가상 기기를 만들고 그 기기에서 앱을 실행합니다. 가상 기기의 그래픽 설정은 기본값인 `Automatic`으로 둡니다. `Software`에서는 지도가 느립니다.

에뮬레이터는 PC를 `http://10.0.2.2:4488`로 부릅니다. 디버그 빌드만 이 주소를 허용하며 실제 휴대폰에서는 연결되지 않습니다. 배포한 뒤에는 `npm.cmd run mobile`로 다시 빌드하세요.

## 검증

```powershell
npm.cmd test
npm.cmd run check
```

`check`는 천문 계산·사진 분석·API 테스트, TypeScript 검사, 배포 빌드, Chrome 자동화 테스트를 실행합니다. 자동화 테스트는 웹을 검사한 뒤, 앱과 같은 `https://localhost` 화면에서 다른 주소의 서버로 로그인과 AI 가이드를 검사합니다. Chrome이 기본 위치에 없으면 `CHROME_PATH`를 지정합니다. 화면 검수 결과는 로컬 `artifacts/`에 저장합니다.

Android 디버그와 릴리스를 모두 검사하려면 `VITE_API_URL`을 정하고 `npm.cmd run mobile`을 완료한 뒤 프로젝트 루트에서 다음 명령을 실행하세요.

```powershell
Push-Location apps/mobile/android
try {
    .\gradlew.bat :app:testDebugUnitTest :app:testReleaseUnitTest :app:lintDebug :app:lintRelease :app:assembleDebug :app:assembleDebugAndroidTest :app:assembleRelease :app:bundleRelease
    if ($LASTEXITCODE -ne 0) { throw 'Android build failed' }
} finally {
    Pop-Location
}
.\scripts\verify-android.ps1
```

검증 스크립트는 Lint 보고서, 디버그 서명, 두 APK의 정렬과 설치 조건, 릴리스의 HTTPS 전용 설정을 확인하고 APK 두 개와 AAB 안의 웹 파일을 SHA-256으로 대조합니다. 릴리스 APK와 AAB는 서명 전 검사용입니다. Android 앱은 포함된 웹 파일을 직접 읽고 웹 브라우저에서만 서비스 워커를 사용합니다. 사진 검증 방법과 아직 남은 범위는 아래 문서에 있습니다.

- [배포 안내](docs/deploy.md)
- [구현 구조 및 데이터 흐름](docs/architecture.md)
- [구현 현황과 검수 항목](docs/verification.md)
- [데이터 출처와 라이선스](apps/web/public/credits.txt)
