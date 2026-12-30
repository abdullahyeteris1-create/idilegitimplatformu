import { memo, useMemo } from 'react';
import type { Font } from '../../types';
import { fontFamilies, measureGlyph } from '../../game/typography';
const rotations:Record<string,number>={right:0,left:180,up:270,down:90,ne:315,nw:225,se:45,sw:135};
export const Glyph=memo(function Glyph({value,font='standard',height=27,width=100}:{value:string;font?:Font;height?:number;width?:number}){
 const text=!/^(plus|cross|dot|ring|broken|star\d?|equal|unequal|lines|diamond|square|rect|circle|oval|triangle|pentagon|hexagon|right|left|up|down|ne|nw|se|sw|smile|neutral|sad|eyes-.+|cat-.+|box.*|leaf-.+)$/.test(value);
 const m=useMemo(()=>text?measureGlyph(value,font,height,width):null,[text,value,font,height,width]);
 if(m)return <svg className="glyph" width={width} height={height+10} viewBox={`${-width/2} ${-(height+10)/2} ${width} ${height+10}`} aria-hidden="true"><text x={m.x} y={m.y} fontFamily={fontFamilies[font]} fontWeight="700" fontSize={m.size} fill="currentColor">{value}</text></svg>;
 const polygon=(sides:number)=>Array.from({length:sides},(_,i)=>{const a=i*2*Math.PI/sides-Math.PI/2;return `${20+14*Math.cos(a)},${20+14*Math.sin(a)}`;}).join(' ');
 return <svg className="glyph" width={height+10} height={height+10} viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
 {value in rotations?<path d="M6 20H33M23 10L33 20L23 30" transform={`rotate(${rotations[value]} 20 20)`}/>:null}
 {['square','rect','diamond','box','box-dot','box-line'].includes(value)?<g transform={value==='diamond'?'rotate(45 20 20)':undefined}><rect x={value==='rect'?4:7} y="7" width={value==='rect'?32:26} height="26"/>{value==='box-dot'?<circle cx="20" cy="20" r="1.5" fill="currentColor"/>:value==='box-line'?<path d="M12 20H28"/>:null}</g>:null}
 {['circle','oval','ring','dot','broken'].includes(value)?<g><ellipse cx="20" cy="20" rx={value==='oval'?16:14} ry={value==='oval'?11:14} strokeDasharray={value==='broken'?'76 12':undefined}/>{value==='dot'?<circle cx="20" cy="20" r="2" fill="currentColor"/>:null}{value==='ring'?<circle cx="20" cy="20" r="8"/>:null}</g>:null}
 {['triangle','pentagon','hexagon'].includes(value)?<polygon points={polygon(value==='triangle'?3:value==='pentagon'?5:6)}/>:null}
 {value.startsWith('star')?<polygon points={Array.from({length:value==='star4'?8:value==='star6'?12:10},(_,i)=>{const n=value==='star4'?8:value==='star6'?12:10,a=i*2*Math.PI/n-Math.PI/2,r=i%2?6:15;return `${20+r*Math.cos(a)},${20+r*Math.sin(a)}`;}).join(' ')}/>:null}
 {value==='plus'||value==='cross'?<path d="M7 20H33M20 7V33" transform={value==='cross'?'rotate(45 20 20)':undefined}/>:null}
 {['equal','unequal','lines'].includes(value)?<g><path d="M7 14H33M7 26H33"/>{value==='unequal'?<path d="M27 6L13 34"/>:value==='lines'?<path d="M7 20H33"/>:null}</g>:null}
 {['smile','neutral','sad'].includes(value)?<g><circle cx="20" cy="20" r="15"/><path d="M14 14h.1M26 14h.1" strokeWidth="4"/>{value==='smile'?<path d="M12 24Q20 33 28 24"/>:value==='sad'?<path d="M12 29Q20 20 28 29"/>:<path d="M13 26H27"/>}</g>:null}
 {value.startsWith('eyes')?<g><ellipse cx="11" cy="20" rx="7" ry="10"/><ellipse cx="29" cy="20" rx="7" ry="10"/>{[11,29].map(x=><circle key={x} cx={x+(value==='eyes-left'?-3:value==='eyes-right'?3:0)} cy={value==='eyes-up'?16:20} r="2.5" fill="currentColor"/>)}</g>:null}
 {value.startsWith('cat')?<g transform={value==='cat-right'?'translate(40 0) scale(-1 1)':undefined}><path d="M8 17V5L17 11Q23 8 28 12L34 5V25Q30 36 20 35Q7 34 8 17Z"/><path d="M13 20h.1M26 20h.1M17 26l-4 2" strokeWidth="3"/>{value==='cat-dot'?<circle cx="23" cy="29" r="1"/>:null}</g>:null}
 {value.startsWith('leaf')?<g transform={value==='leaf-right'?'translate(40 0) scale(-1 1)':undefined}><path d="M9 33Q1 7 32 6Q35 36 9 33ZM9 33L26 13"/>{value==='leaf-dot'?<circle cx="23" cy="24" r="2"/>:null}</g>:null}
 </svg>;
});
