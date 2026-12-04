const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const {PGlite}=require('@electric-sql/pglite');
const {defaults,effectFor,normalize}=require('../seasonal-effects.js');
const source=fs.readFileSync(require.resolve('../seasonal-effects.js'),'utf8');
const tick=()=>new Promise(r=>setImmediate(r));
test('Cambodia seasonal boundaries, manual override and off switches',()=>{
 for(const [date,want] of [['2026-11-30T16:59Z','none'],['2026-11-30T17:00Z','snow'],['2026-12-31T17:00Z','gold'],['2027-01-03T17:00Z','none'],['2027-04-12T17:00Z','petals'],['2027-04-16T17:00Z','none']])assert.equal(effectFor(defaults,new Date(date)),want);
 assert.equal(effectFor({...defaults,enabled:false},new Date('2026-12-02')),'none');
 for(const effect of ['snow','gold','petals','none'])assert.equal(effectFor({...defaults,automatic:false,effect},new Date('2026-06-01')),effect);
 assert.equal(normalize({effect:'<script>',duration:99}).effect,'none');
});
async function setup(options={}) {
 const dom=new JSDOM('<div id="showroom-management-actions"></div><button id="catalog">Product</button><button id="showroom-seasonal-effects-toggle" type="button" aria-pressed="true">Snowflake</button>',{url:'https://showroom.test',runScripts:'outside-only'}),w=dom.window;
 if (options.devicePreference) w.localStorage.setItem('limperial-showroom-device-seasonal-effects',options.devicePreference);
 const state={row:{...defaults,automatic:false,revision:1},role:'admin',fail:false,saves:0,schedules:[],...options};
 const timers=new Map();let next=0;
 w.setInterval=()=>1;w.setTimeout=(fn,ms)=>{const id=++next;timers.set(id,{fn,ms});return id;};w.clearTimeout=id=>timers.delete(id);
 const motion={matches:!!options.reduced,addEventListener(_,fn){this.change=fn;}};w.matchMedia=()=>motion;
 Object.defineProperty(w.document,'hidden',{value:false,writable:true});
 w.LImperialShowroomAuth={allowed:options.allowed!==false};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 const client={auth:{onAuthStateChange(){}},rpc:()=>({then(resolve,reject){return Promise.resolve(state.roleFail?{error:true}:{data:state.role}).then(resolve,reject);}}),from(table){
  if(table==='showroom_effect_schedules'){
   let payload,revision,id,action;
   const q={select(){return q;},order:async()=>state.fail?{error:true}:{data:state.schedules.map(x=>({...x}))},eq(k,v){if(k==='revision')revision=v;if(k==='id')id=v;return q;},insert(p){payload=p;action='create';return q;},update(p){payload=p;action='update';return q;},delete(){action='delete';return q;},async single(){
    if(state.fail || !['admin','super_admin'].includes(state.role))return {error:true};
    let row=state.schedules.find(x=>x.id===id && x.revision===revision);
    if(action==='create'){row={...payload,id:'new-'+state.saves,revision:1};state.schedules.push(row);}
    else if(!row)return {error:true};
    else if(action==='delete')state.schedules=state.schedules.filter(x=>x!==row);
    else Object.assign(row,payload,{revision:revision+1});
    state.saves++;return {data:{...row}};
   }};return q;
  }
  let payload,revision;
  const q={select(){return q;},eq(k,v){if(k==='revision')revision=v;return q;},update(p){payload=p;return q;},async single(){
   if(state.fail)return {error:{message:'Offline'}};
   if(payload){if(revision!==state.row.revision)return {error:{message:'Conflict'}};state.saves++;state.row={...state.row,...payload,revision:revision+1};}
   return {data:{...state.row}};
  }};return q;
 }};
 w.eval(fs.readFileSync(require.resolve('../seasonal-scheduler.js'),'utf8'));w.eval(source);w.SeasonalEffects.init(client);await tick();
 return {w,dom,state,timers,motion,close:()=>dom.window.close()};
}
test('opening runs for eight seconds, once per session, without capturing catalog clicks',async()=>{
 const t=await setup();try{
  const {w,timers}=t;const layer=w.document.getElementById('seasonal-effects-layer');assert.ok(layer.children.length>0 && layer.children.length<=24);assert.equal(layer.getAttribute('aria-hidden'),'true');
  let clicks=0;w.document.getElementById('catalog').onclick=()=>clicks++;w.document.getElementById('catalog').click();assert.equal(clicks,1);
  const timer=[...timers.values()].find(x=>x.ms===8000);assert.ok(timer);timer.fn();
  await w.SeasonalEffects.refresh();assert.equal(w.document.getElementById('seasonal-effects-layer'),null);
  assert.equal(w.sessionStorage.getItem('limperial-seasonal-opening-shown'),'1');
  assert.match(fs.readFileSync(require.resolve('../seasonal-effects.css'),'utf8'),/pointer-events:none!important/);
 }finally{t.close();}
});
test('reduced motion, failed load and unauthenticated opening do not animate',async()=>{
 for(const options of [{reduced:true},{fail:true},{allowed:false}]){const t=await setup(options);assert.equal(t.w.document.getElementById('seasonal-effects-layer'),null);t.close();}
 const t=await setup({allowed:false});try{t.w.LImperialShowroomAuth.allowed=true;t.w.document.dispatchEvent(new t.w.Event('showroom:employee-authorized'));await tick();assert.ok(t.w.document.getElementById('seasonal-effects-layer'));t.motion.matches=true;t.motion.change();assert.equal(t.w.document.getElementById('seasonal-effects-layer'),null);}finally{t.close();}
});
test('all durations stop, continuous pauses, and global disabling stops active effects',async()=>{
 for(const duration of [5,8,15,0]){
  const t=await setup({row:{...defaults,automatic:false,duration,revision:1}});try{
   if(duration)assert.ok([...t.timers.values()].some(x=>x.ms===duration*1000));
   else{assert.equal(t.timers.size,0);t.w.document.hidden=true;t.w.document.dispatchEvent(new t.w.Event('visibilitychange'));assert.equal(t.w.document.getElementById('seasonal-effects-layer'),null);t.w.document.hidden=false;t.w.document.dispatchEvent(new t.w.Event('visibilitychange'));await tick();assert.ok(t.w.document.getElementById('seasonal-effects-layer'));}
   t.state.row.enabled=false;await t.w.SeasonalEffects.refresh();assert.equal(t.w.document.getElementById('seasonal-effects-layer'),null);
  }finally{t.close();}
 }
});
test('management roles, shared save, stale edits and failed saves',async()=>{
 const t=await setup();try{
  const {w,state}=t,el=id=>w.document.getElementById(id);
  for(const role of ['manager','sales','marketing',null]){state.role=role;await w.SeasonalEffects.setManagement(true);assert.equal(el('seasonal-effects-manage-button').hidden,true);}
  for(const role of ['admin','super_admin']){state.role=role;await w.SeasonalEffects.setManagement(true);assert.equal(el('seasonal-effects-manage-button').hidden,false);}
  el('seasonal-effects-manage-button').click();await tick();await tick();assert.equal(el('seasonal-effects-dialog').open,true);
  el('se-enabled').checked=false;el('se-form').dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();assert.equal(state.row.enabled,false);assert.equal(state.saves,1);assert.match(el('se-status').textContent,/Saved for all staff/);
  state.row.revision++;el('se-form').dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();assert.equal(state.saves,1);assert.match(el('se-status').textContent,/Not saved/);
  state.fail=true;el('se-form').dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();assert.equal(state.saves,1);
  await w.SeasonalEffects.setManagement(false);assert.equal(el('seasonal-effects-dialog').open,false);
 }finally{t.close();}
});
test('database allows shared reads and only Admin/Super Admin updates with validated values',async()=>{
 const db=new PGlite();try{
  await db.exec("create role anon;create role authenticated;create function public.current_app_role() returns text language sql as $$select current_setting('app.test_role',true)$$;revoke all on function public.current_app_role() from public,anon;grant execute on function public.current_app_role() to authenticated;");
  await db.exec(fs.readFileSync(require.resolve('../database/seasonal-effects.sql'),'utf8'));
  await db.exec('set role anon');assert.equal((await db.query('select * from public.showroom_effect_settings')).rows[0].duration,8);await assert.rejects(()=>db.exec('update public.showroom_effect_settings set enabled=false'));
  await db.exec('set role authenticated');
  for(const role of ['sales','manager','marketing','']){await db.query("select set_config('app.test_role',$1,false)",[role]);assert.equal((await db.query('update public.showroom_effect_settings set enabled=false returning id')).rows.length,0);}
  for(const role of ['admin','super_admin']){await db.query("select set_config('app.test_role',$1,false)",[role]);assert.equal((await db.query('update public.showroom_effect_settings set enabled=false returning id')).rows.length,1);}
  for(const assignment of ["effect='invalid'",'duration=10','enabled=null','revision=999'])await assert.rejects(()=>db.exec('update public.showroom_effect_settings set '+assignment));
  await assert.rejects(()=>db.exec("insert into public.showroom_effect_settings(id) values ('other')"));await assert.rejects(()=>db.exec('delete from public.showroom_effect_settings'));
  assert.equal((await db.query('select revision from public.showroom_effect_settings')).rows[0].revision,3);
 }finally{await db.close();}
});

