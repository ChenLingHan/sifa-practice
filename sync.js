'use strict';
(()=>{
 const access=window.quizAccess,account=$('.account');
 let client=access.client,user=null,status='',delay,running=false,again=false,epoch=0,loaded=false;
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
  if(!user)return modal('本机已激活',access.canBind?'<p>绑定自己的 GitHub 账号，换设备后登录即可进入。每个邀请码只能绑定一个账号。</p>'+button('cloud-login','登录并绑定 GitHub','btn primary'):'<p>此设备已经绑定 GitHub。登录原账号即可同步学习记录。</p>'+button('cloud-login','使用 GitHub 登录','btn primary'),'account-panel');
  modal('我的账号','<p>GitHub · '+esc(String(user.user_metadata?.user_name||'已登录'))+'</p><p class="sync-status">'+esc(status)+'</p>'+
   button('cloud-sync','立即同步','btn primary')+(access.owner?button('cloud-admin','邀请码管理','btn'):'')+(hasProgress(guest())?button('cloud-offer','合并本机游客记录','btn'):'')+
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
  if(a==='cloud-admin'&&access.owner)return adminPanel();
  if(a==='cloud-sync')return sync();
  dlg.close();
  if(a==='cloud-offer')return offer();
  if(a==='cloud-import')return importGuest();
  if(a==='cloud-exit'&&dirty())return confirmBox('还有记录未同步','未同步的记录将暂存在本机，重新登录同一账号后会重试。','cloud-logout','退出登录');
  try{
   if(a==='cloud-login'){
    if(volatile)return toast('请允许浏览器保存数据后再登录');
    await access.login();
   }else if(user){
    await access.logout();
   }
  }catch{toast(user?'无法退出，请联网重试':'无法连接登录服务，请重试')}
 }
 syncBridge={message,track,action,changed:()=>{if(user){paint();schedule()}}};
 paint();
 function adminPanel(){
  modal('邀请码管理','<p>每人发一个码。激活后邀请码自动作废，原浏览器和绑定的账号可以继续使用。</p>'+
   '<form class="issue"><label for="amount">生成数量</label><input id="amount" type="number" min="1" max="100" value="1" required><button class="btn primary">生成邀请码</button></form>'+
   '<p id="counts" role="status">正在读取…</p><button id="batch-copy" hidden></button><div id="tickets"></div>','invite-panel');
  const issue=$('.issue'),counts=$('#counts'),tickets=$('#tickets'),batch=$('#batch-copy');
  async function copy(text,button){
   try{
    await navigator.clipboard.writeText(text);
    const old=button.textContent;
    button.textContent='已复制';button.disabled=true;
    setTimeout(()=>{button.textContent=old;button.disabled=false},1400);
   }catch{counts.textContent='请选中邀请码，手动复制。'}
  }
  async function list(amount){
   const submit=issue.querySelector('button');
   submit.disabled=true;batch.hidden=true;
   tickets.replaceChildren();
   try{
    const {data,error}=await client.rpc('manage_invites',{amount});
    if(error)throw error;
    const available=data.available.map(({id,code})=>({id,code:code.match(/.{4}/g).join('-')}));
    counts.textContent='可用 '+available.length+' 个　已使用 '+data.used+' 个　已绑定 '+data.bound+' 个';
    if(amount){
     batch.textContent='复制本次生成的 '+amount+' 个邀请码';
     batch.onclick=()=>copy(available.slice(0,amount).map(o=>o.code).join('\n'),batch);
     batch.hidden=false;
    }
    if(!available.length)counts.textContent+='。生成后即可复制给同学。';
    for(const {id,code} of available){
     const row=document.createElement('div');
     row.className='ticket';
     row.innerHTML='<small></small><input readonly aria-label="可用邀请码"><button class="btn">复制</button>';
     row.firstChild.textContent='#'+id;
     const field=row.querySelector('input');
     field.value=code;field.onclick=()=>field.select();
     row.lastChild.onclick=()=>copy(code,row.lastChild);
     tickets.append(row);
    }
   }catch{counts.textContent='操作未确认，请重新打开管理页查看可用邀请码。'}
   finally{submit.disabled=false}
  }
  issue.onsubmit=e=>{e.preventDefault();list(Number($('#amount').value))};
  list(0);
 }
 switchUser(access.user);
 window.addEventListener('online',()=>schedule(0));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden||dirty())schedule(0)});
 setInterval(()=>{if(!document.hidden&&user&&!running)sync()},60000);
})();
