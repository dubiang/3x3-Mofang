type Effect = 'turn' | 'success'

// Synthesize once at the device sample rate, with no asset downloads.
function sounds(ctx: AudioContext) {
  function buffer(seconds:number, sample:(t:number)=>number) {
    const b=ctx.createBuffer(1,Math.ceil(seconds*ctx.sampleRate),ctx.sampleRate)
    const data=b.getChannelData(0)
    for(let i=0;i<data.length;i++) data[i]=sample(i/ctx.sampleRate)
    return b
  }
  const tone=(hz:number,t:number)=>Math.sin(2*Math.PI*hz*t)
  // Short sliding friction followed by the plastic detent clicking into place.
  let noise=0
  const turn=buffer(.078,t=>{
    noise=.68*noise+.32*(2*Math.random()-1)
    const slide=noise*.23*Math.sin(Math.PI*t/.078)**2
    const u=t-.033
    if(u<0) return slide
    return slide+Math.exp(-u*145)*(.12*tone(810,u)+.08*tone(1560,u)+.28*noise)
  })
  const notes=[523.25,659.25,783.99]
  const success=buffer(.64,t=>notes.reduce((sum,hz,i)=>{
    const u=t-i*.095
    if(u<0) return sum
    const envelope=Math.min(1,u/.008)*Math.exp(-u*10)*Math.min(1,(.64-t)/.03)
    return sum+envelope*(.16*tone(hz,u)+.035*tone(2*hz,u))
  },0))
  return {turn,success}
}

export function soundControl(button:HTMLButtonElement) {
  let audio:AudioContext|undefined
  let clips:ReturnType<typeof sounds>|undefined
  const playing=new Set<AudioBufferSourceNode>()
  let enabled=false
  function mute() {
    enabled=false
    for(const source of playing) source.stop()
    playing.clear()
    button.setAttribute('aria-pressed','false')
    button.title='开启音效'
    if(audio?.state==='running') void audio.suspend().catch(()=>{})
  }
  function resume() {
    if(enabled && audio && audio.state!=='running') void audio.resume().catch(mute)
  }
  button.onclick=()=>{
    if(enabled) { mute(); return }
    // Mobile browsers require activation directly inside the tap handler.
    try {
      audio ??= new AudioContext()
      enabled=true
      void audio.resume().catch(mute)
      clips ??= sounds(audio)
      button.setAttribute('aria-pressed','true')
      button.title='关闭音效'
    } catch { mute() }
  }
  document.addEventListener('pointerdown',resume,{passive:true})
  return (effect:Effect)=>{
    if(!enabled || !audio || !clips || document.hidden || audio.state!=='running') return
    const source=audio.createBufferSource()
    source.buffer=clips[effect]
    source.connect(audio.destination)
    source.onended=()=>playing.delete(source)
    playing.add(source)
    source.start()
  }
}
