# 배포와 모니터링

## 서버 구성

서버는 두 대다. staging 서버(zizon-tomato.cloud)는 staging 배포 환경이면서 모니터링 서버를 겸해 Prometheus, Loki, Grafana가 이곳에만 있다. 운영 서버(wannabe-ketchup.com)에는 앱과 nginx, 로그를 보내는 Promtail, 서버 메트릭을 내보내는 node exporter만 둔다.

| 서버       | 저장소 위치             | 컨테이너                                                        |
| ---------- | ----------------------- | --------------------------------------------------------------- |
| staging    | `staging/` 아래 설정    | nest, nginx, prometheus, loki, promtail, grafana, node-exporter |
| production | `production/` 아래 전부 | nest, nginx, promtail, node-exporter                            |

compose 파일은 두 개로 나뉜다. `app-compose.yml`은 Nest 하나이고 GitHub Actions가 배포할 때마다 갱신한다. `infra-compose.yml`은 nginx와 모니터링 구성요소이며 자동 배포에 포함되지 않아 서버에서 직접 반영한다. infra가 `ketchup-network`를 만들고 app이 그 네트워크에 붙으므로 서버를 처음 띄울 때는 infra를 먼저 올린다. 두 파일이 같은 디렉터리에 있어 compose는 둘을 한 프로젝트로 보고, infra를 실행할 때 nest를 "orphan container"라고 경고한다. 이 경고는 무시하며, `--remove-orphans`를 붙이면 nest가 삭제되므로 쓰지 않는다.

## 자동 배포 흐름

staging 브랜치에 push하면 `Deploy Staging` 워크플로가 lint, build, test를 거친 뒤 API 이미지를 빌드해 `ghcr.io/wannabe-ketchup/pomodoro-api:<커밋 SHA>`와 `:staging` 태그로 올리고, staging 서버의 `APP_DIR/app-compose.yml`에 `staging/app-compose.yml`을 복사한 뒤 새 이미지로 Nest를 다시 띄우고 web 빌드 결과를 복사한다.

staging을 main에 머지하면 `Deploy Production` 워크플로가 같은 검증을 거친다. 이미지는 새로 빌드하지 않고 staging에서 이미 검증한 이미지를 재사용한다. main의 머지 커밋은 두 번째 부모가 staging의 마지막 커밋이므로, 그 커밋과 머지 커밋의 코드가 완전히 같고 그 SHA의 이미지가 GHCR에 있으면 같은 이미지에 `:<머지 커밋 SHA>`와 `:production` 태그만 더한다. main에 staging에 없는 커밋이 섞여 코드가 다르거나 staging 이미지 빌드가 아직 끝나지 않았다면 main 코드로 새로 빌드한다. 어느 경우든 운영에는 main 코드와 같은 이미지가 올라간다.

이미지에는 환경별 설정이 들어가지 않는다. `SESSION_SECRET`, `AWS_*`, `CDN_DOMAIN`, `FEEDBACK_MAIL_*` 같은 값은 컨테이너가 시작할 때 각 서버의 `.env`에서 읽기 때문에 같은 이미지가 staging과 운영에서 각자의 설정으로 동작한다. 따라서 `.env`가 잘못돼 배포가 실패하면 다시 빌드해도 소용없고, 서버의 `.env`를 고친 뒤 워크플로를 다시 실행해야 한다.

디스코드 방 생성 알림은 `NODE_ENV`가 `production`이고 `.env`에 `DISCORD_WEBHOOK_URL`이 있을 때만 보낸다. 운영 서버 `.env`에 이 값을 넣는다. 세션 쿠키의 `secure`는 `NODE_ENV`가 `dev`가 아니면 켜진다.

배포 단계에서는 `production/app-compose.yml`을 운영 서버 `APP_DIR`에 복사하고 `TAG=<커밋 SHA>`로 이미지를 받아 Nest를 다시 띄운다. 헬스체크가 통과할 때까지 기다린 뒤 서버 안에서 `/health`가 200인지 한 번 더 확인하며, 실패하면 Nest 로그 50줄을 남기고 워크플로를 실패로 끝낸다. 이 경우 web 빌드는 복사하지 않는다. 마지막으로 web 빌드 결과를 `WEB_DIR`에 덮어쓴다.

세션과 방 상태는 Nest 메모리에 있으므로 배포나 롤백으로 Nest가 다시 뜨면 진행 중인 방과 로그인 세션이 초기화된다.

## 롤백

운영에 올린 버전에 문제가 있으면 GitHub Actions에서 이전 버전으로 되돌린다. 저장소의 Actions 탭에서 `Deploy Production`을 고르고 `Run workflow`를 누른 뒤, 브랜치는 main 그대로 두고 `sha` 칸에 되돌릴 커밋 SHA 40자 전체를 넣어 실행한다. 되돌릴 SHA는 Actions의 `Deploy Production` 실행 목록에서 마지막으로 정상이던 실행의 커밋을 열어 복사하거나, `git log --first-parent --format='%H %s' upstream/main`으로 찾는다.

롤백 실행은 lint와 test를 건너뛰고 해당 커밋의 web을 다시 빌드한다. 그 SHA의 이미지가 GHCR에 있는지 확인한 뒤 `:production` 태그를 그 이미지로 옮기고, 평소 배포와 같은 방식으로 Nest와 web을 그 버전으로 되돌린다. 운영에 한 번 배포됐던 main 커밋은 이미지가 항상 남아 있으므로 그 SHA를 쓰면 된다. 이미지가 없는 SHA를 넣으면 배포 전에 실패한다.

롤백은 서버만 되돌리고 main 브랜치는 그대로 둔다. 다음에 main에 머지하면 그 시점의 main이 다시 배포되므로, 롤백한 뒤에는 문제 커밋을 revert하거나 고친 PR을 staging에서 검증하고 main에 머지해야 한다.

GitHub Actions를 쓸 수 없는 급한 상황이면 운영 서버에 접속해 `APP_DIR`에서 `TAG=<되돌릴 SHA> docker compose -f app-compose.yml up -d --wait`를 실행하면 API만 즉시 되돌아간다. web은 되돌아가지 않으므로 Actions를 쓸 수 있게 되면 위 방법으로 다시 롤백해 둘을 맞춘다.

롤백은 `app-compose.yml`로 띄우는 Nest와 web만 대상이다. nginx, Promtail, Loki, Prometheus 설정은 git에서 이전 파일을 꺼내 서버에서 직접 되돌린다.

## 모니터링

