import test from 'node:test'
import assert from 'node:assert/strict'
import { Cube, type Move } from '../src/model.ts'
import { Game } from '../src/game.ts'
import { Lesson } from '../src/lesson.ts'
import { exerciseMoves } from '../src/practice.ts'
import { stages,level } from '../src/solver/patterns.ts'
import { read } from '../src/solver/notation.ts'
import { solve } from '../src/solver/solve.ts'

const x:Move={axis:0,layer:1,direction:1}
const y:Move={axis:1,layer:0,direction:-1}
function setup(){
  const cube=new Cube()
  const game=new Game(cube,{begin(){},progress(){},snap(){}})
  const lesson=new Lesson(game)
  game.phase='ready'
  let time=0
  function advance(ms=150){ time+=ms;game.tick(time);lesson.pump(time) }
  function manual(m:Move){assert(game.manual(m,time));advance()}
  function practice(i:number){
    assert(game.practiceStage(i,time))
    assert(!game.manual(x,time))
    for(let n=0;n<100 && game.busy;n++) advance(50)
    assert(!game.busy && !lesson.guide)
    assert.equal(game.operations+game.steps+game.automatic,0)
    assert.equal(level(read(cube)),i)
  }
  return {game,lesson,advance,manual,practice,cube,get time(){return time}}
}
test('starting hints freezes normal timing until reset or shuffle',()=>{
  const s=setup()
  s.manual(x);s.advance(2000)
  assert.equal(s.game.elapsed(s.time),2150)
  s.lesson.learn(true,s.time)
  s.advance(3000)
  s.lesson.stop()
  s.manual(y)
  assert.equal(s.game.elapsed(s.time),2150)
  assert(s.game.usedHint)
  s.game.shuffle(s.time)
  assert(!s.game.usedHint)
  assert.equal(s.game.elapsed(s.time),0)
})
test('hint before first move keeps clock at zero and never produces an unaided result',()=>{
  const s=setup()
  s.cube.apply(x)
  s.lesson.learn(false,s.time)
  while(s.lesson.active && s.time<5000)s.advance(200)
  assert.equal(s.game.result?.mode,'automatic')
  assert.equal(s.game.elapsed(s.time),0)
})
test('practice isolates the live game, position, undo branch and elapsed time',()=>{
  const s=setup()
  s.manual(x);s.manual(y);s.game.undo(s.time);s.advance()
  const old=s.cube.snapshot(), elapsed=s.game.elapsed(s.time)
  s.practice(2);s.manual(x);s.practice(5)
  s.game.leavePractice(s.time)
  assert.deepEqual(s.cube.pieces,old)
  assert.equal(s.game.steps,1)
  assert.equal(s.game.elapsed(s.time),elapsed)
  s.advance(1000)
  assert.equal(s.game.elapsed(s.time),elapsed+1000)
  assert(s.game.redo(s.time))
  s.advance()
  assert.equal(s.game.steps,2)
})
test('return while practice is being prepared restores frozen normal game',()=>{
  const s=setup()
  s.manual(x);s.lesson.learn(true,s.time);s.lesson.stop()
  s.game.practiceStage(6,s.time);s.advance(20)
  s.game.leavePractice(s.time);s.advance(5000)
  assert.equal(s.game.elapsed(s.time),150)
  assert(!s.game.busy && !s.game.practice && s.game.usedHint)
})
for(const [i,title] of stages.entries()){
  test(title+' starts at exact prerequisite and accepts manual solution',()=>{
    for(let n=0;n<40;n++) {
      const c=new Cube()
      exerciseMoves(i).forEach(m=>c.apply(m))
      assert.equal(level(read(c)),i)
    }
    const s=setup()
    s.practice(i)
    for(const step of solve(s.cube)){
      for(const m of step.moves){
        if(s.game.practice?.complete) break
        s.manual(m)
      }
      if(s.game.practice?.complete) break
    }
    assert(s.game.practice?.complete)
    assert(level(read(s.cube))>i)
    assert(!s.game.result && !s.game.assists && !s.game.automatic)
    assert.equal(s.game.elapsed(s.time),0)
  })
  test(title+' learning stops at the selected goal in both modes',()=>{
    for(const manual of [true,false]){
      const s=setup()
      s.practice(i)
      const plan=solve(s.cube)
      const max=plan.filter(p=>p.stage===i).reduce((n,p)=>n+p.moves.length,0)
      s.lesson.learn(manual,s.time)
      for(let j=0;j<max && !s.game.practice?.complete;j++) {
        if(manual) s.manual(s.lesson.guide!.nextMove(s.cube))
        else s.advance(200)
      }
      assert(s.game.practice?.complete && !s.lesson.guide && !s.lesson.active)
      assert(level(read(s.cube))>i)
      assert(!s.game.result)
      const done=s.cube.snapshot()
      s.advance(5000)
      assert.deepEqual(s.cube.pieces,done)
    }
  })
}
test('interrupted tutorial restores a timed game and redo history',()=>{
  const s=setup()
  s.manual(x);s.manual(y);s.game.undo(s.time);s.advance()
  const old=s.cube.snapshot(), elapsed=s.game.elapsed(s.time)
  const restore=s.game.beginTutorial(s.time)
  assert(s.cube.isSolved() && !s.game.canUndo)
  s.game.manual(y,s.time);s.advance(360)
  s.lesson.learn(false,s.time);s.advance(50)
  restore(s.time)
  assert.deepEqual(s.cube.pieces,old)
  assert(!s.lesson.active && !s.game.busy && !s.game.usedHint)
  assert.equal(s.game.elapsed(s.time),elapsed)
  assert(s.game.redo(s.time))
  s.advance()
  assert.equal(s.game.steps,2)
})
test('tutorial replay keeps exercise and original game separate',()=>{
  const s=setup()
  s.manual(x)
  const old=s.cube.snapshot()
  s.practice(4)
  const current=s.cube.snapshot()
  const restore=s.game.beginTutorial(s.time)
  s.manual(y)
  restore(s.time)
  assert.equal(s.game.practice?.stage,4)
  assert.deepEqual(s.cube.pieces,current)
  s.game.leavePractice(s.time)
  assert.deepEqual(s.cube.pieces,old)
})
