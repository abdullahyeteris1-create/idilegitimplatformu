import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const server = spawn(process.execPath, ["tests/e2e/static-server.mjs"], { stdio: "inherit" });
const stop = () => server.kill();
process.once("SIGINT", stop);
process.once("SIGTERM", stop);

try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const response = await fetch("http://127.0.0.1:3131/exercise-visuals/parca-dedektifi/game.html");
      if (response.ok) { ready = true; break; }
    } catch {}
    await delay(100);
  }
  if (!ready) throw new Error("Local Parça Dedektifi static test server did not start.");

  const runner = spawn(process.execPath, ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)], { stdio: "inherit" });
  const exitCode = await new Promise((resolve, reject) => {
    runner.once("error", reject);
    runner.once("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });
  process.exitCode = exitCode;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  stop();
}