메트릭은 staging Prometheus가 15초마다 가져간다. staging Nest는 도커 네트워크 안에서 `nest:3000/metrics`로, 운영 Nest는 `https://wannabe-ketchup.com/api/metrics`로 수집한다. 운영 nginx는 이 경로를 staging 서버 IP에만 열고 다른 곳에서 오면 403을 돌려준다. 운영 데이터에는 `env="production"`, staging 데이터에는 `env="staging"` 라벨이 붙고, Grafana의 API와 Nest Runtime 대시보드 상단 `환경` 변수로 둘을 고른다.

운영 서버 전체의 메모리·스왑·CPU·디스크는 node exporter 컨테이너가 내보내고, staging Prometheus가 `https://wannabe-ketchup.com/api/node-metrics`로 수집한다(`job="node"`). 이 경로도 운영 nginx가 staging 서버 IP에만 연다. node exporter는 포트를 열지 않고, 서버 파일을 읽기 전용으로 붙여 컨테이너가 아니라 서버 전체 값을 읽는다. 메모리를 아끼려고 필요한 수집기만 켜고 `mem_limit`을 32MB로 둔다. 스왑 사용량은 한 번 늘면 잘 줄지 않으니, 지금 느려지고 있는지는 스왑 쓰기·읽기로 본다.

모니터링 서버인 staging 서버도 같은 node exporter로 수집한다(`job="node"`, `env="staging"`). 같은 도커 네트워크라 staging Prometheus가 `node-exporter:9100`에서 바로 가져가고, 포트나 nginx 경로를 열지 않는다. Grafana 자신의 메모리와 알림 검사 상태도 `grafana:3000/metrics`에서 수집한다(`job="grafana"`). Grafana는 값을 약 5,700개 내보내므로 staging 서버 메모리를 아끼려고 메모리(`process_resident_memory_bytes`, `go_memstats_heap_inuse_bytes`), CPU, 건너뛴 알림 검사 수(`grafana_alerting_schedule_rule_evaluations_missed_total`), 알림 검사 시간만 저장한다. 건너뛴 알림 검사 수는 한 번이라도 건너뛰어야 생기므로 평소에는 조회 결과가 비어 있다. 알림 규칙과 Server 대시보드는 `env="production"`으로 고정돼 있어 staging 값은 섞이지 않고, Explore에서 `{env="staging", job="node"}`나 `{job="grafana"}`로 본다. 2026-11-30에 Grafana가 `mem_limit`(384MB)에 걸려 스왑을 약 400MB 쓰며 10분 남짓 응답하지 않았고, 그동안 알림 검사 일부를 건너뛰었다. 커널 로그로는 그 전에도 세 번(11-09, 11-14, 11-23) 강제 종료된 뒤 자동으로 다시 떴다. 이때 staging 서버와 Grafana는 수집하지 않아 서버에 들어가야만 원인을 볼 수 있었으므로 수집을 추가했다. Grafana `/metrics`와 플러그인별 `/metrics/plugins/<id>`는 로그인 없이 열리므로 staging nginx가 밖에서 오는 `/metrics` 아래 요청에 404를 돌려준다.

Grafana는 `mem_limit` 384MB에, docker 기본값으로 스왑도 384MB까지 쓴다. 수집을 시작한 뒤에도 2026-12-02에 두 번 더 강제 종료됐다. 쓰지 않을 때는 heap이 약 150MB로 돌아와 새는 것은 아니고, 조회가 몰릴 때 튄다. 조회 응답은 가장 큰 것도 48KB여서 데이터 양이 아니라 횟수가 문제였다. 두 번 모두 API 대시보드를 5초 새로고침으로 보던 때였는데, 이 대시보드는 새로고침 한 번에 조회가 12개라 탭 하나가 1분에 144번 조회한다. 그래서 `staging/infra-compose.yml`에서 세 가지를 건다.

- 새로고침 최소 간격을 30초로 막는다(`GF_DASHBOARDS_MIN_REFRESH_INTERVAL`). 저장소 대시보드 기본값이 30초라 이보다 짧게만 못 고른다.
- `GOMEMLIMIT=300MiB`로 Go가 한도 가까이에서 메모리를 더 자주 치우게 한다. 같은 한도 안에 플러그인 프로세스와 파일 캐시도 들어가므로 384MB보다 낮게 잡았다. 플러그인 프로세스는 Grafana의 환경 변수를 물려받지 않아 이 값은 Grafana 본체에만 걸린다.
- 쓰지 않는 데이터 연결·앱 플러그인은 `GF_PLUGINS_DISABLE_PLUGINS`로 아예 읽지 않는다. 데이터 연결 플러그인은 하나에 약 4MB씩 따로 떠 같은 한도를 나눠 썼다. 새 데이터 소스나 앱이 필요하면 이 목록에서 뺀다. 시작할 때마다 기본 앱을 다시 받거나 업데이트하지 않게 `GF_PLUGINS_PREINSTALL_DISABLED`도 켠다.

주기적 재시작은 하지 않는다. 새는 것이 아니라 조회가 몰릴 때 튀는 것이라 재시작으로는 막지 못하고, 재시작하는 동안 알림 검사가 멈춘다. 이렇게 해도 강제 종료되거나 스왑 때문에 멈추면 staging 서버를 늘린다.

로그는 각 서버의 Promtail이 Nest 로그 파일(`logs/*.log`)을 읽어 staging Loki로 보낸다. staging Promtail은 도커 네트워크 안에서 `loki:3100`으로 바로 보내고, 운영 Promtail은 staging nginx를 거친다. staging nginx는 `/loki/api/v1/push` 한 경로만 운영 서버 IP에 열며, Loki의 조회 API는 밖으로 열지 않는다. 메트릭과 같이 운영 로그에는 `env="production"`, staging 로그에는 `env="staging"` 라벨이 붙는다. Promtail은 어디까지 보냈는지 기록해 두므로 재시작해도 이어서 보내고, Loki가 잠시 멈추면 재시도한다. 원본 로그 파일은 각 서버에 30일 동안 남는다. Grafana에서는 Explore에서 Loki를 고르고 `{env="production", job="nest"}`처럼 조회하며, `level`은 라벨로, `traceId`는 `trace_id` structured metadata로 들어 있어 `{env="production"} | trace_id="<값>"`으로 한 요청의 로그를 모아 볼 수 있다. 평소에는 Logs 대시보드에서 레벨별 로그 수와 에러 로그를 보고, 상단 `env` 변수로 환경을 고른 뒤 `레벨`·`traceId`·`검색어` 변수로 전체 로그를 거른다. 로그를 펼쳐 `trace_id`의 "이 요청의 로그 보기"를 누르면 그 요청의 로그만 남는다. 이 링크는 `staging/grafana/provisioning/datasources/datasource.yml`의 Loki `derivedFields`에 정의돼 있어, 대시보드와 함께 이 파일도 서버에 반영해야 한다. nginx 로그는 Loki로 보내지 않는다.

