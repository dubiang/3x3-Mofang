import { SessionClock } from "../src/clock.ts"
import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import { Cube, inverse, type Move } from '../src/model.ts'
import { Game, scramble } from '../src/game.ts'
import { durations, queueLimit } from '../src/config.ts'
import { initialView, pickTurning, gesture, units } from '../src/gesture.ts'
import { formatTime } from '../src/ui.ts'

const x:Move = {axis:0,layer:1,direction:1}
const y:Move = {axis:1,layer:0,direction:-1}
const z:Move = {axis:2,layer:-1,direction:1}
function setup() {
  const cube = new Cube()
  const played:Move[] = []
  let moving = false, now = 0
  let displayed = cube.snapshot()
  const g = new Game(cube,{
    begin(m){assert.equal(moving,false); moving=true; played.push(m)},
    progress(t){assert(moving && t>=0 && t<=1)},
    snap(){moving=false;displayed=cube.snapshot()}
  })
  function advance(ms=150){now+=ms;g.tick(now)}
  function ready(){
    assert(g.shuffle(now))
    for(let i=0;i<25;i++) advance(50)
    assert.equal(g.phase,'ready')
  }
  function manual(m:Move){assert(g.manual(m,now));advance()}
  return {g,cube,played,advance,ready,manual,get now(){return now},get displayed(){return displayed}}
}