const {selectSchedule,validSchedule,localDay}=require('../seasonal-scheduler.js');
const initial={id:'a',effect:'snow',start_date:'2026-12-01',end_date:'2027-01-05',duration:8,audience:'all',enabled:true,priority:0,revision:1};
test('scheduler includes entire Cambodia end date, across year boundary, regardless of device timezone',()=>{
 for(const [date,active] of [['2026-11-30T16:59:59.999Z',false],['2026-11-30T17:00:00Z',true],['2027-01-05T16:59:59.999Z',true],['2027-01-05T17:00:00Z',false]])assert.equal(!!selectSchedule([initial],new Date(date)),active);
 assert.equal(localDay(new Date('2026-11-30T17:00Z')),'2026-12-01');
 for(const change of [{start_date:'2026-02-30'},{end_date:'2026-11-01'},{duration:-1},{priority:101},{audience:'public'},{effect:'bad'},{enabled:1}])assert.equal(validSchedule({...initial,...change}),false);
});
test('overlaps: priority, latest start, stable ID; audience and disabled filtering; no fallback',()=>{
 const date=new Date('2026-12-15T00:00Z');
 const gold={...initial,id:'b',effect:'gold',priority:10,audience:'management'};
 const petals={...gold,id:'c',effect:'petals',start_date:'2026-12-10'};
 for(const rows of [[initial,gold,petals],[petals,initial,gold]]){
  assert.equal(selectSchedule(rows,date,'sales').id,'a');
  for(const role of ['admin','super_admin','manager','marketing','marketing_manager'])assert.equal(selectSchedule(rows,date,role).id,'c');
 }
 assert.equal(selectSchedule([petals,{...petals,id:'b'}],date,'admin').id,'b');
 assert.equal(selectSchedule([{...initial,enabled:false}],date),null);
 assert.equal(selectSchedule([],date),null);
 assert.equal(selectSchedule([initial,{...initial,id:'b',priority:1,effect:'none'}],date).effect,'none');
});
test('scheduled opening uses its eight seconds over legacy fifteen and respects audience and motion',async()=>{
 const schedule={...initial,start_date:'2000-01-01',end_date:'9999-12-31'};
 for(const options of [{},{reduced:true},{allowed:false},{schedules:[{...schedule,audience:'management'}],role:'sales'}]){
  const t=await setup({row:{...defaults,duration:15,revision:1},schedules:[schedule],...options});try{
   const show=!options.reduced && options.allowed!==false && options.role!=='sales';
   assert.equal(!!t.w.document.getElementById('seasonal-effects-layer'),show);
   if(show){assert.ok([...t.timers.values()].some(x=>x.ms===8000));assert.ok(![...t.timers.values()].some(x=>x.ms===15000));}
  }finally{t.close();}
 }
});
test('schedule CRUD, enable toggle, stale update/delete, role loss, failed saves and global refresh',async()=>{
 const t=await setup({schedules:[initial]});try{
  const {w,state}=t,el=id=>w.document.getElementById(id),click=text=>[...el('ss-list').querySelectorAll('button')].find(x=>x.textContent===text).click();
  w.confirm=()=>true;
  await w.SeasonalEffects.setManagement(true);el('seasonal-effects-manage-button').click();await tick();await tick();
  click('Edit');el('ss-duration').value='15';el('ss-form').dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();await tick();
  assert.equal(state.schedules[0].duration,15);assert.equal(state.schedules[0].revision,2);
  click('Disable');await tick();await tick();assert.equal(state.schedules[0].enabled,false);
  click('Enable');await tick();await tick();assert.equal(state.schedules[0].enabled,true);
  click('Edit');state.schedules[0].revision++;el('ss-form').dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();assert.match(el('ss-status').textContent,/Not saved/);
  click('Delete');await tick();assert.equal(state.schedules.length,1);assert.match(el('ss-status').textContent,/Not saved/);
  el('se-close').click();el('seasonal-effects-manage-button').click();await tick();await tick();
  click('Delete');await tick();await tick();assert.equal(state.schedules.length,0);
  el('ss-new').click();el('ss-form').dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();await tick();assert.equal(state.schedules.length,1);
  click('Edit');state.role='sales';el('ss-form').dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();assert.match(el('ss-status').textContent,/Only Admin/);
  state.role='admin';state.fail=true;el('ss-form').dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();assert.match(el('ss-status').textContent,/Not saved/);
  await w.SeasonalEffects.refresh();assert.equal(w.document.getElementById('seasonal-effects-layer'),null);
 }finally{t.close();}
});
test('scheduler SQL enforces CRUD roles, constraints, protected metadata and revision conflicts',async()=>{
 const db=new PGlite();try{
  await db.exec("create role anon;create role authenticated;create function public.current_app_role() returns text language sql as $$select current_setting('app.test_role',true)$$;revoke all on function public.current_app_role() from public,anon;grant execute on function public.current_app_role() to authenticated;");
  await db.exec(fs.readFileSync(require.resolve('../database/seasonal-effects.sql'),'utf8'));
  await db.exec(fs.readFileSync(require.resolve('../database/seasonal-effect-schedules.sql'),'utf8'));
  await db.exec(fs.readFileSync(require.resolve('../database/seasonal-effect-styles-v4.6.19.sql'),'utf8'));
  await db.exec('set role anon');
  const seed=(await db.query('select *,start_date::text as start_date,end_date::text as end_date from public.showroom_effect_schedules')).rows[0];
  assert.equal(seed.start_date,'2026-12-01');assert.equal(seed.end_date,'2027-01-05');assert.equal(seed.duration,8);assert.equal(seed.style,'elegant');assert.equal(seed.audience,'all');assert.equal(seed.enabled,true);
  const insert="insert into public.showroom_effect_schedules(effect,start_date,end_date) values ('gold','2027-01-01','2027-01-10') returning *";
  await assert.rejects(()=>db.query(insert));await assert.rejects(()=>db.exec('delete from public.showroom_effect_schedules'));
  await db.exec('set role authenticated');
  for(const role of ['sales','manager','marketing','']){
   await db.query("select set_config('app.test_role',$1,false)",[role]);await assert.rejects(()=>db.query(insert));
   assert.equal((await db.query('update public.showroom_effect_schedules set enabled=false returning id')).rows.length,0);
   assert.equal((await db.query('delete from public.showroom_effect_schedules returning id')).rows.length,0);
  }
  for(const role of ['admin','super_admin']){
   await db.query("select set_config('app.test_role',$1,false)",[role]);
   const row=(await db.query(insert)).rows[0];
   assert.equal((await db.query('update public.showroom_effect_schedules set enabled=false where id=$1 and revision=1 returning revision',[row.id])).rows[0].revision,2);
   assert.equal((await db.query('update public.showroom_effect_schedules set enabled=true where id=$1 and revision=1 returning id',[row.id])).rows.length,0);
   assert.equal((await db.query('delete from public.showroom_effect_schedules where id=$1 and revision=1 returning id',[row.id])).rows.length,0);
   assert.equal((await db.query('delete from public.showroom_effect_schedules where id=$1 and revision=2 returning id',[row.id])).rows.length,1);
  }
  for(const assignment of ["effect='invalid'","style='invalid'","audience='public'",'duration=10','priority=101',"end_date='2020-01-01'",'revision=999',"id=gen_random_uuid()",'updated_at=now()'])await assert.rejects(()=>db.exec('update public.showroom_effect_schedules set '+assignment));
  assert.equal((await db.query('select revision from public.showroom_effect_settings')).rows[0].revision,1);
 }finally{await db.close();}
});

