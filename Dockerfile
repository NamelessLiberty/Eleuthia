FROM oven/bun:alpine AS builder
WORKDIR /app

COPY eleuthia.json ./
COPY Elysia/package.json ./Elysia/
COPY Next/package.json ./Next/

RUN bun install --cwd Elysia && bun install --cwd Next

COPY Elysia ./Elysia
COPY Next ./Next

ENV NEXT_TELEMETRY_DISABLED=1
RUN bun run --cwd Elysia build && bun run --cwd Next build

FROM oven/bun:alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=builder /app/eleuthia.json ./
COPY --from=builder /app/Elysia/dist/index.js ./Elysia/dist/index.js
COPY --from=builder /app/Next/.next/standalone ./Next/
COPY --from=builder /app/Next/.next/static ./Next/.next/static
COPY --from=builder /app/Next/public ./Next/public

EXPOSE 10005 11005
CMD ["bun", "-e", "const elysia = Bun.spawn(['bun', 'Elysia/dist/index.js'], { stdout: 'inherit', stderr: 'inherit' }); const next = Bun.spawn(['bun', 'Next/server.js'], { env: { ...Bun.env, PORT: '10005' }, stdout: 'inherit', stderr: 'inherit' }); const stop = () => { elysia.kill(); next.kill(); }; process.on('SIGINT', stop); process.on('SIGTERM', stop); const code = await Promise.race([elysia.exited, next.exited]); stop(); process.exit(code);"]