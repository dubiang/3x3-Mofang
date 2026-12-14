import { exerciseMoves, reached, type Exercise } from './practice.ts'
import { Cube, inverse, axes, type Move } from './model.ts'
import { durations, queueLimit, scrambleLength, type Action, type Durations } from './config.ts'

export function scramble(random = Math.random) {
  const moves: Move[] = []
  while (moves.length < scrambleLength) {
    const choices = axes.filter(i => i !== moves.at(-1)?.axis)
    moves.push({axis:choices[Math.floor(random()*choices.length)],
      layer:random()<.5 ? -1 : 1, direction:random()<.5 ? -1 : 1})
  }
  return moves
}

type Phase = 'free' | 'shuffling' | 'ready' | 'running' | 'hinted' | 'finished'
type Entry = {move:Move; automatic?:boolean}
type Command = Entry & { kind:Action | 'demo'; duration?:number }
type Result = Readonly<{time:number; steps:number; operations:number; assists:number; automatic:number; mode:"manual"|"assisted"|"automatic"}>
export interface Animator {
  begin(move:Move):void
  progress(t:number):void
  snap():void
}

export class Game {
  phase: Phase = 'free'
  sequence: readonly Move[] = []
  result?: Result
  operations = 0
  assists = 0
  steps = 0
  automatic = 0
  demonstrating = false
  autoSolve = false
  onReset?:()=>void
  onCommit?: (move:Move)=>void
  practice?: Exercise
  private saved?: ReturnType<Game['saveRound']>
  usedHint=false
  private frozen=0
  private start = 0
  private history: Entry[] = []
  private cursor = 0
  private pending: Command[] = []
  private active?: Command & { since:number; duration:number }
  private animator: Animator
  private speeds: Durations
  readonly cube: Cube

  constructor(cube:Cube, animator:Animator, speeds = durations) {
    this.cube = cube
    this.animator = animator
    this.speeds = speeds
  }

  elapsed(now:number) {
    return this.result?.time ?? (this.phase==='hinted'?this.frozen:this.phase === 'running' ? Math.max(0,now-this.start) : 0)
  }
  get busy() { return !!this.active }
  get available() { return !this.practice?.complete && !this.demonstrating && this.phase !== 'shuffling' && this.pending.length < queueLimit }
  get canUndo() { return this.available && this.cursor > 0 }
  get canRedo() { return this.available && this.cursor < this.history.length }

  private clear() {
    this.onReset?.()
    this.history = []
    this.usedHint=false
    this.automatic=this.frozen=0
    this.autoSolve=this.demonstrating=false
    this.cursor = this.steps = this.operations = this.assists = this.start = 0
    this.result = undefined
    this.sequence = []
    this.pending = []
    this.active = undefined
  }

  stopForHint(now:number) {
    if(this.practice || this.busy || this.cube.isSolved()) return
    if(this.phase==='running' || this.phase==='ready') {
      this.usedHint=true
      this.frozen=this.elapsed(now)
      this.phase='hinted'
    }
  }

  private saveRound(now:number) {
    const {phase,sequence,result,operations,assists,steps,automatic,autoSolve,history,cursor}=this
    return {phase,sequence,result,operations,assists,steps,automatic,autoSolve,history,cursor,
      usedHint:this.usedHint,elapsed:this.elapsed(now),pieces:this.cube.snapshot()}
  }

  practiceStage(stage:number,now:number) {
    if(this.busy || this.demonstrating) return false
    const moves=exerciseMoves(stage)
    this.saved ??= this.saveRound(now)
    this.clear()
    this.practice={stage,complete:false}
    this.cube.reset()
    this.animator.snap()
    this.phase='shuffling'
    this.pending=moves.map(move=>({kind:'shuffle',move}))
    this.next(now)
    return true
  }

  leavePractice(now:number) {
    if(!this.saved) return
    this.restoreRound(this.saved,now)
    this.practice=this.saved=undefined
  }

  // Reuse the renderer, but isolate turns, timing and undo history.
  beginTutorial(now:number) {
    const saved=this.saveRound(now)
    const practice=this.practice
    const speeds=this.speeds
    this.clear()
    this.practice=undefined
    this.speeds={...speeds,manual:360}
    this.cube.reset()
    this.animator.snap()
    this.phase='ready'
    return (end:number)=>{
      this.speeds=speeds
      this.practice=practice
      this.restoreRound(saved,end)
    }
  }