test('25 legal outer quarter-turns, consecutive axes differ',()=>{
  for(let n=0;n<100;n++){
    const moves=scramble()
    assert.equal(moves.length,25)
    moves.forEach((m,i)=>{
      assert([0,1,2].includes(m.axis))
      assert.equal(Math.abs(m.layer),1)
      assert.equal(Math.abs(m.direction),1)
      assert.notEqual(m.axis,moves[i-1]?.axis)
    })
  }
})
test('continuous playback, exact order and final snap',()=>{
  const s=setup()
  s.ready()
  assert.equal(s.now,1250)
  assert.deepEqual(s.played,s.g.sequence)
  const expected=new Cube()
  s.g.sequence.forEach(m=>expected.apply(m))
  assert.deepEqual(s.displayed,expected.pieces)
  assert.deepEqual(s.cube.pieces,expected.pieces)
  assert.equal(s.g.operations,0)
})
test('scramble rejects manual, repeated shuffle and history, never times',()=>{
  const {g,advance}=setup()
  g.shuffle(0)
  for(let i=0;i<25;i++){
    assert(!g.manual(x,0) && !g.shuffle(0) && !g.undo(0) && !g.redo(0))
    assert.equal(g.elapsed(1000),0)
    assert.equal(g.phase,'shuffling')
    advance(50)
  }
  assert(!g.result)
})
test('free play undo and redo chain, including queued commands',()=>{
  const s=setup(),g=s.g
  ;[x,y,z].forEach(s.manual)
  const snapshot=s.cube.snapshot()
  for(let i=0;i<3;i++)assert(g.undo(s.now))
  for(let i=0;i<3;i++)s.advance()
  assert(s.cube.isSolved())
  for(let i=0;i<3;i++)assert(g.redo(s.now))
  for(let i=0;i<3;i++)s.advance()
  assert.deepEqual(s.cube.pieces,snapshot)
  assert.equal(g.elapsed(3000),0)
})
test('new move replaces redo branch even mid animation',()=>{
  const s=setup(),g=s.g
  g.manual(x,0);g.manual(y,0);g.undo(0)
  assert(g.canRedo)
  g.manual(z,0)
  assert(!g.redo(0))
  for(let i=0;i<4;i++)s.advance()
  const expected=new Cube()
  expected.apply(x);expected.apply(z)
  assert.deepEqual(s.displayed,expected.pieces)
})
test('scramble establishes an undo boundary',()=>{
  const s=setup()
  s.manual(x);s.ready()
  assert(!s.g.undo(s.now))
  const before=s.cube.snapshot()
  s.manual(y);s.g.undo(s.now);s.advance()
  assert(!s.g.canUndo)
  assert.deepEqual(s.cube.pieces,before)
})
test('uniform stickers under whole cube rotations',()=>{
  const c=new Cube()
  assert(c.isSolved())
  for(const m of [x,y,z]){
    c.apply({...m,layer:-1})
    assert(!c.isSolved())
    c.apply({...m,layer:0});c.apply({...m,layer:1})
    assert(c.isSolved())
  }
})
test('timer starts on accepted turn and survives missing frames and assists',()=>{
  const s=setup(),g=s.g
  s.ready();s.advance(10000)
  assert.equal(g.elapsed(s.now),0)
  g.manual(x,s.now)
  assert.equal(g.phase,'running')
  s.advance(61007)
  g.undo(s.now);s.advance()
  assert.equal(formatTime(g.elapsed(s.now)),'01:01.15')
  g.shuffle(s.now)
  assert.equal(g.elapsed(s.now),0)
  assert.equal(g.assists+g.steps+g.operations,0)
})
test('bounded FIFO rejects excess and blocks shuffle until drained',()=>{
  const s=setup(),expected=new Cube()
  for(let i=0;i<=queueLimit;i++){
    const m=[x,y,z][i%3]
    assert(s.g.manual(m,0));expected.apply(m)
  }
  assert(!s.g.manual(y,0) && !s.g.shuffle(0))
  for(let i=0;i<=queueLimit;i++)s.advance()
  assert.deepEqual(s.displayed,expected.pieces)
  assert(s.g.shuffle(s.now))
})
test('reset cancels pending turn, undo, redo or scramble and snaps',()=>{
  for(const shuffle of [true,false]){
    const s=setup(),g=s.g
    if(shuffle)g.shuffle(0)
    else {g.manual(x,0);g.undo(0);g.redo(0)}
    s.advance(30);g.reset();s.advance(3000)
    assert.deepEqual(s.displayed,new Cube().pieces)
    assert(!g.busy && !g.canUndo && !g.canRedo)
    assert.equal(g.phase,'free')
    assert.equal(g.operations,0)
    s.manual(z)
    assert.equal(g.steps,1)
  }
})
test('current steps, total operations and assist counters commit at boundaries',()=>{
  const s=setup(),g=s.g
  g.manual(x,0);g.undo(0);g.redo(0)
  for(const counters of [[1,1,0],[0,2,1],[1,3,2]]){
    s.advance()
    assert.deepEqual([g.steps,g.operations,g.assists],counters)
  }
})
for(const assisted of [true,false]) test('single immutable completion, assisted='+assisted,()=>{
  const s=setup(),g=s.g
  s.ready()
  const solution=g.sequence.slice().reverse().map(inverse)
  if(assisted){s.manual(y);g.undo(s.now);s.advance()}
  solution.forEach(s.manual)
  assert.equal(g.phase,'finished')
  const result=g.result!
  assert.equal(result.steps,25)
  assert.equal(result.operations,assisted?27:25)
  assert.equal(result.assists,assisted?1:0)
  assert.equal(result.time,result.operations*durations.manual)
  s.manual(x);s.manual(inverse(x));s.advance(2000)
  assert.equal(g.result,result)
  assert.equal(g.elapsed(s.now),result.time)
})
test('moving tile maps to its snapped layer, fixed tile stays fixed',()=>{
  const c=new Cube(),positions=c.pieces.map(p=>p.position)
  const view=new Quaternion()
  for(const angle of [0,.3,.75,1.3,Math.PI/2]){
    const rotation=new Quaternion().setFromAxisAngle(units[2],angle)
    const point=new Vector3(1,0,1.5).applyQuaternion(rotation)
    const swipe=new Vector3(0,1,0).applyQuaternion(rotation)
    const target=pickTurning(point.x,point.y,view,{...z,layer:1},rotation,positions)!
    assert.deepEqual(gesture(target.hit,swipe.x,swipe.y,target.view),{axis:1,layer:1,direction:-1})
    const fixed=pickTurning(0,0,view,z,rotation,positions)!
    assert.deepEqual(gesture(fixed.hit,1,0,fixed.view),{axis:1,layer:0,direction:1})
  }
})
test('view rotation independent of challenge clock and history',()=>{
  const s=setup();s.ready()
  const before=s.cube.snapshot()
  const view=initialView()
  view.premultiply(new Quaternion().setFromAxisAngle(units[1],1))
  s.advance(500)
  assert.deepEqual(s.cube.pieces,before)
  assert.equal(s.g.elapsed(s.now)+s.g.operations+s.g.steps,0)
  assert.equal(s.g.phase,'ready')
})
test('hidden interval is counted once with both running and suspended clocks',()=>{
  const clock=new SessionClock()
  clock.visibility(true,100,1000)
  clock.visibility(false,6100,7000)
  assert.equal(clock.now(6100),6100)
  clock.visibility(true,6300,7200)
  clock.visibility(false,6400,17300)
  assert.equal(clock.now(6400),16400)
  clock.visibility(false,6500,17400)
  assert.equal(clock.now(6500),16500)
})
test('continuous 60 Hz playback carries fractional frame overshoot',()=>{
  const s=setup()
  s.g.shuffle(0)
  for(let i=0;i<75;i++)s.advance(1000/60)
  if(s.g.busy)s.advance(1000/60)
  assert.equal(s.g.phase,'ready')
  assert.equal(s.played.length,25)
  assert(s.now<1267)
})
