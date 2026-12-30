import { memo, useMemo } from 'react';
import type { Board as BoardType, Font } from '../../types';
import { Glyph } from './Glyph';
import { measureGlyph } from '../../game/typography';
export const Board=memo(function Board({board,columns,selected,wrong,reveal,hidden,marking,font,onSelect}:{board:BoardType;columns:number;selected:string[];wrong:string|null;reveal:boolean;hidden:boolean;marking:boolean;font:Font;onSelect:(id:string)=>void}){
 const rows=Math.ceil(board.cells.length/columns);const glyphWidth=useMemo(()=>Math.ceil(Math.max(...[board.pair.base,...board.pair.targets].map(t=>measureGlyph(t,font,27,10000).width)))+2,[board.pair,font]);
 return <div className={`board ${hidden?'concealed':''}`} data-testid="board" style={{gridTemplateColumns:`repeat(${columns},minmax(0,1fr))`,gridTemplateRows:`repeat(${rows},minmax(0,1fr))`}}>
 {board.cells.map(cell=>{const found=selected.includes(cell.id)||(reveal&&cell.target>0);const className=`cell ${found?(cell.target===2?'found second':'found'):''} ${wrong===cell.id?'incorrect':''}`;return marking?<button key={cell.id} type="button" className={className} data-cell-id={cell.id} aria-label={hidden?'Gizli hücre':`${cell.value} hücresi`} aria-pressed={selected.includes(cell.id)} disabled={hidden||reveal} onClick={()=>onSelect(cell.id)}><Glyph value={cell.value} font={font} width={glyphWidth}/></button>:<div className={className} key={cell.id}><Glyph value={cell.value} font={font} width={glyphWidth}/></div>;})}
 </div>;
});
