const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
function releaseMetadata(){
 const s=read('app-version.js');
 const readField=(name,regex)=>{
  const match=s.match(regex);
  assert.ok(match,'Missing release field '+name);
  return match[1];
 };
 const major=Number(readField('major',/\bmajor:\s*(\d+)/));
 const monthly=Number(readField('monthly',/\bmonthly:\s*(\d+)/));
 const update=Number(readField('update',/\bupdate:\s*(\d+)/));
 const lastUpdated=readField('lastUpdated',/\blastUpdated:\s*'(\d{4}-\d{2}-\d{2})'/);
 return {major,monthly,update,lastUpdated,version:'V'+major+'.'+monthly+'.'+String(update).padStart(2,'0')};
}

test('header displays latest successful Pages deployment date and time in Cambodia timezone',async()=>{
 const page=read('index.html');
 const script=read('app-version.js');
 const meta=releaseMetadata();
 assert.match(page,/<header[\s\S]*id="showroom-version-indicator"[\s\S]*<\/header>/);
 assert.ok(page.includes('app-version.js?v='+meta.version));
 const dom=new JSDOM('<html><head><title>Limperial V4</title></head><body><div id="showroom-version-indicator"><span id="showroom-app-version"></span><span id="showroom-last-updated"></span></div></body></html>',{
  url:'https://showroom.test/',runScripts:'outside-only'
 });
 try{
  let requested='';
  dom.window.fetch=async uri=>{
   if(String(uri).includes('api.github.com'))requested=String(uri);
   return {ok:true,json:async()=>({workflow_runs:[
    {name:'QR label manager compatibility tests',conclusion:'success',updated_at:'2026-12-01T20:00:00Z'},
    {name:'pages build and deployment',conclusion:'success',updated_at:'2026-12-01T08:45:00Z'}
   ]})};
  };
  dom.window.eval(script);
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  await new Promise(resolve=>setImmediate(resolve));
  const v=dom.window.LImperialAppVersion;
  assert.equal(v.version,meta.version);
  assert.equal(v.lastUpdated,meta.lastUpdated);
  assert.match(requested,/actions\/runs\?status=success/);
  assert.equal(dom.window.document.getElementById('showroom-app-version').textContent,meta.version);
  assert.equal(dom.window.document.getElementById('showroom-last-updated').textContent,
   'Updated 01 Dec 2026, 3:45 pm (ICT)');
  assert.ok(dom.window.document.title.includes(meta.version));
 }finally{dom.window.close()}
});
test('fallback never fabricates publish time from the visitor clock',async()=>{
 const dom=new JSDOM('<html><head></head><body><span id="showroom-app-version"></span><span id="showroom-last-updated"></span><div id="showroom-version-indicator"></div></body></html>',{
  url:'https://showroom.test/',runScripts:'outside-only'
 });
 try{
  dom.window.fetch=async()=>{throw Error('offline')};
  dom.window.eval(read('app-version.js'));
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(dom.window.document.getElementById('showroom-last-updated').textContent,
   /^Last release \d{2} [A-Za-z]{3} \d{4}$/);
 }finally{dom.window.close()}
});