test('failed role lookup still loads all-staff schedules without granting management access',async()=>{
 const schedule={...initial,start_date:'2000-01-01',end_date:'9999-12-31'};
 const t=await setup({roleFail:true,row:{...defaults,revision:1},schedules:[schedule]});
 try{assert.ok(t.w.document.getElementById('seasonal-effects-layer'));await t.w.SeasonalEffects.setManagement(true);assert.equal(t.w.document.getElementById('seasonal-effects-manage-button').hidden,true);}finally{t.close();}
});

test('staff device toggle defaults on and instantly stops local animation without updating shared settings',async()=>{
 const t=await setup({role:'sales'});try{
  const {w,state}=t;
  const button=w.document.getElementById('showroom-seasonal-effects-toggle');
  assert.equal(button.getAttribute('aria-pressed'),'true');
  assert.ok(w.document.getElementById('seasonal-effects-layer'));
  button.click();
  assert.equal(button.getAttribute('aria-pressed'),'false');
  assert.match(button.title,/Off/);
  assert.equal(w.document.getElementById('seasonal-effects-layer'),null);
  assert.equal(w.localStorage.getItem('limperial-showroom-device-seasonal-effects'),'off');
  assert.equal(state.row.enabled,true);
  assert.equal(state.saves,0);
  button.click();
  assert.equal(button.getAttribute('aria-pressed'),'true');
  assert.equal(w.localStorage.getItem('limperial-showroom-device-seasonal-effects'),'on');
 }finally{t.close();}
});

