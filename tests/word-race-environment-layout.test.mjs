import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import test from "node:test";
import { chromium } from "playwright";

const root = process.cwd();
const publicRoot = resolve(root, "public");
const deliveryRoot = resolve(root, "docs/kelime-yarisi-environments-v2/calm-layer");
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

test("V2 scenery stays static and cached across lanes, speeds, pause and resize, with race-only theme changes", async () => {
  await mkdir(join(deliveryRoot,"screenshots"),{recursive:true});
  await mkdir(join(deliveryRoot,"videos"),{recursive:true});
  const server=await startStaticServer(),browser=await launchBrowser();
  try {
    for(const theme of ["city","forest","alpine"]) {
      const context=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:join(deliveryRoot,"videos"),size:{width:1280,height:800}}});
      const page=await context.newPage();
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      await page.goto(server.url);
      await page.waitForFunction(()=>window.__game?.isEnvironmentReady());
      await page.evaluate(async theme=>{await window.__game.setEnvironmentTheme(theme);window.__game.startGame();window.__game.S.paused=true;},theme);
      await page.waitForFunction(()=>{const key=window.__game.getEnvironmentLayerStats().key.split("/").map(Number);const box=document.getElementById("game").parentElement.getBoundingClientRect();return key[0]===box.width&&key[1]===box.height;});
      const transforms=await page.evaluate(async()=>{
        const ctx=document.getElementById("game").getContext("2d"),original=ctx.drawImage,positions=[];
        ctx.drawImage=function(...args){if(args[0] instanceof HTMLCanvasElement){const t=this.getTransform();positions.push([t.e,t.f]);}return original.apply(this,args);};
        window.__game.S.shake=10;
        await new Promise(resolve=>setTimeout(resolve,250));
        window.__game.S.shake=0;ctx.drawImage=original;
        return positions;
      });
      assert.ok(transforms.length>0 && transforms.every(([x,y])=>x===0&&y===0),"scenery ignores race shake");
      const result=await page.evaluate(async theme=>{
        const g=window.__game,S=g.S,failures=[];
        const snapshot=()=>JSON.stringify(g.getEnvironmentProps());
        const before=snapshot(),refs=g.getEnvironmentProps().slice();
        const builds=g.getEnvironmentLayerStats().builds;
        for(const lanes of [3,4,5,6])for(const speed of g.SPEED_LEVELS) {
          S.lanes=lanes;S.speed=speed;S.speedMul=1;S.gates=[];S.finish=null;S.nextGateZ=1e8;
          for(let i=0;i<900;i++){S.playerLane=i%lanes;S.laneTarget=S.playerLane;g.tick(1/60);}
          if(snapshot()!==before)failures.push("scenery moved or changed");
          if(S.props.length)failures.push("moving scenery pool not empty");
        }
        if(!refs.every((p,i)=>p===g.getEnvironmentProps()[i]))failures.push("objects replaced");
        const other=theme==="city"?"forest":"city";
        await g.setEnvironmentTheme(other);
        if(g.getEnvironmentTheme()!==theme || snapshot()!==before)failures.push("theme changed during paused race");
        S.paused=false;await g.setEnvironmentTheme(other);S.paused=true;
        if(g.getEnvironmentTheme()!==theme)failures.push("theme changed during race");
        if(g.getEnvironmentLayerStats().builds!==builds)failures.push("unnecessary cache rebuild");
        return failures;
      },theme);
      assert.deepEqual(result,[],theme);
      await page.evaluate(()=>{const g=window.__game;g.startGame();g.S.paused=true;g.spawnGate();g.S.gates[0].z=38;});
      for(const viewport of [{width:1280,height:800},{width:820,height:1180},{width:390,height:844}]) {
        await page.setViewportSize(viewport);await page.waitForFunction(()=>{const key=window.__game.getEnvironmentLayerStats().key.split("/").map(Number);const box=document.getElementById("game").parentElement.getBoundingClientRect();return key[0]===box.width&&key[1]===box.height;});await page.waitForTimeout(200);
        const layout=await page.evaluate(()=>{
          const g=window.__game,props=g.getEnvironmentProps(),errors=[];
          for(const side of [-1,1]){const n=props.filter(p=>p.side===side).length;if(n<2||n>3)errors.push("side count");}
          for(const p of props){const r=p.projection;if(p.side<0?r.x+r.width>r.roadLeft:r.x<r.roadRight)errors.push("road overlap");
            if(Math.abs(r.width/r.height-p.bounds[2]/p.bounds[3])>1e-8)errors.push("aspect ratio");}
          for(let i=0;i<props.length;i++)for(let j=i+1;j<props.length;j++){const a=props[i].projection,b=props[j].projection;
            if(a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y)errors.push("object overlap");}
          return {errors,builds:g.getEnvironmentLayerStats().builds,snapshot:JSON.stringify(props)};
        });
        assert.deepEqual(layout.errors,[],`${theme} ${viewport.width}`);
        await page.waitForTimeout(200);
        assert.equal(await page.evaluate(()=>window.__game.getEnvironmentLayerStats().builds),layout.builds,"cache reused between frames");
        await page.screenshot({path:join(deliveryRoot,"screenshots",`${theme}-${viewport.width}.png`)});
      }
      await page.setViewportSize({width:1280,height:800});await page.waitForFunction(()=>{const key=window.__game.getEnvironmentLayerStats().key.split("/").map(Number);const box=document.getElementById("game").parentElement.getBoundingClientRect();return key[0]===box.width&&key[1]===box.height;});await page.waitForTimeout(150);
      const snapshot=await page.evaluate(()=>{
        const g=window.__game,S=g.S;S.playerLane=1;S.laneTarget=1;S.gates=[];S.nextGateZ=0;S.paused=false;
        setInterval(()=>{for(const gate of S.gates)gate.judged=true;},30);
        return {props:JSON.stringify(g.getEnvironmentProps()),builds:g.getEnvironmentLayerStats().builds,roadScroll:S.roadScroll};
      });
      await page.waitForTimeout(19000);
      const after=await page.evaluate(()=>({props:JSON.stringify(window.__game.getEnvironmentProps()),builds:window.__game.getEnvironmentLayerStats().builds,roadScroll:window.__game.S.roadScroll}));
      assert.equal(after.props,snapshot.props);assert.equal(after.builds,snapshot.builds);
      assert.notEqual(after.roadScroll,snapshot.roadScroll,"road animation continues");
      await page.evaluate(async theme=>{const g=window.__game;g.S.running=false;await g.setEnvironmentTheme(theme==="city"?"forest":"city");g.startGame();},theme);
      assert.equal(await page.evaluate(()=>window.__game.getEnvironmentTheme()),theme==="city"?"forest":"city","next race accepts theme");
      assert.deepEqual(errors,[]);
      const video=page.video();await context.close();if(video)await video.saveAs(join(deliveryRoot,"videos",`${theme}-raw.webm`));
    }
  } finally {await browser.close();await server.close();}
});
