# 기술 조사 · 뽀모도로 Android 앱의 화면 방향

## Android 프로젝트 구성

- **결정** — `apps/mobile`에 Kotlin으로 단일 Activity와 플랫폼 WebView를 사용하는 Android 프로젝트를 둔다. 첫 지원 범위는 Android 11 이상으로 제안한다. `minSdk 30`, `compileSdk 37`, `targetSdk 37`, AGP 9.1.1과 Gradle Wrapper 9.3.1을 사용한다.
- **근거** — API 30부터 Android 창 크기 정보를 플랫폼에서 얻을 수 있다. 설치된 SDK 37, Build Tools 36.0.0, Android 17 이미지로 최신 방향 제한을 검증할 수 있다. AGP 9.1.1은 이 SDK를 지원하고 JDK 17 이상이 필요하다. [AGP 호환성 표](https://developer.android.com/build/releases/agp-9-1-0-release-notes) · [WindowMetrics API](https://developer.android.com/reference/android/view/WindowMetrics)
- **검토한 선택지** — 여러 플랫폼용 앱 도구나 별도 웹 번들을 사용하면 첫 Android 릴리스에 유지할 계층이 늘어난다. 더 낮은 Android 버전을 지원하려면 창 측정의 호환성 처리가 추가된다.

## 창 크기와 화면 방향

- **결정** — 세로 WebView에서 기존 웹의 중간 배치를 쓸 수 있는 `870 CSS px`부터 세로를 허용한다. 세로를 허용한 뒤의 UI는 각 웹 화면의 기존 분기대로 표시한다.
- **근거** — 홈은 `870` 이상 `1200` 미만, 방은 `870` 이상 `1080` 미만에서 중간 배치를 보여준다. 따라서 `870`이 두 화면에 공통인 세로 허용 경계다. 기존 페이지는 `width=device-width, initial-scale=1.0`을 지정한다. Android의 창 측정값을 WebView에서 관찰한 실제 CSS 너비와 비교해 배율과 시스템 여백 때문에 경계 판정이 달라지지 않는지 확인한다. [홈 배치 판정](../../../../apps/web/src/features/home/lib/home-layout.ts) · [방 배치 판정](../../../../apps/web/src/lib/viewport-mode.ts) · [웹 뷰포트 설정](../../../../apps/web/index.html)
- **검토한 선택지** — Android 자체의 큰 화면 기준을 쓰면 방향 고정에 관한 플랫폼 정책은 파악할 수 있지만 뽀모도로 웹이 중간 배치를 표시할지는 판단할 수 없다. 현재 가로 너비를 기준으로 고정을 해제하면 가로로 돌린 좁은 휴대폰에서도 세로를 다시 허용할 수 있다. [Android의 방향 제한](https://developer.android.com/develop/adaptive-apps/guides/app-orientation-aspect-ratio-resizability)

## 창이 바뀔 때 같은 방과 타이머 유지

- **결정** — Activity가 하나의 WebView를 유지하면서 화면 방향과 창 크기 변경을 처리한다. Android가 가로 전환을 적용하지 않으면 WebView가 현재 창 너비의 웹 배치를 표시한다.
- **근거** — 같은 WebView가 페이지와 연결을 유지하면 기존 방과 서버 타이머를 계속 사용할 수 있다. 프로세스 종료나 실제 연결 끊김에는 기존 웹 서비스의 복구 규칙이 적용된다. [WebView 상태 관리](https://developer.android.com/develop/ui/compose/quick-guides/content/manage-webview-state) · [Android 구성 변경 처리](https://developer.android.com/guide/topics/resources/runtime-changes)

## 웹과 로컬 API 연결

- **결정** — 릴리스는 설정된 운영 HTTPS 주소를 WebView에서 연다. 개발 검증은 디버그 빌드에 로컬 주소를 주입하고 `adb reverse`와 기존 Vite의 `/api` 프록시로 같은 오리진에서 웹과 실제 API를 실행한다.
- **근거** — 현재 Vite 설정은 `/api`와 이벤트 스트림을 로컬 API로 연결한다. WebView의 `127.0.0.1`로 접근하면 개발 도중 브라우저의 신뢰할 수 있는 로컬 오리진 동작도 보존할 수 있다. HTTP는 디버그에서 루프백 주소에만 허용한다. [WebView에서 로컬 서버 접근](https://developer.android.com/develop/ui/views/layout/webapps/access-local-server) · [Android 네트워크 보안 설정](https://developer.android.com/privacy-and-security/security-config)
- **검토한 선택지** — 운영 서비스로 연결하면 로컬 변경을 검증할 수 없다. 같은 기기의 `10.0.2.2`를 사용할 수 있지만 WebView에서 보안 컨텍스트 동작이 달라질 수 있다.
