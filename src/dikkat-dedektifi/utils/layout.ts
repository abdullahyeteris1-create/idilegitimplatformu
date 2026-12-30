import { levels } from '../game/difficulty';
export interface Capacity {columns:number; rows:number; cellWidth:number; cellHeight:number}
export function fitBoard(width:number,height:number,level:number,longest:number,marking:boolean,measuredWidth?:number):Capacity{
 const minWidth=Math.max(marking?44:38,measuredWidth??Math.ceil(longest*18+14));
 const cellHeight=marking?44:40;
 const columns=Math.max(1,Math.min(levels[level-1][0],Math.floor(width/minWidth)));
 const rows=Math.max(columns===1?4:2,Math.min(levels[level-1][1],Math.floor(height/cellHeight)));
 return {columns,rows,cellWidth:width/columns,cellHeight:height/rows};
}
