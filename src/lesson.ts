import { Cube, axes, inverse, type Move } from './model.ts'
import { teaching, demoSpeeds } from './config.ts'
import type { Game } from './game.ts'
import { matches, solve, type Step } from './solver/solve.ts'
import { read, centers, faces, count, type State } from './solver/notation.ts'
import { level } from './solver/patterns.ts'

// Compare sticker configurations, so undo, alternative paths and either
// direction of a half turn are understood without rewriting player moves.
export class Guide {
  step: Step
  prefixes:State[]=[]
  private halves=new Map<number,State>()
  private reversed=false
  index=0
  status:'following'|'invalid'|'done'='following'
  constructor(step:Step, source:Cube) {
    this.step=step
    const copy=new Cube()
    copy.pieces.splice(0,copy.pieces.length,...source.snapshot())
    this.prefixes.push(read(copy))
    for(const token of step.tokens) {
      if(count(token)===2) {
        const move=step.moves[this.prefixes.length-1]
        copy.apply(inverse(move))
        this.halves.set(this.prefixes.length,read(copy))
        copy.apply(move)
      }
      for(let j=0;j<count(token);j++){
        copy.apply(step.moves[this.prefixes.length-1])
        this.prefixes.push(read(copy))
      }
    }
    if(!matches(this.prefixes.at(-1)!,step.after)) throw Error('演示起点已变化')
  }
  nextMove(cube:Cube,index=this.index):Move {
    // All three layers may have been rotated by hand since the hint opened.
    const move=this.step.moves[index]
    const face=faces.find(f=>this.step.frame[f]===move.layer*(move.axis+1))!
    const current=centers(cube)[face]
    const layer=Math.sign(current)
    const direction=move.direction*layer*move.layer*(this.reversed && index===this.index?-1:1)
    return {axis:axes[Math.abs(current)-1],layer,direction:direction>0?1:-1}
  }
  check(state:State) {
    this.reversed=false
    const index=this.prefixes.findIndex(p=>matches(state,p))
    if(index<0) for(const [half,pose] of this.halves) {
      if(matches(state,pose) && !this.step.achieved(state)) {
        this.index=half
        this.status='following'
        this.reversed=true
        return
      }
    }
    if(matches(state,this.step.after) || (index<0 && this.step.achieved(state))) {
      this.index=this.step.moves.length
      this.status='done'
    } else if(index>=0) {
      this.index=index
      this.status='following'
    } else this.status='invalid'
  }
}

