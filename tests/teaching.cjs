const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs')
async function run(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
    const errors=[]
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    await p.goto('http://127.0.0.1:5173/')
    await p.tap('#dismiss')
    await p.waitForSelector('canvas[data-engine]')
    const session=await p.context().newCDPSession(p)
    const tap=id=>p.tap('#'+id)
    const wait=(id,value)=>p.waitForFunction(([id,v])=>document.getElementById(id).textContent.includes(v),[id,value],{timeout:40000})
    const shot=async name=>{
      await p.waitForTimeout(200)
      await p.screenshot({path:'screenshots/'+name+'.png'})
    }
    const drag=async(x,y,dx,dy)=>{
      for(const type of ['touchStart','touchMove','touchEnd']){
        await session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
        x+=dx;y+=dy
      }
    }
    // Measure the rendered arrow on the canvas, then swipe along its major axis.
    async function arrow(){
      const png=await p.screenshot()
      return p.evaluate(async data=>{
        const img=new Image()
        img.src='data:image/png;base64,'+data
        await img.decode()
        const b=document.querySelector('canvas').getBoundingClientRect()
        const canvas=document.createElement('canvas')
        canvas.width=img.width;canvas.height=img.height
        const ctx=canvas.getContext('2d')
        ctx.drawImage(img,0,0)
        const pixels=ctx.getImageData(0,0,img.width,img.height).data
        let n=0,x=0,y=0,xx=0,xy=0,yy=0
        for(let j=Math.ceil(b.top);j<b.bottom;j++) for(let i=Math.ceil(b.left);i<b.right;i++){
          const k=(j*img.width+i)*4
          if(Math.abs(pixels[k]-52)+Math.abs(pixels[k+1]-36)+Math.abs(pixels[k+2]-175)>10)continue
          n++;x+=i;y+=j;xx+=i*i;xy+=i*j;yy+=j*j
        }
        if(!n)return null
        x/=n;y/=n
        const angle=Math.atan2(2*(xy/n-x*y),xx/n-x*x-yy/n+y*y)/2
        let dx=45*Math.cos(angle),dy=45*Math.sin(angle)
        const w=document.querySelector('#tokens .current').textContent
        if(({上:-dy,下:dy,左:-dx,右:dx})[w]<0){dx*=-1;dy*=-1}
        return {x,y,dx,dy,n}
      },png.toString('base64'))
    }
    const layout=async(width,height)=>{
      await p.setViewportSize({width,height})
      await p.waitForTimeout(180)
      const failures=await p.evaluate(()=>{
        const canvas=document.querySelector('canvas').getBoundingClientRect()
        const bad=[]
        for(const e of document.querySelectorAll('#lesson,button')){
          if(!e.getClientRects().length)continue
          const r=e.getBoundingClientRect()
          if(r.left<0 || r.top<0 || r.right>innerWidth+.1 || r.bottom>innerHeight+.1 || r.height<44 ||
            r.width<44 || (e.id!=='settings' && r.left<canvas.right && r.top<canvas.bottom && r.right>canvas.left && r.bottom>canvas.top)) bad.push([e.id,r.toJSON()])
        }
        return bad
      })
      assert.deepEqual(failures,[],width+'x'+height+' '+JSON.stringify(failures))
    }
    fs.mkdirSync('screenshots',{recursive:true})
    await tap('learn');await wait('notice','魔方已还原')
    await tap('settings')
    await p.tap('input[value=guided]')
    await shot('learning-settings')
    await tap('save')
    await p.reload()
    await p.waitForSelector('canvas[data-engine]')
    await tap('shuffle');await wait('phase','等待开始')
    await tap('learn')
    await p.waitForSelector('#tokens .current')
    for(const pair of [[320,568],[568,320],[844,390],[390,844]])await layout(...pair)
    await shot('guide')
    assert.match(await p.textContent('#tokens'),/^[上下左右]+$/)
    assert.equal(await p.locator('#lesson > *').count(),3)
    const a=await arrow()
    assert(a && a.n>100)
    await drag(28,185,26,13)
    await p.waitForTimeout(150)
    let b=await arrow()
    // A sticker near the silhouette can rotate with almost no change in
    // projected center. Check a wider angle before testing its swipe.
    if(b && Math.hypot(a.x-b.x,a.y-b.y)<=2){
      await drag(28,185,34,-8)
      await p.waitForTimeout(200)
      b=await arrow()
    }
    assert(b && Math.hypot(a.x-b.x,a.y-b.y)>2)
    assert.equal(await p.textContent('#steps'),'0')
    await drag(b.x,b.y,b.dx,b.dy)
    await wait('steps','1')
    await wait('progress','1 /')
    await shot('guide-next')
    await tap('skip')
    await p.waitForSelector('#lesson',{state:'hidden',timeout:12000})
    await wait('notice','已完成')
    await tap('undo');await tap('redo')
    await p.waitForTimeout(450)
    await tap('settings')
    await p.tap('input[value=auto]')
    await p.selectOption('#speed','500')
    await tap('save')
    await tap('learn')
    await p.waitForSelector('#tokens .current')
    assert.equal(await arrow(),null)
    await layout(844,390)
    await shot('directions-wide')
    await tap('stop')
    await p.waitForSelector('#lesson',{state:'hidden'})
    await layout(390,844)
    await tap('learn')
    await tap('skip')
    await p.waitForSelector('#lesson',{state:'hidden'})
    await tap('settings')
    await p.selectOption('#speed','50')
    await tap('save');await tap('learn')
    await wait('result','自动还原')
    await wait('notice','魔方已还原')
    assert.deepEqual(errors,[])
    console.log('Settings, surface arrow tracking, touch guidance, stage skip, stop and full demonstration passed')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
