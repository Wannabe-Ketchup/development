# 뽀모도로 Android 앱

앱은 모든 기기에서 양방향 가로 모드를 요청한다. WebView의 사용자 에이전트에 `PomodoroAndroid/1`을 추가한다. 웹은 이 표시가 있으면 좁은 창에서도 가로형 홈과 데스크톱과 같은 방을 사용한다. Android가 방향 요청을 무시하는 경우에도 같은 방에서 조명과 LP를 사용할 수 있다.

## 디렉터리 구조

| 위치                | 역할                                                          |
| ------------------- | ------------------------------------------------------------- |
| `apps/mobile/`      | Gradle Wrapper와 Kotlin Android 앱 프로젝트                   |
| `apps/web/`         | 홈, 뽀모도로 방, 브라우저와 앱에서 재사용하는 웹 화면 및 동작 |
| `apps/api/`         | 타이머, 방 참여 등 서버가 책임지는 동작                       |
| `packages/shared/`  | 웹과 API가 함께 쓰는 타입과 계약                              |
| `apps/mobile/docs/` | 기능 명세와 검증 기준                                         |

`app/src/main/`은 앱 진입점과 방향 설정, `app/src/debug/`는 로컬 연결 설정을 담당한다.

- [코드 컨벤션](../../.claude/rules/mobile-conventions.md)
- [SDD 작업 흐름](./docs/sdd.md)
- [기능 명세 템플릿](./docs/spec-template.md)
- [Android 앱 실행 및 검증](./docs/android-webview-landscape/quickstart.md)
