FROM oven/bun:1

WORKDIR /app
COPY package.json bun.lock tsconfig.base.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY apps/worker/package.json ./apps/worker/package.json
COPY packages/shared/package.json ./packages/shared/package.json
RUN bun install --frozen-lockfile

COPY packages ./packages
COPY apps/api ./apps/api

WORKDIR /app
EXPOSE 4000
CMD ["bun", "run", "dev:api"]
