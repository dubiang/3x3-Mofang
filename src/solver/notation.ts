import { axes, type Cube, type Move, type Vec } from '../model.ts'

// A signed axis is ±1, ±2 or ±3. Face letters follow centers, not the camera.
export type Frame = Record<string,number>
export const home: Frame = {R:-1,L:1,U:-2,D:2,F:3,B:-3}
export const colors:Record<string,string> = {R:'绿',L:'蓝',U:'黄',D:'白',F:'红',B:'橙'}
const names:Record<string,string> = {R:'右',L:'左',U:'顶',D:'底',F:'前',B:'后'}
export const reference = '黄心朝上，红心朝前，绿心在右'
export const faces = Object.keys(home)
export const signed = (v:Vec) => v[0]+2*v[1]+3*v[2]
export function centers(cube:Cube) {
  const frame: Frame = {}
  for(const p of cube.pieces) {
    if(p.home.filter(Boolean).length!==1) continue
    frame[faces.find(f=>home[f]===signed(p.home))!] = signed(p.position)
  }
  return frame
}
export function commands(tokens:string[],frame:Frame):Move[] {
  return tokens.flatMap(t=>{
    if(!/^[RLUDFB]['2]?$/.test(t)) throw Error('非法公式 '+t)
    const n=frame[t[0]], layer=Math.sign(n)
    const move:Move={axis:axes[Math.abs(n)-1],layer,direction:layer*(t.endsWith("'")?1:-1)>0?1:-1}
    return t.endsWith('2')?[move,move]:[move]
  })
}
export function describe(t:string) {
  return names[t[0]]+'面'+(t.endsWith('2')?'转180°':t.endsWith("'")?'逆时针':'顺时针')
}
export function brief(t:string) {
  return names[t[0]]+(t.endsWith('2')?'半圈':t.endsWith("'")?'逆':'顺')
}
export function location(id:string,pose:string) {
  return [...id].map((face,i)=>colors[face]+'在'+names[pose[i]]).join('、')
}
export const count = (t:string)=>t.endsWith('2')?2:1
export const label = (id:string)=>[...id].map(f=>colors[f]).join('')

// Encode a piece by the directions of its stickers in home-label order.
// E.g. DF -> RU means white points right and red points up.
export function read(cube:Cube) {
  const frame=centers(cube)
  const lookup = new Map(faces.map(f=>[frame[f],f]))
  const state:Record<string,string>={}
  for(const p of cube.pieces) {
    const stickers:Record<string,string>={}
    for(const i of axes) if(p.home[i]) {
      const color=faces.find(f=>home[f]===(i+1)*p.home[i])!
      stickers[color]=lookup.get(signed(p.basis[i])*p.home[i])!
    }
    const id=[...'UDFBRL'].filter(f=>stickers[f]).join('')
    if(id.length>=2) state[id]=[...id].map(f=>stickers[f]).join('')
  }
  return state
}
export type State = ReturnType<typeof read>
