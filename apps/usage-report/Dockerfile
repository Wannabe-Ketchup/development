# syntax=docker/dockerfile:1

FROM node:24-alpine AS builder

WORKDIR /repo

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/usage-report/package.json apps/usage-report/
COPY packages/shared/package.json packages/shared/

RUN pnpm install --frozen-lockfile

COPY . .

RUN pnpm --filter @pomodoro/shared build \
 && pnpm --filter @pomodoro/usage-report build

RUN pnpm --filter @pomodoro/usage-report --prod deploy --legacy /out

FROM node:24-alpine AS runner

LABEL org.opencontainers.image.source=https://github.com/Wannabe-Ketchup/development

WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder --chown=node:node /out ./
COPY --from=builder --chown=node:node /repo/apps/usage-report/dist ./dist

USER node

# run.sh가 넘기는 인자(--date)가 명령 뒤에 붙도록 CMD가 아닌 ENTRYPOINT로 둔다
ENTRYPOINT ["node", "dist/main.js"]
