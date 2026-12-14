import { Cube, type Move } from '../model.ts'
import { centers, commands, label, location, read, reference, type Frame, type State } from './notation.ts'
import { conditions, correct, level, path, stages, targets } from './patterns.ts'

export interface Step {
  stage:number
  title:string
  goal:string
  detail:string
  condition:string
  reference:string
  frame:Frame
  preparation:string[]
  formula:string[]
  tokens:string[]
  moves:Move[]
  before:State
  after:State
  achieved:(state:State)=>boolean
}
export function matches(state:State,expected:State) {
  return Object.keys(expected).every(id=>expected[id]===state[id])
}
function plan(stage:number,state:State) {
  const ids=targets(stage)
  if(stage>=3) {
    const route=path(stage,ids,ids.map(id=>state[id]),[])
    // Pair U setup with its algorithm; keep a single case per hint.
    const n=route[0].tokens.length===1 && route.length>1 ? 2 : 1
    return {route:route.slice(0,n),id:'',locked:[],remaining:route.length-n}
  }
  const locked=ids.filter(id=>state[id]===id)
  const options=ids.filter(id=>state[id]!==id).map(id=>{
    const tracked=stage===0?[id,...locked]:[id]
    const route=path(stage,tracked,tracked.map(k=>state[k]),stage===0?[]:locked)
    return {route:route.slice(),id,locked,remaining:0}
  })
  // Prefer a natural setup and insertion over a lone quarter-turn drill.
  const rank=(r:typeof options[number])=>r.route.length===1 && r.route[0].tokens.length===1 &&
    !r.route[0].tokens[0].endsWith('2') ? 2.5 : r.route.length
  return options.sort((a,b)=>rank(a)-rank(b))[0]
}
function build(cube:Cube,before:State,stage:number):Step {
  const {route,id,locked,remaining}=plan(stage,before)
  const frame=centers(cube)
  // If a middle edge is trapped, teach extraction separately from insertion.
  const extract=stage===2 && !before[id].includes('U') && route.length>1
  if(extract) route.splice(1)
  const prep=route.length>1 && route[0].tokens[0][0]==='U' && route[0].tokens.length===1
  const preparation=prep?route[0].tokens.slice():[]
  const formula=route.slice(prep?1:0).flatMap(a=>a.tokens)
  // Merge adjacent setup turns into the first move of the insertion.
  if(preparation.length && formula[0][0]==='U') {
    const powers=['','U','U2',"U'"]
    const net=(powers.indexOf(preparation.pop()!)+powers.indexOf(formula.shift()!))%4
    if(net) preparation.push(powers[net])
  }
  // A single alignment can be practiced as a half-turn and a return.
  // The equivalent direct turn is also recognized by the goal predicate.
  const alignment=!preparation.length && formula.length===1 && !formula[0].endsWith('2')
  if(alignment) {
    const face=formula[0][0]
    preparation.push(face+'2')
    formula[0]=formula[0]===face?face+"'":face
  }
  const tokens=[...preparation,...formula]
  const moves=commands(tokens,frame)
  // Practice all three quarter turns in the same direction. R2 can go
  // either way; do not accidentally reach the goal on its first half.
  if(alignment) {
    moves[0]={...moves[2]}
    moves[1]={...moves[2]}
  }
  for(const move of moves) cube.apply(move)
  const after=read(cube)
  const ids=targets(stage)
  const done=level(after)>stage
  const fixed=ids.filter(k=>correct(stage,k,after[k]))
  let goal=stage<3?['对齐','插入','插入'][stage]+label(id)+(stage===1?'角块':'棱块') : conditions[stage]
  if(extract) goal='把'+label(id)+'棱块移到顶层，准备重新插入'
  if(alignment) goal+='（沿末步方向先转半圈，也可直接转 '+route[0].tokens[0]+'）'
  if(!done && stage>=3) {
    const list=fixed.map(label).join('、')
    goal=stage===3?'翻出两条黄棱，组成直线或折角':
      stage===4?(list?'对齐'+list+'棱块':'调整黄棱排列，为对齐做准备'):
      stage===5?'轮换三个黄角，让'+list+'归位':
      '成对转正黄角，保留已经对齐的棱块'
  }
  const changed=ids.filter(k=>before[k]!==after[k])
  const detail=stage<3?location(id,before[id])+' → '+location(id,after[id]):
    stage===3?'观察黄心周围的四条棱，先翻色再对齐侧面':
    stage===4?'让黄棱侧色对准同色中心，暂不看角块':
    stage===5?'只检查角块的三种颜色，不要求黄色朝上':
    '调整'+changed.map(label).join('、')+'角，整组做完再检查底层'
  function achieved(s:State) {
    const current=level(s)
    if(current!==stage) return current>stage
    if(stage<3) return locked.every(k=>s[k]===k) && (s[id]===id || (extract && s[id].includes('U')))
    if(done) return false
    if(!fixed.every(k=>correct(stage,k,s[k])) && stage!==3) return false
    return path(stage,ids,ids.map(k=>s[k]),[]).length<=remaining
  }
  if(!achieved(after)) throw Error('公式未通过验证：'+goal)
  return {stage,title:stages[stage],goal,detail,condition:conditions[stage],reference,frame,
    preparation,formula,tokens,moves,before,after,achieved}
}

export function solve(source:Cube,firstOnly=false) {
  const cube=new Cube()
  cube.pieces.splice(0,cube.pieces.length,...source.snapshot())
  const steps:Step[]=[]
  let state=read(cube)
  while(level(state)<7) {
    if(steps.length>=48) throw Error('超出层先法步骤上限')
    const step=build(cube,state,level(state))
    steps.push(step)
    state=step.after
    if(firstOnly) return steps
  }
  if(!cube.isSolved()) throw Error('终局验证失败')
  return steps
}
