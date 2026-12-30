import { useEffect, useState } from 'react';
import { Clock3 } from 'lucide-react';
import type { ActiveClock } from '../../services/clock';
export function Timer({clock,limit,active,onExpire,inspect}:{clock:ActiveClock;limit:number;active:boolean;onExpire:()=>void;inspect:boolean}){const [elapsed,setElapsed]=useState(0);useEffect(()=>{const tick=()=>{const e=clock.read()/1000;setElapsed(e);if(active&&limit&&e>=limit)onExpire();};tick();const id=setInterval(tick,100);return ()=>clearInterval(id);},[clock,limit,active,onExpire]);const value=limit?Math.max(0,Math.ceil(limit-elapsed)):Math.floor(elapsed);return <div className={`time-chip ${limit&&value<=5?'urgent':''}`}><Clock3 size={17}/><b>{value}<small> sn</small></b><span>{inspect?'İncele':'Süre'}</span></div>;}
