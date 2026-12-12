const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const base=path.join(__dirname,'..');
const script=fs.readFileSync(path.join(base,'showroom-qr-labels.js'),'utf8');
const scanner=fs.readFileSync(path.join(base,'showroom-scanner.js'),'utf8');
const html=fs.readFileSync(path.join(base,'index.html'),'utf8');
function app(){
 const products=[
  {id:'A__ROW_1',code:'TL-125',brand:'Tong Luo',itemName:'Gold chandelier',qty:0},
  {id:'B__ROW_2',code:'TL-125',brand:'Tong Luo',itemName:'Silver chandelier',qty:3},
  {id:'C__ROW_3',code:'ABC-25',brand:'Asfour',itemName:'Crystal wall light',qty:0}
 ];
 const ctx={products,window:null,document:{},console,decodeURIComponent,encodeURIComponent};
 ctx.window=ctx;vm.createContext(ctx);vm.runInContext(script,ctx);
 return {ctx,products};
}
test('all catalog products including zero-stock automatically have printable QR payloads',()=>{
 const {ctx,products}=app();
 for(const p of products)assert.match(ctx.ShowroomQrLabels.payload(p),/^LIMPQR1:/);
 assert.equal(ctx.ShowroomQrLabels.payload(products[0]),ctx.ShowroomQrLabels.payload({...products[0],qty:99,id:'different-row-id'}));
});
test('versioned QR resolves distinct duplicate codes without wrong-product selection',()=>{
 const {ctx,products}=app();
 const a=ctx.ShowroomQrLabels.payload(products[0]),b=ctx.ShowroomQrLabels.payload(products[1]);
 assert.notEqual(a,b);
 assert.equal(ctx.ShowroomQrLabels.resolve(a,products),products[0]);
 assert.equal(ctx.ShowroomQrLabels.resolve(b,products),products[1]);
 assert.equal(ctx.ShowroomQrLabels.resolve('LIMPQR1:TL-125||',products),null);
 assert.equal(ctx.ShowroomQrLabels.resolve('TL-125',products),null,'legacy formats left to original scanner');
});
test('new QR resolves by sole code match even after brand/name updates',()=>{
 const {ctx,products}=app();
 const old=ctx.ShowroomQrLabels.payload(products[2]);
 const updated={...products[2],itemName:'Updated crystal lamp',brand:'Asfour Crystal'};
 assert.equal(ctx.ShowroomQrLabels.resolve(old,[updated]),updated);
});
test('all signed-in Showroom roles see the label manager; guests cannot open it',async()=>{
 for(const role of ['sales','manager','accountant','warehouse','admin','super_admin',null]){
  const {ctx}=app();
  const allowed=role!==null;
  ctx.LImperialShowroomAuth={allowed,getCurrentRole(){assert.fail('Label printing must not look up or require a role')}};
  ctx.document.createElement=()=>({style:{},addEventListener(){}});
  let button=null;
  const scanner={isConnected:true,querySelector(selector){
   if(selector==='#showroom-qr-manage')return button;
   assert.equal(selector,'#showroom-scanner-manual');
   return {insertAdjacentElement(position,node){assert.equal(position,'afterend');button=node}};
  }};
  await ctx.ShowroomQrLabels.attach(scanner);
  assert.equal(button?.textContent,allowed?'QR Label Manager':undefined,role);
  if(!allowed){
   ctx.showNotification=(message,type)=>{assert.match(message,/Sign in/);assert.equal(type,'error')};
   await ctx.ShowroomQrLabels.open();
  }
 }
});
test('existing scanner is preserved and new labels are decoded before lookup',()=>{
 assert.match(scanner,/window\.ShowroomQrLabels\?\.resolve\(raw\)/);
 assert.match(scanner,/decoded\|\|ownCodeMatches\(raw\)\[0\]/);
 assert.match(scanner,/window\.ShowroomQrLabels\?\.attach\(overlay\)/);
 assert.match(scanner,/window\.ZXing\?\.BrowserMultiFormatReader/);
 const sw=fs.readFileSync(path.join(base,'sw.js'),'utf8');
 const asset=html.match(/src="(showroom-qr-labels\.js\?v=[^"]+)"/)?.[1];
 assert.ok(asset,'HTML must load a versioned QR label script');
 assert.ok(sw.includes("'./"+asset+"'"),'the service worker caches that same script version');
});

