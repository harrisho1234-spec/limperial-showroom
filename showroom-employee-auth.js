/* Employee sign-in gate for L'Imperial Showroom.
   Uses the SAME Supabase Auth users and server-computed Showroom permission
   as Sales & Order Management. This does NOT secure publicly hosted assets. */
(function(){
'use strict';
const URL='https://msxvnaintafqdgheutfu.supabase.co';
const KEY='sb_publishable_RpLdBcXql9MpBZCU-GLqPQ_G3VKM8zd';
const PERMISSION='showroom.access';
let client=null,authorized=false,verificationPromise=null;
const VERIFY_TIMEOUT_MS=10000;
const SIGNIN_TIMEOUT_MS=15000;
const el=id=>document.getElementById(id);
function overlay(){
 if(el('showroom-employee-gate'))return el('showroom-employee-gate');
 const host=document.createElement('section');host.id='showroom-employee-gate';
 host.setAttribute('aria-label','L Imperial Showroom employee login');
 host.innerHTML='<div class="showroom-auth-panel">'+
 '<div class="showroom-auth-heading"><span>L’IMPERIAL</span><small>EMPLOYEE SHOWROOM ACCESS</small></div>'+
 '<h2>Sign in to Showroom</h2><p>Use your existing L’Imperial Sales & Order Management account.</p>'+
 '<form id="showroom-auth-form">'+
 '<label>Email<input id="showroom-auth-email" type="email" autocomplete="username" required placeholder="name@company.com"></label>'+
 '<label>Password<input id="showroom-auth-password" type="password" autocomplete="current-password" required minlength="8"></label>'+
 '<button type="submit" id="showroom-auth-submit">Sign In</button></form>'+
 '<div id="showroom-auth-message" role="status" aria-live="polite"></div>'+ 
 '<button type="button" id="showroom-auth-retry" hidden>Retry access check</button>'+
 '<button type="button" id="showroom-auth-logout" hidden>Sign out and use another account</button>'+
 '<small class="showroom-auth-note">Access is approved in Sales & Order Management → User & Access.</small></div>';
 document.body.appendChild(host);
 el('showroom-auth-form').addEventListener('submit',login);
 el('showroom-auth-logout').addEventListener('click',logout);
 el('showroom-auth-retry').addEventListener('click',()=>verify());
 return host;
}
function message(t){const node=el('showroom-auth-message');if(node)node.textContent=t||''}
function showForm(visible){const form=el('showroom-auth-form');if(form)form.style.display=visible?'grid':'none'}
function deadline(operation,ms){
 let timer;
 return Promise.race([
  Promise.resolve().then(operation),
  new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('The login service is taking too long. Check your connection and retry.')),ms)})
 ]).finally(()=>clearTimeout(timer));
}
function ensureSignOutButton(){
 if(el('showroom-employee-signout'))return;
 const header=document.querySelector('#main-app header .max-w-7xl');
 if(!header)return;
 const button=document.createElement('button');
 button.id='showroom-employee-signout';
 button.type='button';button.textContent='Sign Out';
 button.setAttribute('aria-label','Sign out of L’Imperial Showroom');
 button.style.cssText='border:1px solid #b58b48;border-radius:999px;padding:5px 10px;color:#c29658;font-size:11px;font-weight:700;white-space:nowrap;margin-left:8px';
 button.addEventListener('click',logout);
 header.appendChild(button);
}
function setAllowed(flag){
 authorized=!!flag;
 document.documentElement.classList.toggle('showroom-employee-authorized',authorized);
 if(authorized){ensureSignOutButton();document.dispatchEvent(new Event('showroom:employee-authorized'));}
 if(!authorized)document.dispatchEvent(new Event('showroom:employee-signed-out'));
 const gate=overlay();
 gate.hidden=authorized;
 if(!authorized)document.querySelector('#showroom-auth-password')?.setAttribute('value','');
}
async function verify(force=false){
 if(!client)return;
 // A manual sign-in must not be lost behind an earlier startup verification.
 if(verificationPromise)return force?verificationPromise.then(()=>verify()):verificationPromise;
 const current=(async()=>{
  if(!authorized){setAllowed(false);showForm(false);message('Verifying employee access…');}
  el('showroom-auth-retry').hidden=true;
  try{
   // getSession reads the persisted session locally when available. The
   // server-side permission RPC remains mandatory before access is granted.
   const [sessionResult,permissionResult]=await deadline(()=>Promise.all([
    client.auth.getSession(),
    client.rpc('current_user_has_permission',{p_permission:PERMISSION})
   ]),VERIFY_TIMEOUT_MS);
   const {data:sessionData,error:sessionError}=sessionResult||{};
   if(sessionError)throw sessionError;
   if(!sessionData?.session?.user){
    setAllowed(false);
    message('Sign in using your employee account.');
    return;
   }
   const {data:hasAccess,error}=permissionResult||{};
   if(error)throw error;
   if(hasAccess!==true){
    setAllowed(false);
    message('Your account does not have Showroom access. Ask an Admin to enable Open Showroom in User & Access.');
    el('showroom-auth-logout').hidden=false;
    return;
   }
   el('showroom-auth-logout').hidden=true;
   message('');
   if(!authorized)setAllowed(true);
  }catch(error){
   if(!authorized){
    message(error?.message?.includes('taking too long')?error.message:'Could not verify Showroom permission. Check your connection and retry.');
    el('showroom-auth-retry').hidden=false;
   }
   console.warn('Showroom access verification unavailable',error);
  }finally{
   if(!authorized)showForm(true);
  }
 })();
 verificationPromise=current;
 try{return await current}finally{if(verificationPromise===current)verificationPromise=null}
}
async function login(event){
 event.preventDefault();if(!client)return;
 const button=el('showroom-auth-submit');button.disabled=true;
 const email=el('showroom-auth-email').value.trim(),password=el('showroom-auth-password').value;
 message('Signing in…');
 try{
  const result=await deadline(()=>client.auth.signInWithPassword({email,password}),SIGNIN_TIMEOUT_MS);
  if(result.error)throw result.error;
  el('showroom-auth-password').value='';
  await verify(true);
 }catch(error){message(error.message||'Unable to sign in.')}
 finally{button.disabled=false}
}
async function logout(){
 if(client){try{await client.auth.signOut()}catch(e){console.warn('Showroom sign out failed',e)}}
 setAllowed(false);showForm(true);message('Signed out. Please sign in to continue.');
 el('showroom-auth-logout').hidden=true;
}
async function getCurrentRole(){
 if(!authorized||!client)throw Error('Sign in to Showroom first.');
 const {data,error}=await client.rpc('current_app_role');
 if(error)throw error;
 return String(data||'').toLowerCase();
}
async function getPriceReference(brand){
 if(!client)throw Error('Employee login is not available.');
 const allowedBrands=['asfour','arredoluce','deluxe','elite'];
 if(!allowedBrands.includes(brand))throw Error('Unknown price-reference brand.');
 const {data:userData,error:userError}=await client.auth.getUser();
 if(userError||!userData?.user)throw Error('Sign in to view prices.');
 const {data,error}=await client.from('showroom_private_price_references')
   .select('payload').eq('brand',brand).single();
 if(error||!data?.payload)throw Error('Access denied or price reference unavailable.');
 return data.payload;
}
function init(){
 overlay();setAllowed(false);
 if(!window.supabase?.createClient){message('Employee login service failed to load. Check your connection and refresh.');return}
 client=window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:'limperial-showroom-employee-auth'}});
 client.auth.onAuthStateChange((event)=>{
  if(event==='SIGNED_OUT'){setAllowed(false);showForm(true)}
  if(event==='TOKEN_REFRESHED'||event==='USER_UPDATED')setTimeout(verify,0);
 });
 verify();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)verify()});
 window.addEventListener('online',verify);
 window.LImperialShowroomAuth=Object.freeze({verify,logout,getPriceReference,getCurrentRole,get allowed(){return authorized}});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
