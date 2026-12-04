/* Decorative effects: isolated from catalog, pricing and quotation state. */
(function () {
  'use strict';
  const TABLE = 'showroom_effect_settings';
  const SESSION_KEY = 'limperial-seasonal-opening-shown';
  const DEVICE_EFFECTS_KEY = 'limperial-showroom-device-seasonal-effects';
  const defaults = Object.freeze({enabled:true, effect:'snow', duration:8, automatic:true});
  function normalize(row) {
    return {enabled:row?.enabled === true, automatic:row?.automatic === true,
      effect:['snow','gold','petals','none'].includes(row?.effect) ? row.effect : 'none',
      duration:[5,8,15,0].includes(row?.duration) ? row.duration : 8,
      revision:Number.isInteger(row?.revision) ? row.revision : 0};
  }
  function effectFor(settings, date = new Date()) {
    if (!settings.enabled) return 'none';
    if (!settings.automatic) return settings.effect;
    const parts = new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Phnom_Penh',month:'2-digit',day:'2-digit'}).formatToParts(date);
    const month = Number(parts.find(p=>p.type==='month').value);
    const day = Number(parts.find(p=>p.type==='day').value);
    if (month === 12) return 'snow';
    if (month === 1 && day <= 3) return 'gold';
    if (month === 4 && day >= 13 && day <= 16) return 'petals';
    return 'none';
  }
  if (typeof module !== 'undefined' && module.exports) {module.exports={defaults,normalize,effectFor};return;}
  let client, settings, loaded=false, management=false, roleAllowed=false, authEpoch=0, dataEpoch=0;
  let layer=null, stopTimer=null, played=false, loading=null, runningKey='', dialog, opener;
  // This choice is local to the device, never written to shared schedules.
  let deviceEffectsEnabled=true;
  try { deviceEffectsEnabled=window.localStorage.getItem(DEVICE_EFFECTS_KEY)!=='off'; } catch (_) {}
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const $ = id=>document.getElementById(id);
  function stop() {clearTimeout(stopTimer);stopTimer=null;layer?.remove();layer=null;runningKey='';}
  function syncDeviceButton() {
    const button=$('showroom-seasonal-effects-toggle');
    if(!button)return;
    button.setAttribute('aria-pressed',String(deviceEffectsEnabled));
    button.setAttribute('aria-label',deviceEffectsEnabled?'Turn off seasonal animations on this device':'Turn on seasonal animations on this device');
    button.title=deviceEffectsEnabled?'Seasonal effects: On (this device)':'Seasonal effects: Off (this device)';
    button.classList.toggle('opacity-50',!deviceEffectsEnabled);
    button.classList.toggle('text-luxury-muted',!deviceEffectsEnabled);
    button.classList.toggle('text-luxury-gold',deviceEffectsEnabled);
  }
  function setDeviceEffectsEnabled(value) {
    deviceEffectsEnabled=!!value;
    try { window.localStorage.setItem(DEVICE_EFFECTS_KEY,deviceEffectsEnabled?'on':'off'); } catch (_) {}
    syncDeviceButton();
    if(!deviceEffectsEnabled)stop();
    else reconcile();
  }
  function hasPlayed() {try{return played || sessionStorage.getItem(SESSION_KEY)==='1';}catch{return played;}}
  function remember() {played=true;try{sessionStorage.setItem(SESSION_KEY,'1');}catch{/* Memory fallback for restricted storage. */}}
  function reconcile() {
    const chosen=window.SeasonalScheduler?.selected();
    const duration=settings?.automatic ? chosen?.duration : settings?.duration;
    const style=settings?.automatic ? (chosen?.style || 'elegant') : 'elegant';
    const effect=loaded && settings.enabled ? (settings.automatic ? chosen?.effect || 'none' : settings.effect) : 'none';
    if (!deviceEffectsEnabled || !loaded || !window.LImperialShowroomAuth?.allowed || motion.matches || document.hidden || effect==='none') {stop();return;}
    const key=effect+':'+style+':'+duration+':'+(chosen?.id || 'manual');
    if (layer && runningKey===key) return;
    stop();
    if (duration!==0 && hasPlayed()) return;
    layer=document.createElement('div');layer.id='seasonal-effects-layer';layer.dataset.effect=effect;
    layer.dataset.style=['subtle','elegant','festive'].includes(style)?style:'elegant';
    layer.setAttribute('aria-hidden','true');
    // Respect older hardware, but keep each intensity visually distinct.
    const slowDevice=(navigator.hardwareConcurrency>0 && navigator.hardwareConcurrency<=4);
    const styleName=layer.dataset.style;
    if (effect==='fireworks') {
      // A firework is a radial burst, not a drifting dot. A few independently
      // staggered bursts are far more recognizable than dozens of tiny dots.
      const bursts=({subtle:1,elegant:2,festive:3})[styleName];
      const spokes=slowDevice?8:12;
      const count=slowDevice?Math.min(bursts,2):bursts;
      for(let b=0;b<count;b++){
        const burst=document.createElement('div');
        burst.className='se-firework-burst';
        burst.style.left=(b%2===0?18:79)+(b===2?28:0)+'%';
        burst.style.top=(b%2===0?25:38)+(b===2?8:0)+'%';
        burst.style.setProperty('--burst-delay',(-b*1.8)+'s');
        const radius=({subtle:34,elegant:58,festive:88})[styleName];
        for(let i=0;i<spokes;i++){
          const spark=document.createElement('i');
          const angle=2*Math.PI*i/spokes;
          spark.style.setProperty('--dx',Math.round(Math.cos(angle)*radius)+'px');
          spark.style.setProperty('--dy',Math.round(Math.sin(angle)*radius)+'px');
          spark.style.setProperty('--spark-delay',(-b*1.8)+'s');
          burst.appendChild(spark);
        }
        layer.appendChild(burst);
      }
    }else{
      const counts={subtle:7,elegant:17,festive:30};
      const continuousCounts={subtle:5,elegant:11,festive:18};
      const requested=(duration===0?continuousCounts:counts)[styleName];
      const count=slowDevice?Math.min(requested,({subtle:5,elegant:9,festive:14})[styleName]):requested;
      for(let i=0;i<count;i++){
        const particle=document.createElement('i');
        const size=(effect==='lanterns'?12:3)+(Math.random()*(effect==='lanterns'?7:4));
        const scale=({subtle:.7,elegant:1,festive:1.35})[styleName];
        particle.style.cssText='left:'+(Math.random()*100)+'%;--drift:'+(-30+Math.random()*60)+'px;--fall:'+(6+Math.random()*6)+'s;--delay:'+(-Math.random()*12)+'s;--size:'+(size*scale)+'px';
        layer.appendChild(particle);
      }
    }
    document.body.appendChild(layer);runningKey=key;remember();
    if(duration!==0)stopTimer=setTimeout(stop,duration*1000);
  }
  async function refresh() {
    if(!client)return;
    if(loading){await loading;return refresh();}
    const epoch=dataEpoch;
    loading=(async()=>{
      try {
        const result=await client.from(TABLE).select('*').eq('id','default').single();
        if(epoch!==dataEpoch)return;
        if(result.error || !result.data)throw Error('Shared effects settings are unavailable.');
        await window.SeasonalScheduler?.refresh();
        if(epoch!==dataEpoch)return;
        settings=normalize(result.data);loaded=true;reconcile();
      }catch{if(epoch===dataEpoch){loaded=false;window.SeasonalScheduler?.clear();stop();}}
    })();
    try{await loading;}finally{loading=null;}
  }
  async function canEdit() {
    if(!management || !client)return false;
    try {
      const {data,error}=await client.rpc('current_app_role');
      return management && !error && ['admin','super_admin'].includes(data);
    } catch {return false;}
  }
  async function setManagement(on) {
    management=!!on;roleAllowed=false;const epoch=++authEpoch;
    const button=$('seasonal-effects-manage-button');if(button)button.hidden=true;
    if(!management)close();
    try{const allowed=await canEdit();if(epoch!==authEpoch)return;roleAllowed=allowed;}catch{roleAllowed=false;}
    if(button)button.hidden=!roleAllowed;
    if(!roleAllowed)close();
  }
  function close(){if(dialog?.open){dialog.close();opener?.focus();}}
  async function open() {
    if(!await canEdit())return;
    await refresh();
    if(!await canEdit())return;
    opener=document.activeElement;
    $('se-status').textContent=loaded?'':'Shared settings could not be loaded. Close and retry.';
    const value=settings || defaults;
    $('se-enabled').checked=value.enabled;$('se-auto').checked=value.automatic;
    $('se-effect').value=value.effect;$('se-duration').value=String(value.duration);
    $('se-effect').disabled=value.automatic;$('se-save').disabled=!loaded;
    $('se-manual-options').hidden=value.automatic;
    $('se-advanced').open=!value.automatic;
    $('se-mode-summary').textContent=value.automatic?'Schedules are controlling animations.':'Manual override is active — schedules are paused.';
    $('se-mode-summary').dataset.mode=value.automatic?'scheduled':'manual';
    dialog.dataset.revision=String(value.revision);window.SeasonalScheduler?.open();dialog.showModal();
  }
  async function save(event) {
    event.preventDefault();const button=$('se-save');button.disabled=true;
    const status=$('se-status');status.textContent='Saving…';
    try {
      if(!await canEdit())throw Error('Only Admin and Super Admin can change seasonal effects.');
      const payload={enabled:$('se-enabled').checked, automatic:$('se-auto').checked,
        effect:$('se-effect').value, duration:Number($('se-duration').value)};
      const result=await client.from(TABLE).update(payload).eq('id','default').eq('revision',Number(dialog.dataset.revision)).select('*').single();
      if(result.error || !result.data)throw Error('Not saved. Settings may have changed on another device, or access is unavailable. Close and reopen to reload.');
      settings=normalize(result.data);loaded=true;dialog.dataset.revision=String(settings.revision);
      reconcile();$('se-mode-summary').textContent=settings.automatic?'Schedules are controlling animations.':'Manual override is active — schedules are paused.';
      $('se-mode-summary').dataset.mode=settings.automatic?'scheduled':'manual';
      status.textContent='Saved for all staff. Other open devices refresh within one minute.';
    }catch(error){status.textContent=error.message;}
    finally{button.disabled=false;}
  }
  function init(sharedClient) {
    if(client || !sharedClient)return;client=sharedClient;
    syncDeviceButton();
    $('showroom-seasonal-effects-toggle')?.addEventListener('click',()=>setDeviceEffectsEnabled(!deviceEffectsEnabled));
    const actions=$('showroom-management-actions');
    if(actions){
      const button=document.createElement('button');button.id='seasonal-effects-manage-button';button.type='button';button.hidden=true;
      button.className='rounded-xl border border-luxury-gold/30 px-3 py-2 text-xs font-bold text-luxury-gold';button.textContent='Seasonal Effects';button.addEventListener('click',open);actions.appendChild(button);
    }
    dialog=document.createElement('dialog');dialog.id='seasonal-effects-dialog';dialog.setAttribute('aria-labelledby','se-title');
    dialog.innerHTML='<div class="se-dialog-heading"><h2 id="se-title">Seasonal Effects</h2><button type="button" id="se-close" aria-label="Close seasonal settings">✕</button></div>'+
      '<form id="se-form"><label class="ss-checkbox"><input type="checkbox" id="se-enabled"> Enable seasonal effects for staff</label>'+
      '<p id="se-mode-summary" role="status" aria-live="polite">Schedules are controlling animations.</p>'+
      '<div class="se-actions"><button type="submit" id="se-save">Save settings</button></div>'+
      '<p id="se-status" role="status" aria-live="polite"></p>'+
      '<details id="se-advanced"><summary>Advanced settings / Manual override</summary>'+
      '<label class="ss-checkbox"><input type="checkbox" id="se-auto"> Follow schedules (turn off for manual effect)</label>'+
      '<div id="se-manual-options"><label for="se-effect">Manual effect</label><select id="se-effect"><option value="snow">Snowfall</option><option value="gold">Golden particles</option><option value="petals">Flower petals</option><option value="none">None</option></select>'+
      '<label for="se-duration">Duration</label><select id="se-duration"><option value="5">5 seconds</option><option value="8">8 seconds</option><option value="15">15 seconds</option><option value="0">Continuous</option></select></div>'+
      '<p>When manual override is active, scheduled effects are paused for everyone.</p></details></form>';
    document.body.appendChild(dialog);window.SeasonalScheduler?.init(client,dialog,canEdit,refresh);$('se-close').addEventListener('click',close);$('se-form').addEventListener('submit',save);
    $('se-auto').addEventListener('change',()=>{const automatic=$('se-auto').checked;
      $('se-effect').disabled=automatic;
      $('se-manual-options').hidden=automatic;
    });
    document.addEventListener('showroom:employee-authorized',()=>{refresh().then(reconcile);});
    document.addEventListener('showroom:employee-signed-out',()=>{dataEpoch++;loaded=false;window.SeasonalScheduler?.clear();stop();close();setManagement(false);});
    motion.addEventListener('change',reconcile);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else refresh().then(reconcile);});
    window.addEventListener('online',refresh);window.addEventListener('pagehide',stop);
    client.auth.onAuthStateChange(()=>{dataEpoch++;loaded=false;window.SeasonalScheduler?.clear();stop();setTimeout(()=>{setManagement(management);refresh();},0);});
    setInterval(()=>{if(!document.hidden)refresh().then(reconcile);},60000);
    refresh();
  }
  window.SeasonalEffects={init,setManagement,refresh,setDeviceEffectsEnabled,get deviceEffectsEnabled(){return deviceEffectsEnabled;}};
})();
