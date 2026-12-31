import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import test from "node:test";
import { chromium } from "playwright";

const root = process.cwd();
const publicRoot = resolve(root, "public");
const deliveryRoot = resolve(root, "docs/kelime-yarisi-environments-v2/layout-fix");
const { readWordRaceGameHtml } = await import("../src/lib/word-race/wordRaceAsset.ts");

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
};

async function startStaticServer() {
  const html = await readWordRaceGameHtml();
  const beforeHtml = await readFile(resolve(root, "tmp/environment-before.html"), "utf8").catch(() => html);
  const server = createServer(async (request, response) => {
    const requestPath = decodeURIComponent((request.url || "/").split("?")[0]);
    if (requestPath === "/favicon.ico") {
      response.writeHead(204).end();
      return;
    }
    if (requestPath === "/" || requestPath === "/game" || requestPath === "/before") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(requestPath === "/before" ? beforeHtml : html);
      return;
    }
    const filePath = resolve(publicRoot, `.${requestPath}`);
    if (!filePath.startsWith(`${publicRoot}\\`) && filePath !== publicRoot) {
      response.writeHead(403).end();
      return;
    }
    try {
      const body = await readFile(filePath);
      response.writeHead(200, { "content-type": mimeTypes[extname(filePath)] || "application/octet-stream" });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  return {
    url: `http://127.0.0.1:${server.address().port}/game`,
    close: () => new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose())),
  };
}

async function launchBrowser() {
  return chromium.launch({
    headless: true,
    args: ["--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
  });
}

test("V2 roadside projection stays fixed, spaced and ordered across three themes, four lane counts and six speeds", async () => {
  await mkdir(join(deliveryRoot, "screenshots"), { recursive: true });
  await mkdir(join(deliveryRoot, "videos"), { recursive: true });
  const hasBaseline = await readFile(resolve(root, "tmp/environment-before.html")).then(() => true, () => false);
  const server = await startStaticServer();
  const browser = await launchBrowser();
  try {
    for (const theme of ["city", "forest", "alpine"]) {
      for (const variant of hasBaseline ? ["before", "after"] : ["after"]) {
        const context = await browser.newContext({viewport:{width:1280,height:800},
          ...(variant === "after" ? {recordVideo:{dir:join(deliveryRoot,"videos"),size:{width:1280,height:800}}} : {})});
        await context.addInitScript(() => {let seed=731; Math.random=()=>((seed=(seed*16807)%2147483647)-1)/2147483646;});
        const page = await context.newPage();
        await page.goto(variant === "before" ? server.url.replace("/game","/before") : server.url);
        await page.waitForFunction(()=>window.__game?.isEnvironmentReady());
        await page.evaluate(async theme=>{await window.__game.setEnvironmentTheme(theme);window.__game.startGame();window.__game.S.paused=true;},theme);
        if (variant === "after") {
          const result = await page.evaluate(() => {
            const g=window.__game, S=g.S, failures=[];
            const check=(ok,message)=>{if(!ok) failures.push(message);};
            for(const lanes of [3,4,5,6]) {
              S.lanes=lanes;
              for(const speed of g.SPEED_LEVELS) {
                S.speed=speed;S.speedMul=1; S.gates=[]; S.finish=null; S.nextGateZ=1e8;
                g.seedEnvironmentProps();
                const pool=S.props.slice();
                for(let frame=0;frame<900;frame++) {
                  for(const p of S.props) {
                    const z=p.z, side=p.worldSide, model=p.modelIndex;
                    const rect={...g.projectEnvironmentProp(p)};
                    S.playerLane=frame%lanes;S.laneTarget=S.playerLane;
                    check(JSON.stringify(rect)===JSON.stringify(g.projectEnvironmentProp(p)),"lane-dependent projection");
                    check(side<0 ? rect.x+rect.width<=rect.roadLeft : rect.x>=rect.roadRight,"road overlap");
                    check(p.side===side,"changed side");
                    check(Number.isFinite(rect.x+rect.y+rect.width+rect.height),"non-finite projection");
                    p.__previous={z,side,model};
                  }
                  g.tick(1/60);
                  for(const p of S.props) {
                    let expected=p.__previous.z-g.speedUnits(speed)/60;if(expected < -18)expected+=116;
                    check(Math.abs(p.z-expected)<1e-7,"speed mismatch");
                    check(p.worldSide===p.__previous.side && p.side===p.worldSide,"recycled side mismatch");
                    check(p.modelIndex===p.__previous.model,"recycled model mismatch");
                  }
                }
                check(pool.every((p,i)=>p===S.props[i]),"pool identity changed");
                if(failures.length) return failures.slice(0,10);
              }
            }
            return failures;
          });
          assert.deepEqual(result,[],`${theme} world projection and recycling`);
        }
        for(const lanes of [3,4,5,6]) {
          await page.evaluate(lanes=>{
            const g=window.__game,S=g.S;S.lanes=lanes;S.playerLane=1;S.laneTarget=1;S.gates=[];S.nextGateZ=1e8;
            S.speed=g.SPEED_LEVELS[3];S.speedMul=1;
            if(g.seedEnvironmentProps)g.seedEnvironmentProps();
            g.spawnGate();S.gates[0].z=38;
          },lanes);
          await page.waitForTimeout(180);
          if(variant==="after") {
            const failures=await page.evaluate(()=>{
              const props=window.__game.S.props.filter(p=>p.visible),errors=[];
              for(let i=0;i<props.length;i++)for(let j=i+1;j<props.length;j++){
                const a=props[i].projection,b=props[j].projection;
                if(a.x<b.x+b.width && a.x+a.width>b.x && a.y<b.y+b.height && a.y+a.height>b.y)errors.push("sprite overlap");
              }
              return errors;
            });
            assert.deepEqual(failures,[],`${theme} ${lanes} lanes collision`);
          }
          await page.screenshot({path:join(deliveryRoot,"screenshots",`${theme}-${lanes}-lanes-${variant}.png`)});
        }
        if(variant==="after") {
          await page.evaluate(()=>{
            const g=window.__game,S=g.S;S.lanes=4;S.gates=[];S.nextGateZ=0;S.paused=false;
            setInterval(()=>{for(const gate of S.gates)gate.judged=true;},30);
          });
          await page.waitForTimeout(19000);
          assert.equal(await page.evaluate(()=>window.__game.S.running),true);
          const visible=await page.evaluate(()=>window.__game.S.props.filter(p=>p.visible).length);
          assert.ok(visible>0,`${theme} visible props`);
        }
        const video=page.video();await context.close();
        if(video)await video.saveAs(join(deliveryRoot,"videos",`${theme}-raw.webm`));
      }
    }
  } finally {await browser.close();await server.close();}
});
