'use strict';
(()=>{
 const site='https://chenlinghan.github.io/sifa-practice/';
 const endpoint='https://bxtmyxqepoofqnzyqyzl.supabase.co';
 const publishableKey='sb_publishable_0lgCLkS9Ki9UsFgTYPbj7g_vJmPDLwW';
 if(location.origin+location.pathname!==site)return;
 const authKey=guestKey+'.auth',account=$('.account');
 let client,user=null,status='',delay,running=false,again=false,epoch=0,loaded=false;
 const dirty=()=>!!Object.keys(state._pending||{}).length;
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const message=()=>user?status:'游客模式 · 学习记录仅保存在当前浏览器';
 function paint(text=status){
  status=text;
  const name=String(user?.user_metadata?.user_name||'我的账号');
  account.hidden=false;
  account.title=user?name+' · '+status:'使用 GitHub 登录';
  account.setAttribute('aria-label',account.title);
  account.toggleAttribute('data-pending',!!user&&dirty());
  account.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg><span>'+esc(user?name:'登录')+'</span>';
  if(!volatile)$('footer').textContent=message();
  const info=$('.sync-status');
  if(info)info.textContent=status;
 }
 // Store a separate change per question, membership, position and completed paper.
 // A null value records deletion without retaining answers from a deleted paper.
 function flat(s){
  const m={mode:s.mode,filter:s.filter,random:s.random};
  for(const i of ids){
   if(s.answers[i]||s.draft[i])m['q'+i]=[s.answers[i]||'',s.draft[i]||''];
  }
  for(const i of s.stars)m['s'+i]=true;
  for(const i of s.wrong)m['w'+i]=true;
  for(const [k,v] of Object.entries(s.positions))m['p'+k]=v;
  for(const e of s.history)m['h'+e.start]=e;
  const e=s.exam;
  if(e){
   m.exam=[e.start,e.list];
   m.cursor=e.at;
   for(const [i,v] of Object.entries(e.answers))if(v)m['x'+e.start+'-'+i]=v;
  }
  return m;
 }
 function diff(s,prev){
  const a=flat(prev),b=flat(s),out={};
  for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
   if(!same(a[k],b[k]))out[k]=b[k]??null;
  }
  if(s.mode==='shuffle'&&(prev.mode!=='shuffle'||Object.keys(out).some(k=>k.startsWith('pshuffle'))))out.random=s.random;
  return out;
 }
 function merge(remote,pending){
  const m={...remote};
  for(const [k,v] of Object.entries(pending)){
   if(!m[k]||v[0]>m[k][0]||(v[0]===m[k][0]&&v[1]===null))m[k]=v;
  }
  // Old devices must not restore submitted papers as active exams.
  for(const k of Object.keys(m))if(k.startsWith('x')&&m['h'+k.slice(1).split('-')[0]])delete m[k];
  return m;
 }
 const validList=(a,n)=>Array.isArray(a)&&a.length===n&&new Set(a).size===n&&a.every(i=>Number.isInteger(i)&&!!Q[i]);
 const answer=v=>typeof v==='string'&&/^[ABCD]{1,4}$/.test(v)?v:'';
 const at=(n,size)=>Number.isInteger(n)&&n>=0&&n<size?n:0;
 const time=n=>Number.isSafeInteger(n)&&n>0&&n<8640000000000000;
 function unpack(m){
  const get=k=>m[k]?.[1],s=initial();
  if(['order','shuffle','read'].includes(get('mode')))s.mode=get('mode');
  if([0,1,2].includes(get('filter')))s.filter=get('filter');
  if(validList(get('random'),ids.length))s.random=get('random');
  else s.random=state.random;
  for(const mode of ['order','shuffle','read'])for(const f of [0,1,2]){
   const k=mode+f,n=get('p'+k);
   if(n!=null)s.positions[k]=at(n,[ids.length,191,113][f]);
  }
  for(const i of ids){
   const v=get('q'+i);
   if(answer(v?.[0]))s.answers[i]=v[0];
   else if(answer(v?.[1]))s.draft[i]=v[1];
   if(get('w'+i))s.wrong.push(i);
   if(get('s'+i))s.stars.push(i);
  }
  for(const [prop,prefix] of [['wrong','w'],['stars','s']])s[prop].sort((a,b)=>m[prefix+a][0]-m[prefix+b][0]);
  for(const k of Object.keys(m)){
   if(!/^h\d+$/.test(k))continue;
   const e=get(k);
   if(!time(e?.start)||k!=='h'+e.start||!time(e.end)||!validList(e.list,100))continue;
   const answers={};
   for(const i of e.list)if(answer(e.answers?.[i]))answers[i]=e.answers[i];
   s.history.push({list:e.list,at:0,answers,draft:{},start:e.start,end:e.end});
  }
  s.history.sort((a,b)=>b.end-a.end);
  const active=get('exam'),start=active?.[0],list=active?.[1];
  if(time(start)&&validList(list,100)&&!m['h'+start]){
   const answers={};
   for(const i of list){
    const val=answer(get('x'+start+'-'+i));
    if(val)answers[i]=val;
   }
   s.exam={list,at:at(get('cursor'),100),answers,draft:{},start,end:null};
  }
  return s;
 }
 function schedule(ms=800){
  clearTimeout(delay);
  if(user)delay=setTimeout(sync,ms);
 }
 function track(s,prev){
  if(!user)return;
  const changes=diff(s,prev);
  if(!Object.keys(changes).length)return;
  const stamp=Math.max(Date.now()+Math.random(),(s._stamp||0)+1);
  s._stamp=stamp;
  s._pending={...s._pending};
  for(const [k,v] of Object.entries(changes))s._pending[k]=[stamp,v];
  paint('有新记录，等待同步');schedule();
 }
 function replace(next,reset=false){
  state=next;initialized=false;page=null;
  if(reset){
   if(dlg.open)dlg.close();
   view=state.exam?'exam':'home';examPaper=state.exam;review=null;
  }else if(view==='exam'&&examPaper){
   examPaper=examPaper.end?state.history.find(e=>e.start===examPaper.start):state.exam;
  }else if((view==='wrong'||view==='stars')&&!same([...review.list].sort(),[...state[view]].sort())){
   review={list:state[view].slice().reverse(),at:0,answers:{},draft:{}};
  }
  render();
 }
 function guest(){
  try{return Object.assign(initial(),JSON.parse(localStorage.getItem(guestKey)))}catch{return initial()}
 }
 function hasProgress(g){
  return !!(g.exam||g.history.length||g.wrong.length||g.stars.length||Object.keys(g.answers).length||Object.keys(g.draft).length||Object.keys(g.positions).length);
 }
 function offer(){
  confirmBox('合并这台设备上的游客记录？','可以补充本机的练习、收藏、错题和考试记录。已有云端记录优先，游客数据会保留。如果使用的是公共设备，请取消。','cloud-import','合并记录');
 }
 async function sync(){
  if(!user)return;
  if(running){again=true;return}
  running=true;
  const token=epoch,id=user.id,table=()=>client.from('study_progress');
  paint('正在同步…');
  try{
   for(let attempt=0;attempt<5;attempt++){
    const {data,error}=await table().select('version,payload').eq('user_id',id).maybeSingle();
    if(token!==epoch)return;
    if(error)throw error;
    const batch=state._pending,remote=data?.payload||{},doc=merge(remote,batch||{});
    if(!same(doc,remote)){
     const version=(data?.version||0)+1;
     const write=data?table().update({version,payload:doc}).eq('user_id',id).eq('version',data.version):
      table().insert({user_id:id,version,payload:doc});
     const result=await write.select('version').maybeSingle();
     if(token!==epoch)return;
     if(result.error&&result.error.code!=='23505')throw result.error;
     if(!result.data||batch!==state._pending)continue;
    }
    const next=unpack(doc);
    next._pending={};next.dark=state.dark;
    next._stamp=Object.values(doc).reduce((t,v)=>Math.max(t,Number(v?.[0])||0),state._stamp||0);
    next._deleted=Object.keys(doc).filter(k=>doc[k]?.[1]===null);
    next._asked=!!state._asked;
    const ask=!next._asked&&hasProgress(guest())&&!dlg.open;
    if(ask)next._asked=true;
    if(!loaded||dirty()||!same(flat(next),flat(state))||ask||!same(state._deleted,next._deleted)){
     if(loaded&&dlg.open&&!dlg.classList.contains('account-panel')&&!dlg.classList.contains('finder')&&!same(flat(next),flat(state)))dlg.close();
     replace(next,!loaded&&!hasProgress(state));
    }
    loaded=true;
    paint('已同步 · '+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}));
    if(ask)offer();
    return;
   }
   again=true;
  }catch{
   if(token===epoch)paint(navigator.onLine?'同步失败，稍后自动重试':'当前离线，联网后自动同步');
  }finally{
   running=false;
   if(again){again=false;schedule(600)}
  }
 }
 function switchUser(next){
  if(next?.id===user?.id)return;
  epoch++;user=next||null;loaded=false;clearTimeout(delay);
  key=user?guestKey+'.user.'+user.id:guestKey;
  let cached=null;
  try{cached=JSON.parse(localStorage.getItem(key))}catch{}
  replace(Object.assign(initial(),{dark:state.dark},cached),true);
  paint(user?'正在读取云端记录…':'');
  if(user)schedule(0);
 }
 function menu(){
  if(!user)return modal('登录思法刷题','<p>登录后，在手机和电脑之间同步练习进度、收藏、错题和模拟考试。你可以选择是否合并本机游客记录。</p>'+button('cloud-login','使用 GitHub 登录','btn primary'),'account-panel');
  modal('我的账号','<p>GitHub · '+esc(String(user.user_metadata?.user_name||'已登录'))+'</p><p class="sync-status">'+esc(status)+'</p>'+
   button('cloud-sync','立即同步','btn primary')+(hasProgress(guest())?button('cloud-offer','合并本机游客记录','btn'):'')+
   button('cloud-exit','退出登录','btn'),'account-panel');
 }
 function importGuest(){
  if(!loaded||!user)return toast('请先完成一次云端同步');
  const g=guest(),fields=flat(g),present=flat(state),excluded=new Set(state._deleted);
  if(!hasProgress(state))for(const k of ['mode','filter','random'])delete present[k];
  const m={};
  for(const [k,v] of Object.entries(fields)){
   if(excluded.has(k)||((k==='cursor'||k.startsWith('x'))&&state.exam)||((k==='exam'||k==='cursor'||k.startsWith('x'))&&g.exam&&(excluded.has('h'+g.exam.start)||present['h'+g.exam.start])))continue;
   m[k]=[1,v];
  }
  for(const [k,v] of Object.entries(present))m[k]=[2,v];
  Object.assign(state,unpack(m),{dark:state.dark});
  examPaper=state.exam;openView(state.exam?'exam':'home',examPaper);
  toast('已合并本机记录');schedule(0);
 }
 async function action(a){
  if(a==='cloud-menu')return menu();
  if(a==='cloud-sync')return sync();
  dlg.close();
  if(a==='cloud-offer')return offer();
  if(a==='cloud-import')return importGuest();
  if(a==='cloud-exit'&&dirty())return confirmBox('还有记录未同步','未同步的记录将暂存在本机，重新登录同一账号后会重试。','cloud-logout','退出登录');
  try{
   if(a==='cloud-login'){
    if(volatile)return toast('请允许浏览器保存数据后再登录');
    await boot();
    const {error}=await client.auth.signInWithOAuth({provider:'github',options:{redirectTo:site}});
    if(error)throw error;
   }else if(user){
    const {error}=await client.auth.signOut({scope:'local'});
    if(error)throw error;
    switchUser(null);toast('已切换到游客模式');
   }
  }catch{toast(user?'无法退出，请联网重试':'无法连接登录服务，请重试')}
 }
 syncBridge={message,track,action,changed:()=>{if(user){paint();schedule()}}};
 paint();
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
 let startup;
 async function boot(){
  if(startup)return startup;
  startup=(async()=>{
   if(!window.supabase)await new Promise((resolve,reject)=>{
    const load=host=>{
     const tag=document.createElement('script');
     tag.src=host+'/@supabase/supabase-js@2.121.0';
     tag.onload=()=>window.supabase?resolve():reject();
     tag.onerror=()=>host.includes('jsdelivr')?load('https://unpkg.com'):reject();
     document.head.append(tag);
    };
    load('https://cdn.jsdelivr.net/npm');
   });
   client=window.supabase.createClient(endpoint,publishableKey,{auth:{storage,storageKey:authKey,flowType:'pkce',detectSessionInUrl:false,persistSession:true,autoRefreshToken:true}});
   client.auth.onAuthStateChange((event,session)=>{
    if(event==='SIGNED_IN'||event==='SIGNED_OUT'||event==='INITIAL_SESSION')switchUser(session?.user);
   });
   const code=new URLSearchParams(location.search).get('code');
   if(code){
    const {data,error}=await client.auth.exchangeCodeForSession(code);
    history.replaceState(null,'',site);
    if(error)throw error;
    switchUser(data.user);
   }
  })();
  try{await startup}catch(e){startup=null;throw e}
 }
 const resume=()=>boot().catch(()=>toast('登录服务暂不可用，当前使用游客模式'));
 try{
  if(/[?#&]error=/.test(location.href)){history.replaceState(null,'',site);toast('登录未完成，可重新尝试')}
  if(localStorage.getItem(authKey)||new URLSearchParams(location.search).has('code'))resume();
 }catch{}
 window.addEventListener('storage',e=>{if(e.key===authKey&&e.newValue&&!client)resume()});
 window.addEventListener('online',()=>schedule(0));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden||dirty())schedule(0)});
 setInterval(()=>{if(!document.hidden&&user&&!running)sync()},60000);
})();