  private restoreRound(snapshot:ReturnType<Game['saveRound']>,now:number) {
    const {pieces,elapsed,...round}=snapshot
    this.clear()
    Object.assign(this,round)
    this.start=now-elapsed
    this.frozen=elapsed
    // Keep piece object identities used by the Three.js mesh map.
    this.cube.pieces.forEach((p,i)=>Object.assign(p,pieces[i]))
    this.animator.snap()
  }

  reset() {
    this.practice=this.saved=undefined
    this.clear()
    this.phase = 'free'
    this.cube.reset()
    this.animator.snap()
  }

  shuffle(now:number) {
    if (this.busy || this.demonstrating || this.practice) return false
    this.clear()
    this.phase = 'shuffling'
    this.sequence = scramble()
    this.pending = this.sequence.map(move => ({kind:'shuffle',move}))
    this.next(now)
    return true
  }

  // Reserve history at admission so queued undo/redo sees all earlier inputs.
  // Visible counters and the model only advance at animation boundaries.
  manual(move:Move, now:number) {
    if (!this.available) return false
    if (this.phase === 'ready') {
      this.phase = 'running'
      this.start = now
    }
    this.history.length = this.cursor
    this.history.push({move})
    this.cursor++
    return this.enqueue('manual',move,now)
  }
  undo(now:number) {
    if (!this.canUndo) return false
    const entry=this.history[--this.cursor]
    return this.enqueue('undo',inverse(entry.move),now,entry.automatic)
  }
  redo(now:number) {
    if (!this.canRedo) return false
    const entry=this.history[this.cursor++]
    return this.enqueue('redo',entry.move,now,entry.automatic)
  }
  assist(full=false) {
    this.assists++
    if(full) this.autoSolve=true
  }
  demo(move:Move,now:number,duration:number) {
    if(!this.demonstrating || this.busy || this.phase==='shuffling') return false
    this.history.length=this.cursor
    this.cursor++
    this.history.push({move,automatic:true})
    this.pending.push({kind:'demo',move,duration,automatic:true})
    this.next(now)
    return true
  }
  private enqueue(kind:Action, move:Move, now:number,automatic=false) {
    this.pending.push({kind,move,automatic})
    if (!this.busy) this.next(now)
    return true
  }
  private next(since:number) {
    const cmd = this.pending.shift()
    if (!cmd) return
    this.active = {...cmd,since,duration:cmd.kind==='demo'?cmd.duration!:this.speeds[cmd.kind]}
    this.animator.begin(cmd.move)
  }

  tick(now:number) {
    const a = this.active
    if (!a) return
    const end = a.since + a.duration
    if (now < end) {
      this.animator.progress(Math.max(0,(now-a.since)/a.duration))
      return
    }
    this.active = undefined
    this.cube.apply(a.move)
    this.animator.snap()
    if (a.kind === 'shuffle') {
      if (!this.pending.length) this.phase = this.practice?'free':'ready'
    } else {
      if (!a.automatic) this.steps += a.kind === 'undo' ? -1 : 1
      if (a.kind==='demo') this.automatic++
      else {
        this.operations++
        if (a.kind !== 'manual') this.assists++
      }
      if(this.practice && reached(this.cube,this.practice.stage)) {
        this.practice.complete=true
        this.pending=[]
      }
      this.onCommit?.(a.move)
      if ((this.phase === 'running' || this.phase === 'ready' || this.phase==='hinted') && this.cube.isSolved()) {
        this.result = Object.freeze({time:this.elapsed(end),steps:this.steps,
          operations:this.operations,assists:this.assists,automatic:this.automatic,
          mode:this.autoSolve?'automatic':this.assists?'assisted':'manual'})
        this.phase = 'finished'
      }
    }
    // Carry frame overshoot without skipping entire moves after a suspended tab.
    this.next(now-end < a.duration/2 ? end : now)
    if (this.busy) this.previewNext(now)
  }

  private previewNext(now:number) {
    const a = this.active!
    this.animator.progress(Math.min(1,(now-a.since)/a.duration))
  }
}
