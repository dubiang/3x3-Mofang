import { Cube, type Move } from './model.ts'
import { centers, commands, read } from './solver/notation.ts'
import { level, stages, trainingCases } from './solver/patterns.ts'

export type Exercise = { stage:number; complete:boolean }

// Only use algorithms that preserve all earlier layers. Check every
// combination on a scratch cube so it cannot start with the target solved.
export function exerciseMoves(stage:number,random=Math.random) {
  if(!Number.isInteger(stage) || !stages[stage]) throw RangeError('未知练习阶段')
  const cube=new Cube()
  const frame=centers(cube)
  const moves:Move[]=[]
  const cases=trainingCases(stage)
  const rounds=[25,5,3,2,2,2,1][stage]
  for(let i=0;i<rounds;i++){
    const offset=Math.floor(random()*cases.length)
    let accepted=false
    for(let n=0;n<cases.length;n++) {
      const turns=commands(cases[(offset+n)%cases.length],frame)
      if(turns[0].axis===moves.at(-1)?.axis && stage===0) continue
      const test=new Cube()
      for(const m of [...moves,...turns]) test.apply(m)
      if(level(read(test))!==stage) continue
      moves.push(...turns)
      accepted=true
      break
    }
    if(!accepted) break
  }
  if(!moves.length) throw Error('未找到练习起点')
  return moves
}

export function reached(cube:Cube,stage:number) {
  return level(read(cube))>stage
}
