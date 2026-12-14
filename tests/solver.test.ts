import test from 'node:test'
import assert from 'node:assert/strict'
import { Cube, axes, inverse, type Move } from '../src/model.ts'
import { Game, scramble } from '../src/game.ts'
import { Guide, Lesson } from '../src/lesson.ts'
import { solve, matches } from '../src/solver/solve.ts'
import { level, stages, groups } from '../src/solver/patterns.ts'
import { commands, read, centers, describe } from '../src/solver/notation.ts'
import { Quaternion, Vector3 } from 'three'
import { initialView, gesture, units } from '../src/gesture.ts'

function generator() {
  let seed=8126427
  return ()=> (seed=seed*16807%2147483647)/2147483647
}
function prepared() {
  const c=new Cube()
  for(const m of scramble(generator())) c.apply(m)
  return c
}
function scenario(c=prepared()) {
  const game=new Game(c,{begin(){},progress(){},snap(){}})
  const lesson=new Lesson(game)
  let time=0
  function advance(t=200){time+=t;game.tick(time);lesson.pump(time)}
  function finish() {
    for(let i=0;i<1000 && lesson.active;i++) advance(500)
    assert(!lesson.active)
  }
  return {game,lesson,advance,finish,c,get time(){return time}}
}

// Independent checks use oriented sticker vectors and the actual piece position.
function validate(c:Cube) {
  const frame=centers(c)
  const expected=[frame.L,frame.D,frame.F]
  const norm=(v:number[])=>v[0]+2*v[1]+3*v[2]
  const fixed=(p:Cube['pieces'][number])=>axes.every(i=>!p.home[i] || norm(p.basis[i])===expected[i])
  const pieces=c.pieces.filter(p=>p.home.filter(Boolean).length>=2)
  const corners=pieces.filter(p=>p.home[1]===-1 && !!p.home[0] && !!p.home[2])
  const edges=pieces.filter(p=>p.home[1]===-1 && (!p.home[0] || !p.home[2]))
  const conditions=[
    pieces.filter(p=>p.home[1]===1 && (!p.home[0]||!p.home[2])).every(fixed),
    pieces.filter(p=>p.home[1]===1).every(fixed),
    pieces.filter(p=>!p.home[1]).every(fixed),
    edges.every(p=>norm(p.basis[1])===frame.D),edges.every(fixed),
    corners.every(p=>axes.every(i=>p.position[Math.abs(expected[i])-1]===Math.sign(expected[i])*p.home[i])),
    c.isSolved()
  ]
  const i=conditions.indexOf(false)
  return i<0?7:i
}

