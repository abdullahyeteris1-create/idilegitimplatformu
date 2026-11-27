import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { isArenaUUID, isBaseSlot, type ArenaTicketClaims } from "./platform";

const TICKET_TTL_MS = 45_000;
const ISSUER_CLOCK_SKEW_MS = 5_000;
const MAX_USED_TICKETS = 16_384;
type SignedClaims = ArenaTicketClaims & { exp: number; nonce: string; aud: "idil-arena" };

type ArenaSecrets = { service: string; ticket: string };

export function arenaSecrets(): ArenaSecrets | undefined {
  const service = process.env.ARENA_SERVICE_SECRET;
  const ticket = process.env.ARENA_TICKET_SECRET;
  if (!service || !ticket || service.length < 32 || ticket.length < 32 || service === ticket) return;
  return { service, ticket };
}

function same(first: string, second: string): boolean {
  const a = Buffer.from(first);
  const b = Buffer.from(second);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function authService(authorization: string | undefined | null, secret: string) {
  return typeof authorization === "string" && same(authorization, `Bearer ${secret}`);
}

export function issueArenaTicket(claims: ArenaTicketClaims, secret: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ ...claims, exp: now + TICKET_TTL_MS, nonce: randomUUID(), aud: "idil-arena" })).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function verifyArenaTicket(token: unknown, match: string, secret: string, now = Date.now()): SignedClaims | undefined {
  if (typeof token !== "string" || token.length > 1024 || !/^[\w-]+\.[\w-]{43}$/.test(token)) return;
  const [payload, signature] = token.split(".");
  if (!same(signature, sign(payload, secret))) return;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString()) as SignedClaims;
    if (claims.aud !== "idil-arena" || !isArenaUUID(claims.nonce) || !isArenaUUID(claims.match)
      || claims.match !== match || !Number.isSafeInteger(claims.exp) || claims.exp <= now
      || claims.exp > now + TICKET_TTL_MS + ISSUER_CLOCK_SKEW_MS) return;
    if (claims.role === "player" && isArenaUUID(claims.subject) && isBaseSlot(claims.slot)) return claims;
    if (claims.role === "spectator" && claims.slot === null && typeof claims.subject === "string"
      && /^[a-f\d]{64}$/.test(claims.subject)) return claims;
  } catch {
    return;
  }
}

export class ArenaTicketGate {
  private readonly used = new Map<string, number>();

  consume(token: unknown, match: string, secret: string, now = Date.now()) {
    const claims = verifyArenaTicket(token, match, secret, now);
    if (!claims) return;
    for (const [nonce, expiry] of this.used) if (expiry <= now) this.used.delete(nonce);
    if (this.used.has(claims.nonce) || this.used.size >= MAX_USED_TICKETS) return;
    this.used.set(claims.nonce, claims.exp);
    return claims;
  }
}
