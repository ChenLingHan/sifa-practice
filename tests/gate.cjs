// No real data or network access. Run with node tests/gate.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs');
const gate=fs.readFileSync('gate.js','utf8').replace('(()=>{','return (()=>{').replace(' start();',' return start();');
const pending=()=>new Promise(resolve=>setImmediate(resolve));
const site='https://chenlinghan.github.io/sifa-practice/';
const code='ABCD'.repeat(5),questions=Array(304).fill([]);
const accepted={allowed:true,questions,canBind:true};
async function open(responses,user=null,local=new Map()){
 const el={},calls=[],scripts=[];
 const get=id=>el[id]??={hidden:true,querySelectorAll:()=>[],remove(){}};
 const document={getElementById:get,createElement:()=>({}),head:{append(t){scripts.push(t.src);t.onload()}},body:{classList:{remove(){}}}};
 const client={
  auth:{async getSession(){return {data:{session:{user}}}},onAuthStateChange(){}},
  async rpc(name,params){assert.equal(name,'quiz_access');calls.push(params);return {data:responses.shift()}}
 };
 const win={supabase:{createClient:()=>client},addEventListener(){}};
 const storage={getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)};
 const run=new Function('window','document','location','localStorage',gate);
 await run(win,document,new URL(site),storage);
 return {win,get,scripts,calls,async submit(value){
  get('invite').value=value;get('redeem').onsubmit({preventDefault(){}});await pending();
 }};
}
(async()=>{
 const store=new Map(),denied={allowed:false},u={id:'a',user_metadata:{user_name:'test'}};
 const g=await open([denied,denied,accepted],null,store);
 assert.equal(g.win.QUESTIONS,undefined);
 assert.ok(!g.scripts.includes('app.js?v=8'));
 await g.submit('bad');assert.equal(g.calls.length,1);
 await g.submit('0000'.repeat(5));assert.equal(g.win.QUESTIONS,undefined);
 await g.submit('abcd-abcd-abcd-abcd-abcd');
 assert.equal(g.calls.at(-1).invite,code);assert.equal(g.win.QUESTIONS.length,304);
 assert.match(g.calls[0].device,/^[0-9a-f]{64}$/);
 const repeat=await open([accepted],null,store);
 assert.equal(repeat.calls[0].device,g.calls[0].device);
 assert.equal(repeat.calls[0].invite,'');
 const member={...accepted,member:true,canBind:false};
 const a=await open([accepted,member],u,store);
 assert.equal(a.get('bind').hidden,false);assert.equal(a.win.QUESTIONS,undefined);
 await a.get('bind').onclick();assert.equal(a.calls.at(-1).link_account,true);
 assert.equal(a.win.QUESTIONS.length,304);
 const b=await open([member],u);
 assert.notEqual(b.calls[0].device,g.calls[0].device);assert.equal(b.win.QUESTIONS.length,304);
 const other=await open([{...accepted,canBind:false}],u);
 assert.equal(other.get('bind').hidden,true);assert.equal(other.win.QUESTIONS,undefined);
 const first=await open([denied,member],u);
 await first.submit(code);assert.equal(first.calls[1].link_account,true);
 const fail=await open([null]);assert.equal(fail.win.QUESTIONS,undefined);assert.equal(fail.get('retry').hidden,false);
 console.log('Gate OK: anonymous, malformed, invalid, redemption, remembered device, explicit binding, cross-device login, mismatched account, signed-in redemption, fail closed');
})().catch(e=>{console.error(e);process.exitCode=1});