메트릭과 로그는 모두 90일 동안 보관한다. Prometheus는 90일 전이라도 3GB를 넘으면 오래된 데이터부터 지운다. Loki는 용량 기준 삭제가 없으므로 staging 디스크 사용량(`df -h`)을 가끔 확인한다. Grafana는 `https://monitoring.zizon-tomato.cloud`로 접속하며, staging nginx가 같은 서버의 Grafana로 넘긴다. 회원가입은 막혀 있고 `grafana/.env`의 관리자 비밀번호로 로그인한다.

운영 서버 알림은 Grafana가 디스코드 채널 하나로 보낸다. 규칙은 `staging/grafana/provisioning/alerting/`에 파일로 있고, Grafana 화면에서는 고칠 수 없다. 디스코드 webhook 주소는 알면 누구나 채널에 글을 쓸 수 있으므로 저장소에 두지 않고 staging 서버의 `grafana/.env`에 `DISCORD_WEBHOOK_URL`로 넣는다. 이 값이 비어 있으면 Grafana가 알림 설정을 읽지 못해 시작하지 않는다. 로컬에서는 가짜 주소를 넣는다. 로컬 Prometheus는 운영 서버를 수집하지 못해(운영 nginx가 staging IP에만 연다) 서버 응답 없음이 울리므로, 진짜 주소를 넣으면 팀 채널로 간다. 알림 메시지에는 지금 값과 할 일이 함께 온다. 메시지 형식은 `templates.yml`에 있다. 울릴 때는 summary, 할 일, 알림 링크를 보내고, 해결됐을 때는 알림 이름과 울린 시각부터 해결된 시각까지만 보낸다. Grafana 기본 형식은 해결 메시지에도 울릴 때의 summary("느려지는 중입니다" 등)를 그대로 붙여서 바꿨다. 해결 메시지는 Grafana가 최대 5분씩 모아 보내므로 실제로 해결된 때보다 늦게 올 수 있다. 해결 시각은 메시지에 적힌 시각으로 본다.

| 알림                | 조건                                                    | 확인 간격 |
| ------------------- | ------------------------------------------------------- | --------- |
| 서버 응답 없음      | `up{job="nest",env="production"}`이 30초 넘게 0         | 10초      |
| 동시 접속 상한 임박 | SSE 연결 1900 이상 (nginx가 2000부터 거절)              | 10초      |
| 서버 느려짐         | 이벤트 루프 지연 p99가 1분 넘게 100ms 초과              | 10초      |
| 증설 준비           | 하루 최대 SSE 연결 1400 이상                            | 1시간     |
| 스왑 읽기 지속      | 스왑 읽기 2분 평균이 1분 넘게 초당 25페이지(100KB) 초과 | 10초      |
| OOM 종료            | 최근 5분 안에 메모리 부족으로 강제 종료 1번 이상        | 10초      |
| node exporter 멈춤  | nest는 수집되는데 node exporter `up`이 2분 넘게 0       | 10초      |

서버가 죽으면 나머지 알림은 값이 없어지는데, 이때는 직전 상태를 유지하고 서버 응답 없음 하나만 울린다. 알림은 조건이 풀리면 해제 메시지와 함께 저절로 꺼지고, 계속 울리는 동안에는 4시간마다 다시 보낸다. 증설 준비는 한 번 넘으면 하루 동안 울린 상태로 남으므로 하루에 한 번만 다시 보낸다. 동시 접속 상한 임박과 증설 준비 기준은 운영 nginx의 SSE 상한 2000에서 정했으므로, 상한을 바꾸면 두 기준도 함께 바꾼다. 운영 서버에서 부하 테스트를 할 때는 미리 Grafana의 Alerting > Silences에서 `env=production`으로 테스트 시간 동안 알림을 끈다.

메모리·스왑 알림 세 개는 `server-rules.yml`에 따로 있다. 스왑 읽기 기준은 2026-11-11 운영 부하 테스트의 2분 평균에서 정했다. 2000명에 1000명이 더 몰려도 최대 58KB/초였고, 3000명에 이벤트 초당 10개일 때는 124에서 164KB/초가 이어지며 p99가 1초에서 2초로 튀었고, 서버가 멈췄을 때는 1000KB/초를 넘었다. node exporter는 페이지 수로 세므로 운영 서버 페이지 크기(4KB)로 나눠 초당 25페이지로 적었다. 스왑 쓰기는 보지 않는다. 쓰기는 안 쓰는 메모리를 디스크로 치우는 것이라 사람이 몰릴 때 정상에서도 튀고, 느려지는 건 필요한 메모리를 다시 읽어 올 때다. 운영 서버의 우분투 자동 업데이트(목록 받기 `apt-daily`, 보안 업데이트 설치 `apt-daily-upgrade`)는 한 번에 메모리를 최대 약 340MB 써서 이 알림을 울릴 수 있다. 2026-11-17 21:15에 처음 울렸는데, 16초짜리 작업이 2분 평균에 약 2분 동안 남아 "1분 넘게"를 넘었다. 우분투 기본값은 하루 중 아무 때나(설치는 한국 시간 오후 3시에서 4시 사이) 돌아서 사용자가 많은 시간에 서버를 느리게 할 수 있다. 그래서 운영 서버에서 두 작업이 한국 시간 새벽 4시에서 5시 사이에만 돌게 했고(아래 운영 서버 처음 설정), 알림의 할 일에 "해결 시각이 새벽 4시에서 5시 15분 사이면 넘어간다"를 적었다. 5시 15분은 설치가 5시 전에 시작하고 2분 평균에 2분쯤 남는 것을 감안한 값이다. 지속 시간을 늘리거나 그 시간에 알림을 끄는 방법은 쓰지 않았다. 테스트에서 경고 구간이 1분 반 이어진 뒤 서버가 멈췄으므로 2분 이상으로 늘리면 멈추기 전에 울리지 못하고, 알림을 끄면 그 시간에 생긴 진짜 문제를 놓친다. OOM 종료는 nest가 몇 초 만에 다시 떠서 서버 응답 없음이 울리지 않을 수 있으므로 따로 알린다. nest가 강제 종료됐다면 진행 중이던 방과 로그인 세션이 초기화된 것이다. 이 값은 컨테이너가 `mem_limit`에 걸려 꺼진 것도 센다. node exporter 멈춤은 그동안 스왑·OOM 알림이 값을 보지 못하므로 알리며, 서버 전체가 죽어 nest도 수집되지 않을 때는 울리지 않는다. 알림 그룹의 확인 간격은 10초의 배수여야 한다. 그렇지 않으면 Grafana가 알림 파일을 읽지 못해 시작하지 않는다.

