import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";
import { Server, matchMaker } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { ARENA_PORT } from "../../src/lib/zihin-arenasi/network";
import { PLATFORM_ROOM_TYPE } from "../../src/lib/zihin-arenasi/platform";
import { arenaSecrets, authService } from "../../src/lib/zihin-arenasi/tickets";
import { ArenaRoom } from "./ArenaRoom";
import { drainPlatform, initializePlatform, platformReady, PlatformArenaRoom } from "./PlatformArenaRoom";
import { arenaTelemetry } from "./arena-telemetry";
import { platformControl } from "./platform-control";

function sendJson(response: ServerResponse, status: number, body: object) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

async function main() {
  const port = Number(process.env.ZIHIN_ARENA_PORT ?? ARENA_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Geçersiz ZIHIN_ARENA_PORT.");
  const local = process.env.NODE_ENV !== "production";
  const app = process.env.ARENA_APP_URL ? new URL(process.env.ARENA_APP_URL) : undefined;
  if (app && (app.username || app.password || app.search || app.hash || app.pathname !== "/"
    || !(app.protocol === "https:" || app.protocol === "http:" && ["127.0.0.1", "localhost"].includes(app.hostname)))) {
    throw new Error("ARENA_APP_URL geçerli bir HTTPS veya yerel uygulama adresi olmalı.");
  }
  const appOrigin = app?.origin;
  const grace = Number(process.env.ARENA_SHUTDOWN_GRACE_MS ?? 10_000);
  if (!Number.isInteger(grace) || grace < 0 || grace > 120_000) throw new Error("Geçersiz ARENA_SHUTDOWN_GRACE_MS.");
  if (!local && (!app || !arenaSecrets() || !process.env.ARENA_RESULTS_DIR)) {
    throw new Error("Production için ARENA_APP_URL, servis ve bilet anahtarları, ARENA_RESULTS_DIR gereklidir.");
  }
  const outbox = app && arenaSecrets() ? initializePlatform(resolve(process.env.ARENA_RESULTS_DIR ?? "out/arena-results")) : undefined;
  const allowedOrigin = (origin: string) => origin === appOrigin
    || local && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  matchMaker.controller.getCorsHeaders = (headers) => {
    const origin = headers.get("origin");
    return { "Access-Control-Allow-Origin": origin && allowedOrigin(origin) ? origin : "", Vary: "Origin" };
  };
  const transport = new WebSocketTransport({
    maxPayload: 2048,
    // Native clients may omit Origin. All platform seats still require a signed, single-use ticket.
    verifyClient: ({ origin }: { origin?: string }) => !origin || allowedOrigin(origin),
  });
  const http = transport.getExpressApp();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  let listening = false;
  let draining = false;
  http.disable("x-powered-by");
  http.get("/health", (_request: IncomingMessage, response: ServerResponse) => sendJson(response, 200, { status: "ok" }));
  http.get("/ready", (_request: IncomingMessage, response: ServerResponse) => {
    const ready = listening && !draining && (outbox ? platformReady() : local);
    sendJson(response, ready ? 200 : 503, { status: ready ? "ready" : "unavailable" });
  });
  http.get("/arena-metrics", (request: IncomingMessage, response: ServerResponse) => {
    const secrets = arenaSecrets();
    if (!secrets || !authService(request.headers.authorization, secrets.service)) {
      response.writeHead(401).end();
      return;
    }
    sendJson(response, 200, { ...arenaTelemetry(), pendingResults: outbox?.size ?? 0, draining });
  });
  http.post("/arena-control", platformControl);
  if (local && process.env.ARENA_ENABLE_ANONYMOUS !== "0") server.define("zihin-arena", ArenaRoom);
  server.define(PLATFORM_ROOM_TYPE, PlatformArenaRoom);
  const host = process.env.ARENA_LISTEN_HOST ?? "127.0.0.1";
  await server.listen(port, host);
  listening = true;
  console.log(`Zihin Arenası · ws://${host}:${port}`);

  async function shutdown() {
    if (draining) return;
    draining = true;
    const deadline = setTimeout(() => {
      console.error("Arena shutdown deadline exceeded");
      process.exit(1);
    }, grace + 12_000);
    deadline.unref();
    try {
      await drainPlatform(grace);
      await server.gracefullyShutdown(false);
      transport.server?.closeAllConnections();
    } catch {
      console.error("Arena shutdown failed");
      process.exitCode = 1;
    }
  }
  process.on("SIGTERM", () => { void shutdown(); });
  process.on("SIGINT", () => { void shutdown(); });
}

void main().catch(() => { console.error("Zihin Arenası başlatılamadı. Ortam ayarlarını ve yazılabilir sonuç dizinini kontrol edin."); process.exit(1); });
