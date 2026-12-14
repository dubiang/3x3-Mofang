import { recordFinish } from './board.ts'
import { tutorial } from "./tutorial.ts"
import { SessionClock } from './clock.ts'
import { Lesson } from './lesson.ts'
import { teachingUI } from './teaching-ui.ts'
import { centers } from './solver/notation.ts'
import { gesture, initialView, units } from './gesture.ts'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { Game } from './game.ts'
import { controls } from './ui.ts'
import { Cube } from './model.ts'
import { createScene } from './render.ts'
import { soundControl } from './sound.ts'
import './style.css'

const canvas = document.querySelector('canvas')!
const clock = new SessionClock()
const cube = new Cube()
let frame = 0
const scene = createScene(canvas,cube,requestDraw)
const play=soundControl(document.querySelector<HTMLButtonElement>('#sound')!)
const game = new Game(cube,{...scene,begin(move){scene.begin(move);play('turn')}})
game.phase='ready'
const ui = controls(game)
const lesson = new Lesson(game)
const playView=scene.view.clone()
function align(){
  drag=undefined
  const f=centers(cube)
  const [right,up,front]=[f.R,f.U,f.F].map(n=>units[Math.abs(n)-1].clone().multiplyScalar(Math.sign(n)))
  const basis=new Matrix4().makeBasis(right,up,front)
  scene.view.copy(initialView()).multiply(new Quaternion().setFromRotationMatrix(basis).invert())
  scene.draw()
}
function practice(stage:number){
  if(!game.practice) playView.copy(scene.view)
  if(game.practiceStage(stage,clock.now())) align()
  refresh()
}
const teaching=teachingUI(lesson,refresh,()=>clock.now(),align,scene.view,scene.showArrow,practice)
function requestDraw() {
  if (!frame) frame = requestAnimationFrame(tick)
}
function schedule() {
  if (lesson.needsFrame || game.busy || game.phase === 'running') requestDraw()
}
function tick() {
  frame = 0
  const now = clock.now()
  const before=game.operations+game.automatic, phase=game.phase, group=lesson.group, active=lesson.active
  if(game.busy) {
    const completed=game.practice?.complete
    game.tick(now)
    if(phase==='running' && game.phase==='finished') recordFinish(game)
    if((phase!=='finished' && game.phase==='finished') || (!completed && game.practice?.complete)) play('success')
  }
  lesson.pump(now)
  if(before!==game.operations+game.automatic || phase!==game.phase || group!==lesson.group || active!==lesson.active) {
    ui.update(now)
    teaching.update()
  } else ui.clock(now)
  scene.flush()
  schedule()
}
function refresh() {
  ui.update(clock.now())
  teaching.update()
  schedule()
}
refresh()
let drag: { id:number; x:number; y:number; target:ReturnType<typeof scene.target> } | undefined
document.body.onpointerdown = e => {
  if (e.target instanceof Element && e.target.closest("button,select,dialog,#lesson")) return
  if (drag || e.button !== 0 || !e.isPrimary) return
  const rect = canvas.getBoundingClientRect()
  const target = scene.target((e.clientX-rect.left-rect.width/2)/scene.scale,
    (rect.top+rect.height/2-e.clientY)/scene.scale)
  if (target && !game.available) return
  canvas.setPointerCapture(e.pointerId)
  drag = {id:e.pointerId,x:e.clientX,y:e.clientY,target}
}
function move(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return
  const dx = e.clientX-drag.x, dy = drag.y-e.clientY
  const distance = Math.hypot(dx,dy)
  if (drag.target) {
    if (distance < (e.pointerType === 'mouse' ? 8 : 13)) return
    game.manual(gesture(drag.target.hit,dx,dy,drag.target.view),clock.now())
    refresh()
    drag = undefined
  } else if (distance) {
    const axis = new Vector3(-dy,dx,0).normalize()
    scene.view.premultiply(new Quaternion().setFromAxisAngle(axis,distance/(scene.scale*1.95))).normalize()
    teaching.directions()
    drag.x = e.clientX
    drag.y = e.clientY
    scene.draw()
  }
}
canvas.onpointermove = move
function end(e: PointerEvent) { if (drag?.id === e.pointerId) drag = undefined }
canvas.onpointerup = e => { move(e); end(e) }
canvas.onpointercancel = canvas.onlostpointercapture = end
canvas.oncontextmenu = e => e.preventDefault()
ui.reset.onclick = () => {
  drag = undefined
  cancelAnimationFrame(frame)
  frame = 0
  if(game.practice){
    game.leavePractice(clock.now())
    scene.view.copy(playView)
  } else {
    game.reset()
    game.phase='ready'
  }
  refresh()
}
ui.view.onclick = () => { drag = undefined; scene.resetView(); teaching.directions() }
ui.shuffle.onclick = () => {
  drag=undefined
  if(game.practice) practice(game.practice.stage)
  else {game.shuffle(clock.now());refresh()}
}
ui.undo.onclick = () => { game.undo(clock.now()); refresh() }
ui.redo.onclick = () => { game.redo(clock.now()); refresh() }
document.addEventListener('visibilitychange',() => {
  clock.visibility(document.hidden)
  if (document.hidden) drag = undefined
  refresh()
})
tutorial(canvas,scene,lesson,()=>clock.now(),refresh,teaching.beginPreview)

import './pwa.ts'
