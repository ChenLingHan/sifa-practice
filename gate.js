'use strict';
(()=>{
 const site='https://chenlinghan.github.io/sifa-practice/';
 const endpoint='https://bxtmyxqepoofqnzyqyzl.supabase.co';
 const publishableKey='sb_publishable_0lgCLkS9Ki9UsFgTYPbj7g_vJmPDLwW';
 const get=id=>document.getElementById(id);
 const guestKey='sifa.practice.v1',authKey=guestKey+'.auth',deviceKey=guestKey+'.device';
 let client,user,device,ready=false,busy=false;
 const show=(id,visible=true)=>get(id).hidden=!visible;
 const error=text=>{get('gate-error').textContent=text;show('gate-error',!!text)};
 const message=text=>get('gate-info').textContent=text;
 const setBusy=value=>{
  busy=value;
  for(const el of get('gate').querySelectorAll('button,input'))el.disabled=value;
 };
 function script(src){
  return new Promise((resolve,reject)=>{
   const tag=document.createElement('script');
   tag.src=src;tag.onload=resolve;tag.onerror=reject;
   document.head.append(tag);
  });
 }
 function readDevice(){
  let value=localStorage.getItem(deviceKey);
  if(!/^[a-f0-9]{64}$/.test(value)){
   value=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
   localStorage.setItem(deviceKey,value);
   if(localStorage.getItem(deviceKey)!==value)throw Error('storage');
  }
  return value;
 }
 // Never copy GitHub provider tokens into persistent storage or study data.
 const storage={
  getItem:k=>localStorage.getItem(k),removeItem:k=>localStorage.removeItem(k),
  setItem(k,v){
   if(k===authKey){
    const session=JSON.parse(v);
    delete session.provider_token;delete session.provider_refresh_token;
    v=JSON.stringify(session);
   }
   localStorage.setItem(k,v);
  }
 };
 async function login(){
  const {error}=await client.auth.signInWithOAuth({provider:'github',options:{redirectTo:site}});
  if(error)throw error;
 }
 async function logout(){
  const {error}=await client.auth.signOut({scope:'local'});
  if(error)throw error;
  location.replace(site);
 }
 // Recheck open sessions without fetching the questions a second time.
 function monitorAccess(){
  let checking=false;
  async function check(){
   if(checking||document.hidden)return;
   checking=true;
   try{
    const {data,error}=await client.rpc('quiz_access',{device,fetch_bank:false});
    if(!error&&data&&(!data.allowed||(user&&!data.member))){
     try{sessionStorage.setItem(guestKey+'.expired','1')}catch{}
     location.replace(site);
    }
   }catch{/* Retry on reconnect. Keep unsynced answers on this device. */}
   finally{checking=false}
  }
  window.addEventListener('online',check);
  document.addEventListener('visibilitychange',check);
  setInterval(check,30000);
 }
 async function authorize(invite='',link=false){
  if(busy)return;
  setBusy(true);error('');
  try{
   const {data,error:err}=await client.rpc('quiz_access',{device,invite,link_account:link});
   if(err||!data)throw err||Error();
   const name=String(user?.user_metadata?.user_name||'当前 GitHub 账号');
   show('signout',!!user);
   show('retry',false);
   if(!data.allowed){
    message(user?'激活后将同时绑定 GitHub 账号 '+name+'。请确认这是你自己的账号。':'首次使用请输入邀请码。激活后可在此浏览器直接进入，绑定 GitHub 后还能换设备使用。');
    show('redeem');show('login-options',!user);
    get('activate').textContent=user?'激活并绑定账号':'验证并进入';
    if(invite)error('邀请码无效、已使用或已失效，请检查后重试。');
    else try{
     if(sessionStorage.getItem(guestKey+'.expired'))error('访问权限已失效，请向管理员申请新的邀请码。');
     sessionStorage.removeItem(guestKey+'.expired');
    }catch{}
    return;
   }
   if(user&&!data.member){
    show('redeem',false);show('login-options',false);
    show('bind',data.canBind);
    message(data.canBind?'此浏览器已激活。是否将访问权限绑定到 '+name+'？只能绑定一个 GitHub 账号。退出账号可继续使用本机记录。':'此浏览器的邀请已绑定其他账号。请退出当前账号，使用本机记录或登录原账号。');
    return;
   }
   if(!Array.isArray(data.questions)||data.questions.length!==304)throw Error('bank');
   window.QUESTIONS=data.questions;
   window.quizAccess={client,user,owner:data.owner,canBind:data.canBind,login,logout};
   await script('app.js?v=9');
   await script('sync.js?v=10');
   get('gate').remove();
   document.body.classList.remove('locked');
   ready=true;
   if(!data.owner)monitorAccess();
  }catch{
   message('暂时无法完成验证。请检查网络后重试，已激活的设备可直接重新连接。');
   show('retry');
  }finally{if(!ready)setBusy(false)}
 }
 get('redeem').onsubmit=e=>{
  e.preventDefault();
  const code=get('invite').value.toUpperCase().replace(/[-\s]/g,'');
  if(!/^[A-F0-9]{20}$/.test(code))return error('请输入完整的 20 位邀请码，可以保留短横线。');
  authorize(code,!!user);
 };
 get('github').onclick=()=>login().catch(()=>error('登录未完成，请重试。'));
 get('signout').onclick=()=>logout().catch(()=>error('退出失败，请重试。'));
 get('bind').onclick=()=>authorize('',true);
 get('retry').onclick=()=>location.reload();
 async function start(){
  if(location.origin+location.pathname!==site){
   if(location.href.split(/[?#]/)[0]===site+'index.html')return location.replace(site+location.search);
   message('请从思法刷题正式网址进入。');
   get('retry').textContent='打开思法刷题';get('retry').onclick=()=>location.replace(site);show('retry');return;
  }
  try{device=readDevice()}catch{message('请允许当前浏览器保存网站数据，避免激活后丢失访问权限。');show('retry');return}
  try{
   await script('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0')
    .catch(()=>script('https://unpkg.com/@supabase/supabase-js@2.121.0'));
   client=window.supabase.createClient(endpoint,publishableKey,{auth:{storage,storageKey:authKey,flowType:'pkce',detectSessionInUrl:false,persistSession:true,autoRefreshToken:true}});
   const code=new URLSearchParams(location.search).get('code');
   let denied=/[?#&]error=/.test(location.href);
   if(code){
    const result=await client.auth.exchangeCodeForSession(code);
    denied=!!result.error;
   }
   if(code||denied)history.replaceState(null,'',site);
   const session=await client.auth.getSession();
   if(session.error)throw session.error;
   user=session.data.session?.user||null;
   client.auth.onAuthStateChange((event,session)=>{
    if((event==='SIGNED_IN'||event==='SIGNED_OUT')&&session?.user?.id!==user?.id)location.replace(site);
   });
   await authorize();
   if(!ready&&denied)error('GitHub 登录未完成，请重新登录。');
  }catch{
   message('暂时无法连接登录服务，请检查网络后重试。');show('retry');
  }
 }
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 window.addEventListener('storage',e=>{if(e.key===null||e.key===deviceKey)location.reload()});
 start();
})();
