/* L'Imperial Showroom QR label manager. Additive: legacy scanner formats are unchanged.
 * Product row IDs from CSV are position-derived; never print those unstable IDs.
 * Versioned labels use product code + optional brand/name disambiguators.
 */
(function(){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v??'').trim().toLowerCase().replace(/\s+/g,' ');
const catalog=()=>{try{return Array.isArray(products)?products:[]}catch(_){return []}};
const code=p=>String(p?.code||p?.Code||p?.productCode||p?.sku||'').trim();
const brand=p=>String(p?.brand||'').trim();
const name=p=>String(p?.itemName||p?.name||'').trim();
const TOKEN='LIMPQR1:';
function payload(p){
 if(!code(p))return '';
 return TOKEN+[code(p),brand(p),name(p)].map(encodeURIComponent).join('|');
}
function decode(value){
 const raw=String(value||'').trim();
 if(!raw.startsWith(TOKEN))return null;
 try{
  const parts=raw.slice(TOKEN.length).split('|');
  if(parts.length!==3)return null;
  const [productCode,productBrand,productName]=parts.map(decodeURIComponent);
  if(!productCode)return null;
  return {code:productCode,brand:productBrand,name:productName};
 }catch(_){return null}
}
function resolve(value,items=catalog()){
 const decoded=decode(value);
 if(!decoded)return null;
 const byCode=items.filter(p=>norm(code(p))===norm(decoded.code));
 const exact=byCode.filter(p=>norm(brand(p))===norm(decoded.brand)&&norm(name(p))===norm(decoded.name));
 if(exact.length===1)return exact[0];
 if(byCode.length===1)return byCode[0];
 return null; // Do not guess when duplicate product codes are indistinguishable.
}
const allowed=()=>window.LImperialShowroomAuth?.allowed===true;
async function printAllowed(){
 if(!allowed())return false;
 try{return ['admin','super_admin'].includes(await window.LImperialShowroomAuth.getCurrentRole())}
 catch(_){return false}
}
let selected=new Set(),filtered=[],page=0,visible=[],libPromise=null,root=null;
function notify(message,error){if(typeof window.showNotification==='function')window.showNotification(message,error?'error':'info');else alert(message)}
async function loadQrLibrary(){
 if(window.QRCode)return;
 if(libPromise)return libPromise;
 libPromise=new Promise((yes,no)=>{
  const s=document.createElement('script');
  s.src='https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
  s.onload=()=>window.QRCode?yes():no(new Error('QR generation library unavailable'));
  s.onerror=()=>no(new Error('QR generation library unavailable. Check internet connection.'));
  document.head.appendChild(s);
 });
 return libPromise;
}
function productsWithCodes(){
 return catalog().filter(p=>code(p)).map((p,index)=>({p,index,key:String(index)}));
}
function modal(){return document.getElementById('showroom-qr-manager')}
function close(){modal()?.remove();root=null;selected.clear()}
function render(){
 if(!root)return;
 const search=norm(root.querySelector('#qr-manager-search')?.value);
 const stock=root.querySelector('#qr-manager-stock')?.value||'all';
 const brandChoice=root.querySelector('#qr-manager-brand')?.value||'all';
 const all=productsWithCodes();
 filtered=all.filter(({p})=>(!search||[code(p),name(p),brand(p),p.class].some(x=>norm(x).includes(search)))&&
  (brandChoice==='all'||brand(p)===brandChoice)&&
  (stock==='all'||(stock==='available'?(Number(p.qty??p.quantity??0)>0):(Number(p.qty??p.quantity??0)<=0))));
 const count=root.querySelector('#qr-manager-count');
 if(count)count.textContent=filtered.length+' matching products · '+selected.size+' selected';
 const maxPage=Math.max(0,Math.ceil(filtered.length/40)-1);page=Math.min(page,maxPage);
 visible=filtered.slice(page*40,page*40+40);
 root.querySelector('#qr-manager-list').innerHTML=visible.map(({p,key})=>
  '<label class="qr-label-row" style="display:flex;align-items:center;gap:10px;padding:8px;border-bottom:1px solid #ddd0b8;font-size:12px">'+
   '<input type="checkbox" data-key="'+key+'" '+(selected.has(key)?'checked':'')+'>'+
   '<span style="min-width:0;flex:1"><b>'+esc(code(p))+'</b><small style="display:block;opacity:.75">'+esc(brand(p))+' · '+esc(name(p))+'</small></span>'+
   '<button type="button" data-single="'+key+'" style="border:1px solid #ba994d;border-radius:8px;padding:7px 10px;font-weight:700">Print</button></label>').join('')||
   '<p style="padding:15px;font-size:12px">No matching products.</p>';
 root.querySelector('#qr-manager-page').textContent=(page+1)+' / '+(maxPage+1);
 root.querySelector('#qr-manager-prev').disabled=page===0;
 root.querySelector('#qr-manager-next').disabled=page>=maxPage;
}
async function open(){
 if(!(await printAllowed()))return notify('Only Admin and Super Admin may print QR labels.',true);
 document.getElementById('showroom-qr-manager')?.remove();
 window.ShowroomScannerStop?.(); // Do not leave camera running behind label manager.
 const overlay=document.createElement('div');
 overlay.id='showroom-qr-manager';
 overlay.style.cssText='position:fixed;inset:0;z-index:100010;overflow:auto;background:rgba(0,0,0,.83);padding:12px;color:#28241e';
 const brands=[...new Set(productsWithCodes().map(x=>brand(x.p)).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 overlay.innerHTML='<section style="max-width:760px;margin:12px auto;background:#fffaf1;border:1px solid #cbb58a;border-radius:16px;padding:18px">'+
  '<div style="display:flex;justify-content:space-between;gap:10px"><div><h2 style="font-size:19px;font-weight:700">QR Label Manager</h2><p style="font-size:12px;color:#665a4a">All current and new catalog products are printable on demand. Prices are never encoded.</p></div><button type="button" id="qr-manager-close" style="font-size:22px">✕</button></div>'+
  '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0">'+
   '<input id="qr-manager-search" type="search" placeholder="Search code or product" style="flex:2;min-width:160px;border:1px solid #d8c7aa;border-radius:9px;padding:9px">'+
   '<select id="qr-manager-brand" style="flex:1;min-width:110px;border:1px solid #d8c7aa;border-radius:9px;padding:9px"><option value="all">All brands</option>'+brands.map(b=>'<option value="'+esc(b)+'">'+esc(b)+'</option>').join('')+'</select>'+
   '<select id="qr-manager-stock" style="border:1px solid #d8c7aa;border-radius:9px;padding:9px"><option value="all">All stock</option><option value="available">In stock</option><option value="zero">Zero stock</option></select></div>'+
  '<p id="qr-manager-count" style="font-size:12px"></p>'+
  '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0">'+
   '<button id="qr-manager-all" style="border:1px solid #ba994d;border-radius:8px;padding:8px;font-size:12px">Select visible</button>'+
   '<button id="qr-manager-none" style="border:1px solid #ba994d;border-radius:8px;padding:8px;font-size:12px">Clear selected</button>'+
   '<label style="font-size:12px">Paper <select id="qr-paper-size" style="border:1px solid #ba994d;border-radius:6px;padding:5px"><option value="a4-sticker">A4 paper setting · 6 × 7 sticker grid</option><option value="sticker">Custom paper 15.6 × 20.599 cm (6 × 7)</option><option value="a4">Regular A4 (3 columns)</option></select></label>'+
   '<label style="font-size:12px">X offset (mm) <input id="qr-sticker-x" type="number" value="5" min="0" max="54" step="0.5" style="width:58px;border:1px solid #ba994d;border-radius:5px;padding:4px"></label>'+
   '<label style="font-size:12px">Y offset (mm) <input id="qr-sticker-y" type="number" value="5" min="0" max="91" step="0.5" style="width:58px;border:1px solid #ba994d;border-radius:5px;padding:4px"></label>'+
   '<label style="font-size:12px"><input type="checkbox" id="qr-show-brand"> Brand</label>'+
   '<label style="font-size:12px"><input type="checkbox" id="qr-show-name"> Name</label>'+
   '<label style="font-size:12px"><input type="checkbox" id="qr-show-code" checked> Code</label></div>'+
  '<div id="qr-manager-list" style="max-height:47vh;overflow:auto;border:1px solid #dfd3bd;border-radius:9px"></div>'+
  '<div style="display:flex;align-items:center;gap:10px;margin:10px 0"><button id="qr-manager-prev">Previous</button><span id="qr-manager-page"></span><button id="qr-manager-next">Next</button></div>'+
  '<button id="qr-manager-print" style="background:#b79655;color:#181714;border-radius:9px;padding:12px 16px;font-weight:700;width:100%">Print Selected</button>'+
  '<p style="font-size:11px;color:#665a4a;margin-top:10px">A4 sticker mode: choose A4 paper, margins None, scale 100%, and disable headers/footers. It prints a 156 × 205.99 mm grid (42 labels, 6 × 7) on an A4 page, with X/Y alignment offsets. First print on A4 and check against the sticker sheet; do not feed the smaller sheet while the printer expects A4 unless your printer supports it. Existing QR codes remain compatible.</p>'+
  '<p style="font-size:11px;color:#665a4a;margin-top:6px">New labels use code + brand/name to disambiguate. For permanent codes across product-code changes, a permanent ID stored in the product source is required.</p></section>';
 document.body.appendChild(overlay);root=overlay;selected.clear();page=0;
 overlay.querySelector('#qr-manager-close').onclick=close;
 for(const id of ['qr-manager-search','qr-manager-brand','qr-manager-stock'])overlay.querySelector('#'+id).addEventListener('input',()=>{page=0;render()});
 overlay.querySelector('#qr-manager-list').onclick=event=>{
  const btn=event.target.closest('button[data-single]');
  if(btn){event.preventDefault();startPrint([btn.dataset.single]);}
 };
 overlay.querySelector('#qr-manager-list').onchange=event=>{
  if(!event.target.matches('input[data-key]'))return;
  event.target.checked?selected.add(event.target.dataset.key):selected.delete(event.target.dataset.key);
  overlay.querySelector('#qr-manager-count').textContent=filtered.length+' matching products · '+selected.size+' selected';
 };
 overlay.querySelector('#qr-manager-all').onclick=()=>{visible.forEach(x=>selected.add(x.key));render()};
 overlay.querySelector('#qr-manager-none').onclick=()=>{selected.clear();render()};
 overlay.querySelector('#qr-manager-prev').onclick=()=>{page--;render()};
 overlay.querySelector('#qr-manager-next').onclick=()=>{page++;render()};
 overlay.querySelector('#qr-manager-print').onclick=()=>startPrint([...selected]);
 overlay.querySelector('#qr-paper-size').addEventListener('change',updatePrintLabel);
 render();updatePrintLabel();
}
function updatePrintLabel(){
 const btn=root?.querySelector('#qr-manager-print');
 if(btn){
  const mode=root?.querySelector('#qr-paper-size')?.value;
  btn.textContent=mode==='a4'?'Print Selected on Regular A4':
   mode==='sticker'?'Print Selected on Custom Sticker Paper':'Print Selected on A4 (6 × 7 Stickers)';
 }
}
function startPrint(keys){
 if(!keys.length)return notify('Choose at least one product.',true);
 // Open synchronously from the click gesture to avoid popup blockers after
 // permission checks and QR-image generation have awaited.
 const printWindow=window.open('','_blank');
 if(!printWindow)return notify('Print window blocked. Allow pop-ups for the Showroom site.',true);
 printWindow.document.open();
 printWindow.document.write('<!doctype html><title>Preparing QR Labels</title><p style="font-family:Arial;padding:24px">Preparing QR labels…</p>');
 printWindow.document.close();
 printKeys(keys,printWindow).catch(err=>{
  try{printWindow.document.body.textContent='Cannot print labels: '+(err?.message||err)}catch(_){}
  notify('Could not prepare QR labels. '+(err?.message||''),true);
 });
}
async function printKeys(keys,printWindow){
 if(!(await printAllowed())){printWindow.close();return notify('Only Admin and Super Admin may print.',true);}
 const all=productsWithCodes();
 const byKey=new Map(all.map(item=>[item.key,item.p]));
 const items=keys.map(k=>byKey.get(String(k))).filter(Boolean);
 if(!items.length){printWindow.close();return notify('Choose at least one product.',true);}
 if(items.length>150){printWindow.close();return notify('Print a maximum of 150 labels per batch.',true);}
 const unique=new Set(items.map(p=>payload(p)));
 if(unique.size!==items.length){printWindow.close();return notify('Some items have identical code, brand, and name. Print unique labels only; correct duplicate product identities first.',true);}
 try{await loadQrLibrary()}catch(e){printWindow.close();return notify(e.message,true)}
 const opts={code:root?.querySelector('#qr-show-code')?.checked??true,
  brand:root?.querySelector('#qr-show-brand')?.checked??true,
  name:root?.querySelector('#qr-show-name')?.checked??true};
 const mode=root?.querySelector('#qr-paper-size')?.value||'a4-sticker';
 const sticker=mode!=='a4';
 const offset=(id,max)=>{
  const value=Number(root?.querySelector('#'+id)?.value);
  return Number.isFinite(value)?Math.max(0,Math.min(max,value)):5;
 };
 const offsetX=offset('qr-sticker-x',54),offsetY=offset('qr-sticker-y',91);
 const generated=[];
 for(const p of items){
  const holder=document.createElement('div');holder.style.cssText='position:fixed;left:-10000px;top:0;background:white';
  document.body.appendChild(holder);
  new window.QRCode(holder,{text:payload(p),width:160,height:160,correctLevel:window.QRCode.CorrectLevel.M});
  const canvas=holder.querySelector('canvas'),img=holder.querySelector('img');
  const png=canvas?.toDataURL('image/png')||img?.src;
  holder.remove();
  if(!png){printWindow.close();return notify('QR image generation failed.',true);}
  generated.push({png,p});
 }
 // Sticker stock: physical paper 156 × 205.99 mm, 6 across × 7 down.
 // A4-sticker mode keeps the physical 156 × 205.99 mm grid at 100% scale.
 // X/Y calibration offsets shift the grid only; they never resize the labels.
 const perPage=sticker?42:12;
 const pageCount=Math.ceil(generated.length/perPage);
 const pages=Array.from({length:pageCount},(_,i)=>{
  const slice=generated.slice(i*perPage,(i+1)*perPage);
  return '<section class="sheet">'+slice.map(({png,p})=>
   '<article class="label"><div class="logo">L’IMPERIAL</div><img src="'+png+'" alt="QR code">'+
   (opts.code?'<div class="code">'+esc(code(p))+'</div>':'')+
   (opts.brand?'<div class="brand">'+esc(brand(p))+'</div>':'')+
   (opts.name?'<div class="name">'+esc(name(p))+'</div>':'')+'</article>').join('')+'</section>';
 });
 const style=sticker
  ? '@page{size:'+(mode==='a4-sticker'?'A4':'156mm 205.99mm')+';margin:0}html,body{margin:0;padding:0;width:'+(mode==='a4-sticker'?'210mm':'156mm')+'}.sheet{position:relative;left:'+(mode==='a4-sticker'?offsetX:0)+'mm;top:'+(mode==='a4-sticker'?offsetY:0)+'mm;width:156mm;height:205.99mm;display:grid;grid-template-columns:repeat(6,26mm);grid-template-rows:repeat(7,29.427142857mm);gap:0;break-after:page;page-break-after:always;overflow:hidden}.sheet:last-child{break-after:auto;page-break-after:auto}.label{box-sizing:border-box;width:26mm;height:29.427142857mm;overflow:hidden;text-align:center;padding:1.9mm 1.8mm 0;break-inside:avoid;display:flex;flex-direction:column;align-items:center;justify-content:flex-start}.label img{width:16.5mm;height:16.5mm;object-fit:contain;flex-shrink:0;image-rendering:pixelated} .logo{display:none} .code{font-size:5.7pt;font-weight:bold;line-height:1.12;overflow-wrap:anywhere;max-height:7mm;overflow:hidden;margin-top:1mm}.brand,.name{font-size:4.6pt;line-height:1.05;overflow:hidden;max-height:4mm;overflow-wrap:anywhere}'
  : '@page{size:A4;margin:10mm}html,body{margin:0;padding:0}.sheet{display:grid;grid-template-columns:repeat(3,1fr);gap:3mm;break-after:page;page-break-after:always}.sheet:last-child{break-after:auto;page-break-after:auto}.label{border:1px solid #ddd;padding:4mm 2mm;text-align:center;break-inside:avoid;min-height:62mm}.label img{width:37mm;height:37mm;object-fit:contain}.brand{font-size:8pt}.code{font-size:10pt;font-weight:700;overflow-wrap:anywhere}.name{font-size:8pt;overflow-wrap:anywhere}.logo{font-size:8pt;letter-spacing:1px;font-weight:bold;margin-bottom:2mm}';
 const pageHtml='<!doctype html><html><head><meta charset="utf-8"><title>L’Imperial Product QR Labels</title>'+
  '<style>*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#111}'+style+'</style></head><body>'+
  pages.join('')+'</body></html>';
 // A normal print window is much more reliable than an off-screen iframe
 // (especially with Chrome's Print / Save as PDF and mobile PWA browsers).
 if(printWindow.closed)return;
 printWindow.document.open();
 printWindow.document.write(pageHtml);
 printWindow.document.close();
 // Print after images have loaded, without embedding inline scripts in print HTML.
 const images=Array.from(printWindow.document.images);
 await Promise.all(images.map(image=>image.complete?Promise.resolve():new Promise(resolve=>{
  image.addEventListener('load',resolve,{once:true});
  image.addEventListener('error',resolve,{once:true});
 })));
 if(!printWindow.closed){printWindow.focus();printWindow.print()}
}
async function attach(scanner){
 if(!scanner||scanner.querySelector('#showroom-qr-manage'))return;
 if(!(await printAllowed())||!scanner.isConnected)return;
 const button=document.createElement('button');
 button.id='showroom-qr-manage';button.type='button';
 button.textContent='QR Label Manager';
 button.style.cssText='margin-top:10px;width:100%;padding:9px;border:1px solid #bda16b;border-radius:9px;background:#302c23;color:#f6dcac;font-weight:700;font-size:12px';
 button.addEventListener('click',open);
 scanner.querySelector('#showroom-scanner-manual')?.insertAdjacentElement('afterend',button);
}
window.ShowroomQrLabels=Object.freeze({payload,decode,resolve,attach,open});
})();
