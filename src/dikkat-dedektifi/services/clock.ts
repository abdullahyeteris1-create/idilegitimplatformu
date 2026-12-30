export class ActiveClock {
 private elapsed=0;private started:number|null=null;
 constructor(private now:()=>number=()=>performance.now()){}
 start(){if(this.started===null)this.started=this.now();}
 pause(){if(this.started!==null){this.elapsed+=Math.max(0,this.now()-this.started);this.started=null;}}
 reset(){this.elapsed=0;this.started=null;}
 read(){return this.elapsed+(this.started===null?0:Math.max(0,this.now()-this.started));}
}
