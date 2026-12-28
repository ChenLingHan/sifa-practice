'use strict';
const $ = s => document.querySelector(s);
const icons = {
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 history:'M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l4 2',
 home:'M3 4h7l2 2 2-2h7v16h-7l-2 1-2-1H3zM12 6v15',
 exam:'M15 3h3a2 2 0 0 1 2 2v15H4V5a2 2 0 0 1 2-2h3M9 2h6v4H9zM8 11h8M8 15h5',
 wrong:'M5 3h14v18H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M3 17h16M9 8l5 5m0-5-5 5',
 stars:'m12 2 3 6.5 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-1z',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
 moon:'M21 13A9 9 0 0 1 11 3a9.2 9.2 0 1 0 10 10Z',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 order:'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
 shuffle:'M3 6h2c6 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-6q2-3 4-3h2m-3-3 3 3-3 3',
 read:'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 back:'M14.5 5 7.5 12l7 7', next:'M9 5l7 7-7 7', down:'m6 9 6 6 6-6',
 check:'m4 12 5 5L20 6', close:'M6 6l12 12M6 18 18 6',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 chart:'M4 19v-5m7 5V5m7 14V9', reset:'M3 4v6h6M3 10a9 9 0 1 1 2 8',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v6l3 2'
};
function icon(name) {return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>'}
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const Q = window.QUESTIONS.map(([stem,a,b,c,d,key],id)=>({id,stem,opts:[a,b,c,d],key,multi:key.length>1}));
const ids=Q.map(q=>q.id), letters='ABCD', guestKey='sifa.practice.v1', per=24;
let key=guestKey, syncBridge=null;
function shuffle(list){
 const a=list.slice();
 for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a;
}
const initial=()=>({mode:'order',filter:0,answers:{},draft:{},positions:{},random:shuffle(ids),wrong:[],stars:[],exam:null,history:[],dark:false});
let state=initial(), volatile=false;
try{Object.assign(state,JSON.parse(localStorage.getItem(key)))}catch{volatile=true}
// Transfer the previous version's last submitted paper into the archive once.
if(state.exam?.end){
 if(!state.history.some(e=>e.start===state.exam.start))state.history.unshift({...state.exam,at:0});
 state.exam=null;
}
let examPaper=state.exam, view=examPaper?'exam':'home', review, page, timer;
const dlg=$('dialog'), nav={home:'刷题练习',exam:'模拟考试',wrong:'错题本',stars:'我的收藏'};
let lastSaved=JSON.stringify(state);
function persist(){
 try{
  if(initialized&&syncBridge)syncBridge.track(state,JSON.parse(lastSaved));
  const data=JSON.stringify(state);
  if(data!==lastSaved||!initialized){localStorage.setItem(key,data);lastSaved=data}
  volatile=false;
 }catch{volatile=true}
 $('footer').textContent=volatile?'当前浏览器无法保存记录，请勿刷新页面':syncBridge?.message()||'学习记录仅保存在当前浏览器';
}
let initialized=false;
window.addEventListener('storage',e=>{
 if(e.key!==key||!e.newValue)return;
 const next=JSON.parse(e.newValue);
 if(!Array.isArray(next.history))return;
 state=next;lastSaved=e.newValue;
 syncBridge?.changed();
 if(examPaper?.end){
  if(!state.history.some(item=>item.start===examPaper.start))examPaper=null;
 }else if(examPaper)examPaper=state.exam;
 if(dlg.open&&!dlg.classList.contains('finder')&&!dlg.classList.contains('invite-panel'))dlg.close();
 page=null;render();
});
function toast(t){$('#toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',2300)}
function modal(title,body,kind=''){
 dlg.className=kind;
 dlg.innerHTML='<div class="row"><h2 id="caption">'+title+'</h2><button aria-label="关闭" data-go="close">'+icon('close')+'</button></div>'+body;
 if(!dlg.open)dlg.showModal();
}
function confirmBox(title,tip,action,label){
 modal(title,'<p>'+tip+'</p><div class="end"><button class="btn" data-go="close">取消</button><button class="btn primary" data-go="'+action+'">'+label+'</button></div>')
}
function updateList(prop,id,include){
 state[prop]=state[prop].filter(i=>i!==id);
 if(include)state[prop].push(id);
}
const posKey=()=>state.mode+state.filter;
function session(){
 if(view==='exam')return examPaper;
 if(view!=='home')return review;
 const list=(state.mode==='shuffle'?state.random:ids).filter(i=>!state.filter||(state.filter===2)===Q[i].multi);
 return {list,at:state.positions[posKey()]||0,answers:state.answers,draft:state.draft};
}
const live=()=>view==='exam'&&!!examPaper&&!examPaper.end;
const reading=()=>view==='home'&&state.mode==='read';
const status=(s,i)=>!s.answers[i]?'':s===state.exam&&!s.end?'chosen':s.answers[i]===Q[i].key?'right':'bad';
const button=(go,label,style='',atts='')=>'<button data-go="'+go+'" class="'+style+'" '+atts+'>'+label+'</button>';
function controls(){
 if(view==='exam')return '<div class="bar row exam-bar">'+button('exam',icon('back')+'考试记录')+'<strong>'+icon('clock')+'<span id="time">'+elapsed()+'</span></strong>'+ (live()?button('submit','交卷','btn primary'):button('result','查看成绩','btn'))+'</div>';
 if(view!=='home')return '<div class="bar row"><strong>'+icon(view)+nav[view]+' · '+review.list.length+' 题</strong>'+button('again',icon('reset')+'重新练习')+'</div>';
 const modes={order:'顺序练习',shuffle:'随机练习',read:'背题模式'};
 return '<div class="bar row"><div class="modes">'+Object.keys(modes).map(m=>button(m,icon(m)+modes[m],state.mode===m?'on':'','aria-pressed="'+(m===state.mode)+'"')).join('')+
 '</div><label class="select"><select aria-label="筛选题型">'+['全部题型','单选题','多选题'].map((t,i)=>'<option value="'+i+'" '+(i===state.filter?'selected':'')+'>'+t+'</option>').join('')+'</select>'+icon('down')+'</label></div>';
}
function question(s){
 const id=s.list[s.at], q=Q[id], star=state.stars.includes(id), val=s.answers[id]||'', selected=val||s.draft[id]||'';
 const done=reading()||(!live()&&(!!val||view==='exam'));
 const heading='<div class="row qtop"><div class="inline"><span class="tag">'+(q.multi?'多选题':'单选题')+'</span><span class="num"><b>'+(s.at+1)+'</b> / '+s.list.length+'</span></div>'+
 button('star',icon('stars')+(star?'已收藏':'收藏'),star?'gold':'','aria-pressed="'+star+'"')+'</div>';
 const choices=q.opts.map((o,i)=>{
  const ch=letters[i], chosen=selected.includes(ch)&&!reading(), ok=q.key.includes(ch);
  const css=done?(ok?'right':chosen?'bad':''):chosen?'chosen':'';
  return button('pick'+ch,'<span class="letter">'+ch+'</span><span>'+esc(o)+'</span>'+(css?icon(css==='bad'?'close':'check'):''),'choice '+css+(q.multi?' multi':''),'aria-pressed="'+chosen+'" '+(done?'disabled':''));
 }).join('');
 let result='';
 if(done){
   const correct=val===q.key;
   result='<div role="status" class="feedback '+(reading()?'chosen':correct?'right':'bad')+'">'+(reading()?'':correct?'回答正确　':(val?'回答错误　你的答案 '+val:'未作答')+'　')+'正确答案 <b>'+q.key+'</b></div>';
 }else if(q.multi)result='<div class="hint">'+(live()?'可选择多个选项，交卷前可修改。':'选择所有正确选项后，点击「确认答案」。')+'</div>';
 const last=s.at===s.list.length-1;
 const next=q.multi&&!done&&!live()?button('judge','确认答案','btn primary',!selected?'disabled':''):button('next',last?(view==='exam'?(live()?'交卷':'查看成绩'):reading()?'回到首题':'本轮小结'):'下一题'+icon('next'),'btn primary');
 return '<article class="card">'+controls()+'<div class="body">'+heading+'<h2 class="stem">'+esc(q.stem).replace(/（\s+）/g,'（　　）')+'</h2><div class="choices">'+choices+'</div>'+result+
 '<div class="actions row">'+button('prev',icon('back')+'上一题','btn',!s.at?'disabled':'')+
 (q.multi&&!done&&!live()?button('next','跳过'):!live()&&!reading()&&view!=='exam'&&done?button('retry',icon('reset')+'重做本题'):button('card',icon('grid')+'答题卡','mobile'))+next+'</div></div></article>';
}
function stats(s){
 const total=s.list.length, n=s.list.filter(i=>s.answers[i]).length;
 const ok=s.list.filter(i=>status(s,i)==='right').length;
 return {total,n,ok,accuracy:n?Math.round(ok/n*100)+'%':'—',pct:Math.round(n/total*100)};
}
function progress(s){
 const {total,n,ok,accuracy,pct}=stats(s);
 const counts=live()?[[n,'已答'],[total-n,'未答'],[pct+'%','完成率']]:[[ok,'答对','green'],[n-ok,'答错','red'],[accuracy,'正确率']];
 return '<section class="card side"><div class="row"><h3>'+icon('chart')+(view==='exam'?'考试进度':'练习进度')+'</h3>'+(view==='home'?button('reset',icon('reset')+'重置','small'):'')+'</div>'+
 '<div class="row meter"><span>已答 <b>'+n+'</b> / '+total+'</span><b>'+pct+'%</b></div><div class="track"><div style="width:'+n/total*100+'%"></div></div>'+
 '<div class="numbers">'+counts.map(([v,t,c])=>'<div><b class="'+(c||'')+'">'+v+'</b>'+t+'</div>').join('')+'</div></section>';
}
function grid(s){
 const total=s.list.length;
 const p=page??Math.floor(s.at/per), max=Math.ceil(total/per);
 return '<div class="row"><h3>'+icon('grid')+'答题卡</h3><div class="pager">'+button('less',icon('back'),'','aria-label="上一页" '+(!p?'disabled':''))+(p+1)+' / '+max+button('more',icon('next'),'','aria-label="下一页" '+(p===max-1?'disabled':''))+'</div></div><div class="grid">'+
 s.list.slice(per*p,per*(p+1)).map((i,k)=>{const j=k+p*per;return button('at'+j,j+1,status(s,i)+(s.at===j?' current':''),s.at===j?'aria-current="step"':'')}).join('')+'</div>'+
 '<div class="legend"><span>当前</span>'+(live()?'<span class="chosen">已答</span>':'<span class="right">答对</span><span class="bad">答错</span>')+'<span>未答</span></div>';
}
function render(){
 document.documentElement.classList.toggle('dark',state.dark);
 $('nav').innerHTML=Object.entries(nav).map(([k,t])=>button(k,icon(k)+t,k===view?'active':'',k===view?'aria-current="page"':'')).join('');
 $('.tools button').innerHTML=icon('search');$('.tools [data-go=theme]').innerHTML=icon(state.dark?'sun':'moon');
 const s=session();
 if(view==='exam'&&!s){
  $('#stage').innerHTML=examHub();
 }else if(!s?.list.length){
  const empty=view==='stars'?['暂无收藏','点击题目右上角的星标，稍后可以在这里集中复习。','home','去练习']:['暂无错题','答错的题目会自动收录，重新答对后移出错题本。','home','去练习'];
  $('#stage').innerHTML='<section class="card empty">'+icon(view)+'<h2>'+empty[0]+'</h2><p>'+empty[1]+'</p>'+button(empty[2],empty[3],'btn primary')+'</section>';
 }else{
  $('#stage').innerHTML='<div class="layout">'+question(s)+'<aside>'+progress(s)+'<section class="card side sheet">'+grid(s)+'</section></aside></div>';
 }
 persist();initialized=true;
}

function jump(n){
 const s=session();
 if(!s||n<0||n>=s.list.length)return;
 if(view==='home')state.positions[posKey()]=n;
 else s.at=n;
 page=null;
 render();
 if($('article').getBoundingClientRect().top<0)$('article').scrollIntoView({block:'start'});
}
function openView(v,paper=null){
 examPaper=paper;
 view=v;page=null;
 if(v==='wrong'||v==='stars')review={list:state[v].slice().reverse(),at:0,answers:{},draft:{}};
 render();window.scrollTo(0,0);
}
function record(s,id,value){
 s.answers[id]=value;delete s.draft[id];
 updateList('wrong',id,value!==Q[id].key);
 if(view!=='home'&&state.answers[id])state.answers[id]=value;
}
function elapsed(e=examPaper){
 const t=Math.max(0,Math.floor(((e.end||Date.now())-e.start)/1000));
 return [Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':');
}
setInterval(()=>{if($('#time')&&live())$('#time').textContent=elapsed()},1000);
const examDate=ms=>new Date(ms).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
function examHub(){
 const current=state.exam, count=state.history.length;
 const heading=current?'进行中的考试':'模拟考试';
 const tip=current?'已答 '+stats(current).n+' / '+current.list.length+' 题 · 开始于 '+examDate(current.start):'随机抽取 80 道单选题和 20 道多选题，每题 1 分。不限时，多选题须全部选对。';
 const rows=state.history.map(e=>{
  const {total,n,ok}=stats(e);
  return '<div class="attempt"><div class="points"><b>'+ok+'</b> 分</div><div class="attempt-meta"><strong>'+examDate(e.end)+'</strong>'+
   '<span>用时 '+elapsed(e)+'<i></i>答对 '+ok+'　答错 '+(n-ok)+'　未答 '+(total-n)+'</span></div>'+
   '<div class="inline">'+button('paper:'+e.start,'查看试卷'+icon('next'),'btn')+
   button('remove:'+e.start,icon('trash')+'删除','remove','aria-label="删除 '+examDate(e.end)+' 的考试记录"')+'</div></div>';
 }).join('');
 return '<section class="card intro"><div><h2>'+icon('exam')+heading+'</h2><p>'+tip+'</p></div>'+
  button(current?'resume':'start',(current?'继续考试':'开始考试')+icon('next'),'btn primary')+'</section>'+
  '<section class="card archive"><div class="row"><h3>'+icon('history')+'考试记录 <small>'+count+' 次</small></h3>'+
  (count?button('purge',icon('trash')+'清空记录','small'):'')+'</div>'+
  (rows||'<div class="no-data">'+icon('history')+'<strong>暂无考试记录</strong><span>交卷后可在这里查看成绩和逐题作答</span></div>')+'</section>';
}
function deleteRecords(id){
 const previous=state.history, pending=state._pending;
 state.history=id===null?[]:previous.filter(e=>e.start!==id);
 persist();
 if(volatile){state.history=previous;if(syncBridge&&key!==guestKey)state._pending=pending;return toast('删除未保存，请稍后重试')}
 openView('exam');toast(id===null?'考试记录已清空':'已删除该次考试记录');
}
function summary(){
 const s=session(), {total,n,ok,accuracy}=stats(s);
 const missed=s.list.findIndex(i=>!s.answers[i]),bad=s.list.findIndex(i=>status(s,i)==='bad');
 if(view==='exam'){
  modal('模拟考试成绩','<div class="score">'+ok+' <small>/ '+total+' 分</small></div><p>答对 '+ok+' 题，答错 '+(n-ok)+' 题，未答 '+(total-n)+' 题。<br>用时 '+elapsed()+' · '+(volatile?'保存失败，请勿刷新页面':'已保存至考试记录')+'</p><div class="end report">'+button('exam','考试记录')+button('at'+(bad>=0?bad:missed>=0?missed:0),'查看试卷','btn')+button(state.exam?'resume':'start',state.exam?'继续考试':'再考一次','btn primary')+'</div>');return;
 }
 modal('本轮小结','<p>已答 '+n+' / '+total+' 题，答对 '+ok+' 题，正确率 '+accuracy+'。</p><div class="end">'+button('close','返回','btn')+(missed>=0?button('at'+missed,'继续未答题','btn primary'):button('wrong','查看错题本','btn primary'))+'</div>');
}
const finder={value:'',type:0,offset:0,limit:10};
function highlight(text,term){
 if(!term)return esc(text);
 const source=text.toLowerCase();
 let from=0,out='',i;
 while((i=source.indexOf(term,from))!==-1){
  out+=esc(text.slice(from,i))+'<mark>'+esc(text.slice(i,i+term.length))+'</mark>';
  from=i+term.length;
 }
 return out+esc(text.slice(from));
}
function showMatches(){
 const query=finder.value.trim().toLowerCase();
 const num=query.match(/^(?:第\s*|#)?(\d+)\s*题?$/);
 const list=[];
 for(const q of Q){
  if(finder.type&&q.multi!==(finder.type===2))continue;
  const exact=num&&Number(num[1])===q.id+1;
  const inStem=q.stem.toLowerCase().includes(query);
  const option=query?q.opts.findIndex(t=>t.toLowerCase().includes(query)):-1;
  if(!exact&&!inStem&&option<0)continue;
  list.push({q,exact,option,rank:exact?0:inStem?1:2});
 }
 list.sort((a,b)=>a.rank-b.rank);
 const {offset,limit}=finder, count=list.length;
 $('.match-count').textContent='共 '+count+' 题';
 $('.wipe').hidden=!finder.value;
 document.querySelectorAll('.scope button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===finder.type)));
 const box=$('.results');
 box.innerHTML=list.slice(offset,offset+limit).map(({q,exact,option})=>{
  const tag='<span class="match-id'+(exact?' exact':'')+'">#'+(q.id+1)+'</span><span class="kind '+(q.multi?'many':'')+'">'+(q.multi?'多选':'单选')+'</span>';
  const preview=option<0?'':'<span class="option-hit">选项 '+letters[option]+' · '+highlight(q.opts[option],query)+'</span>';
  return button('find'+q.id,'<span class="match-copy"><span class="match-meta">'+tag+'</span><span class="match-stem">'+highlight(q.stem.replace(/（\s+）/g,'（　）'),query)+'</span>'+preview+'</span>'+icon('next'),'hit');
 }).join('')||'<div class="no-data">'+icon('search')+'<strong>没有找到相关题目</strong><span>试试更短的关键词，或切换题型</span>'+button('wipeAll','重置搜索','btn')+'</div>';
 box.scrollTop=0;
 $('.find-pages').innerHTML=count>limit?button('prior',icon('back'),'','aria-label="上一页" '+(!offset?'disabled':''))+
  (offset/limit+1)+' / '+Math.ceil(count/limit)+button('later',icon('next'),'','aria-label="下一页" '+(offset+limit>=count?'disabled':'')):'';
}
function showFinder(){
 modal('搜索题库','<div class="query">'+icon('search')+'<input id="query" type="text" autocomplete="off" enterkeyhint="search" aria-label="搜索题目" placeholder="输入题干、选项关键词或题号">'+button('wipe',icon('close'),'wipe','aria-label="清除关键词"')+'</div>'+
 '<div class="row filters"><div class="scope">'+['全部','单选题','多选题'].map((t,i)=>button('scope'+i,t)).join('')+'</div><span class="match-count" role="status"></span></div>'+
 '<div class="results"></div><div class="row find-foot"><span class="key-tips"><kbd>↑</kbd><kbd>↓</kbd> 选择　<kbd>Enter</kbd> 打开</span><div class="pager find-pages"></div></div>','finder');
 const field=$('#query');
 field.value=finder.value;
 field.oninput=()=>{finder.value=field.value;finder.offset=0;showMatches()};
 showMatches();field.focus();field.select();
}
dlg.addEventListener('keydown',e=>{
 if(!dlg.classList.contains('finder')||e.isComposing||e.keyCode===229)return;
 const field=$('#query'),hits=[...dlg.querySelectorAll('.hit')],i=hits.indexOf(e.target);
 if(e.target!==field&&i<0)return;
 if(e.key==='Enter'&&e.target===field){e.preventDefault();hits[0]?.click();return}
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){
  e.preventDefault();
  const n=e.key==='ArrowDown'?Math.min(i+1,hits.length-1):i-1;
  (hits[n]||field).focus();
 }
});
function act(a){
 if(a?.startsWith('cloud-')){syncBridge?.action(a);return}
 const s=session(), id=s?.list[s.at], q=Q[id];
 if(a==='theme'){state.dark=!state.dark;return render()}
 if(a==='close')return dlg.close();
 if(a==='search')return showFinder();
 if(a==='wipe'||a==='wipeAll'){
  if(a==='wipeAll')finder.type=0;
  const field=$('#query');field.value='';field.oninput();field.focus();return;
 }
 if(a.startsWith('scope')){finder.type=+a.slice(-1);finder.offset=0;return showMatches()}
 if(a==='prior'||a==='later'){finder.offset+=(a==='prior'?-1:1)*finder.limit;return showMatches()}
 if(a==='less'||a==='more'){
   page=(page??Math.floor(s.at/per))+(a==='less'?-1:1);
   if(dlg.open) $('.popup').innerHTML=grid(s);else $('.sheet').innerHTML=grid(s);return;
 }
 if(dlg.open)dlg.close();
 if(Object.hasOwn(nav,a))return openView(a);
 if(a.startsWith('find')){view='home';state.mode='order';state.filter=0;return jump(+a.slice(4))}
 if(a==='resume'||(a==='start'&&state.exam))return openView('exam',state.exam);
 if(a==='purge')return confirmBox('清空全部考试记录？','将永久删除 '+state.history.length+' 次已交卷的成绩和试卷。进行中的考试、错题本和收藏不受影响。','eraseAll','确认清空');
 if(a==='eraseAll')return deleteRecords(null);
 if(/^(paper|remove|erase):\d+$/.test(a)){
  const [op,stamp]=a.split(':'),item=state.history.find(e=>e.start===Number(stamp));
  if(!item)return openView('exam');
  if(op==='paper')return openView('exam',{...item,at:0});
  if(op==='remove')return confirmBox('删除这次考试记录？',examDate(item.end)+' · '+stats(item).ok+' 分<br>删除后无法恢复这次成绩和试卷。错题本与收藏不受影响。','erase:'+stamp,'确认删除');
  return deleteRecords(item.start);
 }
 if(a==='start'){
  const sample=(multi,n)=>shuffle(ids.filter(i=>Q[i].multi===multi)).slice(0,n);
  state.exam={list:[...sample(false,80),...sample(true,20)],at:0,answers:{},draft:{},start:Date.now(),end:null};
  return openView('exam',state.exam);
 }
 if(!q)return;
 if(a==='card')return modal('跳转题目','<div class="popup">'+grid(s)+'</div>');
 if(a.startsWith('at'))return jump(+a.slice(2));
 if(a==='prev')return jump(s.at-1);
 if(a==='next'){
  if(s.at+1<s.list.length)return jump(s.at+1);
  if(live())return act('submit');
  if(reading())return jump(0);
  return summary();
 }
 if(a==='result')return summary();
 if(a==='submit')return confirmBox('确认交卷？','还有 '+(s.list.length-stats(s).n)+' 道题未答。交卷后未作答的题目不得分。','finish','确认交卷');
 if(a==='finish'&&live()){
   s.end=Date.now();
   state.history.unshift({...s,at:0});
   state.exam=null;
   for(const i of s.list)if(s.answers[i])updateList('wrong',i,s.answers[i]!==Q[i].key);
   render();return summary();
 }
 if(a==='again')return openView(view);
 if(a==='reset')return confirmBox('重置练习进度？','全部题型的练习记录将被清空。错题本、收藏和模拟考试记录会保留。','clear','确认重置');
 if(a==='clear'){
  Object.assign(state,{answers:{},draft:{},positions:{},random:shuffle(ids)});return openView('home');
 }
 if(a==='star'){
  const on=!state.stars.includes(id);updateList('stars',id,on);
  if(!on&&view==='stars'){review.list.splice(s.at,1);review.at=Math.max(0,Math.min(s.at,review.list.length-1));page=null}
  toast(on?'已加入我的收藏':'已取消收藏');
 }else if(['order','read','shuffle'].includes(a)){
  if(a==='shuffle'&&state.mode===a){state.random=shuffle(ids);for(let n=0;n<3;n++)delete state.positions['shuffle'+n];toast('已重新打乱题序')}
  state.mode=a;page=null;
 }else if(a==='retry'&&view!=='exam'){delete s.answers[id];delete s.draft[id]}
 else if(!reading()&&(live()||(view!=='exam'&&!s.answers[id]))){
  if(a.startsWith('pick')){
   const ch=a.slice(-1),old=(live()?s.answers:s.draft)[id]||'';
   const val=!q.multi?ch:old.includes(ch)?old.replace(ch,''):[...old,ch].sort().join('');
   if(live())s.answers[id]=val;
   else if(q.multi)s.draft[id]=val;
   else record(s,id,val);
  }else if(a==='judge'&&s.draft[id])record(s,id,s.draft[id]);
 }
 render();
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-go]');
 if(b&&!b.disabled)act(b.dataset.go);
});
document.addEventListener('change',e=>{
 if(e.target.matches('select')){state.filter=Number(e.target.value);page=null;render()}
});
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.repeat||dlg.open||e.target.matches('select,input')||!$('article'))return;
 let k=e.key.toUpperCase();
 if('1234'.includes(k))k=letters[+k-1];
 if(/^[ABCD]$/.test(k))act('pick'+k);
 if(k==='ARROWLEFT')act('prev');
 if(k==='ARROWRIGHT')act('next');
 if(k==='ENTER'&&!e.target.closest('button'))$('.actions .primary')?.click();
});
render();