처음 반영할 때는 `.env`에 값을 먼저 넣고 파일을 복사한다. 알림 파일을 바꾸면 서버에 복사한 뒤 `docker compose -f infra-compose.yml restart grafana`로 다시 읽힌다. `grafana/.env`를 바꿨을 때는 `restart`로는 반영되지 않으므로 `docker compose -f infra-compose.yml up -d --force-recreate grafana`로 컨테이너를 다시 만든다.

node exporter 수집은 두 서버에 나눠 반영하며 운영을 먼저 한다. staging Prometheus가 먼저 수집을 시작하면 운영 nginx에 경로가 없어 수집이 실패하는데 nest는 수집되므로, node exporter 멈춤이 2분 뒤 울린다. 운영을 먼저 올리면 staging이 아직 수집하지 않을 뿐 아무 영향이 없다. 운영 안에서는 순서가 상관없다. nginx는 node-exporter 컨테이너가 없어도 뜬다(이 경로만 502). 운영 서버에는 `production/infra-compose.yml`과 `production/nginx/nginx.conf`를 복사하고 `docker compose -f infra-compose.yml up -d node-exporter`로 띄운 뒤, 위 nginx 반영 순서대로 `nginx -t`와 reload를 한다. staging 서버에는 저장소의 `staging/` 아래 `prometheus/prometheus.yml`, `grafana/dashboards/server.json`, `grafana/provisioning/alerting/`을 복사하고 `docker compose -f infra-compose.yml restart prometheus grafana`로 다시 읽힌다.

staging 서버 수집과 Grafana `/metrics` 차단은 staging 서버에만 반영한다. 저장소의 `staging/` 아래 `infra-compose.yml`, `prometheus/prometheus.yml`, `nginx/nginx.conf`를 복사하고, `docker compose -f infra-compose.yml up -d node-exporter`로 띄운 뒤 `docker compose -f infra-compose.yml restart prometheus`로 수집 대상을 다시 읽히고, "검색 노출과 캐시"의 nginx 반영 순서대로 `nginx -t`와 reload를 한다(`nginx.conf`는 `cp`로 덮어쓴다). 알림 규칙이 모두 `env="production"`만 보므로 순서가 바뀌어도 알림은 울리지 않는다.

Grafana 메모리 설정은 compose의 환경 변수라 staging 서버에 `infra-compose.yml`만 복사하고 `docker compose -f infra-compose.yml up -d grafana`로 컨테이너를 다시 만든다. `restart`로는 반영되지 않는다. 다시 뜨는 30초쯤 동안 알림 검사가 멈춘다. 반영 뒤 `docker top grafana`에 플러그인 프로세스(`gpx_`)가 Prometheus와 Loki 두 개만 있는지 확인한다.

## 매일 방 요약

매일 아침 어제 방이 어떻게 쓰였는지 요약해 팀 디스코드 채널로 보낸다. staging 서버의 cron이 09:00(KST)에 `apps/usage-report` 이미지를 컨테이너로 한 번 실행하고, 컨테이너는 운영 Loki(`env="production"`) 로그를 읽어 계산한 뒤 디스코드 webhook으로 보내고 끝난다. 계속 떠 있는 서비스가 아니고 숫자를 저장하지도 않는다. 지표와 메시지 정의는 `docs/analytics/room-daily-summary.md`에 있다.

### 배포 방식

`Deploy Staging` 워크플로가 API 이미지와 별도로 `ghcr.io/wannabe-ketchup/pomodoro-usage-report:<커밋 SHA>`와 `:staging` 태그를 빌드해 올린다. 배포 단계에서는 `staging/usage-report/run.sh`를 staging 서버의 `APP_DIR/usage-report/`에 복사하고(실행 권한을 켠다) `:staging` 이미지를 받아 둔다. cron이 쓰는 건 `:staging` 이미지이므로 staging 브랜치에 push할 때마다 다음 실행부터 새 버전이 쓰인다. 운영 서버에는 아무것도 배포하지 않는다. 이미지에는 설정이 없고 값은 서버의 `usage-report/.env`에서 읽는다.

### 처음 한 번 할 일

1. 요약을 받을 디스코드 채널을 만들고 webhook 주소를 발급한다. 알림 채널(Grafana, 방 생성 알림)과 섞이지 않게 요약 전용 채널을 쓴다. 주소를 알면 누구나 채널에 글을 쓸 수 있으므로 저장소에 두지 않는다.
2. staging 서버에서 `APP_DIR/usage-report/.env`를 만든다. 저장소의 `staging/usage-report/.env.example`을 참고해 `DAILY_SUMMARY_DISCORD_WEBHOOK_URL`에 1의 주소를 넣고, `LOKI_URL`은 기본값(`http://loki:3100`)을 쓴다. 파일 권한은 `chmod 600 usage-report/.env`로 좁힌다.
3. 서버 시간대를 `date`로 확인한다. cron은 서버 시간대로 돌기 때문에 09:00(KST)에 맞는 시각이 다르다.
4. `crontab -e`로 등록한다. 결과 한 줄은 `run.log`에 쌓인다(날짜와 성공·실패 이유만 찍히고 로그 원문, ID, 주소는 찍히지 않는다).

   서버 시간대가 UTC이면 00:00에 돌린다.

   ```cron
   0 0 * * * /home/ubuntu/wannabe-ketchup/usage-report/run.sh >> /home/ubuntu/wannabe-ketchup/usage-report/run.log 2>&1
   ```

   서버 시간대가 KST이면 09:00에 돌린다.

   ```cron
   0 9 * * * /home/ubuntu/wannabe-ketchup/usage-report/run.sh >> /home/ubuntu/wannabe-ketchup/usage-report/run.log 2>&1
   ```

5. 등록 전에 한 번 직접 실행해 본다(아래 수동 실행). 처음 받은 메시지가 휴대폰과 PC 디스코드에서 깨지지 않고 보이는지 확인한다.

### 수동 실행

대상 날짜를 지정해 다시 보낼 수 있다. 날짜를 주지 않으면 실행 시각 기준 KST 어제다.

```bash
cd /home/ubuntu/wannabe-ketchup
usage-report/run.sh --date 2026-12-03
```

저장소가 없어 "이미 보냈나"를 기억하지 않으므로 같은 날짜를 다시 실행하면 같은 요약이 한 번 더 간다. 놓친 날은 자동으로 채우지 않으니 필요하면 날짜를 지정해 실행한다. 이미 실행 중이면 `flock`이 겹쳐 돌지 않게 바로 끝낸다.

### 결과 확인

