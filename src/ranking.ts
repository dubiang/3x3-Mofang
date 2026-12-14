import { scrambleLength } from './config.ts'
import type { Game } from './game.ts'

export type Score = { at:number; time:number; assists:number }
export type Period = 'week'|'month'|'life'

export function scoreFor(game:Game, at=Date.now()):Score|undefined {
  const result=game.result
  // Only a play-mode shuffle sets sequence. Manual turns stay locked until it finishes.
  if(game.sequence.length!==scrambleLength || game.phase!=='finished' || !result || game.practice || game.usedHint ||
     result.assists || result.automatic || result.mode!=='manual' || result.time<=0) return
  return {at,time:result.time,assists:result.assists}
}

export function ranking(scores:Score[],period:Period,now=new Date()) {
  const y=now.getFullYear(),m=now.getMonth()
  const monday=now.getDate()-(now.getDay()+6)%7
  const [start,end]=period==='week'
    ? [+new Date(y,m,monday),+new Date(y,m,monday+7)]
    : period==='month' ? [+new Date(y,m,1),+new Date(y,m+1,1)] : [-Infinity,Infinity]
  return scores.filter(s=>s.at>=start && s.at<end)
    .sort((a,b)=>Math.floor(a.time/10)-Math.floor(b.time/10)||a.at-b.at)
}

// Separate keys keep simultaneous finishes in different tabs independent.
const prefix='fangcun-score-v2:'
export function saveScore(storage:Storage,score:Score) {
  storage.setItem(prefix+score.at+'-'+Math.random().toString(36).slice(2),JSON.stringify(score))
}
export function readScores(storage:Storage) {
  const scores:Score[]=[]
  for(const key of Object.keys(storage)) {
    if(!key.startsWith(prefix)) continue
    let s
    try { s=JSON.parse(storage.getItem(key)!) } catch { continue }
    if(s && Number.isFinite(new Date(s.at).getTime()) && Number.isFinite(s.at) &&
       Number.isFinite(s.time) && s.time>0 && s.assists===0) scores.push(s)
  }
  return scores
}
