// Run with node tests/sync.cjs from the repository root. No network or credentials.
const fs=require('node:fs');
const load=name=>fs.readFileSync(name.trim(),'utf8');
const run=async ()=>{
 const el={classList:{toggle(){},contains(){return false}},showModal(){this.open=true},close(){this.open=false},addEventListener(){},setAttribute(){},toggleAttribute(){},getBoundingClientRect(){return {top:0}}};
 const win={quizAccess:{client:null,user:null},addEventListener(){},scrollTo(){}},document={documentElement:el,addEventListener(){},querySelector(){return el}};
 const store=new Map(),ls={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)};
 const loc={origin:'https://chenlinghan.github.io',pathname:'/sifa-practice/',search:'',href:''};
 const fn=new Function('window','document','location','localStorage','setTimeout','clearTimeout','setInterval','URLSearchParams','navigator','window.QUESTIONS=Array.from({length:304},(_,i)=>[String(i),"a","b","c","d",i<191?"D":"AC"]);'+'\n'+load('app.js')+'\n'+load('sync.js').replace(' switchUser(access.user);','window.testing={flat,merge,diff,unpack,sync,switchUser,importGuest,bind:c=>client=c,get:()=>state,act,dirty};const resume='));
 fn(win,document,loc,ls,()=>{},()=>{},()=>{},class{has(){return false}},{onLine:true});
 const {flat,merge,diff,unpack,sync,switchUser,importGuest,bind,get,act,dirty}=win.testing;
 let offline=false,db=null,writes=0,conflict=false;
 bind({from(){let write;return {select(){return this},eq(){return this},insert(v){write=v;return this},update(v){write=v;return this},async maybeSingle(){if(offline)throw Error("offline");if(write){if(conflict){conflict=false;return {data:null}}db=JSON.parse(JSON.stringify(write));writes++}return {data:db}}}}});
 let results=[];
 function ok(b,t){if(!b)throw Error(t); results.push(t)}
 act('star');act('pickA');switchUser({id:'a'});await sync();ok(!get().stars.length&&!writes,'guest isolated');
 importGuest();await sync();ok(get().stars[0]===0&&get().answers[0]==='A'&&!dirty(),'import guest');
 db.payload.s1=[Date.now()+5,true];act('star');conflict=true;await sync();ok(get().stars.length===1&&get().stars[0]===1&&!dirty(),'concurrent changes and conflict retry');
 act('start');act('pickA');await sync();ok(get().exam.list.length===100&&Object.keys(get().exam.answers).length===1,'live exam sync');
 const id=get().exam.start;act('finish');await sync();ok(get().history.length===1&&!get().exam,'submitted exam');let old=structured(db);
 function structured(d){return JSON.parse(JSON.stringify(d.payload))}
 act('erase:'+id);await sync();ok(!get().history.length&&!unpack(merge(db.payload,old)).history.length,'history deletion');
 act('home');act('shuffle');await sync();ok(get().mode==='shuffle'&&sameOrder(db.payload.random[1],get().random),'shuffle order retained');
 function sameOrder(a,b){return JSON.stringify(a)===JSON.stringify(b)}
 offline=true;act('star');await sync();ok(dirty(),'offline queue retained');offline=false;await sync();ok(!dirty(),'offline queue flushed');
 const bad=unpack({mode:[1,'broken'],s999:[1,true],exam:[1,[123,[999]]],q2:[1,['<x>','']]});
 ok(!bad.exam&&!bad.answers[2]&&!bad.stars.length&&bad.mode==='order','invalid remote data ignored');
 switchUser(null);ok(get().stars[0]===0,'guest restored');switchUser({id:'b'});ok(!get().stars.length,'second account isolated');
 return results
};
run().then(results=>console.log(results.join('\n'))).catch(err=>{console.error(err);process.exitCode=1});
