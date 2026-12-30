export type Mode = 'count' | 'mark' | 'odd' | 'double' | 'memory';
export type Phase = 'menu' | 'preparing' | 'countdown' | 'playing' | 'paused' | 'answered' | 'roundResult' | 'gameResult';
export type Font = 'standard' | 'rounded' | 'mono';
export interface Pair { id:string; base:string; targets:[string,string]; difficulty:number }
export interface Category { id:string; name:string; description:string; icon:string; color:string; pairs:Pair[] }
export interface Settings { mode:Mode; category:string; level:number; autoLevel:boolean; rounds:number; timed:boolean; seconds:number; lives:1|3; practice:boolean; sound:boolean; effectsVolume:number; countdownSound:boolean; music:boolean; musicVolume:number; theme:string; font:Font; showCount:boolean; answer:'choices'|'keypad'; doubleMethod:'count'|'mark'; memorySeconds:number; memoryAdvanced:boolean; memoryRegions:boolean; seed:string; modeLimits:Record<Mode,{seconds:number; min:number; max:number}> }
export interface Cell {id:string; value:string; target:0|1|2; region:number}
export interface Board {seed:string; category:string; pair:Pair; cells:Cell[]; counts:number[]; options:number[][]; signature:string; columns:number; rows:number}
export interface RoundRecord {id:string; mode:Mode; category:string; pair:string; level:number; correct:boolean; targetCorrect:boolean[]; score:number; seconds:number; found:number; missed:number|null; falseMarks:number; countErrors:number[]; targets:number; seed:string}
export interface SessionRecord {id:string; date:string; rounds:RoundRecord[]; badges:string[]}
export interface ArenaRound {version:1; roomId:string; roundId:string; seed:string; startsAt:number; mode:Mode; category:string; level:number; columns:number; rows:number}
export interface AnswerSubmission {roundId:string; playerId:string; selectedCellIds:string[]; counts:number[]; elapsedMs:number}