test('exact reported Arredoluce printed QR decodes before product code lookup',()=>{
 const {ctx}=app();
 const raw='LIMPQR1:WAL-AL-709%2FA2|Arredoluce|WALL%20LAMP%202%20LIGHTS%20GOLD%20I.C.';
 const product={id:'WAL-AL-709__ROW_7',code:'WAL-AL-709/A2',brand:'Arredoluce',itemName:'WALL LAMP 2 LIGHTS GOLD I.C.'};
 const parsed=ctx.ShowroomQrLabels.decode(raw);
 assert.equal(parsed.code,'WAL-AL-709/A2');
 assert.equal(parsed.brand,'Arredoluce');
 assert.equal(parsed.name,'WALL LAMP 2 LIGHTS GOLD I.C.');
 assert.equal(ctx.ShowroomQrLabels.resolve(raw,[product]),product);
 assert.match(scanner,/const token=window\.ShowroomQrLabels\?\.decode\(raw\)/);
 assert.match(scanner,/const val=token\?token\.code:raw/);
 assert.match(scanner,/ownCodeMatches\(raw\)\[0\]/);
 assert.doesNotMatch(scanner,/field\.value=raw/);
});

test('custom sticker paper preset prints exactly 6 columns and 7 rows on 156 by 205.99 mm paper',()=>{
 assert.match(script,/<option value="sticker">Custom paper 15\.6 × 20\.599 cm \(6 × 7\)<\/option>/);
 assert.match(script,/const perPage=sticker\?42:12/);
 assert.match(script,/156mm 205\.99mm/);
 assert.match(script,/grid-template-columns:repeat\(6,26mm\)/);
 assert.match(script,/grid-template-rows:repeat\(7,29\.427142857mm\)/);
 assert.match(script,/max-height:7mm/);
 assert.match(script,/margins None, scale 100%/);
 assert.match(script,/width:16\.5mm;height:16\.5mm/);
 assert.match(script,/id="qr-show-brand"/);
 assert.doesNotMatch(script,/id="qr-show-brand" checked/);
 assert.match(script,/<option value="a4">Regular A4 \(3 columns\)<\/option>/);
});

test('bulk printing opens a real print window synchronously and uses selected paper name',()=>{
 assert.match(script,/overlay\.querySelector\('#qr-manager-print'\)\.onclick=\(\)=>startPrint\(\[\.\.\.selected\]\)/);
 assert.match(script,/const printWindow=window\.open\('','_blank'\)/);
 assert.match(script,/async function printKeys\(keys,printWindow\)/);
 assert.match(script,/printWindow\.document\.write\(pageHtml\)/);
 assert.match(script,/printWindow\.print\(\)/);
 assert.doesNotMatch(script,/contentDocument\.write\(pageHtml\)/);
 assert.match(script,/Print Selected on A4 \(6 × 7 Stickers\)/);
 assert.match(script,/addEventListener\('change',updatePrintLabel\)/);
});

test('A4 sticker-mode positions actual 156x205.99 mm 6x7 grid without scaling',()=>{
 assert.match(script,/<option value="a4-sticker">A4 paper setting · 6 × 7 sticker grid<\/option>/);
 assert.match(script,/mode==='a4-sticker'\?'A4':'156mm 205\.99mm'/);
 assert.match(script,/grid-template-columns:repeat\(6,26mm\)/);
 assert.match(script,/grid-template-rows:repeat\(7,29\.427142857mm\)/);
 assert.match(script,/id="qr-sticker-x"/);
 assert.match(script,/id="qr-sticker-y"/);
 assert.match(script,/const offsetX=offset\('qr-sticker-x',54\),offsetY=offset\('qr-sticker-y',91\)/);
 assert.match(script,/do not feed the smaller sheet while the printer expects A4/);
});
