import { stages, conditions } from './solver/patterns.ts'
import type { Game } from './game.ts'

const labels = {free:'自由操作',shuffling:'正在打乱',ready:'等待开始',running:'正在计时',hinted:'计时停止',finished:'还原完成'}
const pad = (n:number) => String(n).padStart(2,'0')
export function formatTime(ms:number) {
  const n = Math.floor(ms/10)
  return pad(Math.floor(n/6000))+':'+pad(Math.floor(n/100)%60)+'.'+pad(n%100)
}
export function controls(game:Game) {
  const element = (id:string) => document.getElementById(id)!
  const button = (id:string) => element(id) as HTMLButtonElement
  const timer = element('timer'), steps = element('steps'), phase = element('phase')
  const result = element('result')
  const undo = button('undo'), redo = button('redo'), shuffle = button('shuffle')
  function clock(now:number) {
    const value = formatTime(game.elapsed(now))
    if (timer.textContent !== value) timer.textContent = value
  }
  function update(now:number) {
    clock(now)
    const practice=game.practice
    const inPractice=!!practice
    document.body.classList.toggle('practice',inPractice)
    element('exercise').hidden=!practice
    element('hint-stop').hidden=game.phase!=='hinted' && !(game.result && game.usedHint)
    element('learn').querySelector('b')!.textContent=inPractice?'学习':'提示'
    element('choose').querySelector('b')!.textContent=inPractice?'换步骤':'步骤学习'
    element('cube').querySelector('b')!.textContent=inPractice?'返回游玩':'重置魔方'
    shuffle.querySelector('b')!.textContent=inPractice?'再练一次':'打乱'
    if(practice){
      element('exercise-name').textContent=stages[practice.stage]
      element('condition').textContent=practice.complete?
        (game.assists?'已完成 · 使用辅助':'已独立完成')+' · '+game.steps+' 步':conditions[practice.stage]
    }
    phase.textContent = game.demonstrating?'演示中':
      practice?(game.phase==='shuffling'?'准备中':practice.complete?'练习完成':'步骤练习'):
      game.phase==='hinted'?labels.hinted:
      game.autoSolve && !game.result && game.phase!=='free'?'自动还原':
      labels[game.phase]+(game.assists && (game.phase==='running' || game.phase==='ready')?' · 辅助':'')
    phase.dataset.state = practice?.complete?'finished':game.phase
    steps.textContent = String(game.steps)
    undo.disabled = !game.canUndo
    redo.disabled = !game.canRedo
    shuffle.disabled = game.busy || game.demonstrating
    const r = game.result
    const message = r?.mode==='automatic'?'自动还原 · 累计自动转层 '+r.automatic+' 次':r ? (game.usedHint?'辅助还原':formatTime(r.time))+' · '+r.steps+' 步 · 操作 '+r.operations+' 次 · '+
      (r.assists ? '辅助 '+r.assists+' 次' : '无辅助') : ''
    if (result.textContent !== message) result.textContent = message
    document.body.classList.toggle('finished',!!r)
  }
  return {update,clock,undo,redo,shuffle,reset:button('cube'),view:button('view')}
}
