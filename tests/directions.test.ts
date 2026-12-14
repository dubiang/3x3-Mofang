import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import { Cube, axes } from '../src/model.ts'
import { Game } from '../src/game.ts'
import { Lesson } from '../src/lesson.ts'
import { initialView, pick, gesture } from '../src/gesture.ts'
import { anchor, cue } from '../src/directions.ts'
import { commands, centers, read } from '../src/solver/notation.ts'
import { level } from '../src/solver/patterns.ts'
import { solve } from '../src/solver/solve.ts'

test('direction ignores row or column, projected arrow always yields the intended swipe',()=>{
  const base=initialView()
  for(const axis of axes)for(const direction of [1,-1] as const) {
    const move={axis,direction,layer:1}
    const preferred=anchor(move,base)
    for(let i=0;i<120;i++){
      const view=new Quaternion().setFromAxisAngle(new Vector3(1,Math.cos(i),Math.sin(i)).normalize(),i*.23)
      const words=new Set()
      for(const layer of [-1,0,1]){
        const m={...move,layer}
        const c=cue(m,view,preferred)
        words.add(c.word)
        const p=c.point.clone().applyQuaternion(view)
        const d=c.tangent.clone().applyQuaternion(view)
        assert.equal(c.word,Math.abs(d.x)>Math.abs(d.y)?d.x>0?'右':'左':d.y>0?'上':'下')
        if(c.normal.clone().applyQuaternion(view).z>.06) {
          const hit=pick(p.x,p.y,view)!
          assert.deepEqual(gesture(hit,d.x,d.y,view),m)
        }
      }
      assert.equal(words.size,1)
    }
  }
})
function setup(){
  const cube=new Cube()
  commands("R U F2 B D' L R U' R' F U B".split(' '),centers(cube)).forEach(m=>cube.apply(m))
  const game=new Game(cube,{begin(){},progress(){},snap(){}})
  const lesson=new Lesson(game)
  return {cube,game,lesson,advance(t:number){game.tick(t);lesson.pump(t)}}
}
for(const guided of [false,true])test('skip ends at first verified stage boundary, guided='+guided,()=>{
  const {cube,game,lesson,advance}=setup()
  const plan=solve(cube)
  const expected=plan.filter(s=>s.stage===plan[0].stage)
  const count=expected.reduce((n,s)=>n+s.moves.length,0)
  assert(expected.length>1)
  lesson.learn(guided,0)
  if(guided) game.manual(lesson.guide!.nextMove(cube),0)
  advance(200)
  lesson.skip(200)
  let t=guided?200:400
  if(!guided) advance(t)
  assert(lesson.skipping)
  while(lesson.active && t<20000){
    const n=game.automatic
    advance(t+49)
    assert.equal(game.automatic,n)
    t+=50;advance(t)
    assert.equal(game.automatic,n+1)
  }
  assert(!lesson.active && !lesson.guide)
  assert.equal(game.automatic+game.steps,count)
  assert.deepEqual(read(cube),expected.at(-1)!.after)
  assert(level(read(cube))>plan[0].stage)
  const done=cube.snapshot()
  advance(30000)
  assert.deepEqual(cube.pieces,done)
})
test('follow arrows through all groups, no automatic turns',()=>{
  const {cube,game,lesson,advance}=setup()
  lesson.learn(true,0)
  for(let i=0;i<400 && lesson.guide;i++){
    const move=lesson.guide.nextMove(cube)
    assert(game.manual(move,i*150))
    advance(i*150+150)
  }
  assert(cube.isSolved())
  assert.equal(game.automatic,0)
})
test('stop preserves the partially completed stage, including the in-flight turn',()=>{
  const {cube,game,lesson,advance}=setup()
  lesson.learn(false,0); lesson.skip(20); advance(200)
  lesson.stop();advance(250)
  assert(!lesson.active && !game.busy)
  const snapshot=cube.snapshot()
  advance(10000)
  assert.deepEqual(cube.pieces,snapshot)
  assert.equal(game.automatic,2)
  assert(game.undo(10001))
})
test('changing mode preserves the current formula and resumes it',()=>{
  const {cube,game,lesson,advance}=setup()
  lesson.learn(false,0);lesson.pause();advance(200)
  const snapshot=cube.snapshot()
  lesson.switchMode(true,200)
  assert(lesson.guided && !game.busy)
  assert.deepEqual(cube.pieces,snapshot)
  lesson.switchMode(false,300)
  for(let i=1;i<500 && lesson.active;i++)advance(300+1000*i)
  assert(cube.isSolved())
})
