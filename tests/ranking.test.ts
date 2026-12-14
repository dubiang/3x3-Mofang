import test from 'node:test'
import assert from 'node:assert/strict'
import {ranking,scoreFor} from '../src/ranking.ts'
import {Game} from '../src/game.ts'
import {Cube,inverse,type Move} from '../src/model.ts'

test('本机周一换榜，跨年周与自然月独立，生涯榜按用时排序',()=>{
  const scores=[28,29,31,32,35].map((day,i)=>({at:+new Date(2025,11,day),time:5000-i*100,assists:0}))
  const now=new Date(2026,0,4,23,59)
  assert.deepEqual(ranking(scores,'week',now),scores.slice(1).reverse())
  assert.deepEqual(ranking(scores,'month',now),scores.slice(3).reverse())
  assert.deepEqual(ranking(scores,'life',now),scores.slice().reverse())
  assert.deepEqual(ranking(scores,'week',new Date(2026,0,5)),[])
})
function round(){
  const game=new Game(new Cube(),{begin(){},progress(){},snap(){}})
  game.phase='ready'
  let now=0
  function finishMoves(){
    while(game.busy) game.tick(now+=200)
  }
  function turn(move:Move){
    assert.ok(game.manual(move,now))
    finishMoves()
  }
  function shuffle(){
    assert.ok(game.shuffle(now))
    finishMoves()
    assert.equal(game.phase,'ready')
  }
  function solve(){
    for(const move of [...game.sequence].reverse()){
      turn(inverse(move))
      if(game.phase==='finished') break
    }
    assert.equal(game.phase,'finished')
  }
  return {game,turn,shuffle,solve,finishMoves,time:()=>now}
}
const move:Move={axis:0,layer:1,direction:1}
test('未打乱、打乱中重置、打乱后重置均不能上榜',()=>{
  for(const state of ['initial','during','after']){
    const {game,turn,shuffle}=round()
    if(state==='during') game.shuffle(0)
    if(state==='after') shuffle()
    if(state!=='initial'){ game.reset(); game.phase='ready' }
    turn(move)
    turn(inverse(move))
    assert.equal(game.phase,'finished')
    assert.equal(scoreFor(game),undefined)
  }
})
for(const action of ['hint','undo','redo','none']){
  test('完整打乱后还原的上榜资格 '+action,()=>{
    const {game,shuffle,turn,solve,finishMoves,time}=round()
    shuffle()
    if(action==='hint') game.stopForHint(time())
    if(action==='undo'||action==='redo'){
      // Choose a move that cannot end this round before the undo.
      const probe=new Cube()
      probe.apply(move)
      const extra=JSON.stringify(probe.snapshot())===JSON.stringify(game.cube.snapshot())?move:inverse(move)
      turn(extra)
      assert.ok(game.undo(time()))
      finishMoves()
      if(action==='redo'){
        assert.ok(game.redo(time()))
        finishMoves()
        turn(inverse(extra))
      }
    }
    solve()
    assert.equal(!!scoreFor(game),action==='none')
    shuffle()
    solve()
    assert.ok(scoreFor(game))
  })
}
