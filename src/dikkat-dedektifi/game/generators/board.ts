import type { Board, Settings } from '../../types';
import { categories, getCategory } from '../categories';
import { hasTwoTargets, levels } from '../difficulty';
export function random(seed:string){let h=2166136261;for(const c of seed)h=Math.imul(h^c.charCodeAt(0),16777619);return ()=>{h+=0x6D2B79F5;let t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
export function shuffle<T>(values:T[],rand:()=>number){const a=[...values];for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
export function options(correct:number,max:number,rand:()=>number){const other=Array.from({length:max+1},(_,i)=>i).filter(n=>n!==correct);return shuffle([correct,...shuffle(other,rand).sort((a,b)=>Math.abs(a-correct)-Math.abs(b-correct)).slice(0,3)],rand);}
export function selectContent(settings:Settings,level:number,seed:string){
 const rand=random(seed);const category=settings.category==='mixed'?categories[Math.floor(rand()*categories.length)]:getCategory(settings.category);
 const pool=category.pairs.filter(p=>p.difficulty<=Math.ceil(level/2)+1);const pair=pool[Math.floor(rand()*pool.length)];
 return {rand,category,pair};
}
export function generateBoard(settings:Settings,level:number,columns:number,rows:number,seed:string,previous=''):Board{
 const {rand,category,pair}=selectContent(settings,level,seed);
 const n=columns*rows;if(n<4)throw new Error('Tablo en az dört hücre içermeli.');
 const two=hasTwoTargets(settings,level);const limit=settings.modeLimits[settings.mode];
 const min=limit.min||levels[level-1][2],max=limit.max||levels[level-1][3];
 const scaled=Math.max(1,Math.round((min+Math.floor(rand()*(Math.max(min,max)-min+1)))*Math.min(1,n/(levels[level-1][0]*levels[level-1][1]))));
 const total=settings.mode==='odd'?1:Math.min(n-1,Math.max(two?2:1,scaled));
 const counts=two?[Math.max(1,Math.floor(total/2)),Math.max(1,total-Math.floor(total/2))]:[total];
 const types:(0|1|2)[]=Array(n).fill(0);const positions=shuffle(Array.from({length:n},(_,i)=>i),rand);let index=0;
 counts.forEach((count,t)=>{for(let i=0;i<count;i++)types[positions[index++]]=(t+1) as 1|2;});
 const signatureOf=()=>`${category.id}:${pair.id}:${types.join('')}`;
 if(signatureOf()===previous){const target=types.findIndex(t=>t>0),base=types.findIndex(t=>t===0);[types[target],types[base]]=[types[base],types[target]];}
 const cells=types.map((target,i)=>({id:`${seed}:${i}`,value:target?pair.targets[target-1]:pair.base,target,region:(Math.floor(i/columns)>=rows/2?2:0)+(i%columns>=columns/2?1:0)}));
 return {seed,category:category.id,pair,cells,counts,options:counts.map(c=>options(c,n,rand)),signature:signatureOf(),columns,rows};
}
