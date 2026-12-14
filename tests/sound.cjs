const { chromium }=require('playwright-core')
const assert=require('node:assert/strict')
async function run(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(()=>{
      window.effects=[]
      const start=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args){
        start.apply(this,args)
        const samples=this.buffer.getChannelData(0)
        if(this.context.state==='running' && samples.some(v=>Math.abs(v)>.04)){
          window.effects.push(this.buffer.duration>.3?'success':'turn')
        }
      }
    })
    // Serve only the built assets under a repository subpath like GitHub Pages.
    await page.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!=='https://static.test' || !url.pathname.startsWith('/cube/')) return route.abort()
      return route.fulfill({path:'dist/'+(url.pathname.slice(6)||'index.html')})
    })
    await page.goto('https://static.test/cube/')
    await page.tap('#dismiss')
    await page.waitForSelector('canvas[data-engine]')
    const session=await page.context().newCDPSession(page)
    async function drag(){
      for(const type of ['touchStart','touchMove','touchEnd']) {
        await session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:type==='touchStart'?180:240,y:365}]})
      }
      await page.waitForTimeout(300)
    }
    const sounds=()=>page.evaluate(()=>window.effects.slice())
    const tap=id=>page.tap('#'+id)
    const wait=text=>page.waitForFunction(t=>document.querySelector('#phase').textContent===t,text,{timeout:15000})
    const state=()=>page.getAttribute('#sound','aria-pressed')
    assert.equal(await state(),'false')
    await drag()
    assert.deepEqual(await sounds(),[])
    await tap('cube')
    await tap('sound')
    assert.equal(await state(),'true')
    await drag()
    assert.deepEqual(await sounds(),['turn'])
    await tap('undo')
    await wait('还原完成')
    assert.deepEqual(await sounds(),['turn','turn','success'])
    await tap('sound')
    assert.equal(await state(),'false')
    await tap('redo')
    await page.waitForTimeout(250)
    assert.equal((await sounds()).length,3)
    await tap('sound')
    assert.equal(await state(),'true')
    await tap('shuffle')
    await wait('正在打乱')
    await wait('等待开始')
    assert.deepEqual((await sounds()).slice(3),Array(25).fill('turn'))
    await tap('settings')
    await page.selectOption('#speed','50')
    await tap('save')
    await tap('choose')
    await page.tap('[data-stage="6"]')
    await wait('步骤练习')
    const before=(await sounds()).length
    await tap('learn')
    await wait('练习完成')
    const practice=(await sounds()).slice(before)
    assert(practice.length>1)
    assert.equal(practice.at(-1),'success')
    assert(practice.slice(0,-1).every(e=>e==='turn'))
    await tap('cube')
    assert.equal((await sounds()).filter(e=>e==='success').length,2)
    await page.reload()
    await page.waitForSelector('canvas[data-engine]')
    assert.equal(await state(),'false')
    for(const [width,height] of [[320,568],[568,320],[390,844]]){
      await page.setViewportSize({width,height})
      await page.waitForTimeout(250)
      const box=await page.locator('#sound').boundingBox()
      console.log(width,height,box)
      await page.screenshot({path:"screenshots/sound-"+width+".png"})
      assert(box.width>=44 && box.height>=44 && box.x+box.width<=width)
      await tap('sound')
      assert.equal(await state(),'true')
      await tap('sound')
      assert.equal(await state(),'false')
    }
    assert.deepEqual(errors,[])
    console.log('Default mute, repeated toggling, manual, undo, shuffle, demonstration and both completion sounds passed')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