export class Lesson {
  game:Game
  guide?:Guide
  plan:Step[]=[]
  group=0
  guided=false
  skipping=false
  full=false
  paused=false
  stopping=false
  speed=teaching.full
  message=''
  private waitUntil=0
  private single=false
  private boundary=false
  private committed=false
  private guideAfterTurn=false
  constructor(game:Game) {
    this.game=game
    game.onReset=()=>this.close()
    game.onCommit=()=>{
      if(game.practice?.complete) {this.close();return}
      if(!this.guide) {this.message='';return}
      if(this.active) this.committed=true
      else {
        this.message=''
        this.guide.check(read(game.cube))
        if(this.guided && this.guide.status!=='following') {
          // A different legal path can change the next case entirely.
          this.plan=solve(game.cube,true)
          if(this.plan.length) this.guide=new Guide(this.plan[0],game.cube)
          else {this.close();this.message='魔方已还原'}
        }
      }
    }
  }
  get active(){return this.game.demonstrating}
  get needsFrame(){return this.active && (!this.paused || this.committed)}
  get progress(){
    const total=this.plan.reduce((n,s)=>n+s.moves.length,0)
    const done=this.plan.slice(0,this.group).reduce((n,s)=>n+s.moves.length,0)+(this.guide?.index??0)
    return {done,total}
  }
  close(){
    this.game.demonstrating=false
    this.guide=undefined
    this.message=''
    this.plan=[]
    this.group=this.waitUntil=0
    this.guideAfterTurn=this.guided=this.skipping=false
    this.paused=this.stopping=this.boundary=this.committed=this.single=this.full=false
  }
  open(full:boolean,now:number) {
    if(this.game.busy || this.active) return
    this.close()
    if(this.game.cube.isSolved()) {this.message='魔方已还原';return}
    this.plan=solve(this.game.cube,!full)
    this.guide=new Guide(this.plan[0],this.game.cube)
    this.full=full
    this.game.assist(full)
    if(full) this.start(now)
  }
  learn(guided:boolean,now:number) {
    if(this.game.busy || this.active) return
    this.game.stopForHint(now)
    this.open(!guided,now)
    this.guided=guided && !!this.guide
  }
  switchMode(guided:boolean,now:number) {
    if(!this.guide || this.skipping || this.stopping) return
    if(this.game.busy) {this.guideAfterTurn=guided;return}
    const current=this.guide
    this.close()
    if(current.status!=='following') {this.learn(guided,now);return}
    this.guide=current
    this.plan=[current.step]
    this.guided=guided
    this.full=!guided
    if(this.full) {
      this.game.assist(true)
      // Continue this exact group, even inside a temporarily broken layer.
      this.start(now)
    }
  }
  skip(now:number) {
    if(!this.guide || this.stopping || this.skipping || this.guide.status!=='following') return
    if(!this.active && this.game.busy) return
    this.skipping=true
    this.guided=false
    this.waitUntil=0
    this.paused=this.single=false
    if(!this.active) this.start(now)
  }
  start(now:number) {
    if(this.active || this.game.busy || this.guide?.status!=='following') return
    if(!this.full) this.game.assist()
    this.game.demonstrating=true
    this.pump(now)
  }
  pause(){if(this.active) this.paused=true}
  resume(now:number,one=false) {
    if(!this.active || this.stopping) return
    this.single=one
    this.paused=false
    this.waitUntil=0
    this.pump(now)
  }
  stop(){
    if(!this.active) {this.close();return}
    if(this.game.busy) this.stopping=true
    else this.close()
  }
  pump(now:number) {
    if(!this.active || this.game.busy || !this.guide) return
    if(this.stopping) {this.close();return}
    if(this.committed) {
      this.committed=false
      const g=this.guide, state=read(this.game.cube)
      g.index++
      if(!matches(state,g.prefixes[g.index])) {
        this.close()
        this.message='状态已变化，请重新生成公式'
        return
      }
      g.check(state)
      if(g.index===g.step.moves.length) {
        if(!g.step.achieved(state)) throw Error('演示目标未达成')
        g.status='done'
        const completed=level(state)>g.step.stage
        if(this.skipping) {
          if(completed) {
            this.close()
            this.message=this.game.cube.isSolved()?'魔方已还原':g.step.title+'已完成'
            return
          }
          // Keep the remaining part of a manually started formula intact.
          // Plan another group only after its verified endpoint.
          if(this.group+1===this.plan.length) this.plan.push(...solve(this.game.cube,true))
        }
        if(this.full && this.group+1===this.plan.length && !this.game.cube.isSolved()) {
          this.plan.push(...solve(this.game.cube))
        }
        this.message=completed?g.step.title+'已完成':'本步骤已完成'
        if(this.group+1===this.plan.length) {
          this.game.demonstrating=false
          this.paused=false
          this.message=this.game.cube.isSolved()?'魔方已还原':'本步骤已完成'
          return
        }
        this.boundary=true
        if(completed) this.waitUntil=now+teaching.stagePause
        if(this.single) this.paused=true
      }
    }
    if(this.guideAfterTurn) {this.switchMode(true,now);return}
    if(this.paused || now<this.waitUntil) return
    if(this.boundary) {
      this.group++
      this.guide=new Guide(this.plan[this.group],this.game.cube)
      this.boundary=false
      this.message=''
    }
    this.game.demo(this.guide.nextMove(this.game.cube),now,this.skipping?demoSpeeds.极速:this.full?this.speed:teaching.group)
  }
}