- 성공하면 요약 채널에 `🍅 12/3(목) 어제 방 요약` 메시지가 온다.
- 요약을 만들지 못하면(Loki 조회 실패, 어제 로그가 하나도 없음, 로그 형식이 바뀜) 채널에 `⚠️ 12/3(목) 방 요약을 만들지 못했어요 (이유)` 한 줄이 오고 종료 코드는 1이다. `usage-report/run.log`에도 같은 이유가 남는다.
- 디스코드로도 보내지 못한 경우(webhook 오류 등)는 채널에 아무것도 오지 않으므로 `run.log`로 확인한다. 아침에 메시지가 없으면 `run.log`부터 본다.
- 로그 문구를 바꾸는 작업에서는 요약이 읽는 문구도 함께 확인한다(`apps/usage-report/src/domain/room-log-event.ts`). 서버 재시작은 운영 로그의 `Nest application successfully started`로 알아내며, Grafana Explore에서 `{env="production"} |= "Nest application successfully started"`로 보인다.
- 지난주와의 비교는 지난주 그날이 방 로그 시작(2026-12-02 10:27 KST) 뒤이고 그날 로그가 있을 때부터 붙는다. 첫 비교는 12/10 요약이다.

## 검색 노출과 캐시

검색에 나오는 페이지는 운영의 메인(`/`) 하나다. web 빌드의 `index.html`에 title, description, canonical, 공유 미리보기(OG, 이미지 `public/og-image.jpg`), JSON-LD가 있고 `robots.txt`와 `sitemap.xml`이 함께 배포된다. 메인이 아닌 주소(방 링크, 없는 페이지)는 앱이 처음 그릴 때 `<meta name="robots" content="noindex">`를 넣어 검색에서 뺀다. 화면 크기 안내가 나오는 경우도 같다. nginx는 모든 화면 주소에 `index.html`을 200으로 돌려주므로 없는 페이지도 HTTP 상태는 200이다.

카카오톡 등은 한 번 가져간 공유 카드를 캐시한다. OG 이미지를 바꿀 때는 파일 이름을 바꾸고 `index.html`의 `og:image`와 JSON-LD `image`를 함께 고치거나, 카카오 공유 디버거에서 캐시를 지운다.

staging은 운영과 같은 빌드를 쓰므로 nginx에서 검색을 막는다. 모든 응답에 `X-Robots-Tag: noindex, nofollow`를 붙이고, `robots.txt`는 전체 차단으로 바꿔 돌려주며, `sitemap.xml`은 404다. nginx는 location에 `add_header`가 하나라도 있으면 server의 `add_header`를 물려받지 않으므로, staging에서 헤더를 다는 location을 추가할 때는 `X-Robots-Tag`도 함께 적는다.

두 서버 모두 `/assets/` 빌드 파일은 1년 동안 캐시하게 하고(`immutable`), 그 밖의 응답(`index.html`, `public` 파일, 화면 주소)은 매번 서버에 확인하게 한다(`no-cache`). 빌드 파일은 이름에 해시가 있어 배포하면 새 이름이 되고, `index.html`은 매번 확인하므로 배포 직후에도 새 버전을 받는다.

nginx 설정은 자동 배포되지 않는다. 설정 파일을 서버에 복사한 뒤 `docker exec nginx nginx -t`로 문법을 확인하고 `docker exec nginx nginx -s reload`로 반영한다. `infra-compose.yml`은 `nginx.conf` 파일 하나를 컨테이너에 마운트하므로, 서버에서 파일을 `mv`로 바꾸거나 새 파일로 저장하는 편집기로 고치면 컨테이너는 옛 파일을 계속 본다. 이때는 `cp`로 덮어쓰거나 `docker compose -f infra-compose.yml restart nginx`로 다시 읽힌다. staging에 먼저 반영해 확인한 뒤 운영에 반영한다. 반영 후 아래를 확인한다.

| 요청                                           | 운영                                                 | staging                                                           |
| ---------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------- |
| `curl -sI https://<도메인>/`                   | 200, `cache-control: no-cache`, `x-robots-tag` 없음  | 200, `cache-control: no-cache`, `x-robots-tag: noindex, nofollow` |
| `curl -sI https://<도메인>/assets/<빌드 파일>` | `cache-control: public, max-age=31536000, immutable` | 같음 + `x-robots-tag`                                             |
| `curl -sI https://<도메인>/og-image.jpg`       | 200, `content-type: image/jpeg`                      | 같음 + `x-robots-tag`                                             |
| `curl -s https://<도메인>/robots.txt`          | `Allow: /`와 `Sitemap:`                              | `Disallow: /`                                                     |
| `curl -sI https://<도메인>/sitemap.xml`        | 200                                                  | 404                                                               |
| `curl -sI https://<도메인>/api/health`         | 기존과 같음                                          | 기존과 같음 + `x-robots-tag`                                      |

방 링크가 검색에서 빠지는지는 브라우저 개발자 도구에서 `/pomodoro/<아무 값>`을 열고 `<head>`에 `<meta name="robots" content="noindex">`가 있는지로 확인한다. 공유 카드는 운영 배포 후 카카오 공유 디버거와 X·슬랙에 링크를 붙여 확인한다.

## 공지

업데이트·점검 공지는 배포 없이 각 서버의 `/home/ubuntu/wannabe-ketchup/notice/notice.json`을 고쳐 올린다(`docs/domain/notice.md`). nginx가 이 파일을 `/notice.json`으로 `no-cache`와 함께 내주므로, 고치면 사용자가 다음에 페이지를 열 때 바로 보인다. 웹 빌드의 `dist` 밖에 두는 이유는 배포가 `dist`를 덮어쓰기 때문이다. 같은 이유로 공지를 `apps/web/public`에 넣지 않는다. 넣으면 공지를 바꿀 때마다 배포해야 한다.

```json
{
  "title": "점검 안내",
  "body": "12월 10일 02:00~04:00에 서버 점검이 있어요.\n점검 중에는 방에 들어갈 수 없어요."
}
```

- `title`과 `body`는 비어 있지 않은 문자열이어야 한다. 파일이 없거나 형식이 틀리면 화면은 공지가 없는 것으로 보고 아무것도 띄우지 않는다.
- 본문은 글만 쓴다. `\n`은 줄바꿈으로 보이고, HTML을 넣어도 글자로 보인다.
- id는 적지 않는다. 화면이 제목+본문의 해시로 공지를 구분하므로, 한 글자라도 고치면 "다시 보지 않기"로 닫은 사용자에게도 다시 뜬다. 오타 수정도 마찬가지다.

공지는 staging에 먼저 올려 `https://zizon-tomato.cloud`에서 모달을 확인한 뒤, 같은 파일을 운영 서버의 같은 경로에 복사한다. 공지를 내릴 때는 두 서버에서 파일을 지운다. 올리거나 내린 뒤 아래로 확인한다.

