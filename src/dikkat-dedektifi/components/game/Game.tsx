/* eslint-disable react-hooks/refs, react-hooks/preserve-manual-memoization -- the existing game clock and ResizeObserver expose stable refs to DOM/event handlers. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Pause, Play, RotateCcw, XCircle } from 'lucide-react';
import type { Action, GameState } from '../../game/engine/state';
import { budget, isMarking, memoryDuration } from '../../game/difficulty';

import { generateBoard, selectContent } from '../../game/generators/board';
import { loadFonts, measureGlyph } from '../../game/typography';
import { fitBoard } from '../../utils/layout';
import { useSize } from '../../hooks/useSize';
import { useGameClock } from '../../hooks/useGameClock';
import { Board } from './Board';
import { Glyph } from './Glyph';
import { Timer } from './Timer';
import { Answers } from './Answers';
import { ModeIcon } from '../menu/Menu';
import { effect, playSound, stopSounds } from '../../services/audio';
import { GameHUD } from './GameHUD';
const textCategories=['letters','numbers','mixed-text','number-groups','letter-groups','words'];
export function Game({state:s,dispatch,toggleSound,onExit}:{state:GameState;dispatch:React.Dispatch<Action>;toggleSound:()=>void;onExit:()=>void}){
 const [exitConfirm,setExitConfirm]=useState(false);
 const area=useSize();const board=s.board;const marking=isMarking(s.settings);const inspect=s.settings.mode==='memory'&&s.memoryStage==='inspect';
 const clock=useGameClock(s.phase==='playing',`${board?.seed}:${board?.signature}:${s.memoryStage}`);
 const limit=inspect?memoryDuration(s.settings,s.level):budget(s.settings,s.records.length&&s.phase==='roundResult'?s.records.at(-1)!.level:s.level);
 const expire=useCallback(()=>{if(inspect)dispatch({type:'HIDE'});else {effect('timeout',s.settings.sound);dispatch({type:'TIMEOUT',seconds:clock.current.read()/1000});}},[inspect,dispatch,clock,s.settings.sound]);
 const select=useCallback((id:string)=>{if(marking&&board){const cell=board.cells.find(item=>item.id===id);playSound(cell?.target?'target-correct':'target-wrong',s.settings.sound,s.settings.effectsVolume);}dispatch({type:'SELECT',id,seconds:clock.current.read()/1000});},[dispatch,clock,marking,board,s.settings.sound,s.settings.effectsVolume]);
 useEffect(()=>{if(s.phase==='paused'||s.phase==='gameResult')stopSounds();},[s.phase]);
 const priorLives=useRef(s.lives);useEffect(()=>{if(s.lives<priorLives.current)playSound('life-lost',s.settings.sound,s.settings.effectsVolume);priorLives.current=s.lives;},[s.lives,s.settings.sound,s.settings.effectsVolume]);
 const previousSignature=useRef('');
 useEffect(()=>{
  if(s.phase!=='preparing'||!area.width||!area.height)return;let cancelled=false;
  void loadFonts(s.settings.font).then(()=>{if(cancelled)return;const seed=`${s.settings.seed||s.sessionId}:${s.round}`;const {category,pair}=selectContent(s.settings,s.level,seed);const minWidth=textCategories.includes(category.id)?Math.ceil(Math.max(...[pair.base,...pair.targets].map(v=>measureGlyph(v,s.settings.font,27,10000).width)))+12:44;const capacity=fitBoard(area.width,area.height,s.level,1,marking,minWidth);const next=generateBoard(s.settings,s.level,capacity.columns,capacity.rows,seed,previousSignature.current);previousSignature.current=next.signature;dispatch({type:'BOARD',board:next});});
  return ()=>{cancelled=true;};
 },[s.phase,s.settings,s.sessionId,s.round,s.level,area.width,area.height,marking,dispatch]);
 useEffect(()=>{if(s.phase!=='countdown')return;playSound('countdown',s.settings.sound&&s.settings.countdownSound,s.settings.effectsVolume);const id=setTimeout(()=>{dispatch({type:'PLAY'});playSound('round-start',s.settings.sound,s.settings.effectsVolume);},800);return ()=>clearTimeout(id);},[s.phase,dispatch,s.settings.sound,s.settings.countdownSound,s.settings.effectsVolume]);
 useEffect(()=>{const hide=()=>{if(document.hidden)dispatch({type:'PAUSE',reason:'Sekme arka plana geçti. Hazır olduğunda devam edebilirsin.'});};document.addEventListener('visibilitychange',hide);return ()=>document.removeEventListener('visibilitychange',hide);},[dispatch]);
 useEffect(()=>{if(!s.wrong)return;effect('wrong',s.settings.sound);const id=setTimeout(()=>dispatch({type:'CLEAR_WRONG'}),650);return ()=>clearTimeout(id);},[s.wrong,dispatch,s.settings.sound]);
 const played=useRef('');useEffect(()=>{if(s.phase!=='roundResult'||!board||played.current===`${board.seed}:${s.records.length}`)return;played.current=`${board.seed}:${s.records.length}`;effect(s.resultCorrect?'correct':'wrong',s.settings.sound,s.settings.effectsVolume);if(s.resultCorrect&&s.runStreak>=2)playSound('streak',s.settings.sound,s.settings.effectsVolume);if(s.notice.includes('üst'))setTimeout(()=>effect('level',s.settings.sound,s.settings.effectsVolume),180);},[s.phase,s.resultCorrect,s.settings.sound,s.settings.effectsVolume,s.notice,board,s.records.length,s.runStreak]);
 useEffect(()=>{if(s.phase!=='roundResult'||s.settings.mode!=='odd')return;const id=setTimeout(()=>dispatch({type:'NEXT'}),1100);return ()=>clearTimeout(id);},[s.phase,s.settings.mode,dispatch]);
 const longest=board&&textCategories.includes(board.category)?Math.max(board.pair.base.length,...board.pair.targets.map(t=>t.length)):1;
 const minWidth=useMemo(()=>board&&textCategories.includes(board.category)?Math.ceil(Math.max(...[board.pair.base,...board.pair.targets].map(v=>measureGlyph(v,s.settings.font,27,10000).width)))+12:44,[board,s.settings.font]);
 const capacity=fitBoard(area.width,area.height,10,longest,marking,minWidth);
 const columns=board?Math.min(board.columns,capacity.columns):6;
 const regionSafe=!(s.settings.mode==='memory'&&s.settings.memoryRegions&&s.level>=7)||columns===board?.columns;
 const fits=board?regionSafe&&Math.ceil(board.cells.length/columns)*(marking?44:40)<=area.height&&columns*Math.max(marking?44:38,minWidth)<=area.width:true;
 useEffect(()=>{if(!fits&&s.phase==='playing')dispatch({type:'PAUSE',reason:'Bu tablo yeni ekran boyutuna sığmıyor. Ekranı eski yönüne çevir veya aynı seviyede cezasız yeni tablo aç.'});},[fits,s.phase,dispatch]);
 const targetNames=useMemo(()=>board?.pair.targets.slice(0,board.counts.length)||[],[board]);
 const hidden=(s.phase==='paused'||s.phase==='countdown'||(s.settings.mode==='memory'&&!inspect&&s.phase!=='roundResult'));
 return <div className={`game-page mode-${s.settings.mode} method-${s.settings.answer} ${marking?'marking-mode':''} ${s.settings.memoryRegions&&s.level>=7?'with-regions':''}`}>
 <GameHUD state={s} timer={<Timer clock={clock.current} limit={limit} active={s.phase==='playing'} onExpire={expire} inspect={inspect} onLastFive={()=>playSound('last-five',s.settings.sound&&s.settings.countdownSound,s.settings.effectsVolume)}/>} toggleSound={toggleSound} onExit={()=>setExitConfirm(true)} onPause={()=>dispatch({type:'PAUSE',reason:'Kısa bir mola. İpuçların seni bekliyor.'})}/>
 <div className="game-instruction"><div className="task-copy"><span className="eyebrow">{inspect?'İNCELE VE AKLINDA TUT':'DEDEKTİF GÖREVİN'}</span><h1>{s.settings.mode==='count'?'Her ipucunu say.':s.settings.mode==='mark'?'İzleri bul, hedefi işaretle.':s.settings.mode==='odd'?'Tek fark. Keskin bir bakış.':s.settings.mode==='double'?'İki hedefin de izini sür.':inspect?'Bak. Odaklan. Aklında tut.':'Şimdi hafızana güven.'}</h1><div className="task-line">{board&&<><span className="base-target"><Glyph value={board.pair.base} height={24} width={Math.max(36,longest*18+6)}/></span><span>arasında</span>{targetNames.map((v,i)=><span className="target-token" key={i}><Glyph value={v} height={24} width={Math.max(36,longest*18+6)}/></span>)}<span>{marking?'olanları işaretle.':'kaç tane var?'}</span></>}</div></div></div>
 <div className="game-workspace"><section className="board-panel"><div className="board-panel-label"><span><span className="online-dot"/> {inspect?'Hafızana güven.':'Sakin bak. Ayrıntıyı bul.'}</span><small>{board?`${board.cells.length} ipucu`:'Görev hazırlanıyor'}</small></div><div className="board-viewport" ref={area.ref}>{board&&<Board board={board} columns={columns} selected={s.selected} wrong={s.wrong} reveal={s.phase==='roundResult'} hidden={hidden} marking={marking} font={s.settings.font} onSelect={select}/>}
 {(s.phase==='preparing'||s.phase==='countdown')&&<div className="board-overlay"><div className="answer-orb"><ModeIcon id={s.settings.mode} size={32}/></div><h2>{s.phase==='preparing'?'İpuçları hazırlanıyor…':'Dikkatini topla.'}</h2><p>Görevin başlıyor!</p></div>}
 {s.settings.mode==='memory'&&!inspect&&s.phase==='playing'&&<div className="memory-cover" aria-label="Tablo gizlendi"><BrainIcon/><h2>Şimdi hafızana güven.</h2><p>Gördüğün hedeflerin sayısını seç.</p></div>}
 {s.phase==='paused'&&<div className="board-overlay pause-overlay" role="dialog" aria-label="Oyun duraklatıldı"><Pause size={35}/><h2>Görev duraklatıldı</h2><p>{s.pauseReason}</p><div className="overlay-actions"><button className="primary" disabled={!fits} onClick={()=>dispatch({type:'RESUME'})}><Play size={17}/> Devam et</button>{!fits&&<button className="secondary" onClick={()=>dispatch({type:'NEXT'})}><RotateCcw size={17}/> Cezasız yeni tablo</button>}<button className="text-button" onClick={()=>setExitConfirm(true)}>Bitir ve Egzersizlere Dön</button></div></div>}
 {exitConfirm&&<div className="modal-backdrop" onClick={()=>setExitConfirm(false)}><section className="modal exit-confirm" role="dialog" aria-modal="true" aria-labelledby="exit-title" onClick={event=>event.stopPropagation()}><h2 id="exit-title">Egzersizlere dönmek istiyor musun?</h2><p>Tamamlanan turların kaydedilir. Devam eden turun sonuçlara eklenmez.</p><div className="overlay-actions"><button className="secondary" onClick={()=>setExitConfirm(false)}>Devam Et</button><button className="primary" onClick={()=>{setExitConfirm(false);dispatch({type:'END'});onExit();}}>Bitir</button></div></section></div>}
 </div><div className="board-bottom"><span>{marking?'Her doğru ipucu bir adım ileri.':'Önce satır satır, sonra sütun sütun.'}</span><span>{s.settings.practice?'Antrenman':'Doğruluk > Hız'}</span></div></section><aside className="answers-panel">{board&&s.phase!=='roundResult'&&<Answers key={`${board.seed}:${board.signature}:${s.memoryStage}`} state={s} onAnswer={(answers,regions)=>dispatch({type:'ANSWER',answers,regions,seconds:clock.current.read()/1000})}/>}{s.phase==='roundResult'&&board&&<div className={`answer-content round-result ${s.resultCorrect?'success':'failure'} ${s.notice.includes('üst')?'level-up':''}`} role="status">{s.resultCorrect?<CheckCircle2 size={43}/>:<XCircle size={43}/>}<h2>{s.resultCorrect?'Gizem çözüldü!':'İpuçları burada.'}</h2><p>{s.notice}</p><div className="result-targets">{board.counts.map((count,i)=><div key={i}><Glyph value={board.pair.targets[i]} width={100} height={26}/><b>{count}</b></div>)}</div><small>Hedeflerin tamamı tabloda gösteriliyor.</small><div className="round-points">+{s.records.at(-1)?.score||0} <small>puan</small></div><button className="primary wide" onClick={()=>dispatch({type:'NEXT'})}>{s.lives===0||(s.settings.rounds>0&&s.round>=s.settings.rounds)?'Sonuçları gör':'Sıradaki ipucu'}<ArrowRight size={18}/></button></div>}</aside></div><div className="game-footer"><span>{s.settings.practice?'Baskı yok, bolca keşif var.':'Doğru cevap her zaman hızdan daha değerlidir.'}</span><span>GÖREV {String(s.round).padStart(2,'0')}</span></div></div>;
}
function BrainIcon(){return <span className="answer-orb"><ModeIcon id="memory" size={33}/></span>;}
