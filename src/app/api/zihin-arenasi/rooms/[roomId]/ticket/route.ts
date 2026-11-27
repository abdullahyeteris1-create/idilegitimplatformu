import type { NextRequest } from "next/server";
import { arenaActor, arenaJson, arenaRequest } from "@/lib/zihin-arenasi/platform-http";
import { createPlatformTicket } from "@/lib/zihin-arenasi/platform-server";

type Context = { params: Promise<{ roomId: string }> };

export function POST(request: NextRequest, context: Context) {
  return arenaRequest(async () => {
    const actor = await arenaActor(request, "action");
    return arenaJson(await createPlatformTicket(actor, (await context.params).roomId));
  });
}
