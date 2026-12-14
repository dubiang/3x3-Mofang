/// <reference types="vite/client" />

type Result = { ready?:boolean; update?:string; reload?:boolean; failed?:boolean }

async function start() {
  const status=document.getElementById('offline')!
  const banner=document.getElementById('upgrade')!
  const apply=banner.querySelector<HTMLButtonElement>('#apply-update')!
  const later=banner.querySelector<HTMLButtonElement>('#later')!
  const message=banner.querySelector('strong')!
  if(!('serviceWorker' in navigator)) {
    status.textContent='当前浏览器不支持离线使用'
    return
  }
  let pending='', busy=false, retry=false
  async function send(type:'check'|'apply'){
    if(busy) { retry=true; return }
    busy=true
    apply.disabled=later.disabled=true
    try {
      const registration=await navigator.serviceWorker.ready
      const result=await new Promise<Result>((resolve,reject)=>{
        const channel=new MessageChannel()
        const timeout=setTimeout(()=>{channel.port1.close();reject()},30000)
        channel.port1.onmessage=e=>{
          clearTimeout(timeout)
          channel.port1.close()
          resolve(e.data)
        }
        registration.active!.postMessage({type,version:pending},[channel.port2])
      })
      if(result.reload) return location.reload()
      if(result.failed && type==='apply') throw Error()
      if(result.update) {
        pending=result.update
        message.textContent='新版本已就绪'
        banner.hidden=false
      } else if(result.ready && !result.failed) banner.hidden=true
      status.textContent=result.ready || result.update ? '已可离线游玩' : '离线资源未就绪，请联网后重试'
    } catch {
      if(type==='apply') message.textContent='更新失败，请联网重试'
      else status.textContent='暂时无法检查更新'
    } finally {
      busy=false
      apply.disabled=later.disabled=false
      if(retry){retry=false;check()}
    }
  }
  apply.onclick=()=>{message.textContent='正在更新…';void send('apply')}
  later.onclick=()=>{banner.hidden=true}
  const check=()=>{if(!document.hidden) void send('check')}
  window.addEventListener('online',()=>{check();window.setTimeout(()=>{if(banner.hidden && !pending) check()},3000)})
  document.addEventListener('visibilitychange',check)
  window.addEventListener('pageshow',e=>{if(e.persisted) check()})
  try {
    const existing=await navigator.serviceWorker.getRegistration('./')
    if(!existing?.active || existing.scope!==new URL('./',location.href).href) await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
    else if(navigator.onLine) void existing.update().catch(()=>{})
    check()
  } catch {status.textContent='未能启用离线模式，请联网后重新打开'}
}

if(import.meta.env.PROD) void start()
else document.getElementById('offline')!.hidden=true