```bash
curl -s https://<도메인>/notice.json                  # 올린 내용이 나와야 한다
curl -sI https://<도메인>/notice.json | grep -i cache  # cache-control: no-cache
curl -sI https://<도메인>/notice.json | head -n 1      # 내린 뒤에는 404
```

처음 한 번은 서버마다 공지 경로를 반영한다. nginx 컨테이너에는 `dist`만 마운트돼 있어 `notice/` 폴더 마운트가 `infra-compose.yml`에 추가됐다. 마운트는 파일이 아니라 폴더다. 파일 하나만 마운트하면 새 파일로 바꿔 저장하는 편집기로 고쳤을 때 컨테이너가 옛 파일을 계속 보기 때문이다(위 `nginx.conf`와 같은 문제). 반영 순서는 다음과 같다.

1. 서버에서 `mkdir -p /home/ubuntu/wannabe-ketchup/notice`로 폴더를 만든다. 폴더가 없을 때 Docker가 대신 만들면 소유자가 root가 된다.
2. 저장소의 `infra-compose.yml`과 `nginx/nginx.conf`를 서버에 복사한다(`nginx.conf`는 `cp`로 덮어쓴다).
3. 마운트가 바뀌었으므로 reload나 restart로는 반영되지 않는다. `docker compose -f infra-compose.yml up -d --force-recreate nginx`로 nginx를 다시 만든다. 몇 초 동안 사이트가 끊긴다.
4. 공지 파일이 없는 상태에서 `curl -sI https://<도메인>/notice.json`이 404이고 `/`와 `/api/health`가 기존과 같은지 확인한다.

staging에 먼저 반영해 확인한 뒤 운영에 반영한다.

## 개인정보처리방침

처리방침은 web 빌드에 `public/privacy.html`로 함께 배포된다(`docs/domain/privacy.md`). `try_files $uri`가 파일을 먼저 잡고 `no-cache`라 배포하면 바로 반영된다. 파일이 빠지면 SPA fallback이 홈을 200으로 돌려줘서 모를 수 있으므로 배포 후 본문이 나오는지 확인한다.

```bash
curl -s https://wannabe-ketchup.com/privacy.html | grep "개인정보처리방침"
curl -s https://wannabe-ketchup.com/privacy.html | grep -c "{{"   # 0이어야 한다(채우지 않은 자리 없음)
```

Google 인증 플랫폼의 브랜딩에는 홈페이지 `https://wannabe-ketchup.com`, 개인정보처리방침 `https://wannabe-ketchup.com/privacy.html`을 넣는다. staging은 `noindex`라 넣지 않는다.

nginx 접근 로그(`APP_DIR/nginx/logs`)는 처리방침의 보관 기간에 맞춰 90일만 남긴다. logrotate는 호스트에서 돌고 nginx는 컨테이너라, 파일을 나눈 뒤 `docker kill --signal=USR1 nginx`로 로그 파일을 다시 열게 한다(서비스 중단 없음). 운영·staging 서버 모두 `production/logrotate/nginx`의 `APP_DIR`을 서버의 실제 경로로 바꿔 `/etc/logrotate.d/nginx-app`에 두고 시험한다.

```bash
sudo logrotate -d /etc/logrotate.d/nginx-app   # 설정만 점검(파일은 건드리지 않음)
sudo logrotate -f /etc/logrotate.d/nginx-app   # 실제로 한 번 나눠 본다
ls -l APP_DIR/nginx/logs                        # access.log-<날짜> 가 생기고 새 access.log 가 있어야 한다
curl -s -o /dev/null https://<도메인>/ && tail -n 1 APP_DIR/nginx/logs/access.log   # 새 파일에 방금 요청이 써져야 한다
```

처음 적용할 때 그동안 쌓인 기록은 첫 로테이트 파일(`access.log-<날짜>`) 하나로 묶인다. logrotate는 이 파일을 만든 날로부터 90일 동안 남기므로, 그 안의 오래된 줄은 90일을 넘겨 남는다. 그래서 첫 파일의 맨 앞 줄(`head -n 1`) 날짜가 90일이 되기 전에 이 파일을 직접 지운다(`sudo rm`). `error.log`도 같다.

## 인증서

두 서버 모두 certbot `--standalone`으로 Let's Encrypt 인증서를 받는다. staging 인증서 하나(`/etc/letsencrypt/live/zizon-tomato.cloud/`)에 `zizon-tomato.cloud`와 `monitoring.zizon-tomato.cloud`가 함께 들어 있다. standalone 방식은 발급·갱신 때 certbot이 80번 포트를 직접 열어야 하는데, 평소에는 nginx 컨테이너가 80번을 쓰고 있다. 그래서 발급할 때 `--pre-hook "docker stop nginx" --post-hook "docker start nginx"`를 함께 넘겨 renewal 설정에 저장해 두고, 자동 갱신 때도 nginx를 잠깐 내렸다가 올리게 한다. 갱신 중 몇 초 동안 사이트가 끊긴다. 훅이 저장됐는지는 `/etc/letsencrypt/renewal/<도메인>.conf`의 `pre_hook`, `post_hook` 줄로 확인하고, `sudo certbot renew --dry-run`으로 갱신을 미리 시험한다.

## 서버 IP

두 서버는 서로의 공인 IP만 허용한다. IP는 각 서버의 nginx 설정에 직접 적는다. staging의 `staging/nginx/nginx.conf`에는 운영 서버 IP가 Loki 수신 경로의 `allow`로, 운영의 `production/nginx/nginx.conf`에는 staging 서버 IP가 `/api/metrics`와 `/api/node-metrics`의 `allow`로 들어 있다.

두 서버 모두 Elastic IP가 아니어서 인스턴스를 중지했다가 시작하면 공인 IP가 바뀐다. 재부팅으로는 바뀌지 않는다. IP가 바뀌면 그 서버 도메인의 DNS A 레코드를 고치고, 상대 서버 nginx 설정의 `allow` IP를 바꿔 커밋한 뒤 그 파일을 상대 서버에 복사하고 `docker exec nginx nginx -s reload`로 반영한다.

## 처음 설정

### GitHub

저장소 Settings의 Environments에 `production`을 만들고 secrets로 `SSH_HOST`, `SSH_USER`, `SSH_KEY`, `APP_DIR`, `WEB_DIR`을 등록한다. 이름은 staging environment와 같고 값만 운영 서버 것이다. `WEB_DIR`은 운영 nginx의 `root`인 `/home/ubuntu/wannabe-ketchup/dist`이고, 경로를 바꾸면 `production/nginx/nginx.conf`의 `root`와 `production/infra-compose.yml`의 `dist` 마운트도 함께 바꾼다.