test('project month 6 in December and historical development footer',()=>{
 const meta=releaseMetadata();
 const page=read('index.html');
 const css=read('showroom-readability.css');
 const sw=read('sw.js');
 assert.equal(meta.version,'V4.6.21');
 assert.equal(meta.lastUpdated,'2026-12-05');
 assert.doesNotMatch(page,/id="showroom-release-year"/);
 assert.match(page,/id="showroom-development-footer"/);
 assert.match(page,/Development started 21 July 2026/);
 assert.ok(page.includes('showroom-readability.css?v=20261202-fixed-footer1'));
 assert.ok(sw.includes('showroom-readability.css?v=20261202-fixed-footer1'));
 assert.match(css,/#showroom-development-footer/);
});

test('bottom development credit is fixed, slim and does not reserve a second desktop row',()=>{
 const css=read('showroom-readability.css');
 const html=read('index.html');
 assert.match(html,/id="showroom-development-footer"/);
 assert.ok(css.includes('position: fixed;'));
 assert.ok(css.includes('height: calc(20px + env(safe-area-inset-bottom, 0px))'));
 assert.ok(css.includes('padding-bottom: calc(24px + env(safe-area-inset-bottom, 0px))'));
 assert.ok(css.includes('height: auto !important;'));
 assert.doesNotMatch(css,/height: calc\\(100vh - 90px\\)/);
 assert.match(css,/@media print/);
});

test('Price Reference button is legible against header in desktop and mobile',()=>{
 const css=read('unified-price-reference.css');
 const html=read('index.html');
 assert.ok(html.includes('unified-price-reference.css?v=20261202-high-contrast1'));
 assert.ok(css.includes('#main-app > header #unified-price-reference-button'));
 assert.ok(css.includes('background: #e7b95f !important'));
 assert.ok(css.includes('color: #201708 !important'));
 assert.ok(css.includes('opacity: 1 !important'));
 assert.ok(css.includes('@media(max-width:600px)'));
});

test('V4 remains fixed and offline asset versions match the central release',()=>{
 const meta=releaseMetadata();
 const source=read('app-version.js');
 const sw=read('sw.js');
 const html=read('index.html');
 assert.equal(meta.major,4);
 assert.ok(meta.monthly>=1&&meta.update>=1);
 assert.match(meta.lastUpdated,/^\d{4}-\d{2}-\d{2}$/);
 assert.ok(sw.includes('./app-version.js?v='+meta.version));
 assert.match(sw,/const CACHE_NAME = 'limperial-v4-app-[^']+'/);
 assert.ok(html.includes('app-version.js?v='+meta.version));
 assert.doesNotMatch(source,/Date\\.now\\(\\).*update/);
 assert.ok(source.includes('VERSION_CHECK_INTERVAL_MS=5*60*1000'));
});

test('update and monthly release previews increment correctly without modifying files',()=>{
 const meta=releaseMetadata();
 const watched=['app-version.js','index.html','sw.js','release-version.json'];
 const originals=watched.map(read);
 const date=meta.lastUpdated;
 const nextCalendarMonth=new Date(date+'T12:00:00Z');
 nextCalendarMonth.setUTCMonth(nextCalendarMonth.getUTCMonth()+1,1);
 const followingDate=nextCalendarMonth.toISOString().slice(0,10);
 const nextMonth=meta.monthly+1;
 const run=(kind,releaseDate)=>execFileSync(process.execPath,
  ['scripts/bump-app-version.cjs',kind,'--date',releaseDate,'--dry-run'],
  {cwd:root,encoding:'utf8'});
 const nextUpdate='V4.'+meta.monthly+'.'+String(meta.update+1).padStart(2,'0');
 const nextMonthly='V4.'+nextMonth+'.01';
 assert.ok(run('update',date).includes(meta.version+' → '+nextUpdate+' | Last updated '+date+' | dry run'));
 assert.ok(run('monthly',followingDate).includes(meta.version+' → '+nextMonthly+' | Last updated '+followingDate+' | dry run'));
 assert.equal(meta.monthly,6,'July 2026 begins project-month count at one');
 assert.equal(meta.update,21,'December meaningful release iteration is twenty-one');
 assert.equal(nextMonth,7,'January 2027 continues to month seven, not reset');
 assert.deepEqual(watched.map(read),originals,'dry run never writes app files');
});

test('new version checker compares project-month releases and uses uncached same-origin manifest',async()=>{
 const script=read('app-version.js');
 const sw=read('sw.js');
 const manifest=JSON.parse(read('release-version.json'));
 const meta=releaseMetadata();
 assert.equal(manifest.version,meta.version);
 assert.equal(manifest.lastUpdated,meta.lastUpdated);
 assert.ok(script.includes('release-version.json'));
 assert.match(script,/cache:'no-store'/);
 assert.ok(script.includes('setInterval(checkForUpdates,VERSION_CHECK_INTERVAL_MS)'));
 assert.match(script,/visibilitychange/);
 assert.match(script,/showroom-update-now/);
 assert.ok(script.includes('ShowroomPhase1?.flushDraft'));
 assert.ok(sw.includes('release-version.json'));
 const dom=new JSDOM('<html><head></head><body><span id="showroom-app-version"></span><span id="showroom-last-updated"></span><div id="showroom-version-indicator"></div></body></html>',{url:'https://showroom.test/',runScripts:'outside-only'});
 try{
  dom.window.fetch=async()=>({ok:true,json:async()=>({version:'V4.7.01',major:4,monthly:7,update:1})});
  dom.window.eval(script);
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  const cmp=dom.window.LImperialVersionChecker.compareVersions;
  assert.equal(cmp('V4.7.01','V4.6.06'),1);
  assert.equal(cmp('V4.6.05','V4.6.06'),-1);
  assert.equal(cmp('V4.6.06','V4.6.06'),0);
  assert.equal(cmp('invalid','V4.6.06'),0);
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(dom.window.document.getElementById('showroom-update-available').textContent,/V4.7.01/);
 }finally{dom.window.close()}
});
