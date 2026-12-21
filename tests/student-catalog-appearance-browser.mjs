// Runs only against a local HTTP fixture. No production credentials or database.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { createStudentSessionToken } from '../src/lib/auth/studentSession.ts';
import { buildPreviewExerciseGroups } from '../src/components/exercises-preview/exercisePreviewGroups.ts';
import { catalogAppearanceKey } from '../src/components/catalog-appearance/preference.ts';
import { HERO_THEMES } from '../src/components/student-panel-preview/hero/heroThemes.ts';

const base='http://127.0.0.1:3198';
const ids={a:'10000000-0000-4000-8000-000000000001',b:'10000000-0000-4000-8000-000000000002'};
process.env.STUDENT_SESSION_SECRET=randomBytes(32).toString('hex');
const fixtureRequests=[];
const fixture=createServer((req,res)=>{
  fixtureRequests.push({method:req.method,url:req.url});
  if(req.method!=='GET'){res.writeHead(405);res.end('{}');return;}
  const url=new URL(req.url,'http://localhost');
  let rows=[];
  if(url.pathname==='/rest/v1/students'){
    const id=(url.searchParams.get('id')??'').replace(/^eq\./,'');
    if(Object.values(ids).includes(id))rows=[{id,name:'Tasarım İnceleme',username:'catalog-fixture',class_name:'7. Sınıf',session_version:0,is_active:true,status:'active',education_start_date:null,access_end_date:null,paragraph_exercises_enabled:id===ids.b}];
  }
  res.writeHead(200,{'content-type':'application/json'});
  res.end(JSON.stringify(req.headers.accept?.includes('vnd.pgrst.object')?(rows[0]??null):rows));
});
await new Promise(resolve=>fixture.listen(3199,'127.0.0.1',resolve));
let logs='';
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3198'],{env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:3199',SUPABASE_SERVICE_ROLE_KEY:'local-fixture-only',NEXT_PUBLIC_SUPABASE_ANON_KEY:'local-fixture-only'},stdio:['ignore','pipe','pipe']});
server.stdout.on('data',x=>logs+=x);server.stderr.on('data',x=>logs+=x);
let browser;
const out=path.resolve(process.env.CATALOG_SCREENSHOT_DIR??'../../output/student-catalog-appearance');await fs.mkdir(out,{recursive:true});
const report=[];
try{
  for(let i=0;i<120;i++){try{if((await fetch(base+'/giris')).ok)break;}catch{}await delay(200);}
  browser=await chromium.launch({channel:'chrome',headless:true});
  const context=await browser.newContext({viewport:{width:1600,height:1100},reducedMotion:'reduce'});
  async function student(which){const id=ids[which];await context.addCookies([{name:'idil_student_session',value:createStudentSessionToken(id,'catalog-fixture',0),url:base}]);}
  await student('a');
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{if(!localStorage.getItem('idil-theme')){localStorage.setItem('idil-theme','light');localStorage.setItem('idil-accent','blue');localStorage.setItem('idil-student-hero-theme-v1',JSON.stringify({mode:'fixed',id:'live-sunrise'}));}});
  const capture=async(name)=>{await page.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(im=>{im.loading='eager';return im.decode().catch(()=>{})})));await page.screenshot({path:path.join(out,name+'.png'),fullPage:true});};
  const picker=()=>page.getByRole('button',{name:/^Görünüm seç:/}).filter({visible:true});
  async function choose(name){
    const marker=await page.evaluate(()=>window.__appearanceTestMarker??=Math.random());
    const url=page.url();await picker().click();await page.getByRole('button',{name:new RegExp('^'+name+' ')}).click();await picker().filter({hasText:name}).waitFor();
    assert.equal(page.url(),url);assert.equal(await page.evaluate(()=>window.__appearanceTestMarker),marker,'view changes must not reload the page');
  }
  await page.goto(base+'/egzersizler?category=word-games');await picker().waitFor();
  assert.match(await picker().getAttribute('aria-label'),/Klasik/);
  await capture('classic-desktop');
  await sharp(path.join(out,'classic-desktop.png')).resize(320,220,{fit:'cover',position:'top'}).webp({quality:82}).toFile('public/catalog-appearance/previews/classic.webp');
  assert.equal(await page.locator('img[src*="/catalog-appearance/island-"]').count(),0);
  for(const [view,label]of [['dynamic','Dinamik'],['modern','Modern'],['explore','Keşif'],['classic','Klasik']]){
    await choose(label);
    if(view!=='classic'){
      await page.locator('[data-view="'+view+'"]').waitFor();
      for(const group of buildPreviewExerciseGroups(false)){
        await page.locator('main button[aria-pressed]').filter({hasText:group.title}).first().click();
        await page.waitForURL(url=>url.searchParams.get('category')===group.id);
        const actual=await page.locator('[data-exercise-slug]').evaluateAll(links=>links.map(a=>a.getAttribute('href')).sort());
        assert.deepEqual(actual,group.exercises.map(e=>e.href).sort(),view+' '+group.id);
      }
      await page.goto(base+'/egzersizler?category=word-games');await page.locator('[data-view="'+view+'"]').waitFor();
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),catalogAppearanceKey(ids.a)),view);
    }
    await page.evaluate(()=>window.scrollTo(0,0));await capture(view+'-desktop');
    for(const [size,width,height]of [['tablet',820,1180],['mobile',390,844]]){
      await page.setViewportSize({width,height});await capture(view+'-'+size);
      assert.equal(await picker().count(),1,'one visible appearance picker on '+size);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,view+' overflow '+size);
      if(view!=='classic' && size==='mobile'){
        await page.getByLabel('Öğrenci menüsü',{exact:true}).click();
        const menu=page.locator('details[open]');
        assert.equal(await menu.getByRole('link',{name:'Eğitim Programım',exact:true}).getAttribute('href'),'/ogrenci/egitim-programim');
        assert.equal(await menu.getByRole('link',{name:'Profilim',exact:true}).getAttribute('href'),'/ogrenci/profil');
        await page.getByLabel('Öğrenci menüsü',{exact:true}).click();
      }
    }
    await page.setViewportSize({width:1600,height:1100});
    report.push({view,categoryLinks:'all unchanged',desktop:true,tablet:true,mobile:true});
  }
  await choose('Modern');await student('b');await page.reload();await picker().waitFor();assert.match(await picker().getAttribute('aria-label'),/Klasik/);
  await picker().click();await page.screenshot({path:path.join(out,'appearance-picker.png')});await page.keyboard.press('Escape');
  await choose('Keşif');await page.locator('[data-view="explore"]').waitFor();
  assert.equal(await page.getByRole('button',{name:/Paragraf Çalışmaları/}).count()>0,true);
  await student('a');await page.goto(base+'/ogrenci');await page.locator('[data-view="modern"]').waitFor();
  assert.equal(await page.getByRole('button',{name:/Paragraf Çalışmaları/}).count(),0);
  await choose('Klasik');await page.getByRole('heading',{name:/Öğrenci Paneli/}).waitFor();
  assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('idil-theme'),localStorage.getItem('idil-accent'),localStorage.getItem('idil-student-hero-theme-v1')]),['light','blue',JSON.stringify({mode:'fixed',id:'live-sunrise'})]);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),catalogAppearanceKey(ids.b)),'explore');
  for(const [i,theme] of HERO_THEMES.entries()){
    const saved=JSON.stringify({mode:'fixed',id:theme.id});const color=i%2?'dark':'light';const accent=['red','orange','purple','blue','green'][i%5];
    await page.evaluate(({saved,color,accent})=>{localStorage.setItem('idil-student-hero-theme-v1',saved);localStorage.setItem('idil-theme',color);localStorage.setItem('idil-accent',accent);},{saved,color,accent});
    await page.reload();await picker().waitFor();await page.getByRole('heading',{name:/Öğrenci Paneli/}).waitFor();
    await choose('Dinamik');await page.locator('[data-view="dynamic"]').waitFor();await choose('Klasik');await page.getByRole('heading',{name:/Öğrenci Paneli/}).waitFor();
    assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('idil-theme'),localStorage.getItem('idil-accent'),localStorage.getItem('idil-student-hero-theme-v1')]),[color,accent,saved]);
  }
  await capture('classic-student-panel');
  assert.deepEqual(errors,[]);
  assert.ok(fixtureRequests.length>0);assert.ok(fixtureRequests.every(r=>r.method==='GET'),'no fixture writes');
  await fs.writeFile(path.join(out,'browser-report.json'),JSON.stringify({views:report,studentIsolation:true,persistenceAcrossRoutes:true,themePreserved:true,heroThemesChecked:HERO_THEMES.length,accessFiltered:true,fixtureOnly:true,pageErrors:errors},null,2));
  console.log('PASS: four views, every category/route, saved per-student choices, themes, access filters, responsive screenshots.');
}catch(e){await fs.writeFile(path.join(out,'failure-server.log'),logs);throw e;}
finally{await browser?.close();server.kill();await new Promise(resolve=>fixture.close(resolve));}
