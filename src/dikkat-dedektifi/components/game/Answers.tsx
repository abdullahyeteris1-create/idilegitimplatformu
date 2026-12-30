import { useState } from 'react';
import { ArrowRight, Delete, Eye, Target } from 'lucide-react';
import type { GameState } from '../../game/engine/state';
import { isMarking } from '../../game/difficulty';
import { Glyph } from './Glyph';
export function Answers({state:s,onAnswer}:{state:GameState;onAnswer:(answers:number[],regions:number[])=>void}){
 const b=s.board!;const [values,setValues]=useState<string[]>(['','']);const [active,setActive]=useState(0);const [regions,setRegions]=useState<number[]>([]);const marking=isMarking(s.settings),inspect=s.settings.mode==='memory'&&s.memoryStage==='inspect';
 const submit=(next=values)=>onAnswer(next.map(x=>x===''?-1:Number(x)),regions);
 if(marking)return <div className="answer-content marking-instructions"><div className="answer-orb"><Target size={29}/></div><h3>{s.settings.mode==='odd'?'Bir tanesi farklı!':'İpuçlarını işaretle'}</h3><p>Hedefleri tabloda bul ve dokun. Doğru seçimler renklenir.</p><div className="found-count"><b>{s.selected.length}</b><span>{s.settings.showCount?`/ ${b.counts.reduce((a,b)=>a+b,0)} hedef`:'hedef bulundu'}</span></div><div className="progress-track"><i style={{width:`${s.settings.showCount?s.selected.length/b.counts.reduce((a,b)=>a+b,0)*100:0}%`}}/></div><small>Her yanlış seçim {s.settings.practice?'puanını etkiler.':'bir can götürür.'} Aynı hedef yalnızca bir kez sayılır.</small></div>;
 if(inspect)return <div className="answer-content memory-instructions"><div className="answer-orb"><Eye size={29}/></div><h3>İnceleme zamanı</h3><p>Hedefleri say ve aklında tut. Birazdan tablo gizlenecek.</p><span className="subtle-tag">İnceleme ve cevap süreleri bağımsızdır.</span></div>;
 const regionQuestion=s.settings.mode==='memory'&&s.settings.memoryRegions&&s.level>=7;
 return <div className="answer-content"><span className="eyebrow">{s.settings.mode==='memory'?'AKLINDA NE KALDI?':'İPUCUNU ÇÖZ'}</span><h3>{b.counts.length>1?'Her hedeften kaç tane?':'Kaç tane buldun?'}</h3><p className="muted">{s.settings.answer==='choices'?'Doğru sayıyı seç.':'Sayısal tuşlarla cevabını gir.'}</p>
 <div className="target-inputs">{b.counts.map((_,i)=><button key={i} className={`target-input ${active===i?'active':''}`} onClick={()=>setActive(i)}><Glyph value={b.pair.targets[i]} height={24} width={70}/><span>{values[i]||'?'}</span></button>)}</div>
 {s.settings.answer==='choices'?<div className="choice-grid">{b.options[active].map((v,i)=><button key={v} className={values[active]===String(v)?'chosen':''} onClick={()=>{const next=[...values];next[active]=String(v);setValues(next);if(b.counts.length===1&&!regionQuestion)submit(next);else if(active===0&&b.counts.length>1)setActive(1);}}><small>{String.fromCharCode(65+i)}</small><b>{v}</b></button>)}</div>:<div className="keypad">{['1','2','3','4','5','6','7','8','9','C','0','⌫'].map(k=><button key={k} aria-label={k==='⌫'?'Son rakamı sil':k==='C'?'Cevabı temizle':k} onClick={()=>setValues(prev=>{const next=[...prev];next[active]=k==='C'?'':k==='⌫'?next[active].slice(0,-1):(next[active]+k).slice(0,3);return next;})}>{k==='⌫'?<Delete size={18}/>:k}</button>)}</div>}
 {regionQuestion&&<div className="region-question"><b>Hangi bölgelerde hedef vardı?</b><div>{['Sol üst','Sağ üst','Sol alt','Sağ alt'].map((v,i)=><button key={i} aria-pressed={regions.includes(i)} className={regions.includes(i)?'chosen':''} onClick={()=>setRegions(r=>r.includes(i)?r.filter(x=>x!==i):[...r,i])}>{v}</button>)}</div></div>}
 {(s.settings.answer==='keypad'||b.counts.length>1||regionQuestion)&&<button className="primary wide answer-submit" disabled={b.counts.some((_,i)=>values[i]==='')} onClick={()=>submit()}>Cevapla <ArrowRight size={17}/></button>}
 {s.wrong==='answer'&&<p role="status" className="error-text">{s.notice}</p>}
 </div>;
}
