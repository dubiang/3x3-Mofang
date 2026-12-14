import type { Cue } from './directions.ts'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { axes, Cube, type Move, type Piece } from './model.ts'
import { initialView, units, pick, pickTurning } from './gesture.ts'

const colors = [[0x00b978,0x1265ef],[0xffd321,0xe3e5ec],[0xff8114,0xf12a39]]
const material = new T.MeshStandardMaterial({ vertexColors:true, roughness:0.46 })
function paint(g: T.BufferGeometry, color: number) {
  const c = new T.Color(color)
  const data = new Float32Array(g.attributes.position.count * 3)
  for (let i=0; i<data.length; i+=3) c.toArray(data,i)
  g.setAttribute('color', new T.BufferAttribute(data,3))
  return g
}
const body = paint(new RoundedBoxGeometry(.986,.986,.986,2,.079),0x11131b)
function mesh(piece: Piece, radius: number) {
  const parts = [body]
  for (const i of axes) {
    if (Math.abs(piece.home[i]) !== radius) continue
    const sign = Math.sign(piece.home[i])
    const tile = new RoundedBoxGeometry(.884,.884,.192,3,.095)
    tile.scale(1,1,.17).translate(0,0,.487)
    tile.applyQuaternion(new T.Quaternion().setFromUnitVectors(units[2],units[i].clone().multiplyScalar(sign)))
    parts.push(paint(tile,colors[i][sign > 0 ? 1 : 0]))
  }
  return new T.Mesh(mergeGeometries(parts),material)
}

export function createScene(canvas: HTMLCanvasElement, cube: Cube, requestDraw: () => void) {
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  const camera = new T.OrthographicCamera(-3,3,3,-3,.1,30)
  camera.position.z = 10
  const scene = new T.Scene()
  const root = new T.Group(), pivot = new T.Group()
  root.quaternion.copy(initialView())
  root.add(pivot)
  // Two nested outlines keep the arrow legible on all six sticker colors.
  const arrow=new T.Group()
  // Three triangles suffice for the shaft and tip.
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    -.91,-.102,0, .29,-.102,0, .29,-.32,0, .94,0,0,
    .29,.32,0, .29,.102,0, -.91,.102,0
  ],3))
  geometry.setIndex([0,1,5,0,5,6,2,3,4])
  for(const [color,width,height,z] of [[0x16132f,1.12,1.34,0],[0xffffff,1.04,1.08,.003],[0x3424af,.88,.62,.006]]) {
    const part=new T.Mesh(geometry,new T.MeshBasicMaterial({color}))
    part.scale.set(width,height,1)
    part.position.z=z
    arrow.add(part)
  }
  arrow.visible=false
  root.add(arrow)
  function showArrow(c?:Cue) {
    if(!c && !arrow.visible) return
    arrow.visible=!!c
    if(c) {
      arrow.position.copy(c.point)
      const side=c.normal.clone().cross(c.tangent)
      arrow.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(c.tangent,side,c.normal))
    }
    draw()
  }
  const key = new T.DirectionalLight(0xfffaf5,1.68)
  key.position.set(-4,7,5)
  const fill = new T.DirectionalLight(0xe4eeff,.86)
  fill.position.set(6,3,2)
  scene.add(root,key,fill,new T.HemisphereLight(0xffffff,0xe3e6ff,1.88))
  let turning: Move | undefined
  const meshes = new Map(cube.pieces.map(p => [p,mesh(p,cube.radius)]))
  let dirty = false, scale = 1
  function draw() {
    dirty = true
    requestDraw()
  }
  function flush() {
    if (!dirty) return
    renderer.render(scene,camera)
    dirty = false
  }
  function snap() {
    turning = undefined
    pivot.quaternion.identity()
    for (const [piece,obj] of meshes) {
      root.add(obj)
      obj.position.fromArray(piece.position)
      const [x,y,z] = piece.basis.map(v => new T.Vector3(...v))
      obj.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
    }
    draw()
  }
  snap()
  new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    scale = Math.min(w/5.15,h/5.65,128)
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(3000000/(w*h))))
    renderer.setSize(w,h,false)
    camera.right = w/(2*scale)
    camera.left = -camera.right
    camera.top = h/(2*scale)
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    draw()
  }).observe(canvas)

  function begin(move:Move) {
    turning = move
    for (const p of cube.slice(move)) pivot.add(meshes.get(p)!)
  }
  function progress(t:number) {
    if (!turning) return
    const {axis,direction} = turning
    pivot.quaternion.setFromAxisAngle(units[axis],direction*Math.PI/2*t*t*(3-2*t))
    draw()
  }
  function target(x:number,y:number) {
    const view = root.quaternion.clone()
    if (turning) return pickTurning(x,y,view,turning,pivot.quaternion,cube.pieces.map(p => p.position))
    const hit = pick(x,y,view)
    return hit && {hit,view}
  }
  return {draw,showArrow,flush,begin,progress,snap,target,view:root.quaternion,get scale(){return scale},
    resetView() { root.quaternion.copy(initialView()); draw() }}
}
