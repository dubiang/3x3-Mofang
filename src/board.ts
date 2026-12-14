import { ranking, readScores, saveScore, scoreFor, type Period, type Score } from './ranking.ts'
import { formatTime } from './ui.ts'
import type { Game } from './game.ts'

const dialog=document.querySelector<HTMLDialogElement>('#board')!
const tabs=dialog.querySelectorAll<HTMLButtonElement>('[data-period]')
const rows=dialog.querySelector('tbody')!
const status=dialog.querySelector('p')!
const unsaved:Score[]=[]
let period:Period='week'

export function recordFinish(game:Game) {
  if(document.body.classList.contains('touring')) return
  const score=scoreFor(game)
  if(!score) return
  try {
    saveScore(localStorage,score)
    navigator.storage?.persist?.().catch(()=>{})
  } catch {
    unsaved.push(score)
  }
  if(dialog.open) render()
}

function render() {
  tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.period===period)))
  let scores:Score[]=[]
  let unavailable=false
  try { scores=readScores(localStorage) } catch { unavailable=true }
  const list=ranking(scores.concat(unsaved),period)
  const pad=(v:number)=>String(v).padStart(2,'0')
  rows.replaceChildren()
  list.forEach((s,i)=>{
    const row=rows.insertRow(), date=new Date(s.at)
    row.insertCell().textContent=String(i+1)
    row.insertCell().textContent=formatTime(s.time)
    const cell=row.insertCell()
    cell.textContent=date.getFullYear()+'.'+pad(date.getMonth()+1)+'.'+pad(date.getDate())+' '+pad(date.getHours())+':'+pad(date.getMinutes())
  })
  status.textContent=unavailable||unsaved.length?'本地存储不可用，未保存的成绩仅在本页保留':
    !list.length?'点击「打乱」后独立还原，全程不使用提示、撤销或重做即可上榜。':
    (period==='week'?'本周一至周日':period==='month'?'本月':'全部时间')+' · '+list.length+' 次还原 · 仅限本机'
  dialog.querySelector('section')!.scrollTop=0
}
tabs.forEach(b=>b.onclick=()=>{period=b.dataset.period as Period; render()})
document.getElementById('ranking')!.onclick=()=>{render();dialog.showModal()}
window.addEventListener('storage',()=>{if(dialog.open) render()})
document.addEventListener('visibilitychange',()=>{if(dialog.open && !document.hidden) render()})
