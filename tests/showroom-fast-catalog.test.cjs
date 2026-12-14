const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const script = html.slice(html.indexOf('        let showroomBootStarted'), html.indexOf('        function getLocalCreatedSets'));
assert(script.includes('async function refreshShowroomCatalog'));
for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!m[1].includes('src=') && m[2].trim()) new vm.Script(m[2]);
}
function run({saved,online=true,csv='records',denied=false}) {
    let requests=0,finish,reads=0;
    const rendered=[],frames=[],events={},status={},pill={title:''};
    const classes={contains:()=>false,add(){},remove(){}};
    const storage=new Map(saved===undefined?[]:[['limperial_inventory',saved]]);
    const context={
        window:{LImperialShowroomAuth:{allowed:false},dispatchEvent(){}},
        document:{body:{classList:classes},addEventListener:(name,fn)=>{events[name]=fn;},getElementById:id=>id==='status-text'?status:id==='sync-status'?pill:null},
        localStorage:{getItem:k=>{reads++;return storage.get(k)||null;},setItem:(k,v)=>storage.set(k,v)},
        requestAnimationFrame:fn=>frames.push(fn), setTimeout, clearTimeout, AbortController, Event,
        navigator:{onLine:online}, console:{warn(){},error(){}},
        SHEET_CSV_URL:'https://example.test/catalog.csv',
        fetch:()=>{requests++;return new Promise(resolve=>{finish=()=>resolve({ok:true,text:async()=>csv});});},
        Papa:{parse:()=>({data:[{code:'fresh'}]})},
        products:[], productLayoutMode:'grid',
        loadFallbackProducts:()=>[{code:'limited'}],
        ensureUniqueProductIds:rows=>rows,
        getLocalCreatedSets:()=>[],
        executeSearchFilter:()=>rendered.push(Array.from(context.products,p=>p.code)),
        mapAndCleanCSVData:rows=>rows,
        handleSearchFilter:()=>rendered.push(Array.from(context.products,p=>p.code)),
        isShowroomAuthorized:()=>!denied,
        keyMaterialRows:[],
        ...Object.fromEntries(['applyCreatedSetsToProducts','initSafeBackdropClose','renderClassFilters','renderSubclassFilters','renderBrandFilters','renderLocationFilters','renderKeyMaterialFilters','setProductLayoutMode','updateMobileFilterBadge','loadCreatedSets','showNotification'].map(k=>[k,()=>{}]))
    };
    vm.createContext(context);
    vm.runInContext(script+'\n applyKeyMaterialToProducts = () => {}; fetchKeyMaterialData = () => {};',context);
    return {context,status,rendered,storage,requests:()=>requests,reads:()=>reads,
        authorize(){if(!denied){context.window.LImperialShowroomAuth.allowed=true;events['showroom:employee-authorized']();}},
        async paint(){frames.splice(0).forEach(fn=>fn());await new Promise(r=>setTimeout(r,8));},
        finish:()=>finish()
    };
}
(async()=>{
    const cached=JSON.stringify([{code:'saved'}]);
    const slow=run({saved:cached});
    assert.equal(slow.requests(),0);assert.equal(slow.reads(),0);
    slow.authorize();
    assert.deepEqual(slow.rendered,[['saved']]);
    assert.match(slow.status.textContent,/Saved catalog.*syncing/);
    assert.equal(slow.requests(),0);
    await slow.paint();
    const one=slow.context.fetchSheetData();
    assert.equal(slow.context.fetchSheetData(),one);
    assert.equal(slow.requests(),1);
    slow.finish(); await one;
    assert.deepEqual(slow.rendered.at(-1),['fresh']);
    assert.equal(slow.status.textContent,'Synced');

    const offline=run({saved:cached,online:false}); offline.authorize();await offline.paint();
    assert.deepEqual(offline.rendered,[['saved']]);assert.equal(offline.requests(),0);
    assert.match(offline.status.textContent,/Offline.*saved catalog/);

    const denied=run({saved:cached,denied:true}); denied.authorize();await denied.paint();
    assert.equal(denied.reads(),0);assert.equal(denied.requests(),0);assert.deepEqual(denied.rendered,[]);

    const invalid=run({saved:cached,csv:'<html>Error</html>'});invalid.authorize();await invalid.paint();
    const bad=invalid.context.fetchSheetData();invalid.finish();await bad;
    assert.deepEqual(invalid.rendered,[['saved']]);
    assert.equal(invalid.storage.get('limperial_inventory'),cached);
    assert.match(invalid.status.textContent,/not synced/);

    const cold=run({saved:'{}'});cold.authorize();
    assert.deepEqual(cold.rendered,[['limited']]);
    await cold.paint();const first=cold.context.fetchSheetData();cold.finish();await first;
    assert.deepEqual(cold.rendered.at(-1),['fresh']);
    assert.match(html,/<img loading="lazy" decoding="async" src="\$\{directImg\}" alt="\$\{item.itemName\}"/);
    console.log('Showroom catalog startup tests passed (slow sync, offline, denied, invalid response, cold start, lazy images).');
})().catch(error=>{console.error(error);process.exitCode=1;});
