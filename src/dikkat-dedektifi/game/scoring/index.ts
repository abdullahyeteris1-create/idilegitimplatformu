export function scoreRound(correct:boolean,seconds:number,limit:number,level:number,streak:number,mistakes=0){if(!correct)return 0;const speed=limit?Math.max(0,Math.min(50,Math.round(50*(1-seconds/limit)))):0;return Math.max(0,100+speed+Math.min(50,(level-1)*5)+Math.min(50,streak*10)-mistakes*25);}
export function loseLife(lives:number,practice:boolean){return practice?lives:Math.max(0,lives-1);}
