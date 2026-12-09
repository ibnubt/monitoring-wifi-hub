# Hub dalam kontainer Docker. Cara pakai ada di README, bagian "Pasang Hub dengan Docker".
FROM node:26-slim AS bangun
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:26-slim
ENV NODE_ENV=production MODE=produksi HOST=0.0.0.0 PORT=3000 TZ=Asia/Jakarta
WORKDIR /app
COPY --from=bangun /app/package.json ./
COPY --from=bangun /app/node_modules ./node_modules
COPY --from=bangun /app/build ./build
COPY scripts/hub.mjs scripts/cadangkan.mjs ./scripts/
RUN mkdir -p data cadangan && chown node:node data cadangan
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/sehat').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "--env-file-if-exists=hub.env", "scripts/hub.mjs"]
