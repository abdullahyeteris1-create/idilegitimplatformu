import type { Board, Phase, RoundRecord, Settings } from '../../types';
import { advance, budget, hasTwoTargets, isMarking } from '../difficulty';
import { loseLife, scoreRound } from '../scoring';
export interface GameState {phase:Phase;settings:Settings;board:Board|null;level:number;round:number;score:number;lives:number;selected:string[];wrong:string|null;falseMarks:number;streak:number;failures:number;runStreak:number;records:RoundRecord[];memoryStage:'inspect'|'answer';notice:string;pauseReason:string;sessionId:string;resultCorrect:boolean;lastAnswers:number[];lastRegions:number[]}
export function initialState(settings:Settings):GameState{return {phase:'menu',settings,board:null,level:settings.level,round:1,score:0,lives:settings.lives,selected:[],wrong:null,falseMarks:0,streak:0,failures:0,runStreak:0,records:[],memoryStage:'inspect',notice:'',pauseReason:'',sessionId:'',resultCorrect:false,lastAnswers:[],lastRegions:[]};}
export type Action = {type:'START';settings:Settings;id:string}|{type:'SOUND';enabled:boolean}|{type:'BOARD';board:Board}|{type:'PLAY'}|{type:'HIDE'}|{type:'PAUSE';reason:string}|{type:'RESUME'}|{type:'SELECT';id:string;seconds:number}|{type:'ANSWER';answers:number[];regions:number[];seconds:number}|{type:'TIMEOUT';seconds:number}|{type:'CLEAR_WRONG'}|{type:'NEXT'}|{type:'END'}|{type:'MENU'};
function finish(s:GameState,correct:boolean,seconds:number,answers:number[]=[],regions:number[]=[]):GameState{
 const b=s.board!;const marking=isMarking(s.settings);const found=marking?s.selected.length:0;
 const targetCorrect=b.counts.map((c,i)=>marking?b.cells.filter(x=>x.target===i+1).every(x=>s.selected.includes(x.id)):answers[i]===c);
 const partial=!correct&&!marking&&b.counts.length===2?targetCorrect.filter(Boolean).length*50:0;
 const score=correct?scoreRound(true,seconds,budget(s.settings,s.level),s.level,s.runStreak,s.falseMarks):partial;
 const result:RoundRecord={id:b.seed,mode:s.settings.mode,category:b.category,pair:`${b.pair.base}/${b.pair.targets.slice(0,hasTwoTargets(s.settings,s.level)?2:1).join('/')}`,level:s.level,correct,targetCorrect,score,seconds,found,missed:marking?b.counts.reduce((a,b)=>a+b,0)-found:null,falseMarks:s.falseMarks,countErrors:marking?[]:b.counts.map((c,i)=>(answers[i]??0)-c),targets:b.counts.reduce((a,b)=>a+b,0),seed:b.seed};
 const a=advance(s.level,correct,s.streak,s.failures,s.settings.autoLevel);
 return {...s,phase:'roundResult',score:s.score+score,records:[...s.records,result],level:a.level,streak:a.streak,failures:a.failures,runStreak:correct?s.runStreak+1:0,lives:correct||marking?s.lives:loseLife(s.lives,s.settings.practice),resultCorrect:correct,lastAnswers:answers,lastRegions:regions,notice:a.level>s.level?'Harika! Bir üst seviyeye geçtin.':a.level<s.level?'Biraz pratik, yeni bir başlangıç!':correct?'İpucu çözüldü!':'Her ipucu yeni bir deneyim.'};
}
export function reducer(s:GameState,a:Action):GameState{
 switch(a.type){
 case 'SOUND':return {...s,settings:{...s.settings,sound:a.enabled}};
 case 'START':return {...initialState(a.settings),phase:'preparing',sessionId:a.id};
 case 'BOARD':return {...s,board:a.board,phase:'countdown',selected:[],wrong:null,falseMarks:0,memoryStage:'inspect',lastAnswers:[],lastRegions:[]};
 case 'PLAY':return s.phase==='countdown'?{...s,phase:'playing'}:s;
 case 'HIDE':return s.phase==='playing'?{...s,memoryStage:'answer'}:s;
 case 'PAUSE':return s.phase==='playing'||s.phase==='countdown'?{...s,phase:'paused',pauseReason:a.reason}:s;
 case 'RESUME':return s.phase==='paused'?{...s,phase:'playing',pauseReason:''}:s;
 case 'SELECT':{
  if(s.phase!=='playing'||!isMarking(s.settings)||s.selected.includes(a.id))return s;
  const cell=s.board!.cells.find(c=>c.id===a.id);if(!cell)return s;
  if(cell.target){const next={...s,wrong:null,selected:[...s.selected,a.id]};return next.selected.length===s.board!.counts.reduce((a,b)=>a+b,0)?finish(next,next.falseMarks===0||s.settings.practice,a.seconds):next;}
  const lives=loseLife(s.lives,s.settings.practice);const next={...s,lives,wrong:a.id,falseMarks:s.falseMarks+1};return lives===0?finish(next,false,a.seconds):next;
 }
 case 'ANSWER':{
  if(s.phase!=='playing'||isMarking(s.settings)||(s.settings.mode==='memory'&&s.memoryStage==='inspect'))return s;
  const b=s.board!;const counts=b.counts.every((v,i)=>a.answers[i]===v);
  const trueRegions=[...new Set(b.cells.filter(c=>c.target).map(c=>c.region))].sort();
  const regionOK=!(s.settings.mode==='memory'&&s.settings.memoryRegions&&s.level>=7)||JSON.stringify([...a.regions].sort())===JSON.stringify(trueRegions);
  if(s.settings.practice&&!(counts&&regionOK))return {...s,wrong:'answer',falseMarks:s.falseMarks+1,notice:'Bir daha incele. Yeniden deneyebilirsin.'};
  return finish(s,counts&&regionOK,a.seconds,a.answers,a.regions);
 }
 case 'TIMEOUT':return s.phase==='playing'?finish(isMarking(s.settings)?{...s,lives:loseLife(s.lives,s.settings.practice)}:s,false,a.seconds):s;
 case 'CLEAR_WRONG':return {...s,wrong:null};
 case 'NEXT':if(s.phase!=='roundResult'&&s.phase!=='paused')return s;return {...s,phase:(s.phase==='roundResult'&&((s.settings.rounds>0&&s.round>=s.settings.rounds)||s.lives===0))?'gameResult':'preparing',round:s.phase==='paused'?s.round:s.round+1};
 case 'END':return {...s,phase:'gameResult'};
 case 'MENU':return {...s,phase:'menu'};
 }
}
