(function(root){
  'use strict';
  const TABLE='showroom_effect_schedules';
  const managementRoles=['admin','super_admin','manager','marketing','marketing_manager'];
  function localDay(date=new Date()) {
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Phnom_Penh',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
    return ['year','month','day'].map(type=>parts.find(p=>p.type===type).value).join('-');
  }
  function validDay(value) {
    return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value>='2000-01-01' &&
      !Number.isNaN(Date.parse(value+'T00:00:00Z')) && new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
  }
  function validSchedule(row) {
    return !!row && validDay(row.start_date) && validDay(row.end_date) && row.start_date<=row.end_date &&
      ['snow','gold','petals','fireworks','lanterns','none'].includes(row.effect) &&
      ['subtle','elegant','festive'].includes(row.style ?? 'elegant') && [0,5,8,15].includes(row.duration) &&
      ['all','management'].includes(row.audience) && typeof row.enabled==='boolean' &&
      Number.isInteger(row.priority) && row.priority>=0 && row.priority<=100;
  }
  function selectSchedule(rows,date=new Date(),role=null) {
    const day=localDay(date);
    return rows.filter(row=>validSchedule(row) && row.enabled && row.start_date<=day && row.end_date>=day &&
      (row.audience==='all' || managementRoles.includes(role)))
      .sort((a,b)=>b.priority-a.priority || b.start_date.localeCompare(a.start_date) || String(a.id).localeCompare(String(b.id)))[0] || null;
  }
  if(typeof module!=='undefined' && module.exports){module.exports={localDay,validSchedule,selectSchedule};return;}
  let client,rows=[],loaded=false,role=null,editing=null,busy=false,canEdit,refreshEffects,epoch=0;
  const $=id=>document.getElementById(id);
  async function refresh(){
    const generation=epoch;
    try {
      const [result,roleResult]=await Promise.all([client.from(TABLE).select('*').order('id'),Promise.resolve(client.rpc('current_app_role')).catch(()=>({error:true}))]);
      if(generation!==epoch)return;
      role=roleResult.error?null:roleResult.data;
      if(result.error || !Array.isArray(result.data))throw Error('Unavailable');
      rows=result.data;loaded=true;
    }catch{if(generation===epoch){rows=[];loaded=false;role=null;}}
  }
  function clear(){epoch++;rows=[];loaded=false;role=null;}
  function selected(){return loaded?selectSchedule(rows,new Date(),role):null;}
  function render(){
    const list=$('ss-list');list.replaceChildren();
    for(const row of [...rows].sort((a,b)=>a.start_date.localeCompare(b.start_date)||a.id.localeCompare(b.id))){
      const item=document.createElement('div');item.className='ss-row';
      const label=document.createElement('p');
      const names={snow:'❄ Snowfall',gold:'✨ Golden sparkles',petals:'🌸 Flower petals',fireworks:'🎆 Elegant fireworks',lanterns:'🏮 Floating lanterns',none:'No animation'};
      label.textContent=(names[row.effect]||row.effect)+' · '+row.start_date+' to '+row.end_date+' · '+(row.style || 'elegant').replace(/^./,c=>c.toUpperCase())+' · '+(row.duration===0?'Continuous':row.duration+'s')+' · '+(row.audience==='all'?'All staff':'Management')+' · '+(row.enabled?'On':'Off');
      item.appendChild(label);
      for(const [text,action] of [['Edit',()=>edit(row)],[row.enabled?'Disable':'Enable',()=>mutate('toggle',row)],['Delete',()=>{if(root.confirm('Delete this schedule?'))mutate('delete',row);}]]){
        const button=document.createElement('button');button.type='button';button.textContent=text;button.disabled=busy;button.addEventListener('click',action);item.appendChild(button);
      }
      list.appendChild(item);
    }
    if(!rows.length)list.textContent=loaded?'No schedules. Scheduled mode shows no effect.':'Schedules unavailable. Close and reopen to retry.';
    $('ss-save').disabled=busy || !loaded;$('ss-new').disabled=busy || !loaded;
    $('ss-cancel').disabled=busy;
    for(const el of $('ss-form').elements)el.disabled=busy || !loaded;
  }
  function edit(row){
    editing=row?{...row}:null;
    const value=row || {effect:'snow',start_date:localDay(),end_date:localDay(),duration:8,style:'elegant',audience:'all',enabled:true,priority:0};
    for(const field of ['effect','start_date','end_date','duration','audience','priority'])$('ss-'+field).value=String(value[field]);
    $('ss-style').value=value.style || 'elegant';
    $('ss-enabled').checked=value.enabled;$('ss-heading').textContent=row?'Edit schedule':'New schedule';
    $('ss-form').hidden=false;
    $('ss-form').scrollIntoView?.({block:'nearest',behavior:'smooth'});
  }
  async function mutate(action,row,payload){
    if(busy)return;busy=true;render();$('ss-status').textContent='Saving…';
    try{
      if(!loaded || !await canEdit())throw Error('Only Admin and Super Admin in Management Mode can change schedules.');
      let query=client.from(TABLE);
      if(action==='create')query=query.insert(payload);
      else {
        query=action==='delete'?query.delete():query.update(action==='toggle'?{enabled:!row.enabled}:payload);
        query=query.eq('id',row.id).eq('revision',row.revision);
      }
      const result=await query.select('*').single();
      if(result.error || !result.data)throw Error('Not saved. This schedule may have changed or been deleted on another device. Close and reopen to reload.');
      await refreshEffects();$('ss-form').hidden=true;editing=null;
      $('ss-status').textContent=loaded?'Saved globally. Other open devices refresh within one minute.':'Saved, but refresh failed. Close and reopen to reload.';
    }catch(error){$('ss-status').textContent=error.message;}
    finally{busy=false;render();}
  }
  function save(event){
    event.preventDefault();const payload={};
    for(const field of ['effect','style','start_date','end_date','audience'])payload[field]=$('ss-'+field).value;
    for(const field of ['duration','priority'])payload[field]=Number($('ss-'+field).value);
    payload.enabled=$('ss-enabled').checked;
    if(!validSchedule(payload)){$('ss-status').textContent='Choose valid dates (end on or after start), effect, style, audience, duration and priority 0–100.';return;}
    mutate(editing?'update':'create',editing,payload);
  }
  function open(){render();$('ss-form').hidden=true;editing=null;$('ss-status').textContent='';}
  function init(sharedClient,dialog,checkRole,refreshCallback){
    client=sharedClient;canEdit=checkRole;refreshEffects=refreshCallback;
    dialog.insertAdjacentHTML('beforeend',`<section id="ss-section" aria-labelledby="ss-title"><div class="ss-section-head"><div><h2 id="ss-title">Scheduled animations</h2><p>Set when an effect appears. Dates use Cambodia time. Close this window to see the animation.</p></div><button type="button" id="ss-new">+ Add</button></div><div id="ss-list"></div><form id="ss-form" hidden><h3 id="ss-heading">New schedule</h3><div class="ss-fields"><label for="ss-effect">Effect</label><select id="ss-effect"><option value="snow">❄ Snowfall</option><option value="gold">✨ Golden particles</option><option value="petals">🌸 Flower petals</option><option value="fireworks">🎆 Elegant fireworks</option><option value="lanterns">🏮 Floating lanterns</option><option value="none">No animation</option></select><label for="ss-style">Animation style</label><select id="ss-style"><option value="subtle">Subtle — light and minimal</option><option value="elegant">Elegant — balanced (recommended)</option><option value="festive">Festive — more noticeable</option></select><div class="ss-date-grid"><div><label for="ss-start_date">From</label><input id="ss-start_date" type="date" min="2000-01-01" max="9999-12-31" required></div><div><label for="ss-end_date">Until (included)</label><input id="ss-end_date" type="date" min="2000-01-01" max="9999-12-31" required></div></div><label for="ss-duration">Duration when opening</label><select id="ss-duration"><option value="5">5 seconds</option><option value="8">8 seconds</option><option value="15">15 seconds</option><option value="0">Continuous</option></select><label for="ss-audience">Visible to</label><select id="ss-audience"><option value="all">All staff</option><option value="management">Management only</option></select><label class="ss-checkbox"><input id="ss-enabled" type="checkbox"> Enabled</label><details class="ss-advanced"><summary>Advanced options</summary><label for="ss-priority">Priority when schedules overlap (0–100)</label><input id="ss-priority" type="number" min="0" max="100" step="1" required><small>Higher number wins. Equal priority uses the latest start date.</small></details></div><p id="ss-status" role="status" aria-live="polite"></p><div class="se-actions"><button type="button" id="ss-cancel">Cancel</button><button id="ss-save" type="submit">Save schedule</button></div></form><p id="ss-feedback" role="status" aria-live="polite"></p></section>`);
    $('ss-form').addEventListener('submit',save);$('ss-new').addEventListener('click',()=>edit(null));
    $('ss-cancel').addEventListener('click',()=>{$('ss-form').hidden=true;editing=null;$('ss-status').textContent='';});
  }
  root.SeasonalScheduler={init,refresh,selected,open,clear};
})(typeof window!=='undefined'?window:globalThis);