저장소 Settings의 Secrets and variables › Actions › Variables에 앰플리튜드 키 `AMPLITUDE_API_KEY_STAGING`과 `AMPLITUDE_API_KEY_PRODUCTION`을 등록한다. 번들에 그대로 실리는 공개 값이라 Secrets가 아닌 Variables에 둔다. `AMPLITUDE_API_KEY_STAGING`은 staging 브랜치에 머지하기 전에 등록한다. 비어 있으면 staging 배포의 검사 스텝이 실패한다. `AMPLITUDE_API_KEY_PRODUCTION`도 main에 머지하기 전에 등록한다. 비어 있으면 운영 배포의 검사 스텝이 실패한다. 운영 키를 등록해 배포하면 그때부터 수집되므로, 그 전에 `public/privacy.html`의 `{{시행일}}`을 채운다.

api 서버의 `.env`에도 `AMPLITUDE_API_KEY`를 넣는다(입장·퇴장·타이머 사용 같은 서버 이벤트용). 값은 같은 환경의 web 키와 **같은 앰플리튜드 프로젝트 키**여야 한다(staging api는 staging 키, 운영 api는 운영 키). 두 키가 다른 프로젝트면 같은 사람의 web·서버 이벤트가 이어지지 않는다. 비어 있으면 서버 이벤트를 보내지 않는다.

팀원의 사용 기록은 앰플리튜드 차단 필터(Block Filter)로 뺀다. 팀원이 브라우저 localStorage의 `pomodoro-analytics-device-id` 값을 확인해 알려 주면 Amplitude 콘솔에서 그 device_id를 차단 필터에 등록한다. 브라우저 데이터를 지우면 device_id가 새로 만들어지므로 다시 등록한다.

배포 뒤 앰플리튜드 프로젝트의 Event Stream에서 접속 기기 정보와 page view가 들어오는지, 방 경로가 `/pomodoro/:id`로 가려졌는지, IP 주소가 없는지 확인한다. staging 프로젝트로 먼저 확인하고, 운영은 키를 등록한 뒤 한 번 더 확인한다.

### staging 서버

staging 서버의 `/home/ubuntu/wannabe-ketchup`은 git clone이 아니라 필요한 파일만 복사해 둔 디렉터리다. 워크플로는 `staging/app-compose.yml`을 이 디렉터리에 `app-compose.yml`로 복사한다. 나머지 설정은 저장소의 `staging/` 안에서 `infra-compose.yml`, `nginx/nginx.conf`, `prometheus/`, `loki/`, `promtail/`, `grafana/provisioning/`, `grafana/dashboards/`을 골라 같은 디렉터리에 복사한다. 서버에서 compose를 실행할 때는 이 디렉터리를 기준으로 한다. 저장소에 없는 `grafana/.env`는 서버에서 만들어 `GF_SECURITY_ADMIN_PASSWORD`에 긴 비밀번호를, `DISCORD_WEBHOOK_URL`에 알림 채널의 webhook 주소를 넣는다. Grafana가 인터넷에 공개되므로 이 비밀번호가 유일한 보호 수단이다.

파일을 올리기 전에 `monitoring.zizon-tomato.cloud`의 DNS A 레코드를 staging 서버 IP로 추가하고, 기존 인증서에 서브도메인을 더한다. 인증서가 서브도메인을 담고 있지 않으면 새 nginx 설정의 Grafana 블록은 인증서 경고를 낸다.

```bash
sudo certbot certonly --standalone --expand \
  -d zizon-tomato.cloud -d monitoring.zizon-tomato.cloud \
  --pre-hook "docker stop nginx" --post-hook "docker start nginx"
```

그다음 `docker compose -f infra-compose.yml up -d`로 Prometheus, Loki, Promtail, Grafana를 띄우고, 바뀐 nginx 설정을 읽도록 `docker compose -f infra-compose.yml up -d --force-recreate nginx`로 nginx를 다시 만든다. 이후 설정 파일만 바꿨을 때는 compose 정의가 그대로라 컨테이너가 다시 만들어지지 않으므로 `docker compose -f infra-compose.yml restart <서비스 이름>`으로 다시 읽힌다.

### 운영 서버

운영 서버의 `APP_DIR`에 `production/` 아래 파일을 그대로 둔다. `app-compose.yml`과 `infra-compose.yml`이 같은 `./logs`를 공유해야 Promtail이 Nest 로그를 읽을 수 있으므로 두 파일은 같은 디렉터리에 있어야 한다. 인증서는 nginx를 띄우기 전에 `sudo certbot certonly --standalone -d wannabe-ketchup.com --pre-hook "docker stop nginx" --post-hook "docker start nginx"`로 받는다. nginx 컨테이너가 아직 없을 때는 훅이 실패해도 발급은 진행되며, 훅은 renewal 설정에 저장돼 이후 자동 갱신에 쓰인다.

비밀값은 커밋하지 않는 `.env`에 두고, 루트 `.env.example`의 항목을 운영 값으로 채운다. 피드백 메일용 `FEEDBACK_MAIL_USER`, `FEEDBACK_MAIL_CLIENT_ID`, `FEEDBACK_MAIL_CLIENT_SECRET`, `FEEDBACK_MAIL_REFRESH_TOKEN`이 없으면 Nest가 시작하지 못하므로, 피드백 기능이 들어간 버전을 배포하기 전에 운영·staging 서버의 `.env`에 네 값을 먼저 넣는다(발급 절차는 아래 "피드백 메일 OAuth2 토큰"). nginx의 `/api/feedbacks` 업로드 크기(19m) 설정도 함께 서버에 반영한다.

#### 피드백 메일 OAuth2 토큰

피드백 메일은 공용 Gmail 계정이 자기 자신에게 보낸다. 공용 계정에 2단계 인증을 켤 수 없어 앱 비밀번호 대신 OAuth2 refresh token으로 인증한다. staging과 운영은 같은 값을 쓴다.

