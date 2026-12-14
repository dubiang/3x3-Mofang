const {chromium}=require('playwright-core')
const http=require('node:http')
const fs=require('node:fs')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
const hash=(bytes,format)=>createHash('sha256').update(bytes).digest(format)
const dir='docs/'
const original=JSON.parse(fs.readFileSync(dir+'release.json'))
let version=1, broken=false
const server=http.createServer((req,res)=>{
  const path=req.url.split('?')[0].slice('/3x3-Mofang/'.length)||'index.html'
  if(!version) return req.socket.destroy()
  if(!Object.hasOwn(original.files,path)&&path!=='release.json') return res.writeHead(404).end()
  const mime={html:'text/html',css:'text/css',js:'application/javascript',webmanifest:'application/manifest+json',json:'application/json',png:'image/png',svg:'image/svg+xml'}
  res.setHeader('Content-Type',mime[path.split('.').pop()])
  const html=fs.readFileSync(dir+'index.html','utf8').replace('<body>','<body data-version="'+version+'">')
  if(path==='index.html') return res.end(broken?'corrupt':html)
  if(path==='release.json'){
    const files={...original.files,'index.html':'sha256-'+hash(html,'base64')}
    return res.end(JSON.stringify({version:hash(JSON.stringify(files),'hex'),files}))
  }
  res.end(fs.readFileSync(dir+path))
})

async function run(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const url='http://127.0.0.1:'+server.address().port+'/3x3-Mofang/'
  const browser=await chromium.launchPersistentContext('',{headless:true,viewport:{width:375,height:812},isMobile:true,hasTouch:true,channel:'chrome',args:['--enable-unsafe-swiftshader']})
  try{
    const ctx=browser
    const page=await ctx.newPage()
    page.setDefaultTimeout(10000)
    const ready=()=>page.waitForFunction(()=>document.querySelector('#offline')?.textContent==='已可离线游玩')
    const check=async n=>assert.equal(await page.getAttribute('body','data-version'),String(n))
    await page.goto(url)
    await page.tap('#dismiss')
    await ready()
    const cdp=await ctx.newCDPSession(page)
    const {installabilityErrors:errors}=await cdp.send('Page.getInstallabilityErrors')
    assert.deepEqual(errors,[])
    await page.evaluate(()=>localStorage.setItem('fangcun-score-v2:test',JSON.stringify({time:65120,at:Date.now(),assists:0})))
    version=0
    await page.goto('about:blank')
    await page.goto(url+'?offline')
    await ready()
    await check(1)
    await page.tap('#shuffle')
    await page.waitForFunction(()=>document.querySelector('#phase').textContent==='等待开始')
    console.log('Installability and offline shuffle passed')
    version=2
    await page.evaluate(()=>window.dispatchEvent(new Event('online')))
    await page.tap('#later')
    await check(1)
    await page.reload()
    await page.waitForSelector('#upgrade')
    await check(1)
    await page.tap('#apply-update')
    await page.waitForSelector('body[data-version="2"]')
    await ready()
    await page.tap('#ranking')
    assert.match(await page.innerText('#board tbody'),/01:05.12/)
    console.log('Deferred update, acceptance and leaderboard retention passed')
    version=3
    broken=true
    await page.reload()
    await ready()
    assert.equal(await page.isVisible('#upgrade'),false)
    await ctx.setOffline(true)
    await page.reload()
    await check(2)
    await ready()
    console.log('Invalid release rejected, previous version still playable')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
