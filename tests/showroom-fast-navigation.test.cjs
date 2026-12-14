// Test the actual service-worker fetch handler with deterministic network delays.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sw = fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
const origin = 'https://example.test';
function setup({saved, network}) {
    const handlers = {};
    const writes = [];
    vm.runInNewContext(sw, {
        self: { location:{origin}, addEventListener:(name,fn)=>{handlers[name]=fn;} },
        fetch:network, URL, Response,
        setTimeout:(fn)=>setTimeout(fn,5), clearTimeout,
        caches:{open:async()=>({
            match:async req=>saved ? new Response('saved shell') : undefined,
            put:async(req,response)=>writes.push(await response.text())
        })}
    });
    return {writes, get(url=origin+'/showroom/', mode='navigate') {
        let response, completed;
        handlers.fetch({
            request:{url,mode,method:'GET',destination:mode==='navigate'?'document':''},
            respondWith:value=>{response=value;}, waitUntil:value=>{completed=value;}
        });
        return {response,completed};
    }};
}
(async()=>{
    const warm=setup({saved:true,network:async()=>new Response('new shell')});
    const quick=warm.get();
    assert.equal(await (await quick.response).text(),'new shell');
    await quick.completed;
    assert.deepEqual(warm.writes,['new shell']);

    let resume;
    const slow=setup({saved:true,network:()=>new Promise(resolve=>{resume=resolve;})});
    const late=slow.get();
    assert.equal(await (await late.response).text(),'saved shell');
    resume(new Response('new shell'));
    await late.completed;
    assert.deepEqual(slow.writes,['new shell']);

    let resumeCold;
    const cold=setup({saved:false,network:()=>new Promise(resolve=>{resumeCold=resolve;})});
    const first=cold.get();
    setTimeout(()=>resumeCold(new Response('first visit')),12);
    assert.equal(await (await first.response).text(),'first visit');

    const offline=setup({saved:true,network:async()=>{throw Error('offline');}});
    assert.equal(await (await offline.get().response).text(),'saved shell');
    const error=setup({saved:true,network:async()=>new Response('error',{status:503})});
    assert.equal(await (await error.get().response).text(),'saved shell');
    const protectedRequests=setup({saved:true,network:async()=>{throw Error('must bypass worker');}});
    for(const url of [
        'https://project.supabase.co/rest/v1/private_prices',
        'https://docs.google.com/spreadsheets/d/example',
        origin+'/release-version.json',
        origin+'/assets/price-reference/deluxe-arte.json',
    ]) assert.equal(protectedRequests.get(url,'cors').response,undefined,url);
    console.log('Showroom navigation tests passed (online, slow, cold, offline, error, and protected routes).');
})().catch(error=>{console.error(error); process.exitCode=1;});
