# 작업 목록 · 뽀모도로 Android 앱의 화면 방향

**입력** [기능 명세](./spec.md), [구현 계획](./plan.md), [기술 조사](./research.md), [상태 모델](./data-model.md), [화면 계약](./contracts/service-screen.md), [실행 및 검증 가이드](./quickstart.md)

**시작 조건** 구조 그림과 검증 방법을 포함한 설계 및 작업 범위를 사용자에게 보여주고, 구현 승인을 받은 뒤 작업을 시작한다.

`[P]`는 선행 작업이 끝난 뒤 다른 파일을 다루는 작업과 병렬로 진행할 수 있다는 뜻이다. `[US1]`~`[US3]`은 기능 명세의 사용자 이야기 번호다.

## 1단계 · Android 프로젝트 초기화

- [x] T001 `apps/mobile/settings.gradle.kts`, `apps/mobile/build.gradle.kts`, `apps/mobile/gradlew`, `apps/mobile/gradlew.bat`, `apps/mobile/gradle/wrapper/gradle-wrapper.properties`, `apps/mobile/gradle/wrapper/gradle-wrapper.jar`에 Android Gradle 프로젝트와 Gradle Wrapper를 구성한다.
- [x] T002 `apps/mobile/app/build.gradle.kts`에 단일 앱 모듈, 코드 네임스페이스 `com.wannabeketchup.pomodoro`, Kotlin 빌드, 최소 SDK 30, 컴파일·대상 SDK 37, 창 정책의 단위 테스트 실행 환경을 설정한다.

## 2단계 · 공통 WebView 기반

- [x] T003 `apps/mobile/app/build.gradle.kts`, `apps/mobile/app/src/main/AndroidManifest.xml`, `apps/mobile/app/src/debug/AndroidManifest.xml`, `apps/mobile/app/src/debug/res/xml/network_security_config.xml`에 앱 진입점, 인터넷 권한, 릴리스 HTTPS 주소, 디버그 루프백 주소 주입과 디버그 전용 HTTP 정책을 구성한다.
- [x] T004 `apps/mobile/app/src/main/java/com/wannabeketchup/pomodoro/ServiceWebViewClient.kt`에 [화면 계약](./contracts/service-screen.md)의 탐색 규칙을 적용한다. 서비스 오리진 안에서는 현재 WebView로 이동하고 외부 HTTP(S) 주소는 브라우저에서 연다.
- [x] T005 `apps/mobile/app/src/main/java/com/wannabeketchup/pomodoro/MainActivity.kt`에 WebView 한 개를 생성하고 시작 주소를 연다. 기존 서비스의 JavaScript, DOM 저장소, 쿠키와 연결을 사용할 수 있도록 설정한다.

## 3단계 · US1 휴대폰에서 가로로 시작하기 (P1)

**독립 검증** 세로로 든 좁은 휴대폰에서 앱을 열고 다시 세로로 돌려도 홈과 방 입장 조작이 가로로 표시된다. `SC-001`의 홈 흐름을 확인한다.

