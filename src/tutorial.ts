import { Quaternion, Vector3 } from 'three'
import { cue } from './directions.ts'
import { gesture } from './gesture.ts'
import type { Lesson } from './lesson.ts'
import type { Move } from './model.ts'
import type { createScene } from './render.ts'
import './tutorial.css'

const seenKey='fangcun-tutorial-seen'
type Point={x:number;y:number}
type Position=()=>Point
type Scene=ReturnType<typeof createScene>

export function tutorial(canvas:HTMLCanvasElement,scene:Scene,lesson:Lesson,
  now:()=>number,refresh:()=>void,preview:()=>()=>void) {
  const game=lesson.game
  const get=(id:string)=>document.getElementById(id)!
  const dialog=(id:string)=>get(id) as HTMLDialogElement
  const welcome=dialog('welcome'), tour=dialog('tour')
  const finger=get('finger'), trail=get('touch-trail')
  const center=(el:Element)=>{
    const r=el.getBoundingClientRect()
    return {x:r.left+r.width/2,y:r.top+r.height/2}
  }
  function remember(){
    try { localStorage.setItem(seenKey,'1') } catch { /* Storage is optional. */ }
  }
  get('dismiss').onclick=()=>{remember();welcome.close()}
  welcome.oncancel=remember
  get('replay').onclick=()=>{
    dialog('options').close()
    welcome.showModal()
  }
  get('start-tour').onclick=()=>{
    remember()
    welcome.close()
    void run()
  }
  try { if(localStorage.getItem(seenKey)) return } catch { /* First visit. */ }
  welcome.showModal()

  async function run(){
    const view=scene.view.clone()
    const restore=game.beginTutorial(now())
    const endPreview=preview()
    scene.resetView()
    document.body.classList.add('touring')
    refresh()
    tour.showModal()
    let cancelled=false
    const skip=()=>{cancelled=true}
    get('exit-tour').onclick=skip
    tour.oncancel=e=>{e.preventDefault();skip()}
    let last:Point={x:innerWidth*.58,y:innerHeight*.66}
    function place(p:Point) {
      last=p
      finger.style.transform='translate3d('+p.x+'px,'+p.y+'px,0)'
    }
    place(last)
    function caption(stage:number,title:string,tip:string){
      tour.dataset.step=String(stage)
      get('tour-count').textContent=stage+' / 4'
      get('tour-title').textContent=title
      get('tour-tip').textContent=tip
    }
    // A single cancellable frame loop keeps pointer, captions and cube in sync.
    const wait=(ms:number,draw?:(t:number)=>void)=>new Promise<void>((resolve,reject)=>{
      let elapsed=0,previous=performance.now()
      function frame(time:number) {
        if(cancelled) {reject('skip');return}
        elapsed+=Math.max(0,Math.min(time-previous,80))
        previous=time
        const t=Math.min(1,elapsed/ms)
        try {draw?.(t*t*(3-2*t))} catch(error) {reject(error);return}
        if(t===1) resolve()
        else requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    })
    async function approach(target:Position) {
      const from=last
      finger.style.opacity='1'
      await wait(490,t=>{
        const to=target()
        place({x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t})
      })
    }
    function press(){
      finger.querySelector('svg')!.animate([
        {transform:'rotate(-18deg) scale(1)'},{transform:'rotate(-18deg) scale(.71)'},
        {transform:'rotate(-18deg) scale(1)'}
      ],{duration:340,easing:'ease-in-out'})
      const ripple=document.createElement('i')
      finger.append(ripple)
      const wave=ripple.animate([{transform:'scale(.55)',opacity:1},{transform:'scale(3.1)',opacity:0}],{duration:540,easing:'ease-out'})
      wave.onfinish=()=>ripple.remove()
    }
    async function tap(el:HTMLElement) {
      el.classList.add('tour-target')
      await approach(()=>center(el))
      press()
      await wait(165)
      el.classList.remove('tour-target')
      el.click()
      await wait(420)
    }
    async function slide(from:Position,to:Position,move:(t:number)=>void,ms:number) {
      await approach(from)
      await wait(170)
      await wait(ms,t=>{
        move(t)
        const a=from(), b=to()
        const dx=(b.x-a.x)*t,dy=(b.y-a.y)*t
        place({x:a.x+dx,y:a.y+dy})
        trail.style.transform='translate('+a.x+'px,'+a.y+'px) rotate('+Math.atan2(dy,dx)+'rad)'
        trail.style.width=Math.hypot(dx,dy)+'px'
      })
      finger.style.opacity='0'
      trail.style.width='0'
      await wait(480)
    }
    async function swipe(move:Move) {
      const {point,tangent}=cue(move,scene.view)
      const projected=point.clone().applyQuaternion(scene.view)
      const d=tangent.clone().applyQuaternion(scene.view)
      const at=(k:number)=>()=>{
        const c=center(canvas)
        return {x:c.x+(projected.x+k*d.x)*scene.scale,y:c.y-(projected.y+k*d.y)*scene.scale}
      }
      const hit=scene.target(projected.x,projected.y)!
      const rotation=gesture(hit.hit,d.x,d.y,hit.view)
      let started=false
      await slide(at(-.72),at(.72),t=>{
        if(!started && t>.23){
          started=game.manual(rotation,now())
          refresh()
        }
      },650)
      while(game.busy) await wait(50)
    }
    async function mode(value:'auto'|'guided') {
      await tap(get('settings'))
      await tap(document.querySelector<HTMLInputElement>('input[value="'+value+'"]')!)
      await tap(get('save'))
    }
    try {
      caption(1,'调整视角','按住魔方外的空白处滑动，看看其他面。')
      await wait(650)
      const blank=()=>{
        const r=canvas.getBoundingClientRect()
        return {x:r.left+.18*r.width,y:r.top+.055*r.height}
      }
      const start=scene.view.clone()
      await slide(blank,()=>({x:blank().x+1.85*scene.scale,y:blank().y}),t=>{
        const axis=new Vector3(0,1,0)
        scene.view.copy(start).premultiply(new Quaternion().setFromAxisAngle(axis,t*1.85/1.95))
        scene.draw()
      },1550)
      caption(2,'转动魔方','在色块上滑动，就能转动这一行或这一列。')
      await wait(500)
      await swipe({axis:0,layer:1,direction:-1})
      await swipe({axis:1,layer:1,direction:1})
      caption(3,'指导我操作','在「设置」选「指导我操作」并保存。')
      await mode('guided')
      caption(3,'指导我操作','点「提示」，跟着箭头和高亮的方向字滑动。')
      await tap(get('learn'))
      finger.style.opacity='0'
      await wait(950)
      await swipe(lesson.guide!.nextMove(game.cube))
      caption(3,'指导我操作','箭头会指向下一步。点「停止演示」退出提示。')
      await wait(650)
      await tap(get('stop'))
      caption(4,'为我演示','在「设置」里切换到「为我演示」。')
      await mode('auto')
      caption(4,'为我演示','点「提示」自动还原，本局计时停止。')
      await tap(get('learn'))
      finger.style.opacity='0'
      while(lesson.active) await wait(80)
      caption(4,'学会了，轮到你了','点「打乱」开始挑战，或进入「步骤学习」单独练习。')
      await wait(1900)
    } catch(error) {
      if(error!=='skip') console.error('教程演示未完成',error)
    } finally {
      document.querySelectorAll('.tour-target').forEach(el=>el.classList.remove('tour-target'))
      finger.style.opacity='0'
      trail.style.width='0'
      endPreview()
      restore(now())
      scene.view.copy(view)
      document.body.classList.remove('touring')
      tour.close()
      refresh()
    }
  }
}
