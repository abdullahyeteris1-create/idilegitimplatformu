type Sound = 'menu-click'|'game-start'|'countdown'|'round-start'|'answer-correct'|'answer-wrong'|'target-correct'|'target-wrong'|'streak'|'last-five'|'timeout'|'life-lost'|'level-up'|'badge'|'game-complete'|'new-record';
const active: HTMLAudioElement[] = [];
const urls: Record<Sound,string> = {
 'menu-click':'menu-click','game-start':'game-start','countdown':'countdown','round-start':'round-start',
 'answer-correct':'answer-correct','answer-wrong':'answer-wrong','target-correct':'target-correct','target-wrong':'target-wrong',
 streak:'streak','last-five':'last-five',timeout:'timeout','life-lost':'life-lost','level-up':'level-up',badge:'badge','game-complete':'game-complete','new-record':'new-record'
};
export function playSound(kind:Sound,enabled=true,volume=.55){if(!enabled||volume<=0)return;try{while(active.length>=3){active.shift()?.pause();}const audio=new Audio(`/dikkat-dedektifi/audio/${urls[kind]}.wav`);audio.volume=Math.max(0,Math.min(1,volume));active.push(audio);audio.addEventListener('ended',()=>{const index=active.indexOf(audio);if(index>=0)active.splice(index,1);},{once:true});void audio.play().catch(()=>{});}catch{/* Audio is an optional enhancement. */}}
export function effect(kind:'start'|'correct'|'wrong'|'level'|'timeout'|'badge'|'end',enabled:boolean,volume=.55){const sound:Record<typeof kind,Sound>={start:'game-start',correct:'answer-correct',wrong:'answer-wrong',level:'level-up',timeout:'timeout',badge:'badge',end:'game-complete'};playSound(sound[kind],enabled,volume);}
export function stopSounds(){for(const audio of active){audio.pause();audio.currentTime=0;}active.length=0;}
export function background(volume=.12){const audio=new Audio('/dikkat-dedektifi/audio/background-ambience.wav');audio.loop=true;audio.volume=Math.max(0,Math.min(.2,volume));void audio.play().catch(()=>{});return ()=>{audio.pause();audio.currentTime=0;};}
