# Stage 1: Build the frontend
FROM oven/bun:1 AS frontend-builder

WORKDIR /app/web
COPY web/package.json web/bun.lockb ./
RUN bun install --frozen-lockfile

COPY web/ ./
RUN bun run build

# Stage 2: Build the Gleam backend
FROM ghcr.io/gleam-lang/gleam:v1.6.2-erlang-alpine AS backend-builder

RUN apk add --no-cache gcc musl-dev

WORKDIR /app/server
COPY server/ ./
RUN gleam deps download && gleam export erlang-shipment

# Stage 3: Runtime
FROM erlang:27-alpine AS runtime

RUN apk add --no-cache libstdc++ openssl ncurses-libs

WORKDIR /app

# Copy the Gleam erlang shipment
COPY --from=backend-builder /app/server/build/erlang-shipment ./

# Copy the frontend build output
COPY --from=frontend-builder /app/web/dist ./static

ENV PORT=8080
ENV STATIC_DIR=/app/static

EXPOSE 8080

ENTRYPOINT ["/app/entrypoint.sh"]
CMD ["run"]