test('saved disabled preference prevents animation on return or refresh and respects global schedule',async()=>{
 const t=await setup({devicePreference:'off',row:{...defaults,automatic:false,duration:0,revision:1}});try{
  const {w}=t;
  const button=w.document.getElementById('showroom-seasonal-effects-toggle');
  assert.equal(button.getAttribute('aria-pressed'),'false');
  assert.equal(w.document.getElementById('seasonal-effects-layer'),null);
  w.document.dispatchEvent(new w.Event('visibilitychange'));
  await w.SeasonalEffects.refresh();
  assert.equal(w.document.getElementById('seasonal-effects-layer'),null);
  button.click();
  assert.ok(w.document.getElementById('seasonal-effects-layer'));
  button.click();
  assert.equal(w.document.getElementById('seasonal-effects-layer'),null);
 }finally{t.close();}
});

test('small navigation control is versioned and accessible',()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const sw=fs.readFileSync(require.resolve('../sw.js'),'utf8');
 assert.match(html,/id="showroom-seasonal-effects-toggle"/);
 assert.match(html,/aria-pressed="true"/);
 assert.match(html,/seasonal-effects\.js\?v=V4\.6\.20/);
 assert.ok(sw.includes('./seasonal-effects.js?v=V4.6.20'));
 assert.ok(html.indexOf('id="theme-toggle-btn"')<html.indexOf('id="showroom-seasonal-effects-toggle"'));
});

