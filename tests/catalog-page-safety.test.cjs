const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
test('legacy All selection is excluded from available page sizes',()=>{
 assert.match(html,/SAFE_CATALOG_PAGE_SIZES = Object\.freeze\(\[12, 24, 48\]\)/);
 assert.match(html,/SAFE_CATALOG_PAGE_SIZES\.forEach\(val/);
 assert.doesNotMatch(html,/\[12, 24, 48, -1\]\.forEach/);
});
test('startup recovers -1 to 12 items and resets page to one',()=>{
 const start=html.indexOf('const SAFE_CATALOG_PAGE_SIZES =');
 const end=html.indexOf('function saveCatalogPageState()',start);
 assert.ok(start>0&&end>start);
 const segment=html.slice(start,end);
 const dom=new JSDOM('<!doctype html><html></html>',{url:'https://showroom.test/',runScripts:'outside-only'});
 try{
  dom.window.localStorage.setItem('limperial_showroom_catalog_page_state',JSON.stringify({page:19,itemsPerPage:-1}));
  const result=dom.window.Function('savedCatalogPageState','localStorage','SHOWROOM_CATALOG_PAGE_STATE_KEY','let currentPage=19;'+segment+'return {currentPage,itemsPerPage};')(
   {page:19,itemsPerPage:-1},dom.window.localStorage,'limperial_showroom_catalog_page_state');
  assert.deepEqual(JSON.parse(JSON.stringify(result)),{currentPage:1,itemsPerPage:12});
  assert.deepEqual(JSON.parse(dom.window.localStorage.getItem('limperial_showroom_catalog_page_state')),{page:1,itemsPerPage:12});
 }finally{dom.window.close()}
});
test('rendering is always capped even when legacy callers set -1',()=>{
 assert.match(html,/if \(!SAFE_CATALOG_PAGE_SIZES\.includes\(itemsPerPage\)\)/);
 assert.match(html,/const endIdx = startIdx \+ itemsPerPage/);
 assert.doesNotMatch(html,/itemsPerPage === -1 \? filteredProducts\.length/);
 assert.match(html,/itemsPerPage = SAFE_CATALOG_PAGE_SIZES\.includes\(Number\(num\)\) \? Number\(num\) : 12/);
});
