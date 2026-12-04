const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const script=fs.readFileSync(path.join(__dirname,'..','showroom-employee-auth.js'),'utf8');

function setup({session={user:{id:'staff-1'}},permission=true,permissionError=null}={}){
 const dom=new JSDOM('<!doctype html><html><body><main id="main-app"><header><div class="max-w-7xl"></div></header></main></body></html>',{
  url:'https://showroom.test/',runScripts:'outside-only'
 });
 let getSessionCalls=0,rpcCalls=0;
 let onStateChange=()=>{};
 const client={
  auth:{
   getSession:async()=>{getSessionCalls++;return {data:{session},error:null}},
   signInWithPassword:async()=>({data:{user:{id:'staff-1'}},error:null}),
   onAuthStateChange:fn=>{onStateChange=fn;return {data:{subscription:{unsubscribe(){}}}}},
   signOut:async()=>({error:null})
  },
  rpc:async()=>{rpcCalls++;return {data:permission,error:permissionError}}
 };
 dom.window.supabase={createClient:()=>client};
 dom.window.eval(script);
 dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
 return {dom,client,counts:()=>({getSessionCalls,rpcCalls}),stateChange:(event)=>onStateChange(event)};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('persisted staff session is allowed only after server permission succeeds',async()=>{
 const {dom,counts}=setup();
 try{
  await tick();
  assert.equal(dom.window.LImperialShowroomAuth.allowed,true);
  assert.equal(dom.window.document.getElementById('showroom-employee-gate').hidden,true);
  assert.ok(counts().rpcCalls>=1);
 }finally{dom.window.close()}
});

test('denied permission never grants access and displays the login form',async()=>{
 const {dom}=setup({permission:false});
 try{
  await tick();
  assert.equal(dom.window.LImperialShowroomAuth.allowed,false);
  assert.equal(dom.window.document.getElementById('showroom-auth-form').style.display,'grid');
  assert.match(dom.window.document.getElementById('showroom-auth-message').textContent,/does not have Showroom access/);
 }finally{dom.window.close()}
});

test('returning to tab rechecks permission without reopening login for authorized staff',async()=>{
 const {dom,counts}=setup();
 try{
  await tick();
  const before=counts().rpcCalls;
  dom.window.document.dispatchEvent(new dom.window.Event('visibilitychange'));
  await tick();
  assert.equal(dom.window.LImperialShowroomAuth.allowed,true);
  assert.equal(dom.window.document.getElementById('showroom-employee-gate').hidden,true);
  assert.ok(counts().rpcCalls>before);
 }finally{dom.window.close()}
});

test('permission network error does not grant access and provides retry',async()=>{
 const {dom}=setup({permissionError:new Error('Network error')});
 try{
  await tick();
  assert.equal(dom.window.LImperialShowroomAuth.allowed,false);
  assert.equal(dom.window.document.getElementById('showroom-auth-retry').hidden,false);
  assert.match(dom.window.document.getElementById('showroom-auth-message').textContent,/retry/);
 }finally{dom.window.close()}
});

test('auth check uses a bounded deadline and a forced sign-in recheck',()=>{
 assert.match(script,/VERIFY_TIMEOUT_MS=10000/);
 assert.match(script,/SIGNIN_TIMEOUT_MS=15000/);
 assert.match(script,/await verify\(true\)/);
 assert.match(script,/verificationPromise\.then\(\(\)=>verify\(\)\)/);
 assert.doesNotMatch(script,/auth\.getUser\(\)/);
 assert.match(script,/current_user_has_permission/);
});
