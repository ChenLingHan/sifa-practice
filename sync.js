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
   if(dlg.open&&!dlg.classList.contains('invite-panel'))dlg.close();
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
     if(loaded&&dlg.open&&!dlg.classList.contains('account-panel')&&!dlg.classList.contains('finder')&&!dlg.classList.contains('invite-panel')&&!same(flat(next),flat(state)))dlg.close();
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
  modal('邀请码管理',`
   <form class="issue">
    <div class="invite-step">
     <button type="button" aria-label="减少生成数量" id="amount-down"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
     <input id="amount" type="number" inputmode="numeric" min="1" max="100" value="1" required aria-label="生成数量" title="生成数量（1 至 100）">
     <button type="button" aria-label="增加生成数量" id="amount-up"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></button>
    </div>
    <button class="btn primary" aria-label="生成邀请码">生成<span>邀请码</span></button>
   </form>
   <div id="invite-main">
    <div class="query">${icon('search')}<input id="invite-search" type="text" enterkeyhint="search" aria-label="搜索邀请码" placeholder="搜索备注、编号、邀请码或末四位" autocomplete="off">
     <button id="invite-wipe" class="wipe" aria-label="清除搜索" hidden>${icon('close')}</button>
    </div>
    <div class="row filters">
     <div id="invite-filters" class="scope" aria-label="按状态筛选"></div>
     <button id="refresh-codes" aria-label="刷新邀请码" title="刷新邀请码">${icon('reset')}<span>刷新</span></button>
    </div>
    <button id="batch-copy" hidden></button>
    <div id="tickets" class="results" role="region" aria-label="邀请码列表" tabindex="0"></div>
    <div class="invite-foot row find-foot">
     <label><input id="mark-visible" type="checkbox">全选当前结果</label>
     <button id="revoke" class="btn" disabled>使选中项失效</button>
    </div>
   </div>
   <section id="invite-detail" hidden></section>
   <div id="invite-tip" role="status"></div>`,'invite-panel');
  const main=$('#invite-main'),detail=$('#invite-detail'),tickets=$('#tickets'),tip=$('#invite-tip');
  const issue=$('.issue'),batch=$('#batch-copy'),search=$('#invite-search'),filters=$('#invite-filters');
  const revoke=$('#revoke'),all=$('#mark-visible'),selection=new Set();
  const wipe=$('#invite-wipe'),amount=$('#amount'),plus=$('#amount-up'),minus=$('#amount-down');
  $('.invite-panel [data-go=close]').before(issue);
  function step(){
   minus.disabled=Number(amount.value)<=1;plus.disabled=Number(amount.value)>=100;
  }
  minus.onclick=()=>{amount.stepDown();step()};
  plus.onclick=()=>{amount.stepUp();step()};
  amount.oninput=step;step();
  const categories=['全部','可用','已激活','已绑定','已失效'];
  const statusOf=r=>r.revokedAt?4:r.bound?3:r.usedAt?2:1;
  const format=code=>code.match(/.{4}/g).join('-');
  const labelOf=r=>r.code?format(r.code):r.suffix?'尾号 '+r.suffix:'编号 #'+r.id;
  let rows=[],visible=[],filter=0,busy=false,recent=[];
  function say(msg){tip.textContent=msg}
  function make(tag,text,cls=''){
   const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;
  }
  async function copy(text,btn){
   try{
    await navigator.clipboard.writeText(text);
    const old=btn.innerHTML;
    btn.innerHTML=icon('check')+'<span>已复制</span>';btn.disabled=true;
    setTimeout(()=>{btn.innerHTML=old;btn.disabled=false},1200);
   }catch{say('请选中邀请码，手动复制。')}
  }
  function selectControls(){
   const count=selection.size,eligible=visible.filter(r=>!r.revokedAt).length;
   all.disabled=eligible===0;
   all.checked=count>0&&count===eligible;
   all.indeterminate=count>0&&count<eligible;
   revoke.disabled=!count;
   revoke.textContent=count?'使选中的 '+count+' 项失效':'使选中项失效';
  }
  function draw(reset=false){
   const top=reset?0:tickets.scrollTop;
   if(reset)selection.clear();
   wipe.hidden=!search.value;
   const term=search.value.trim().toLowerCase();
   const compact=term.replace(/[-\s]/g,'');
   visible=rows.filter(r=>(!filter||filter===statusOf(r))&&(
    r.note.toLowerCase().includes(term)||('#'+r.id).includes(term)||
    (compact&&(r.code||r.suffix||'').toLowerCase().includes(!r.code&&/^[0-9a-f]{20}$/.test(compact)?compact.slice(-4):compact))));
   filters.replaceChildren();
   categories.forEach((title,i)=>{
    const n=i?rows.filter(r=>statusOf(r)===i).length:rows.length;
    const b=make('button',title);
    b.append(make('span',n));b.setAttribute('aria-label',title+' '+n);
    b.setAttribute('aria-pressed',String(filter===i));
    b.onclick=()=>{filter=i;say('');draw(true)};
    filters.append(b);
   });
   const fresh=rows.filter(r=>recent.includes(r.id)&&r.code);
   batch.hidden=!fresh.length;
   batch.textContent='复制本批可用的 '+fresh.length+' 个邀请码';
   batch.onclick=()=>copy(fresh.map(r=>format(r.code)).join('\n'),batch);
   tickets.replaceChildren();
   if(!visible.length)tickets.append(make('p',rows.length?'没有符合条件的邀请码':'暂无邀请码，生成后即可复制给同学。','no-invites'));
   for(const r of visible){
    const item=make('div','','ticket'),box=document.createElement('input');
    box.type='checkbox';box.disabled=!!r.revokedAt;box.checked=selection.has(r.id);
    box.setAttribute('aria-label','选择 #'+r.id);
    box.onchange=()=>{box.checked?selection.add(r.id):selection.delete(r.id);selectControls()};
    const info=make('div','','ticket-info'),meta=make('div','','ticket-meta');
    meta.append(make('span','#'+r.id),make('span',categories[statusOf(r)],'state-'+statusOf(r)));
    if(r.usedAt||r.revokedAt)meta.append(make('span',new Date(r.revokedAt||r.usedAt).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})));
    info.append(meta,make('code',labelOf(r)));
    if(r.note)info.append(make('div',r.note,'memo'));
    const tools=make('div','','ticket-tools');
    if(r.code){
     const b=make('button','');
     b.setAttribute('aria-label','复制 #'+r.id);b.title='复制邀请码';
     b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5V4a2 2 0 0 0-2-2H5a3 3 0 0 0-3 3v8a2 2 0 0 0 2 2h1"/></svg><span>复制</span>';
     b.onclick=()=>copy(format(r.code),b);
     tools.append(b);
    }
    const edit=make('button',''),editLabel=r.note?'编辑备注':'添加备注';
    edit.setAttribute('aria-label',editLabel+' #'+r.id);edit.title=editLabel;
    edit.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M13 5H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-6M10 11l8-8a2.12 2.12 0 0 1 3 3l-8 8-4 1z"/></svg><span>'+editLabel+'</span>';
    edit.onclick=()=>editNote(r);tools.append(edit);
    item.append(box,info,tools);tickets.append(item);
   }
   tickets.scrollTop=top;
   selectControls();
  }
  function toggleDetail(on){
   issue.hidden=on;main.hidden=on;detail.hidden=!on;
   detail.replaceChildren();say('');
  }
  function back(){toggleDetail(false);search.focus({preventScroll:true})}
  function editNote(r){
   toggleDetail(true);
   detail.innerHTML='<h3></h3><code class="memo-code"></code><p>仅管理员可见，最多 100 字。留空可清除备注。</p>'+
    '<form><input id="memo" aria-label="邀请码备注" maxlength="100" autocomplete="off" placeholder="例如，姓名或班级">'+
    '<div class="end"><button class="btn" type="button">取消</button><button class="btn primary">保存备注</button></div></form>';
   detail.querySelector('h3').textContent=(r.note?'编辑备注':'添加备注')+' · #'+r.id;
   detail.querySelector('code').textContent=labelOf(r);
   const field=detail.querySelector('input');field.value=r.note;
   detail.querySelector('button').onclick=back;
   detail.querySelector('form').onsubmit=e=>{e.preventDefault();send('note',[r],field.value.trim())};
   field.focus();field.select();
  }
  function confirmRevoke(){
   const selected=visible.filter(r=>!r.revokedAt&&selection.has(r.id));
   if(!selected.length)return;
   if(selected.length>500)return say('一次最多处理 500 条，请缩小筛选范围。');
   toggleDetail(true);
   detail.innerHTML='<h3>确认将这 '+selected.length+' 个邀请码设为失效？</h3>'+
    '<p>此操作不可撤销。原浏览器和绑定的 GitHub 账号将失去访问权限，学习记录和备注会保留。恢复访问需要新邀请码。</p>'+
    '<ul></ul><div class="end"><button class="btn">取消</button><button class="btn primary">确认失效</button></div>';
   const list=detail.querySelector('ul');
   for(const r of selected)list.append(make('li','#'+r.id+' · '+categories[statusOf(r)]+' · '+labelOf(r)+(r.note?' · '+r.note:'')));
   detail.querySelector('button').onclick=back;
   detail.querySelector('.primary').onclick=()=>send('revoke',selected);
   detail.querySelector('button').focus();
  }
  async function send(op,items=[],memo='',quantity=0){
   if(busy)return;
   busy=true;issue.inert=true;main.inert=true;detail.inert=true;
   say(op==='list'?'正在读取…':'正在保存…');
   try{
    const targets=items.map(({id,revision})=>({id,revision}));
    const {data,error}=await client.rpc('invite_admin',{op,targets,memo,quantity});
    if(error)throw error;
    if(!main.isConnected)return;
    rows=data.items;
    if(op==='generate'){filter=0;search.value='';recent=data.generated}
    toggleDetail(false);
    draw(true);
    if(op==='note')say(memo?'备注已保存':'备注已清除');
    if(op==='revoke')say('已将 '+items.length+' 个邀请码设为失效');
   }catch(err){
    if(!main.isConnected)return;
    if(err.code==='P4001'){
     toggleDetail(false);
     selection.clear();visible=[];rows=[];recent=[];draw(true);
     say('邀请码状态已改变，本次操作未执行。请点击刷新后重新选择。');
    }else say('操作结果未确认，请刷新列表核对后再试。');
   }finally{busy=false;issue.inert=false;main.inert=false;detail.inert=false}
  }
  wipe.onclick=()=>{search.value='';search.oninput();search.focus()};
  search.oninput=()=>{say('');draw(true)};
  all.onchange=()=>{
   selection.clear();
   if(all.checked)for(const r of visible)if(!r.revokedAt)selection.add(r.id);
   draw();
  };
  issue.onsubmit=e=>{e.preventDefault();send('generate',[],'',Number($('#amount').value))};
  $('#refresh-codes').onclick=()=>send('list');
  revoke.onclick=confirmRevoke;
  send('list');
 }
 switchUser(access.user);
 window.addEventListener('online',()=>schedule(0));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden||dirty())schedule(0)});
 setInterval(()=>{if(!document.hidden&&user&&!running)sync()},60000);
})();