처음 한 번 발급한다. OAuth 설정은 콘솔의 "Google 인증 플랫폼"(예전 "OAuth 동의 화면", [바로 가기](https://console.cloud.google.com/auth/overview))에 모여 있다. 화면 위쪽에서 프로젝트가 맞게 선택됐는지 먼저 확인한다.

1. 공용 계정으로 Google Cloud 콘솔에 들어가 프로젝트를 만들고 Gmail API를 사용 설정한다.
2. Google 인증 플랫폼을 처음 열면 "시작하기"에서 앱 정보를 입력한다. 대상은 **외부**로 고른다.
3. **브랜딩** 탭에 앱 이름, 사용자 지원 이메일, **애플리케이션 홈페이지 URL**, **개인정보처리방침 URL**, 승인된 도메인, 개발자 연락처를 채운다. 홈페이지와 개인정보처리방침이 없으면 4의 게시 버튼이 비활성화된다. 앱 로고는 올리지 않는다(외부·프로덕션 앱에 로고를 올리면 Google 인증을 위해 앱을 제출해야 한다). **데이터 액세스** 탭에는 범위를 추가하지 않는다(범위는 5의 Playground에서 요청한다).
4. **대상** 탭에서 게시 상태가 "테스트 중"이면 **앱 게시**를 눌러 **프로덕션**으로 바꾼다. 사용자가 공용 계정 한 명뿐이어도 "테스트" 상태에서 발급한 refresh token은 7일 뒤 만료되므로 반드시 바꾸고, 바꾼 뒤에 5에서 토큰을 발급한다.
5. **클라이언트** 탭(또는 사용자 인증 정보 만들기에서 액세스할 데이터로 **사용자 데이터** 선택)에서 OAuth 클라이언트를 만든다. 애플리케이션 유형은 **웹 애플리케이션**이어야 한다(다른 유형은 리디렉션 URI 칸이 없고, 유형은 나중에 바꿀 수 없다). 리디렉션 URI는 자동으로 생기지 않으므로 만든 클라이언트를 열어 승인된 리디렉션 URI에 `https://developers.google.com/oauthplayground`를 추가하고 저장한다. 클라이언트 ID·보안 비밀이 `FEEDBACK_MAIL_CLIENT_ID`, `FEEDBACK_MAIL_CLIENT_SECRET`이다.
6. [OAuth 2.0 Playground](https://developers.google.com/oauthplayground) 설정(톱니바퀴)에서 "Use your own OAuth credentials"에 5의 값을 넣는다. 왼쪽 Step 1 아래 "Input your own scopes" 칸에 범위 `https://mail.google.com/`을 넣고 **Authorize APIs**를 눌러 공용 계정으로 허용한다(nodemailer가 SMTP로 보내므로 보내기 전용 `gmail.send`로는 로그인이 안 된다). Step 2의 "Exchange authorization code for tokens"로 받은 refresh token이 `FEEDBACK_MAIL_REFRESH_TOKEN`이다. 검증받지 않은 앱 경고가 나오면 "고급 → (앱 이름)(으)로 이동"으로 진행한다.
7. 운영·staging `.env`에 네 값을 넣고 `docker compose -f app-compose.yml up -d`로 Nest 컨테이너를 다시 만든다. 운영은 `TAG=<지금 배포된 커밋 SHA>`를 앞에 붙인다. `.env`는 `env_file`로 들어가 컨테이너를 만들 때만 읽히므로 `restart`로는 반영되지 않는다.

refresh token은 다음 때 무효가 된다(Google OAuth 문서 기준). 그러면 피드백 발송이 503으로 실패하고, 운영 서버는 디스코드로 알린다. 서버 시작 시 확인이 실패하면 "피드백 메일 접속 확인 실패", 발송 중 인증이 실패하면 "피드백 메일 인증 실패"다. 토큰이 무효면 오류 코드가 `EAUTH (원인 EOAUTH2)`로 찍힌다.

- 공용 계정 비밀번호를 바꿨을 때
- 공용 계정에서 이 앱의 접근 권한을 해제했을 때
- 6개월 동안 쓰지 않았을 때. 서버가 시작할 때마다 Gmail 접속을 확인하므로 배포가 이어지는 동안은 생기지 않는다
- 같은 클라이언트로 refresh token을 100개 넘게 발급했을 때(가장 오래된 것부터 무효)

다시 발급할 때는 6·7만 반복한다. 새 토큰을 넣고 Nest를 다시 띄운 뒤, 로그에 `피드백 메일 접속 확인 성공`이 찍히는지 본다.

`docker compose -f infra-compose.yml up -d`로 nginx, Promtail, node exporter를 먼저 띄운다. Nest는 main에 머지하면 워크플로가 띄우고, 그 전에 직접 띄우려면 staging에서 검증한 커밋 SHA로 `TAG=<SHA> docker compose -f app-compose.yml up -d --wait`를 실행한다. 운영 `app-compose.yml`은 `TAG`가 없으면 실행을 거부한다.

우분투 자동 업데이트가 한국 시간 새벽에만 돌게 타이머를 덮어쓴다. 이유는 위 모니터링 절의 스왑 읽기 알림 설명에 있다. 서버 시간대는 UTC다. 원래 타이머 파일은 그대로 두고 덮어쓰기 파일만 추가하므로, 지우면 기본값으로 돌아간다.

```bash
sudo mkdir -p /etc/systemd/system/apt-daily.timer.d /etc/systemd/system/apt-daily-upgrade.timer.d
# 목록 받기: 한국 시간 4시에서 4시 30분 사이 (OnCalendar= 빈 줄은 기본 시각을 지운다)
printf '[Timer]\nOnCalendar=\nOnCalendar=*-*-* 19:00 UTC\nRandomizedDelaySec=30m\n' | sudo tee /etc/systemd/system/apt-daily.timer.d/override.conf
# 보안 업데이트 설치: 한국 시간 4시 30분에서 5시 사이, 목록 받기 뒤
printf '[Timer]\nOnCalendar=\nOnCalendar=*-*-* 19:30 UTC\nRandomizedDelaySec=30m\n' | sudo tee /etc/systemd/system/apt-daily-upgrade.timer.d/override.conf
sudo systemctl daemon-reload
sudo systemctl restart apt-daily.timer apt-daily-upgrade.timer
systemctl list-timers apt-daily.timer apt-daily-upgrade.timer --no-pager
```

마지막 명령의 NEXT가 각각 19:00에서 19:30 사이, 19:30에서 20:00 사이(UTC)면 적용된 것이다. 목록 받기를 하루 한 번으로 줄여도 설치가 원래 하루 한 번이라 업데이트가 늦어지지 않는다.

### 적용 확인

staging Grafana에서 `up{env="production"}`이 nest(`job="nest"`)와 node exporter(`job="node"`) 모두 1인지, `up{env="staging"}`이 nest, node exporter, Grafana(`job="grafana"`) 모두 1인지, `https://monitoring.zizon-tomato.cloud/metrics`가 404인지, Server 대시보드의 디스크 남은 용량에 값이 나오는지, Explore의 Loki에서 `{env="production"}`과 `{env="staging"}` 로그가 들어오는지 확인한다. staging 로그가 들어오지 않으면 staging 서버에서 `docker logs promtail`을 확인한다. 운영 로그가 들어오지 않으면 운영 서버에서 `docker logs promtail`을, staging 서버에서 nginx 로그의 403 기록을 확인한다. 403이 보이면 nginx 설정의 `allow` IP가 실제 서버 IP와 다른 것이다.
