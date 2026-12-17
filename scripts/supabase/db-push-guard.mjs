import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const gatePath = resolve(root, "supabase/production-migration-gate.json");
const checkOnly = process.argv.includes("--check");

let gate;
try {
  gate = JSON.parse(readFileSync(gatePath, "utf8"));
} catch {
  console.error("Supabase db push blocked: migration gate is missing or invalid.");
  process.exit(2);
}

if (gate.status !== "reconciled") {
  console.error(`Supabase db push blocked: ${gate.reason || "production migration history is not reconciled"}`);
  if (checkOnly) process.exit(0);
  process.exit(3);
}

const hasApproval = typeof gate.approvalReference === "string" && gate.approvalReference.trim().length > 0;
const hasDigest = typeof gate.historyDigest === "string" && /^[a-f0-9]{64}$/i.test(gate.historyDigest);
const hasTimestamp = typeof gate.verifiedAt === "string" && !Number.isNaN(Date.parse(gate.verifiedAt));
if (!hasApproval || !hasDigest || !hasTimestamp) {
  console.error("Supabase db push blocked: reconciliation evidence and approval metadata are incomplete.");
  process.exit(4);
}

if (checkOnly) {
  console.log("Supabase migration gate: reconciled evidence present.");
  process.exit(0);
}

const executable = process.platform === "win32" ? "npx.cmd" : "npx";
const result = spawnSync(executable, ["supabase", "db", "push"], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
});
if (result.error) {
  console.error("Supabase db push could not start; no database command was completed.");
  process.exit(5);
}
process.exit(result.status ?? 1);
