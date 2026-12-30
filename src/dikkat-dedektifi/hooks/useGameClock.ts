import { useEffect, useRef } from 'react';
import { ActiveClock } from '../services/clock';
export function useGameClock(active:boolean,key:string){const ref=useRef(new ActiveClock());useEffect(()=>{ref.current.reset();},[key]);useEffect(()=>{const c=ref.current;if(active)c.start();else c.pause();return ()=>c.pause();},[active,key]);return ref;}
