import { Quaternion, Vector3 } from 'three'
import { stages, conditions } from './solver/patterns.ts'
import { demoSpeeds } from './config.ts'
import { anchor, cue, type Cue } from './directions.ts'
import type { Lesson, Guide } from './lesson.ts'

export function teachingUI(lesson:Lesson,refresh:()=>void,now:()=>number,align:()=>void,
  view:Quaternion,showArrow:(c?:Cue)=>void,practice:(stage:number)=>void) {
  const game=lesson.game
  const get=(id:string)=>document.getElementById(id)!
  const button=(id:string)=>get(id) as HTMLButtonElement
  const panel=get('lesson'),line=get('tokens'),notice=get('notice')
  const options=get('options') as HTMLDialogElement
  const speed=get('speed') as HTMLSelectElement
  const guided=document.querySelector<HTMLInputElement>('input[value="guided"]')!
  const auto=document.querySelector<HTMLInputElement>('input[value="auto"]')!
  const actions=document.querySelector<HTMLElement>('.actions')!
  let guide:Guide|undefined
  let anchors:Vector3[]=[]
  let noticeTimer=0
  let manual=false
  let preview=false
  for(const [text,value] of Object.entries(demoSpeeds)) speed.add(new Option(text,String(value)))
  try {
    manual=localStorage.getItem('lesson-mode')==='guided'
    const stored=Number(localStorage.getItem('lesson-speed'))
    if(Object.values(demoSpeeds).includes(stored)) lesson.speed=stored
  } catch { /* Private browsing can disable storage. */ }

  const chooser=get('stages') as HTMLDialogElement
  stages.forEach((stage,i)=>{
    const choice=document.createElement('button')
    choice.dataset.stage=String(i)
    choice.innerHTML='<i>'+ (i+1) +'</i><div>'+stage+'<small>'+conditions[i]+'</small></div>'
    choice.onclick=()=>{chooser.close();practice(i)}
    get('choices').append(choice)
  })
  button('choose').onclick=()=>chooser.showModal()
  button('cancel').onclick=()=>chooser.close()
  button('learn').onclick=()=>{
    if(!game.cube.isSolved()) align()
    lesson.learn(manual,now())
    refresh()
  }
  button('stop').onclick=()=>{lesson.stop();refresh()}
  button('skip').onclick=()=>{lesson.skip(now());refresh()}
  button('settings').onclick=()=>{
    if(lesson.active) lesson.pause()
    guided.checked=manual
    auto.checked=!manual
    speed.value=String(lesson.speed)
    get('speed-row').hidden=manual
    if(preview) options.show()
    else options.showModal()
  }
  guided.onchange=auto.onchange=()=>{get('speed-row').hidden=guided.checked}
  options.onsubmit=()=>{
      manual=guided.checked
      if(preview) return
      lesson.speed=Number(speed.value)
      try {
        localStorage.setItem('lesson-mode',manual?'guided':'auto')
        localStorage.setItem('lesson-speed',speed.value)
      } catch { /* The current session still works. */ }
  }
  options.onclose=()=>{
    if(preview) return
    if(lesson.guide && !lesson.skipping && manual!==lesson.guided) lesson.switchMode(manual,now())
    if(lesson.paused) lesson.resume(now())
    refresh()
  }
  function directions() {
    const g=lesson.guide
    if(!g) {showArrow();return}
    const moves=g.step.moves.map((_,i)=>g.nextMove(game.cube,i))
    if(guide!==g) {
      guide=g
      anchors=moves.map(m=>anchor(m,view))
      line.replaceChildren(...moves.map(()=>document.createElement('b')))
    }
    const cues=moves.map((m,i)=>cue(m,view,anchors[i]))
    const following=g.status==='following'
    showArrow(lesson.guided && following && !game.busy?cues[g.index]:undefined)
    cues.forEach(({word},i)=>{
      const el=line.children[i] as HTMLElement
      if(el.textContent!==word) el.textContent=word
      el.className=i<g.index?'pass':following && i===g.index?'current':''
    })
    const current=line.children[Math.min(g.index,moves.length-1)] as HTMLElement
    if(current) line.scrollLeft=current.offsetLeft-(line.clientWidth-current.clientWidth)/2
  }
  new ResizeObserver(directions).observe(line)

  function update() {
    const g=lesson.guide
    const visible=!!g && (lesson.active || lesson.guided)
    button('choose').disabled=game.busy || lesson.active
    button('learn').disabled=game.busy || lesson.active || !!game.practice?.complete
    if(game.practice) notice.hidden=true
    button('replay').hidden=visible || game.busy
    button('settings').disabled=lesson.stopping || (visible && game.busy && !lesson.active)
    if(panel.hidden===visible) {
      panel.hidden=!visible
      document.body.classList.toggle('learning',visible)
      get('session-actions').hidden=!visible
      if(visible) get('session-actions').append(actions)
      else panel.after(actions)
    }
    if(!visible) {
      showArrow()
      guide=undefined
      if(lesson.message) {
        notice.textContent=lesson.message
        notice.hidden=false
        window.clearTimeout(noticeTimer)
        noticeTimer=window.setTimeout(()=>{notice.hidden=true},1700)
        lesson.close()
      }
      return
    }
    notice.hidden=true
    get('stage').textContent=g.status==='done'?g.step.title+'已完成':g.step.title
    get('progress').textContent=g.index+' / '+g.step.moves.length
    button('skip').disabled=lesson.skipping || lesson.stopping || g.status!=='following' || (!lesson.active && game.busy)
    button('stop').disabled=lesson.stopping
    directions()
  }
  function beginPreview(){
    const original={manual,speed:lesson.speed}
    preview=true
    manual=false
    lesson.speed=500
    return ()=>{
      if(options.open) options.close()
      manual=original.manual
      lesson.speed=original.speed
      preview=false
      notice.hidden=true
    }
  }
  return {update,directions,beginPreview}
}
