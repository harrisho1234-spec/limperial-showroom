const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const sw=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8');
const bootstrap=html.match(/<script>\s*(\/\/ Retry inaccessible Google Drive image previews[\s\S]*?)<\/script>/);
test('photo fallback script loads early and service worker uses live Google images',()=>{
 assert.ok(bootstrap,'Missing early image recovery handler');
 assert.ok(html.indexOf('Retry inaccessible Google Drive image previews')<html.indexOf('<img'));
 assert.match(sw,/request\.destination === 'image'/);
 assert.match(sw,/requestUrl\.hostname === 'lh3\.googleusercontent\.com'/);
 assert.match(sw,/requestUrl\.hostname === 'drive\.google\.com'/);
 assert.match(sw,/fetch\(request, \{cache:'no-store'\}\)/);
});
test('broken Google-hosted catalog image retries thumbnail just once',()=>{
 const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://showroom.test',runScripts:'outside-only'});
 try{
  dom.window.eval(bootstrap[1]);
  const img=dom.window.document.createElement('img');
  img.src='https://lh3.googleusercontent.com/d/1lW4DKT9IDiuo97MxmAgZMKVdLXOUItnf';
  dom.window.document.body.append(img);
  const first=new dom.window.Event('error',{bubbles:false,cancelable:true});
  img.dispatchEvent(first);
  assert.equal(img.dataset.driveThumbnailTried,'1');
  assert.match(img.src,/^https:\/\/drive\.google\.com\/thumbnail\?id=1lW4DKT9IDiuo97MxmAgZMKVdLXOUItnf&sz=w1200$/);
  img.dispatchEvent(new dom.window.Event('error'));
  assert.equal(img.dataset.driveThumbnailTried,'1');
  assert.equal(img.src,'https://drive.google.com/thumbnail?id=1lW4DKT9IDiuo97MxmAgZMKVdLXOUItnf&sz=w1200');
 }finally{dom.window.close()}
});
test('non-Google images are not modified',()=>{
 const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://showroom.test',runScripts:'outside-only'});
 try{
  dom.window.eval(bootstrap[1]);
  const img=dom.window.document.createElement('img');
  img.src='https://example.com/products/item.png';
  dom.window.document.body.append(img);
  img.dispatchEvent(new dom.window.Event('error'));
  assert.equal(img.src,'https://example.com/products/item.png');
  assert.equal(img.dataset.driveThumbnailTried,undefined);
 }finally{dom.window.close()}
});
