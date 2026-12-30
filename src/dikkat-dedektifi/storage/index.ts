import type { SessionRecord, Settings } from '../types';
import { defaults } from '../game/difficulty';
export const STORAGE='idil-detective-v1';
interface Store {version:1;settings:Settings;sessions:SessionRecord[]}
export function readStore(storage:Pick<Storage,'getItem'>=localStorage):Store{
 try{const raw=JSON.parse(storage.getItem(STORAGE)||'null');if(raw?.version!==1)return {version:1,settings:defaults,sessions:[]};
 const s=raw.settings||{};const settings={...defaults,...s,modeLimits:{...defaults.modeLimits,...s.modeLimits}};
 settings.effectsVolume=typeof s.effectsVolume==='number'?Math.max(0,Math.min(1,s.effectsVolume)):defaults.effectsVolume;settings.musicVolume=typeof s.musicVolume==='number'?Math.max(0,Math.min(1,s.musicVolume)):defaults.musicVolume;settings.countdownSound=typeof s.countdownSound==='boolean'?s.countdownSound:defaults.countdownSound;
 if(!['count','mark','odd','double','memory'].includes(settings.mode))settings.mode=defaults.mode;
 settings.level=Math.max(1,Math.min(10,Number(s.level)||1));settings.seconds=Math.max(0,Math.min(300,Number(s.seconds)||0));
 settings.rounds=[0,5,10,15,20].includes(s.rounds)?s.rounds:10;
 settings.lives=s.lives===1?1:3;settings.memorySeconds=[5,8,10].includes(s.memorySeconds)?s.memorySeconds:8;
 if(!['standard','rounded','mono'].includes(settings.font))settings.font=defaults.font;
 for(const key of ['autoLevel','timed','practice','sound','music','showCount','memoryAdvanced','memoryRegions'] as const)settings[key]=typeof s[key]==='boolean'?s[key]:defaults[key];
 if(!['choices','keypad'].includes(settings.answer))settings.answer=defaults.answer;
 if(!['count','mark'].includes(settings.doubleMethod))settings.doubleMethod=defaults.doubleMethod;
 if(typeof settings.category!=='string')settings.category=defaults.category;
 if(typeof settings.theme!=='string')settings.theme=defaults.theme;
 settings.seed=typeof s.seed==='string'?s.seed.slice(0,80):'';
 for(const mode of ['count','mark','odd','double','memory'] as const){const limit=s.modeLimits?.[mode];settings.modeLimits[mode]={seconds:Math.max(0,Math.min(300,Number(limit?.seconds)||0)),min:Math.max(0,Math.min(22,Number(limit?.min)||0)),max:Math.max(0,Math.min(22,Number(limit?.max)||0))};}
 return {version:1,settings,sessions:Array.isArray(raw.sessions)?raw.sessions.filter((x:SessionRecord)=>typeof x?.id==='string'&&typeof x.date==='string'&&Array.isArray(x.badges)&&Array.isArray(x.rounds)&&x.rounds.every(r=>typeof r.score==='number'&&typeof r.seconds==='number'&&typeof r.correct==='boolean'&&Array.isArray(r.countErrors)&&Array.isArray(r.targetCorrect)&&typeof r.found==='number'&&typeof r.level==='number')).slice(-200):[]};
 }catch{return {version:1,settings:defaults,sessions:[]};}
}
export function writeStore(settings:Settings,sessions:SessionRecord[],storage:Pick<Storage,'setItem'>=localStorage){try{storage.setItem(STORAGE,JSON.stringify({version:1,settings,sessions:sessions.slice(-200)}));return true;}catch{return false;}}
export function addSession(sessions:SessionRecord[],session:SessionRecord){return sessions.some(s=>s.id===session.id)?sessions:[...sessions,session].slice(-200);}