test('management opens a concise schedule list and hides editor until New or Edit',async()=>{
 const t=await setup({row:{...defaults,revision:1},schedules:[initial]});
 try{
  const {w}=t,el=id=>w.document.getElementById(id);
  await w.SeasonalEffects.setManagement(true);
  el('seasonal-effects-manage-button').click();
  await tick();await tick();
  assert.equal(el('ss-form').hidden,true);
  assert.ok(el('ss-list').textContent.includes('Snowfall'));
  assert.ok(!el('ss-list').textContent.includes('Priority'));
  assert.equal(el('se-manual-options').hidden,true);
  el('ss-new').click();
  assert.equal(el('ss-form').hidden,false);
  assert.equal(el('ss-priority').value,'0');
  el('ss-cancel').click();
  assert.equal(el('ss-form').hidden,true);
  const edit=[...el('ss-list').querySelectorAll('button')].find(b=>b.textContent==='Edit');
  edit.click();
  assert.equal(el('ss-form').hidden,false);
  assert.equal(el('ss-heading').textContent,'Edit schedule');
  assert.ok(el('ss-form').querySelector('details.ss-advanced'));
 }finally{t.close()}
});

test('simple management screen prioritizes master and schedules, hiding manual override',async()=>{
 const t=await setup({row:{...defaults,automatic:true,revision:1},schedules:[initial]});
 try{
  const {w,state}=t,el=id=>w.document.getElementById(id);
  await w.SeasonalEffects.setManagement(true);
  el('seasonal-effects-manage-button').click();await tick();await tick();
  assert.equal(el('se-advanced').open,false);
  assert.equal(el('se-manual-options').hidden,true);
  assert.equal(el('se-auto').checked,true);
  assert.match(el('se-mode-summary').textContent,/Schedules are controlling/);
  assert.equal(el('ss-form').hidden,true);
  assert.match(el('ss-list').textContent,/Snowfall/);
  assert.equal(state.saves,0);
 }finally{t.close();}
});

