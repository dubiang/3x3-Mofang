import { commands, faces, home, signed } from './notation.ts'
import { type Vec } from '../model.ts'

export const groups=[
  ['DF','DR','DB','DL'],['DFR','DBR','DBL','DFL'],['FR','BR','BL','FL'],
  ['UF','UR','UB','UL'],['UFR','UBR','UBL','UFL']
]
export const stages=['底面十字','完整底面','底部两层','顶面十字','顶层棱块定位','顶层角块定位','最终还原']
export const conditions=['四条白棱与侧面中心对齐','四个白角归位，第一层完整','四条中棱归位，底部两层完整',
  '四条黄棱的黄色朝上','四条黄棱与侧面中心对齐','四个黄角都位于正确的三个中心之间','六面分别同色']
export const targets=(stage:number)=>groups[stage<3?stage:stage<5?3:4]
export function correct(stage:number,id:string,pose:string) {
  if(stage===3) return pose[0]==='U'
  if(stage===5) return [...pose].every(f=>id.includes(f))
  return id===pose
}
export function level(state:Record<string,string>) {
  const first=stages.findIndex((_,s)=>targets(s).some(id=>!correct(s,id,state[id])))
  return first<0?7:first
}

// Compile each teaching algorithm to an oriented-piece transition table on demand.
function algorithm(text:string) {
  const tokens=text.split(' ')
  const turns=commands(tokens,home).map(({axis,layer,direction})=>{
    const map:Record<string,string>={}
    for(const f of faces) {
      const v:Vec=[0,0,0]
      v[Math.abs(home[f])-1]=Math.sign(home[f])
      const i=(axis+1)%3,j=(axis+2)%3
      ;[v[i],v[j]]=[-direction*v[j],direction*v[i]]
      map[f]=faces.find(k=>home[k]===signed(v))!
    }
    return {face:faces.find(f=>home[f]===(axis+1)*layer)!,map}
  })
  const cache=new Map<string,string>()
  function transform(input:string) {
    let pose=input
    for(const {face,map} of turns) if(pose.includes(face)) {
      pose=[...pose].map(f=>map[f]).join('')
    }
    cache.set(input,pose)
    return pose
  }
  return {tokens, apply:(pose:string)=>cache.get(pose)??transform(pose)}
}
type Algorithm=ReturnType<typeof algorithm>
const top=['U','U\'','U2']
function around(...templates:string[]) {
  const ring='FRBL'
  return templates.flatMap(t=>[0,1,2,3].map(i=>t.replace(/[FRBL]/g,f=>ring[(ring.indexOf(f)+i)%4])))
}
const twist="R' D' R D R' D' R D"
const untwist="D' R' D R D' R' D R"
const library=[
  faces.flatMap(f=>[f,f+"'",f+'2']),
  [...top,...around("R U R'","R U' R'","R U2 R'","L' U L","L' U' L","L' U2 L")],
  [...top,...around("U R U' R' U' F' U F","U' L' U L U F U' F'")],
  around("F R U R' U' F'","F U R U' R' F'"),
  [...top,...around("R U R' U R U2 R'","R U2 R' U' R U' R'")],
  around("U R U' L' U R' U' L","L' U R U' L U R' U'"),
  around(...top.map(t=>twist+' '+t+' '+untwist+' '+(t==='U'?"U'":t==="U'"?'U':'U2')))
].map(list=>list.map(algorithm))

// Search only the current teaching target. Lower-layer insertions may not
// disturb locked slots. For the cross, track the locked edges through setup.
const paths=new Map<string,Algorithm[]>()
export function path(stage:number,ids:string[],poses:string[],locked:string[]) {
  const key=[stage,...ids,'/',...poses,'/',...locked].join(',')
  const known=paths.get(key)
  if(known) return known
  const allowed=library[stage].filter(a=>locked.every(id=>a.apply(id)===id))
  const queue=[{pieces:poses,route:[] as Algorithm[]}]
  const seen=new Set([poses.join('')])
  for(let head=0;head<queue.length && head<200000;head++){
    const {pieces,route}=queue[head]
    for(const a of allowed) {
      const next=pieces.map(a.apply)
      const code=next.join('')
      if(seen.has(code)) continue
      seen.add(code)
      const plan=[...route,a]
      if(next.every((p,i)=>correct(stage,ids[i],p))) {
        paths.set(key,plan)
        return plan
      }
      queue.push({pieces:next,route:plan})
    }
  }
  throw Error('无法匹配公式：'+stages[stage])
}

// A bare U alignment is too little practice for the last-layer cases.
export function trainingCases(stage:number) {
  return library[stage].map(a=>a.tokens).filter(tokens=>
    stage===0 ? !tokens[0].endsWith('2') : tokens.length>1)
}
