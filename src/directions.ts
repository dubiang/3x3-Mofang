import { Quaternion, Vector3 } from 'three'
import { axes, type Move } from './model.ts'
import { units } from './gesture.ts'

// Keep the anchor in cube space. When it turns out of sight, the same
// slice can be dragged on another exposed side using its own tangent.
export function anchor(move:Move,view:Quaternion) {
  const localEye=new Vector3(0,0,1).applyQuaternion(view.clone().invert())
  const sides=axes.filter(i=>i!==move.axis)
  const i=sides.reduce((a,b)=>Math.abs(localEye.getComponent(b))>Math.abs(localEye.getComponent(a))?b:a)
  return units[i].clone().multiplyScalar(localEye.getComponent(i)<0?-1:1)
}

export function cue(move:Move,view:Quaternion,preferred=anchor(move,view)) {
  const normal=preferred.clone().applyQuaternion(view).z>.12?preferred:anchor(move,view)
  const axis=units[move.axis]
  const point=normal.clone().multiplyScalar(1.515).addScaledVector(axis,move.layer)
  const tangent=axis.clone().cross(normal).multiplyScalar(move.direction)
  const {x,y}=tangent.clone().applyQuaternion(view)
  const word=Math.abs(x)>Math.abs(y)?(x>0?'右':'左'):(y>0?'上':'下')
  return {normal,point,tangent,word}
}
export type Cue=ReturnType<typeof cue>
