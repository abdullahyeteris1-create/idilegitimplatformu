FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY services/zihin-arenasi/ services/zihin-arenasi/
COPY src/lib/zihin-arenasi/ src/lib/zihin-arenasi/
RUN npm run build:arena && npm prune --omit=dev

FROM node:24-bookworm-slim
ENV NODE_ENV=production ARENA_LISTEN_HOST=0.0.0.0 ZIHIN_ARENA_PORT=3217 ARENA_RESULTS_DIR=/var/lib/zihin-arenasi
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/out/arena-server ./out/arena-server
RUN mkdir -p /var/lib/zihin-arenasi && chown node:node /var/lib/zihin-arenasi && chmod 0700 /var/lib/zihin-arenasi
USER node
EXPOSE 3217
VOLUME ["/var/lib/zihin-arenasi"]
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.ZIHIN_ARENA_PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "out/arena-server/services/zihin-arenasi/index.js"]