for(const varied of [false,true]) test(varied?'250 arbitrary intermediate states including middle slices':'1000 distinct 25-turn scrambles, independent replay and stage protection',()=>{
  const random=generator(),seen=new Set(),covered=new Set()
  const n=varied?250:1000
  let sum=0,max=0,ms=0,slow=0
  for(let i=0;i<n;i++) {
    const c=new Cube()
    if(varied){
      for(let j=0;j<1+i%89;j++) c.apply({axis:axes[Math.floor(random()*3)],layer:Math.floor(random()*3)-1,direction:random()<.5?1:-1})
    }else{
      for(const m of scramble(random)) c.apply(m)
      const key=JSON.stringify(read(c))
      if(seen.has(key)){i--;continue}
      seen.add(key)
    }
    const before=read(c)
    const start=performance.now()
    const plan=solve(c)
    const elapsed=performance.now()-start
    ms+=elapsed;slow=Math.max(slow,elapsed)
    assert.deepEqual(read(c),before)
    let steps=0
    assert(plan.length<48)
    for(const s of plan) {
      covered.add(s.stage)
      assert.equal(validate(c),s.stage)
      assert(matches(read(c),s.before))
      const equivalent=new Cube()
      commands(s.tokens,centers(c)).forEach(m=>equivalent.apply(m))
      s.moves.slice().reverse().forEach(m=>equivalent.apply(inverse(m)))
      assert(equivalent.isSolved())
      assert(s.moves.length>1)
      for(const m of s.moves) {
        assert(axes.includes(m.axis) && Math.abs(m.layer)===1 && Math.abs(m.direction)===1)
        c.apply(m);steps++
      }
      assert(matches(read(c),s.after))
      assert(s.achieved(read(c)))
      assert(validate(c)>=s.stage)
      assert.equal(level(read(c)),validate(c))
    }
    assert(c.isSolved())
    sum+=steps;max=Math.max(max,steps)
  }
  assert.equal(covered.size,7)
  console.log({states:n,mean:sum/n,max,meanMs:ms/n,maxMs:slow,totalMs:ms})
})
test('recognize each LBL stage and independently restart without history',()=>{
  const found=new Set()
  const random=generator()
  for(let i=0;i<15;i++) {
    const c=prepared()
    scramble(random).forEach(m=>c.apply(m))
    for(const s of solve(c)) {
      found.add(s.stage)
      const first=solve(c,true)[0]
      assert.equal(first.title,stages[validate(c)])
      assert.deepEqual(first.moves,s.moves)
      if(s.stage<3) for(const id of groups[s.stage]) if(s.before[id]===id) assert.equal(s.after[id],id)
      s.moves.forEach(m=>c.apply(m))
    }
    assert.deepEqual(solve(c),[])
  }
  assert.equal(found.size,7)
})
test('center-relative face turns agree with projected swipes under changing viewpoints',()=>{
  const c=new Cube()
  for(let i=0;i<30;i++) {
    c.apply({axis:axes[i%3],layer:0,direction:1})
    const frame=centers(c)
    const view=initialView().premultiply(new Quaternion().setFromAxisAngle(new Vector3(1,2,3).normalize(),i))
    for(const t of ['R','L','U','D','F','B']){
      const m=commands([t],frame)[0]
      const axis=units[m.axis].clone().multiplyScalar(m.layer)
      const face=units[(m.axis+1)%3]
      const hit=face.clone().multiplyScalar(1.5).add(axis)
      const swipe=face.clone().cross(axis).applyQuaternion(view)
      assert.deepEqual(gesture(hit,swipe.x,swipe.y,view),m)
      assert.deepEqual(inverse(m),commands([t+"'"],frame)[0])
      assert.equal(commands([t+'2'],frame).length,2)
      assert(describe(t).endsWith('顺时针'))
    }
  }
})
test('manual prefix, half turns, invalidation, recovery and alternate goal',()=>{
  const c=prepared()
  for(const step of solve(c)) {
    const guide=new Guide(step,c)
    const wrong:Move={axis:0,layer:0,direction:1}
    c.apply(wrong);guide.check(read(c))
    assert.equal(guide.status,'invalid')
    c.apply(inverse(wrong));guide.check(read(c))
    assert.equal(guide.status,'following')
    step.moves.forEach((m,i)=>{
      c.apply(m);guide.check(read(c))
      assert.equal(guide.index,i+1)
    })
    assert.equal(guide.status,'done')
    if(step.stage<3){
      const u=commands(['U'],centers(c))[0]
      c.apply(u);guide.check(read(c))
      assert.equal(guide.status,'done')
      c.apply(inverse(u))
    }
  }
})
test('pause after current quarter, speed affects next move, stop and undo/redo',()=>{
  const {game,lesson,c,advance}=scenario()
  lesson.open(true,0)
  assert(!game.manual(lesson.plan[0].moves[0],0) && !game.shuffle(0) && !game.undo(0))
  lesson.pause();lesson.speed=50;advance(199)
  assert.equal(game.automatic,0)
  advance(1);advance(1000)
  assert.equal(game.automatic,1)
  assert(!game.busy)
  lesson.resume(1200);advance(49);assert.equal(game.automatic,1)
  lesson.stop();advance(1)
  assert(!lesson.active && !game.busy)
  const after=c.snapshot()
  assert(game.undo(1250));advance()
  assert.equal(game.steps,0)
  assert(game.redo(1450));advance()
  assert.deepEqual(c.pieces,after)
  assert.equal(game.automatic,2)
})
test('one group only, assisted challenge, reset in flight',()=>{
  const {game,lesson,finish,c,advance}=scenario()
  game.phase='ready'
  lesson.open(false,0)
  const first=lesson.plan[0]
  assert.equal(lesson.plan.length,1)
  assert.equal(game.assists,1)
  lesson.start(0);advance(399)
  assert.equal(game.automatic,0)
  finish()
  assert(matches(read(c),first.after))
  assert.equal(game.steps,0)
  assert(!game.autoSolve)
  lesson.open(true,3000)
  lesson.close();game.reset();advance(5000)
  assert(c.isSolved() && !game.busy && !lesson.active)
  assert.equal(game.automatic,0)
})
test('next group and full playback, automatic result and frozen history',()=>{
  const s=scenario()
  const {game,lesson,c,finish,advance}=s
  game.phase='ready'
  lesson.open(true,0)
  lesson.pause();advance()
  lesson.resume(s.time,true)
  while(!lesson.paused && lesson.active && s.time<20000)advance()
  assert(lesson.paused && !game.busy)
  assert(matches(read(c),lesson.plan[0].after))
  lesson.resume(s.time)
  finish()
  assert(c.isSolved())
  assert.equal(game.result?.mode,'automatic')
  assert.equal(game.automatic,lesson.progress.total)
  assert.equal(game.steps+game.operations,0)
  const saved=game.result
  lesson.close()
  game.undo(s.time);advance()
  lesson.open(true,s.time);finish()
  assert.equal(game.result,saved)
})
test('assisted completion cannot become a normal challenge result',()=>{
  const s=scenario()
  s.game.phase='ready'
  s.lesson.open(false,0)
  s.lesson.close()
  for(const step of solve(s.c))for(const m of step.moves){
    assert(s.game.manual(m,s.time));s.advance()
  }
  assert.equal(s.game.result?.mode,'assisted')
})
test('a half turn can be reversed midway and handed off to the guide',()=>{
  const c=new Cube()
  commands(['F2'],centers(c)).forEach(m=>c.apply(m))
  const s=scenario(c)
  s.lesson.open(false,0)
  const guide=s.lesson.guide!
  assert.equal(guide.step.tokens[0],'F2')
  s.game.manual(inverse(guide.step.moves[0]),0)
  s.advance()
  assert.equal(guide.index,1)
  s.lesson.start(s.time)
  s.finish()
  assert(c.isSolved())
})
test('follow the centers after a physical whole-cube turn and reset mid-demo',()=>{
  const s=scenario()
  s.lesson.open(false,0)
  const step=s.lesson.guide!.step
  for(const layer of [-1,0,1]){
    s.game.manual({axis:1,layer,direction:1},s.time)
    s.advance()
  }
  assert.equal(s.lesson.guide?.status,'following')
  s.lesson.start(s.time);s.finish()
  assert(matches(read(s.c),step.after))
  s.lesson.open(true,s.time)
  s.advance(20)
  s.game.reset()
  s.advance(1000)
  assert(!s.lesson.active && !s.lesson.guide && s.c.isSolved())
})
