const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {JSDOM}=require('jsdom');
const {PGlite}=require('@electric-sql/pglite');
const rules=require('../seasonal-core.js');
const read=file=>fs.readFileSync(require.resolve('../'+file),'utf8');
const product={id:'p1',code:'A',itemName:'Lamp',price:80,actualSalesPrice:100,costing:30,promotion:'20% OFF'};
const campaign=(company,id=company)=>({id,company,name:id+' season',badge:'Offer',start_date:'2026-01-01',end_date:'2099-12-31',is_enabled:true,discount_percent:50,items:[{code:'A',promo_price:null}],updated_at:'2026-12-05T00:00:00Z'});
const priced=(rows,company)=>rules.project(product,rules.index(rows,'2026-12-05',company).get('A'));

test('company prices never overlap, stack or depend on another company start date',()=>{
 const lpl=campaign('LPL'),lph={...campaign('LPH'),start_date:'2026-11-01',discount_percent:30};
 for(const rows of [[lpl,lph],[lph,lpl]]){
  assert.equal(priced(rows,'LPL').price,50);assert.equal(priced(rows,'LPH').price,70);
  assert.equal(priced(rows,'ALL').price,80);
  assert.equal(rules.offers(rows,'2026-12-05').length,2);
 }
 assert.equal(priced([lpl],'LPH').price,80);
 assert.equal(priced([lpl],'ALL').price,50);
 assert.equal(priced([{...lpl,is_enabled:false}],'LPL').price,80);
 assert.equal(priced([{...lpl,end_date:'2026-12-04'}],'LPL').price,80);
});
test('legacy campaigns remain shared; explicit company offer wins over shared fallback',()=>{
 const shared={...campaign(undefined,'legacy'),start_date:'2026-12-04',discount_percent:10};
 const rows=[shared,campaign('LPL')];
 assert.equal(priced(rows,'LPL').price,50);assert.equal(priced(rows,'LPH').price,90);
 assert.equal(priced([shared],'ALL').price,90);assert.equal(rules.companyOf(shared),'ALL');
});
test('item percent, fixed price and zero override defaults without stacking or mutating products',()=>{
 const c=campaign('LPL');
 for(const [item,want] of [[{discount_percent:12.5},87.5],[{discount_percent:0},100],[{discount_percent:100},0],[{discount_percent:20,promo_price:43.27},43.27],[{discount_percent:20,promo_price:0},0]]){
  const row={...c,items:[{code:'A',promo_price:null,...item}]};
  assert.equal(priced([row],'LPL').price,want);
  const set={...product,isSet:true,setPrice:100,setItems:[{quantity:2,itemId:'member'}]};
  const result=rules.project(set,rules.index([row],'2026-12-05','LPL').get('A'));
  assert.equal(result.setPrice,want);assert.deepEqual(result.setItems,set.setItems);
 }
 assert.equal(product.price,80);
 for(const value of [-1,101,NaN,Infinity,'20'])assert.ok(rules.validate({...c,items:[{code:'A',promo_price:null,discount_percent:value}]},[product]));
});
function setup(rows){
 const dom=new JSDOM('<section id="seasonal-promotions-section"></section><div id="sp-editor"></div>',{url:'https://showroom.test',runScripts:'outside-only'}),w=dom.window;
 const state={saved:null,eq:[],selected:[],messages:[]};
 const client={from(table){let write=false;return {
  select(){return this;},eq(...args){state.eq.push(args);return this;},order(){return this;},maybeSingle(){return Promise.resolve({data:null});},
  update(payload){write=true;state.saved=payload;return this;},insert(payload){write=true;state.saved=payload;return this;},
  then(resolve,reject){return Promise.resolve({data:write?[{id:'saved'}]:rows}).then(resolve,reject);}
 };}};
 w.APP_CONFIG={SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'test'};
 w.supabase={createClient:()=>client};w.SeasonalCore=rules;w.products=[{...product},{...product,id:'s1',code:'SET1',isSet:true,setPrice:100}];w.cart=[];
 w.showNotification=(text,type)=>state.messages.push({text,type});w.executeSearchFilter=()=>{};
 w.openProductDetailModal=id=>state.selected.push(w.SeasonalPromos.view(w.products.find(p=>p.id===id)));
 w.toggleCartSelection=id=>{const item=w.SeasonalPromos.view(w.products.find(p=>p.id===id));w.cart.push({item:{...item},customPrice:item.price,discount:0});};
 let source=read('seasonal-promotions.js');
 source=source.replace(/  if\(document.readyState==='loading'\)[\s\S]*?  else bind\(\);/,`  window.testEditor={edit:editCampaign,save:saveCampaign,seed:rows=>{campaigns=rows;authorized=true;liveDay='';renderBanner();}};`);
 w.eval(source);w.testEditor.seed(rows);
 return {dom,w,state};
}
test('All Offers shows both prices; filters and offer clicks choose the correct price, preserving cart snapshots',()=>{
 const {dom,w,state}=setup([campaign('LPL'),{...campaign('LPH'),discount_percent:30}]);
 try{
  assert.equal(w.document.querySelectorAll('[data-promo-select]').length,2);
  w.document.querySelector('[data-promo-select][data-promo-company="LPL"]').click();
  assert.equal(w.cart[0].customPrice,50);assert.equal(w.SeasonalPromos.company,'LPL');
  w.document.querySelector('[data-offer-company="LPH"]').click();
  assert.equal(w.SeasonalPromos.view(w.products[0]).price,70);assert.equal(w.cart[0].customPrice,50);
  w.document.querySelector('[data-promo-open]').click();assert.equal(state.selected[0].price,70);
  w.document.querySelector('[data-offer-company="ALL"]').click();assert.equal(w.document.querySelectorAll('[data-promo-select]').length,2);
 }finally{dom.window.close();}
});
test('shared offer click uses its displayed price even alongside company offers',()=>{
 const {dom,w}=setup([campaign('LPL'),{...campaign('ALL'),discount_percent:10}]);
 try{w.document.querySelector('[data-promo-select][data-promo-company="ALL"]').click();assert.equal(w.cart[0].customPrice,90);
 w.SeasonalPromos.selectCompany('LPL');assert.equal(w.SeasonalPromos.view(w.products[0]).price,50);
 }finally{dom.window.close();}
});
test('editor round-trips company, item percentages and fixed prices; bulk assignment clears fixed prices',async()=>{
 const row={...campaign('LPH'),items:[{code:'A',promo_price:40,discount_percent:15,custom_metadata:'keep'},{code:'SET1',promo_price:null,discount_percent:25}]};
 const {dom,w,state}=setup([row]);
 try{
  w.testEditor.edit(row);const doc=w.document;
  assert.equal(doc.getElementById('sp-company').value,'LPH');
  assert.equal(doc.querySelector('[data-sp-discount="A"]').value,'15');
  await w.testEditor.save({preventDefault(){}});
  assert.equal(state.saved.company,'LPH');assert.equal(state.saved.items[0].promo_price,40);assert.equal(state.saved.items[0].discount_percent,15);assert.equal(state.saved.items[0].custom_metadata,'keep');
  assert.ok(state.eq.some(([key,value])=>key==='updated_at'&&value===row.updated_at));
  w.testEditor.edit(row);doc.getElementById('sp-bulk-percent').value='12.5';doc.getElementById('sp-bulk-apply').click();
  assert.equal(doc.querySelector('[data-sp-price="A"]').value,'');
  assert.equal(doc.querySelector('[data-sp-discount="SET1"]').value,'12.5');
  await w.testEditor.save({preventDefault(){}});
  for(const item of state.saved.items){assert.equal(item.discount_percent,12.5);assert.equal(item.promo_price,null);}
 }finally{dom.window.close();}
});
test('all quotation entry paths receive exact promotional prices, including zero, without rounding or double discounts',()=>{
 const html=read('index.html');const start=html.indexOf('        function catalogCartEntry('),end=html.indexOf('        function closeReplaceCartItem',start);
 const context={getActualSalesPrice:p=>p.actualSalesPrice,newCartLineId:()=>1};vm.createContext(context);vm.runInContext(html.slice(start,end),context);
 for(const price of [0,43.27,100]){
  const p=rules.project(product,{campaign:campaign('LPL'),item:{promo_price:price}}),line=context.catalogCartEntry(p);
  assert.equal(line.customPrice,price);assert.equal(line.discount,0);assert.equal(line.item._seasonalCampaign.company,'LPL');
 }
 const normal=context.catalogCartEntry(product);assert.equal(normal.customPrice,null);assert.equal(normal.discount,20);
});
test('additive SQL preserves existing campaign data and permissions, validates company and item discounts',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create function public.current_app_role() returns text language sql as $$select current_setting('app.test_role',true)$$;`);
  await db.exec(read('database/seasonal-promotions.sql'));
  await db.exec(`insert into public.showroom_promotion_campaigns(name,start_date,end_date,is_enabled,items) values ('Original',current_date-1,current_date+1,true,'[{"code":"A","promo_price":40}]')`);
  const before=(await db.query("select to_jsonb(c) as row from public.showroom_promotion_campaigns c")).rows[0].row;
  const policies=(await db.query("select * from pg_policies where tablename='showroom_promotion_campaigns' order by policyname")).rows;
  await db.exec(read('database/seasonal-company-campaigns.sql'));await db.exec(read('database/seasonal-company-campaigns.sql'));
  const after=(await db.query("select to_jsonb(c) as row from public.showroom_promotion_campaigns c")).rows[0].row;
  assert.equal(after.company,'ALL');delete after.company;assert.deepEqual(after,before);
  assert.deepEqual((await db.query("select * from pg_policies where tablename='showroom_promotion_campaigns' order by policyname")).rows,policies);
  await db.exec("update public.showroom_promotion_campaigns set company='LPH',items='[{\"code\":\"A\",\"discount_percent\":12.5}]'");
  for(const val of ['-1','101','"20"'])await assert.rejects(()=>db.exec(`update public.showroom_promotion_campaigns set items='[{"code":"A","discount_percent":${val}}]'`));
  await assert.rejects(()=>db.exec("update public.showroom_promotion_campaigns set company='BAD'"));
  await db.exec("set role anon");assert.equal((await db.query('select company from public.showroom_promotion_campaigns')).rows[0].company,'LPH');
  await assert.rejects(()=>db.exec("update public.showroom_promotion_campaigns set company='LPL'"));
 }finally{await db.close();}
});
