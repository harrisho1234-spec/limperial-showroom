/* L'Imperial Showroom release metadata.
   Update this file with: node scripts/bump-app-version.cjs update|monthly
   Date is the date of the released app, not the date someone opens it. */
(function(){
 'use strict';
 const RELEASE = Object.freeze({
  major: 4,
  monthly: 6, // Project month: July 2026 = 1, December 2026 = 6
  update: 1,
  lastUpdated: '2026-12-02'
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
   if(formatted)setUpdatedText('Published '+formatted+' (ICT)');
  }catch(error){
   // Never substitute the visitor's current time for a deployment timestamp.
  }
 }
 function renderAppVersion(){
  const number=document.getElementById('showroom-app-version');
  const releaseYear=document.getElementById('showroom-release-year');
  if(number)number.textContent=version;
  if(releaseYear)releaseYear.textContent=RELEASE.lastUpdated.slice(0,4);
  setUpdatedText('Last release '+displayDate);
  document.title="L'Imperial Showroom "+version;
  loadPublishedTime();
 }
 window.LImperialDeploymentMetadata=Object.freeze({
  formatPublishedAt,latestPagesDeployment
 });
 if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded',renderAppVersion,{once:true});
 }else renderAppVersion();
})();
