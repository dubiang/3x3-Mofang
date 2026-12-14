const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const profile=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'cube-test-'))
async function visit(first){
  const ctx=await chromium.launchPersistentContext(profile,{channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader'],viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  try {
    const page=ctx.pages()[0]
    page.setDefaultTimeout(6000)
    await page.goto('http://127.0.0.1:5173/')
    if(first){
      await page.tap('#dismiss')
      const session=await ctx.newCDPSession(page)
      for(let i=0;i<4;i++){
        for(const type of ['touchStart','touchMove','touchEnd'])
          await session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[type==='touchStart'?{x:180,y:365}:{x:240,y:380}]})
        await page.waitForFunction(n=>Number(document.querySelector('#steps').textContent)===n,i+1)
      }
      assert.equal(await page.textContent('#phase'),'还原完成')
      await page.tap('#ranking')
      assert.equal(await page.locator('#board tbody tr').count(),0)
      await page.tap('#board form button')
      // Feed a known solution through the manual input path for this browser test.
      await page.evaluate(async()=>{
        const {Game}=await import('/src/game.ts')
        const {inverse}=await import('/src/model.ts')
        const manual=Game.prototype.manual
        Game.prototype.manual=function(move,now){
          return manual.call(this,inverse(this.sequence[this.sequence.length-1-this.steps]),now)
        }
      })
      await page.tap('#shuffle')
      await page.waitForFunction(()=>document.querySelector('#phase').textContent==='等待开始')
      for(let i=1;i<=25;i++){
        await page.mouse.move(180,365)
        await page.mouse.down()
        await page.mouse.move(240,380)
        await page.mouse.up()
        await page.waitForFunction(n=>Number(document.querySelector('#steps').textContent)===n,i)
        if(await page.textContent('#phase')==='还原完成') break
      }
      assert.equal(await page.textContent('#phase'),'还原完成')
    }
    await page.tap('#ranking')
    for(const period of ['week','month','life']){
      await page.tap('[data-period="'+period+'"]')
      assert.equal(await page.locator('#board tbody tr').count(),1)
    }
    const row=await page.textContent('#board tbody')
    if(first) assert.ok(row.includes(await page.textContent('#timer')))
    else {
      await page.screenshot({path:'screenshots/ranking.png'})
      await page.setViewportSize({width:844,height:390})
      await page.tap('[data-period="week"]')
      await page.tap('#board form button')
    }
    return row
  }finally{await ctx.close()}
}
async function run(){
  const score=await visit(true)
  assert.equal(await visit(false),score)
  console.log('Chrome restart OK',score)
}
run().catch(e=>{console.error(e);process.exitCode=1})
