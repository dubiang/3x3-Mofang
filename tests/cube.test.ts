import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import { Cube, axes, inverse, type Move } from '../src/model.ts'
import { gesture, pick, units } from '../src/gesture.ts'

const moves: Move[] = []
for (const axis of axes) for (const layer of [-1,0,1])
  for (const direction of [1,-1] as const) moves.push({axis,layer,direction})

test('four quarter turns and inverse on every slice', () => {
  const cube = new Cube(), start = cube.snapshot()
  for (const m of moves) {
    for(let i=0;i<4;i++) cube.apply(m)
    assert.deepEqual(cube.pieces,start)
    cube.apply(m)
    cube.apply(inverse(m))
    assert.deepEqual(cube.pieces,start)
  }
})

test('20000 moves, lattice, stickers and reverse replay', () => {
  const cube = new Cube(), history: Move[] = []
  let seed = 42
  for(let i=0;i<20000;i++) {
    seed = (seed * 16807) % 2147483647
    const m = moves[seed % moves.length]
    history.push(m)
    cube.apply(m)
    assert.equal(new Set(cube.pieces.map(p => p.position.join())).size,27)
    for (const p of cube.pieces) {
      const [x,y,z] = p.basis.map(v => new Vector3(...v))
      assert.ok(x.lengthSq()===1 && y.lengthSq()===1 && z.lengthSq()===1)
      assert.ok(x.clone().cross(y).equals(z))
      const expected = x.multiplyScalar(p.home[0]).addScaledVector(y,p.home[1]).addScaledVector(z,p.home[2])
      assert.ok(expected.equals(new Vector3(...p.position)))
    }
  }
  for(const m of history.reverse()) cube.apply(inverse(m))
  assert.deepEqual(cube.pieces,new Cube().pieces)
})

test('projected swipes on all visible faces across 100 views', () => {
  for(let i=1;i<=100;i++) {
    const view = new Quaternion().setFromAxisAngle(new Vector3(Math.sin(i),Math.cos(i),.3).normalize(),i*.17)
    for(const face of axes) for(const sign of [-1,1]) {
      const normal = units[face].clone().multiplyScalar(sign)
      if (normal.clone().applyQuaternion(view).z < 1e-6) continue
      for(const m of moves) {
        if (m.axis===face) continue
        const point = normal.clone().multiplyScalar(1.5).addScaledVector(units[m.axis],m.layer).applyQuaternion(view)
        const hit = pick(point.x,point.y,view)!
        const swipe = units[m.axis].clone().cross(normal).multiplyScalar(m.direction).applyQuaternion(view)
        assert.deepEqual(gesture(hit,swipe.x,swipe.y,view),m)
      }
    }
  }
})
