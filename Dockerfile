# syntax=docker/dockerfile:1
#
# Sathi API + web app image (VPS / Docker Compose, or any container host).
#
# Build from the repository root:
#   docker build -t sathi-api .
#
# The host supplies PORT, DATABASE_URL and the other environment variables.

FROM node:22-bookworm-slim AS build
WORKDIR /app

ENV NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false \
    NPM_CONFIG_UPDATE_NOTIFIER=false

RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Install dependencies from the workspace lockfile first, so code-only changes
# reuse the cached layer.
COPY package.json package-lock.json ./
COPY server/package.json server/package.json
COPY web/package.json web/package.json
RUN npm ci

COPY . .

# Prisma needs the Postgres provider baked into the generated client. The
# checked-in schema stays on SQLite for local development; this generates the
# production variant from the same models. The URL is a build-time placeholder
# and is replaced by the real DATABASE_URL when Cloud Run/VPS starts the image.
ENV DATABASE_URL=postgresql://sathi:sathi@localhost:5432/sathi
RUN node server/scripts/make-postgres-schema.cjs \
 && npx prisma generate --schema server/prisma/schema.postgres.prisma

RUN npm run build -w web \
 && npm run build -w server

FROM node:22-bookworm-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=8080

RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# The server serves web/dist and uploads/ itself, so the image is a single
# deployable unit. Uploads move to Cloud Storage when GCS_BUCKET is set.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/prisma ./server/prisma
COPY --from=build /app/server/package.json ./server/package.json
COPY --from=build /app/server/uploads ./server/uploads
COPY --from=build /app/web/dist ./web/dist

EXPOSE 8080

# Apply checked-in Postgres migrations, then start the API. The migration is
# safe to run on every container start: Prisma records applied migrations.
CMD ["sh", "-c", "cd /app/server && /app/node_modules/.bin/prisma migrate deploy --schema prisma/schema.postgres.prisma && exec node dist/index.js"]