test('existing manual override is explicitly shown and preserved unless admin changes it',async()=>{
 const t=await setup({row:{...defaults,automatic:false,effect:'gold',duration:15,revision:1},schedules:[initial]});
 try{
  const {w,state}=t,el=id=>w.document.getElementById(id);
  await w.SeasonalEffects.setManagement(true);
  el('seasonal-effects-manage-button').click();await tick();await tick();
  assert.equal(el('se-advanced').open,true);
  assert.equal(el('se-manual-options').hidden,false);
  assert.equal(el('se-auto').checked,false);
  assert.match(el('se-mode-summary').textContent,/Manual override is active/);
  assert.equal(el('se-effect').value,'gold');
  assert.equal(state.row.automatic,false);
  assert.equal(state.saves,0);
  el('se-auto').checked=true;
  el('se-auto').dispatchEvent(new w.Event('change'));
  assert.equal(el('se-manual-options').hidden,true);
  el('se-form').dispatchEvent(new w.Event('submit',{cancelable:true}));
  await tick();
  assert.equal(state.row.automatic,true);
  assert.match(el('se-mode-summary').textContent,/Schedules are controlling/);
 }finally{t.close();}
});

test('new effects and intensities validate while old schedules default to Elegant',()=>{
 const old={...initial};delete old.style;
 assert.equal(validSchedule(old),true);
 for(const effect of ['snow','gold','petals','fireworks','lanterns','none']){
  for(const style of ['subtle','elegant','festive'])assert.equal(validSchedule({...old,effect,style}),true);
 }
 assert.equal(validSchedule({...old,style:'extreme'}),false);
});

