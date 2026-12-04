/* L'Imperial Showroom release metadata.
   Update this file with: node scripts/bump-app-version.cjs update|monthly
   Date is the date of the released app, not the date someone opens it. */
(function(){
 'use strict';
 const RELEASE = Object.freeze({
  major: 4,
  monthly: 6, // Project month: July 2026 = 1, December 2026 = 6
  update: 14,
  lastUpdated: '2026-12-04'
 });
 const version = 'V'+RELEASE.major+'.'+RELEASE.monthly+'.'+String(RELEASE.update).padStart(2,'0');
 const date = new Date(RELEASE.lastUpdated+'T12:00:00Z');
 const displayDate = new Intl.DateTimeFormat('en-GB',{
  day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'
 }).format(date);
 const metadata = Object.freeze({...RELEASE,version,displayDate});
 window.LImperialAppVersion = metadata;

 // GitHub Pages publishes from this public repository. Read only the latest
 // SUCCESSFUL Pages deployment, not the current clock or an unbuilt commit.
 const DEPLOYMENTS_URL='https://api.github.com/repos/harrisho1234-spec/limperial-showroom/actions/runs?status=success&per_page=40';
 const DEPLOYMENT_TIME_CACHE_KEY='limperial-showroom-pages-deployment-time-'+version;
 const DEPLOYMENT_TIME_CACHE_TTL_MS=6*60*60*1000;
 const TIME_ZONE='Asia/Phnom_Penh';
 function formatPublishedAt(iso){
  const instant=new Date(iso);
  if(!Number.isFinite(instant.getTime()))return null;
  return new Intl.DateTimeFormat('en-GB',{
   day:'2-digit',month:'short',year:'numeric',
   hour:'numeric',minute:'2-digit',hour12:true,timeZone:TIME_ZONE
  }).format(instant);
 }
 function latestPagesDeployment(runs){
  if(!Array.isArray(runs))return null;
  return runs.find(run=>run?.name==='pages build and deployment' &&
   run?.conclusion==='success' && !Number.isNaN(Date.parse(run.updated_at||'')))||null;
 }
 function setUpdatedText(text){
  const updated=document.getElementById('showroom-last-updated');
  const container=document.getElementById('showroom-version-indicator');
  if(updated)updated.textContent=text;
  if(container)container.title="L'Imperial Showroom "+version+' · '+text+' (Cambodia time)';
 }
 async function loadPublishedTime(){
  // Reuse a recent successful lookup on this device. This keeps the GitHub
  // Actions API request out of most normal app openings.
  try{
   const cached=JSON.parse(localStorage.getItem(DEPLOYMENT_TIME_CACHE_KEY)||'null');
   if(cached?.text)setUpdatedText(cached.text);
   const age=Date.now()-Number(cached?.checkedAt||0);
   if(cached?.text&&age>=0&&age<DEPLOYMENT_TIME_CACHE_TTL_MS)return;
  }catch(_){}
  // The fallback retains the last manually recorded release date if offline,
  // GitHub is unavailable, or its public API rate limit has been reached.
  try{
   const response=await fetch(DEPLOYMENTS_URL,{
    headers:{Accept:'application/vnd.github+json'},cache:'no-store'
   });
   if(!response.ok)throw Error('GitHub deployments unavailable');
   const result=await response.json();
   const run=latestPagesDeployment(result?.workflow_runs);
   if(!run)return;
   const formatted=formatPublishedAt(run.updated_at);
   if(formatted){
    const text='Updated '+formatted+' (ICT)';
    setUpdatedText(text);
    try{
     localStorage.setItem(DEPLOYMENT_TIME_CACHE_KEY,JSON.stringify({
      text,checkedAt:Date.now(),updatedAt:run.updated_at
     }));
    }catch(_){}
   }
  }catch(error){
   // Never substitute the visitor's current time for a deployment timestamp.
  }
 }
 // The JSON manifest is served by the SAME successful GitHub Pages deployment
 // as the app; unlike the git main branch, pending/failed builds are not visible.
 const VERSION_CHECK_INTERVAL_MS=5*60*1000;
 const RELEASE_MANIFEST='./release-version.json';
 function compareVersions(candidate,current=version){
  const parse=value=>{
   const m=/^V(\d+)\.(\d+)\.(\d+)$/.exec(String(value||''));
   return m?m.slice(1).map(Number):null;
  };
  const a=parse(candidate),b=parse(current);
  if(!a||!b)return 0;
  for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i]?1:-1;
  return 0;
 }
 function showUpdateAvailable(latest){
  let banner=document.getElementById('showroom-update-available');
  if(!banner){
   banner=document.createElement('aside');
   banner.id='showroom-update-available';
   banner.setAttribute('role','status');
   banner.setAttribute('aria-live','polite');
   banner.style.cssText='position:fixed;bottom:16px;left:12px;right:12px;max-width:390px;margin-left:auto;z-index:100005;background:#33291c;color:#fff4df;border:2px solid #dfb26c;box-shadow:0 9px 25px #0007;border-radius:14px;padding:12px;font:500 13px/1.45 Arial,sans-serif';
   banner.innerHTML='<strong style="color:#f9d995;font-size:14px">Update available</strong>'+
    '<p id="showroom-update-explanation" style="margin:5px 0 10px"></p>'+
    '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">'+
    '<button type="button" id="showroom-update-now" style="background:#dfb26c;color:#21170a;border:0;border-radius:8px;padding:9px 13px;font-weight:700;cursor:pointer">Update Now</button>'+
    '<button type="button" id="showroom-update-later" style="background:transparent;color:#fff4df;border:1px solid #a68c66;border-radius:8px;padding:8px 12px;cursor:pointer">Later</button></div>';
   document.body.appendChild(banner);
   banner.querySelector('#showroom-update-later').addEventListener('click',()=>{
    banner.hidden=true; // Checking again later will re-show if still outdated.
   });
   banner.querySelector('#showroom-update-now').addEventListener('click',async()=>{
    const cartHasItems=(()=>{try{return Array.isArray(cart)&&cart.length>0}catch(_){return false}})();
    const editing=document.querySelector('#share-modal:not(.hidden),#quotation-workspace:not(.hidden),#manual-interest-modal:not(.hidden)');
    const warning='A new Showroom version is available. Refreshing can interrupt unsaved work. Save your quotation first, or confirm you want to save a recoverable local draft and update now.';
    if((cartHasItems||editing)&&!window.confirm(warning))return;
    // Flush draft synchronously before navigation; never erase the cart or drafts.
    try{
     const saved=window.ShowroomPhase1?.flushDraft?.();
     if(saved===false || ((cartHasItems||editing) && !window.ShowroomPhase1?.flushDraft)){
      window.alert('Could not safely save a local draft. Save your quotation before updating.');
      return;
     }
    }catch(err){
     window.alert('Could not save the local draft. Save your work before updating.');
     return;
    }
    try{await navigator.serviceWorker?.getRegistration?.().then(r=>r?.update())}catch(_){}
    window.location.reload();
   });
  }
  banner.querySelector('#showroom-update-explanation').textContent=
   'You are using '+version+'. '+latest+' is published. Refresh to load the improvements.';
  banner.hidden=false;
 }
 async function checkForUpdates(){
  if(typeof navigator!=='undefined'&&navigator.onLine===false)return null;
  try{
   const url=new URL(RELEASE_MANIFEST,document.baseURI);
   url.searchParams.set('check',String(Date.now()));
   const response=await fetch(url.href,{cache:'no-store',headers:{Accept:'application/json'}});
   if(!response.ok)return null;
   const manifest=await response.json();
   if(typeof manifest?.version!=='string')return null;
   if(compareVersions(manifest.version,version)>0){
    showUpdateAvailable(manifest.version);
    return manifest.version;
   }
  }catch(_){ /* Offline or unavailable: no false update warning. */ }
  return null;
 }
 function startVersionMonitor(){
  checkForUpdates();
  window.setInterval(checkForUpdates,VERSION_CHECK_INTERVAL_MS);
  document.addEventListener('visibilitychange',()=>{
   if(!document.hidden)checkForUpdates();
  });
 }
 window.LImperialVersionChecker=Object.freeze({compareVersions,checkForUpdates});
 function renderAppVersion(){
  const number=document.getElementById('showroom-app-version');
  if(number)number.textContent=version;
  setUpdatedText('Last release '+displayDate);
  document.title="L'Imperial Showroom "+version;
  loadPublishedTime();
  startVersionMonitor();
 }
 window.LImperialDeploymentMetadata=Object.freeze({
  formatPublishedAt,latestPagesDeployment
 });
 if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded',renderAppVersion,{once:true});
 }else renderAppVersion();
})();
