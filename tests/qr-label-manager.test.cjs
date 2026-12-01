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
test('manager cannot print, printing requires authenticated Admin or Super Admin',()=>{
 assert.match(script,/\['admin','super_admin'\]\.includes/);
 assert.match(script,/getCurrentRole\(\)/);
 assert.match(script,/if\(!\(await printAllowed\(\)\)\)/);
 const auth=fs.readFileSync(path.join(base,'showroom-employee-auth.js'),'utf8');
 assert.match(auth,/client\.rpc\('current_app_role'\)/);
});
test('existing scanner is preserved and new labels are decoded before lookup',()=>{
 assert.match(scanner,/window\.ShowroomQrLabels\?\.resolve\(raw\)/);
 assert.match(scanner,/decoded\|\|ownCodeMatches\(val\)\[0\]/);
 assert.match(scanner,/window\.ShowroomQrLabels\?\.attach\(overlay\)/);
 assert.match(scanner,/window\.ZXing\?\.BrowserMultiFormatReader/);
 assert.match(html,/showroom-qr-labels\.js\?v=20261201-qr-label-manager1/);
});
