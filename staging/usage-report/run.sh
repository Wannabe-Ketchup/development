#!/bin/sh
# 매일 방 요약을 실행한다. cron이 부르고, 수동 재실행은 `run.sh --date YYYY-MM-DD`.
# flock -n으로 이미 돌고 있으면 바로 끝나 겹쳐 돌지 않는다.
set -eu

DIR=$(cd "$(dirname "$0")" && pwd)

exec flock -n /tmp/usage-report.lock \
  docker run --rm --network ketchup-network --memory 128m \
    --env-file "$DIR/.env" \
    ghcr.io/wannabe-ketchup/pomodoro-usage-report:staging "$@"
