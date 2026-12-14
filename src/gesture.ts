import { Box3, Matrix4, Quaternion, Ray, Vector3 } from 'three'
import { axes, type Move } from './model.ts'

export const units = axes.map(i => new Vector3().setComponent(i, 1))
export const initialView = () => new Quaternion()
  .setFromAxisAngle(units[0], 0.49)
  .multiply(new Quaternion().setFromAxisAngle(units[1], -0.65))

const box = new Box3(new Vector3().setScalar(-1.5), new Vector3().setScalar(1.5))

// Orthographic screen coordinates in cube units, positive Y up.
export function pick(x: number, y: number, view: Quaternion) {
  const inv = view.clone().invert()
  const ray = new Ray(new Vector3(x,y,10).applyQuaternion(inv),
    new Vector3(0,0,-1).applyQuaternion(inv))
  return ray.intersectBox(box, new Vector3())
}

export function gesture(hit: Vector3, dx: number, dy: number, view: Quaternion): Move {
  const face = axes.reduce((a,b) => Math.abs(hit.getComponent(a)) > Math.abs(hit.getComponent(b)) ? a : b)
  const normal = units[face].clone().multiplyScalar(Math.sign(hit.getComponent(face)))
  // Compare projected tangents in screen space, independent of foreshortening.
  let score = -1
  let spin = new Vector3()
  for (const i of axes) {
    if (i === face) continue
    const v = units[i].clone().applyQuaternion(view)
    const dot = (dx*v.x + dy*v.y) / Math.max(1e-10, Math.hypot(v.x,v.y))
    if (Math.abs(dot) > score) {
      score = Math.abs(dot)
      spin = normal.clone().cross(units[i]).multiplyScalar(Math.sign(dot))
    }
  }
  const axis = axes.find(i => spin.getComponent(i) !== 0)!
  return { axis, layer: Math.max(-1, Math.min(1, Math.round(hit.getComponent(axis)))) || 0,
    direction: spin.getComponent(axis) > 0 ? 1 : -1 }
}

// During a turn, intersect each cubie's actual oriented box. Express the
// touched face in the grid it will occupy at the next quarter-turn boundary.
export function pickTurning(x:number, y:number, view:Quaternion, move:Move,
  rotation:Quaternion, positions:readonly [number,number,number][]) {
  const end = new Quaternion().setFromAxisAngle(units[move.axis],move.direction*Math.PI/2)
  const movingView = view.clone().multiply(rotation)
  const ray = new Ray(new Vector3(x,y,10),new Vector3(0,0,-1))
  const fixed = ray.clone().applyMatrix4(new Matrix4().makeRotationFromQuaternion(view.clone().invert()))
  const moving = ray.clone().applyMatrix4(new Matrix4().makeRotationFromQuaternion(movingView.clone().invert()))
  const bounds = new Box3(), size = new Vector3(1,1,1)
  let closest = Infinity
  let target: {hit:Vector3; view:Quaternion} | null = null
  for (const pos of positions) {
    const turns = pos[move.axis] === move.layer
    const localRay = turns ? moving : fixed
    const center = new Vector3(...pos)
    const point = localRay.intersectBox(bounds.setFromCenterAndSize(center,size),new Vector3())
    if (!point) continue
    const distance = point.distanceToSquared(localRay.origin)
    if (distance >= closest) continue
    closest = distance
    const offset = point.sub(center)
    const face = axes.reduce((a,b) => Math.abs(offset.getComponent(a)) > Math.abs(offset.getComponent(b)) ? a : b)
    // An exposed inner wall has no sticker to select.
    const sign = Math.sign(offset.getComponent(face))
    if (pos[face] !== sign) { target = null; continue }
    const hit = center.setComponent(face,1.5*sign)
    if (turns) hit.applyQuaternion(end)
    target = {hit,view:turns ? movingView.clone().multiply(end.clone().invert()) : view.clone()}
  }
  return target
}