- [x] T006 [US1] `apps/mobile/app/src/test/java/com/wannabeketchup/pomodoro/WindowPolicyTest.kt`에 세로 기준 너비 `869`와 `870 CSS px`의 정책과 기기 밀도에 따른 CSS 픽셀 환산을 검증한다.
- [x] T007 [US1] `apps/mobile/app/src/main/java/com/wannabeketchup/pomodoro/WindowPolicy.kt`에서 [상태 모델](./data-model.md#창-상태)의 **세로 상태의 콘텐츠 너비**, **세로 지원 여부**, **표시 방향**, **방향 요청**을 판정한다. 세로 환경을 기준으로 방향을 정하고 동일한 요청은 반복하지 않는다.
- [x] T008 [US1] `apps/mobile/app/src/main/java/com/wannabeketchup/pomodoro/MainActivity.kt`와 `apps/mobile/app/src/main/AndroidManifest.xml`에서 초기 창 측정과 창 크기·방향 변경을 연결한다. 키보드 영향을 제외한 너비를 사용하고 방향 변경 중 같은 WebView를 유지한다.
- [x] T009 [US1] [실행 및 검증 가이드](./quickstart.md)의 휴대폰 시나리오를 실행하고, 세로로 든 상태에서 가로 홈이 열린 결과와 회전 후 화면을 `apps/mobile/docs/android-webview-landscape/quickstart.md`에 기록한다.

## 4단계 · US2 방에 들어가 가로로 사용하기 (P2)

**독립 검증** 앱 홈에서 키보드로 유효한 초대 코드를 입력해 실제 API로 방에 들어간다. 회전 후 같은 방에서 타이머를 조작한다. `SC-001`의 방 흐름과 `SC-002`·`SC-003`을 확인한다.

- [x] T010 [US2] `apps/mobile/app/src/main/java/com/wannabeketchup/pomodoro/MainActivity.kt`에서 키보드 표시 전후에 입력값과 WebView가 유지되는지 확인하고, 필요한 창·입력 처리를 적용한다. 홈에서 방으로 이동하는 기존 웹 경로를 같은 WebView에서 확인한다.
- [x] T011 [US2] 초대 코드 입력과 입장, 방과 다른 서비스 화면에서의 회전, 타이머 조작 결과를 `apps/mobile/docs/android-webview-landscape/quickstart.md`에 기록한다. 방 입장에서는 실제 API 연결을 확인한다.

## 5단계 · US3 중간 배치를 표시할 수 있으면 세로로 사용하기 (P2)

**독립 검증** 세로 너비가 `870 CSS px`인 창에서는 홈과 방이 중간 배치로 열리고, `869 CSS px`에서는 가로 정책이 적용된다. Android가 좁은 세로 상태를 유지할 때 기존 웹 배치가 표시되고, 창을 넓히거나 돌려도 같은 방에서 타이머가 계속 진행되는지 확인한다. `SC-004`·`SC-005`를 검증한다.

- [x] T015 [US3] `apps/mobile/docs/android-webview-landscape/quickstart.md`에 에뮬레이터의 `869`·`870`·`900 CSS px`와 데스크톱 전환 기준을 검증한 결과를 남긴다. 창 크기나 방향을 바꾸는 동안 같은 방과 타이머가 유지되는지 확인한다.

## 6단계 · 최종 검증과 결과 기록

- [x] T016 `apps/mobile/app/build.gradle.kts`의 단위 테스트·린트·디버그 APK 빌드가 통과하는지 확인하고, 검증한 환경과 결과, 미실행 항목을 `apps/mobile/docs/android-webview-landscape/quickstart.md`에 정리한다. 웹 배치 변경이 있었다면 일반 브라우저 검증 결과도 남긴다.

## 의존성과 실행 순서

```text
T001~T002 프로젝트 초기화
  → T003~T005 공통 WebView
  → T006~T009 US1 · 휴대폰에서 가로 홈 검증
  → T010~T011 US2 · 방 입장과 키보드 검증
  → T015 US3 · 화면 너비 경계와 방 상태 유지 검증
  → T016 최종 검증
```

| 이야기 | 병렬 실행 예시                                                                               |
| ------ | -------------------------------------------------------------------------------------------- |
| US1    | 공통 WebView 완성 후 T006부터 순서대로 진행한다. 창 정책과 Activity 연결은 선후 관계가 있다. |
| US2    | T010에서 입력과 화면 이동을 확인한 뒤 T011에서 같은 기기로 전체 흐름을 검증한다.             |

## 구현 전략

첫 시연 범위는 **US1의 Android 앱 실행과 가로 홈 확인**이다. 에뮬레이터에서 US2의 실제 방 연결과 US3의 창 너비 경계를 차례로 검증한다.

## 후속 작업

- [ ] T017 사용자가 방향 안내 모달 UI를 제공하면 표시·해제 조건과 조작 방식을 명세에 추가하고 구현한다. 가로 전환 요청이 적용되지 않는 좁은 세로 창에서 모달을 확인하고, 창을 돌리거나 넓힌 뒤 같은 방과 진행 중인 타이머가 유지되는지 에뮬레이터에서 검증한다.