test('scheduler edits render new effect choices and default intensity',async()=>{
 const t=await setup({schedules:[initial]});
 try{
  const {w,state}=t,el=id=>w.document.getElementById(id);
  await w.SeasonalEffects.setManagement(true);
  el('seasonal-effects-manage-button').click();await tick();await tick();
  el('ss-new').click();
  assert.equal(el('ss-style').value,'elegant');
  assert.equal(el('ss-effect').querySelectorAll('option').length,6);
  el('ss-effect').value='lanterns';el('ss-style').value='festive';
  el('ss-form').dispatchEvent(new w.Event('submit',{cancelable:true}));
  await tick();await tick();
  assert.equal(state.schedules.at(-1).effect,'lanterns');
  assert.equal(state.schedules.at(-1).style,'festive');
 }finally{t.close()}
});

test('new animations use distinct styles and cap continuous particle work',async()=>{
 const css=fs.readFileSync(require.resolve('../seasonal-effects.css'),'utf8');
 for(const effect of ['snow','gold','petals','fireworks','lanterns'])assert.ok(css.includes('[data-effect='+effect+']'));
 for(const style of ['subtle','elegant','festive']){
  const t=await setup({row:{...defaults,automatic:true,revision:1},schedules:[{...initial,style,start_date:'2000-01-01',end_date:'9999-12-31',effect:'fireworks',duration:0}]});
  try{
   const layer=t.w.document.getElementById('seasonal-effects-layer');
   assert.equal(layer.dataset.effect,'fireworks');
   assert.equal(layer.dataset.style,style);
   assert.ok(layer.children.length<=16);
  }finally{t.close()}
 }
});

test('fireworks render radial sparks rather than invisible drifting dots',async()=>{
 const css=fs.readFileSync(require.resolve('../seasonal-effects.css'),'utf8');
 assert.match(css,/\.se-firework-burst i/);
 assert.match(css,/@keyframes se-radial-burst/);
 const counts=[];
 for(const style of ['subtle','elegant','festive']){
  const t=await setup({row:{...defaults,automatic:true,revision:1},schedules:[{...initial,style,start_date:'2000-01-01',end_date:'9999-12-31',effect:'fireworks',duration:0}]});
  try{
   const layer=t.w.document.getElementById('seasonal-effects-layer');
   const bursts=[...layer.querySelectorAll('.se-firework-burst')];
   assert.ok(bursts.length>=1);
   for(const burst of bursts){
    assert.equal(burst.querySelectorAll('i').length,
      t.w.navigator.hardwareConcurrency>0 && t.w.navigator.hardwareConcurrency<=4 ? 8 : 12);
    const sparks=burst.querySelectorAll('i');
    assert.notEqual(sparks[0].style.getPropertyValue('--dx'),sparks[2].style.getPropertyValue('--dx'));
    assert.match(sparks[0].style.getPropertyValue('--dx'),/px$/);
   }
   counts.push(bursts.length);
  }finally{t.close()}
 }
 assert.ok(counts[0]<counts[1] && counts[1]<=counts[2]);
});

test('intensity differences persist on low-core devices and continuous effects stay bounded',async()=>{
 const counts=[];
 for(const style of ['subtle','elegant','festive']){
  const t=await setup({row:{...defaults,automatic:true,revision:1},schedules:[{...initial,style,start_date:'2000-01-01',end_date:'9999-12-31',effect:'snow',duration:0}]});
  try{
   const layer=t.w.document.getElementById('seasonal-effects-layer');
   counts.push(layer.children.length);
   assert.ok(layer.children.length<=18);
  }finally{t.close()}
 }
 assert.ok(counts[0]<counts[1] && counts[1]<counts[2]);
});
