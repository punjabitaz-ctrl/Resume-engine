"use strict";
/* ---------- sync across devices (0.24.0) ----------
   Keeps the fact base, jobs and resumes the same on every device through the user's own Google Drive. The Drive work, the lock and
   the merge are in 03a-sync-core.js (shared with Ppl, Work, Life and modelled on Wellness 1.2). This file maps Work's data (the app was called Resume Engine, then Jobs)
   to sync items and back, and runs the sync in the page.

   What syncs: only the saved data in DATA_KEYS. Each profile field is its own item ("profile:<field>") so a setting changed on one
   device never wipes a name typed on another; each role, fact, lesson, source, job and resume version is an item under its id
   ("role:<id>", "fact:<id>", "mem:<id>", "src:<id>", "job:<id>", "res:<id>"). What never syncs: the AI key, the Whisper key, the
   phone alert subscription, theme and other settings in Prefs, the sync passphrase itself, and anything else outside DATA_KEYS.

   None of the items has a change time of its own that covers every edit (statusAt, editedAt and the like cover one kind of change
   each), so no stamp is used: a change found since the last sync is dated at the sync that finds it.

   resumeSyncKit() is pure: it takes the state object and helpers as parameters, so tests run it in plain node. */
function resumeSyncKit(o){
 const SC=o.SyncCore,cleanData=o.cleanData,uid=o.uid;
 const COLLS={roles:'role',facts:'fact',memory:'mem',sources:'src',jobs:'job',resumes:'res'};
 const BY_TAG={};for(const c of Object.keys(COLLS))BY_TAG[COLLS[c]]=c;
 const PFX={roles:'r',facts:'f',memory:'m',sources:'s',jobs:'j',resumes:'v'};
 // Saved whole with Store.state(k); the other collections are saved item by item with Store.item and Store.remove.
 const STATE_KEYS=['profile','roles','facts','memory'];
 const ID=/^[A-Za-z0-9_.:-]{1,80}$/,FIELD=/^[A-Za-z0-9_.-]{1,60}$/,BAD=new Set(['__proto__','constructor','prototype']);
 const isObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const copy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
 const same=(a,b)=>a===undefined||b===undefined?a===b:SC.sameValue(a,b);

 // Every item needs a plain id that is its own in its list. Items without one, or that share one, get a new id once.
 function ensureIds(st){const fixed=[];
  for(const c of Object.keys(COLLS)){const a=st[c];if(!Array.isArray(a))continue;const seen=new Set();
   for(const it of a){if(!isObj(it))continue;if(typeof it.id!=='string'||!ID.test(it.id)||seen.has(it.id)){let n;do{n=uid(PFX[c])}while(seen.has(n)||a.some(x=>isObj(x)&&x.id===n));it.id=n;fixed.push([c,it])}seen.add(it.id)}}
  return fixed}
 function parseKey(k){const i=String(k).indexOf(':');if(i<1)return null;const tag=k.slice(0,i),rest=k.slice(i+1);
  if(tag==='profile')return FIELD.test(rest)&&!BAD.has(rest)?{field:rest}:null;
  const coll=BY_TAG[tag];return coll&&ID.test(rest)?{coll,id:rest}:null}
 // The items on this device now: { key: { v } }, values copied, ids kept in the key only.
 function itemsOf(st){const out={},p=st.profile;
  if(isObj(p))for(const f of Object.keys(p)){if(!FIELD.test(f)||BAD.has(f)||p[f]===undefined||p[f]===null||typeof p[f]==='function')continue;const v=copy(p[f]);if(v!==null&&v!==undefined)out['profile:'+f]={v}}
  for(const c of Object.keys(COLLS)){const a=st[c];if(!Array.isArray(a))continue;for(const it of a){if(!isObj(it)||typeof it.id!=='string'||!ID.test(it.id))continue;const v=copy(it);delete v.id;out[COLLS[c]+':'+it.id]={v}}}
  return out}
 function valueAt(st,k){const pk=parseKey(k);if(!pk)return undefined;
  if(pk.field){const p=st.profile;if(!isObj(p)||p[pk.field]===null)return undefined;return copy(p[pk.field])}
  const a=st[pk.coll],it=Array.isArray(a)?a.find(x=>isObj(x)&&x.id===pk.id):null;if(!it)return undefined;const v=copy(it);delete v.id;return v}
 // What comes from Drive is untrusted: it goes through the same cleaning as a loaded backup before it is stored.
 function cleanOne(pk,v){
  if(pk.field){const box={profile:{}};box.profile[pk.field]=copy(v);cleanData(box);const r=box.profile[pk.field];return r===null?undefined:r}
  if(!isObj(v))return undefined;const it=copy(v);delete it.id;const box={};box[pk.coll]=[it];cleanData(box);return box[pk.coll][0]}
 /* Saves the merged state into st. local is the snapshot the sync started from: an item that no longer matches it was changed on
    this device during the sync, so it is left alone (skipped) and goes up at the next sync. Keeps the order of each list; new items
    go at the end. Changes items in place, so a step that holds an item keeps holding the saved one. */
 function applyTo(st,merged,local){
  const ch=SC.changesFor(local,merged),L=SC.cleanState(local),M=SC.cleanState(merged);
  const written={},skipped=[],touched={state:new Set(),items:[],removed:[]};let changed=0;
  for(const k of ch.put){const pk=parseKey(k);if(!pk)continue;
   const was=L.items[k]?L.items[k].v:undefined,now=valueAt(st,k);
   if(!same(was,now)){skipped.push(k);continue}
   const val=cleanOne(pk,M.items[k].v);if(val===undefined)continue;
   if(now!==undefined&&same(val,now)){written[k]=now;continue}
   if(pk.field){if(!isObj(st.profile))st.profile={};st.profile[pk.field]=val;touched.state.add('profile')}
   else{if(!Array.isArray(st[pk.coll]))st[pk.coll]=[];const a=st[pk.coll],cur=a.find(x=>isObj(x)&&x.id===pk.id);let it;
    if(cur){for(const f of Object.keys(cur))if(f!=='id')delete cur[f];Object.assign(cur,val);cur.id=pk.id;it=cur}
    else{it=Object.assign({id:pk.id},val);it.id=pk.id;a.push(it)}
    if(STATE_KEYS.includes(pk.coll))touched.state.add(pk.coll);else touched.items.push([pk.coll,it])}
   written[k]=copy(val);changed++}
  for(const k of ch.remove){const pk=parseKey(k);if(!pk)continue;
   const was=L.items[k]?L.items[k].v:undefined,now=valueAt(st,k);if(now===undefined)continue;
   if(!same(was,now)){skipped.push(k);continue}
   if(pk.field){delete st.profile[pk.field];touched.state.add('profile')}
   else{const a=st[pk.coll],i=a.findIndex(x=>isObj(x)&&x.id===pk.id);if(i<0)continue;a.splice(i,1);if(STATE_KEYS.includes(pk.coll))touched.state.add(pk.coll);else touched.removed.push([pk.coll,pk.id])}
   changed++}
  return{written,skipped,changed,touched}}
 return{COLLS,STATE_KEYS,ensureIds,parseKey,itemsOf,valueAt,cleanOne,applyTo}}

/* ---------- in the page ----------
   Settings kept in this browser's database (key "sync"): the Google client ID, the sync passphrase, "Sync when the app opens", when
   it last synced and whether it ever has. The ledger (key "syncLedger") is a fingerprint of every item at the last sync. Neither is
   synced, put in backups or put in problem reports. "Turn off here" and "Delete everything" clear both. */
function driveSyncController(){
 const kit=resumeSyncKit({SyncCore,cleanData,uid});
 // Created as the page loads, so a Google sign-in answer in the address is taken (and removed) before anything reads the address.
 const core=IN_CLAUDE||!window.SyncCore?null:SyncCore.create({app:'resume-engine',fileName:'resume-engine-sync.json',label:'Work'});
 const TAP='resume-engine.sync.tap';
 const typing=()=>{const a=document.activeElement;return !!a&&a!==document.body&&(a.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))};
 const ago=ms=>{const m=Math.round((Date.now()-ms)/60000);if(m<1)return 'just now';if(m<60)return m+(m===1?' minute':' minutes')+' ago';const h=Math.round(m/60);if(h<36)return h+(h===1?' hour':' hours')+' ago';const d=Math.round(h/24);return d+' days ago'};
 const X={kit,core,cfg:null,ledger:null,busy:false,error:'',timer:null,dirty:false,applying:false,gen:0,
  avail(){try{return !!core&&core.available(location)}catch(e){return false}},
  ready(){const c=this.cfg;return !!(c&&c.clientId&&c.pass)},
  connected(){return !!core&&core.connected()},
  async load(){if(!this.avail())return;const c=await Local.get('sync');this.cfg=c&&typeof c==='object'&&typeof c.clientId==='string'&&typeof c.pass==='string'?c:null;const l=await Local.get('syncLedger');this.ledger=l&&typeof l==='object'?l:null;this.paint()},
  async saveCfg(){if(this.cfg)await Local.set(clone(this.cfg),'sync');this.paint()},
  paint(){const b=document.getElementById('syncBtn');if(b)b.title=this.ready()&&this.avail()?'Sync with Google Drive and reload saved data':'Reload saved data';const s=document.getElementById('syncStatus');if(s)s.textContent=this.status()},
  status(){if(!this.ready())return 'Off. Keep your phone and computer in step through your Google Drive.';if(this.busy)return 'Syncing now.';if(this.error)return this.error;
   const last=this.cfg.lastSync?'Last synced '+ago(this.cfg.lastSync)+'.':'Not synced yet.';return this.connected()?last+' Syncs by itself while the app is open.':last+' Tap Sync now to sign in to Google for this session.'},
  // Any save: sync about 15 seconds later, while signed in to Google.
  touch(){if(this.applying||!this.ready())return;this.dirty=true;if(!this.connected())return;clearTimeout(this.timer);this.timer=setTimeout(()=>this.auto(),15000)},
  auto(){if(!this.ready()||!this.connected())return;if(S.busy||this.busy){clearTimeout(this.timer);this.timer=setTimeout(()=>this.auto(),15000);return}this.now(false)},
  persist(fixed,t){const st=new Set(),its=[],rm=[];for(const [c,it] of fixed||[]){if(kit.STATE_KEYS.includes(c))st.add(c);else its.push([c,it])}
   if(t){t.state.forEach(k=>st.add(k));its.push(...t.items);rm.push(...t.removed)}
   this.applying=true;try{st.forEach(k=>Store.state(k));its.forEach(([c,it])=>Store.item(c,it));rm.forEach(([c,id])=>Store.remove(c,id))}finally{this.applying=false}},
  redraw(){if(!S.ready||S.busy||typing()||document.getElementById('tour'))return;render()},
  // interactive: a tap. Without a Google sign-in this session it goes to Google; a background sync only runs when signed in.
  async now(interactive){
   if(!this.avail())return false;
   if(!this.ready()){if(interactive){location.hash='data';render();toast('Set up sync first: add your Google client ID and a sync passphrase.','bad')}return false}
   if(!this.connected()){if(!interactive)return false;if(S.busy){toast('Wait for the current step to finish first.','bad');return false}
    try{const u=core.authUrl(this.cfg.clientId,location,sessionStorage,false);try{sessionStorage.setItem(TAP,'1')}catch(e){}location.assign(u)}catch(e){this.error=e&&e.sync?e.message:'Could not open the Google sign-in.';toast(this.error,'bad');this.paint()}return false}
   if(this.busy)return false;
   const g=this.gen;this.busy=true;this.dirty=false;clearTimeout(this.timer);this.paint();let res={changed:0,skipped:[]},held=0;
   try{this.persist(kit.ensureIds(S));
    const items=kit.itemsOf(S);if(!this.ledger||!this.cfg.everSynced)for(const k of Object.keys(items))items[k].stamp=1;/* a device's first sync: what is already in Drive wins over the same item here, so a new device never overwrites a profile field with its own */const d=SyncCore.diffLocal(items,this.ledger,{allowBulk:false});held=d.held;
    const r=await core.syncWith(d.state,this.cfg.pass,(merged,local)=>{if(g!==this.gen)throw Object.assign(new Error('Sync was turned off on this device.'),{sync:true,code:'OFF'});this.applying=true;try{const a=kit.applyTo(S,merged,local);this.persist(null,a.touched);res=a;return a}finally{this.applying=false}});
    if(g!==this.gen)return false;
    this.ledger=r.ledger;await Local.set(r.ledger,'syncLedger');
    this.error='';this.cfg.lastSync=Date.now();this.cfg.everSynced=true;await this.saveCfg();
    if(typeof Hub!=='undefined'&&Hub)Hub.send(false).catch(e=>logErr('hub',e));/* Feed Dashboard (03d-hub.js): sends only when something changed */
    if(r.changed)this.redraw();
    if(held)toast(held+' item'+(held===1?' was':'s were')+' missing on this device, too many at once to be a deliberate delete, so nothing was deleted on your other devices. They were brought back from Google Drive.','bad');
    else if(interactive)toast(r.changed?'Synced. '+r.changed+' change'+(r.changed===1?'':'s')+' from your other devices.':r.uploaded?'Synced to Google Drive.':'Everything is already in sync.');
    if(res.skipped&&res.skipped.length)this.touch()
    return true}
   catch(e){if(g!==this.gen)return false;this.error=e&&e.sync?e.message:'Sync did not finish. Try again.';logErr('sync',e);if(interactive||(e&&e.code==='BAD_PASS'))toast(this.error,'bad');return false}
   finally{this.busy=false;this.paint()}},
  // Reads and checks the Setup card's fields and saves them. Returns false (with a message) when something is missing.
  async form(){const v=id=>{const el=document.getElementById(id);return el?el.value:''},cid=v('syncClient').trim(),p1=v('syncPass'),p2=v('syncPass2'),ready=this.ready(),au=document.getElementById('syncAuto');
   if(!core||!core.validClientId(cid)){toast('That is not a Google OAuth client ID. It ends with .apps.googleusercontent.com.','bad');return false}
   const pass=p1||(ready?this.cfg.pass:'');
   if(!pass||pass.length<10){toast('Use a sync passphrase of at least 10 characters. A short sentence works well.','bad');return false}
   if(pass.length>200){toast('Use a sync passphrase of 200 characters or fewer.','bad');return false}
   if(!ready&&p2!==p1){toast('The two passphrases are not the same.','bad');return false}
   if(ready&&cid!==this.cfg.clientId&&core)core.disconnect();
   if(ready&&p1&&p1!==this.cfg.pass)this.error='';
   this.cfg=Object.assign({},this.cfg||{},{clientId:cid,pass,auto:au?au.checked:true});await this.saveCfg();
   S.ui.draft.syncClient='';for(const id of ['syncPass','syncPass2']){const el=document.getElementById(id);if(el)el.value=''}return true},
  // At start, after the saved data is loaded: take the Google answer, then sync, or sign in again without a tap once per session.
  async atStart(){if(!core)return;const back=core.takeReturn();let tap=false;try{tap=sessionStorage.getItem(TAP)==='1';sessionStorage.removeItem(TAP)}catch(e){}
   await this.load();if(!this.avail()||!this.ready()){this.paint();return}
   if(back&&back.error&&back.code!=='NEEDS_TAP'){this.error=back.error;if(tap)toast(back.error,'bad')}
   if(this.connected()){await this.now(tap);return}
   if(back&&back.code==='NEEDS_TAP'){this.error='Tap Sync now to sign in to Google for this session.';this.paint();return}
   if(this.cfg.auto!==false&&this.cfg.everSynced&&navigator.onLine!==false&&!core.silentTried(sessionStorage)){core.markSilent(sessionStorage);try{location.assign(core.authUrl(this.cfg.clientId,location,sessionStorage,true))}catch(e){}}
   this.paint()},
  // This device only: the data here and the Drive copy stay as they are.
  async off(){this.gen++;clearTimeout(this.timer);this.cfg=null;this.ledger=null;this.error='';this.dirty=false;this.busy=false;if(core)core.disconnect();await Local.set(null,'sync');await Local.set(null,'syncLedger');this.paint()},
  async dropDrive(){if(!this.connected()){toast('Tap Sync now first to sign in to Google, then delete.','bad');return}if(this.busy){toast('A sync is running. Try again in a moment.','bad');return}
   this.busy=true;this.paint();try{const n=await core.removeAll();if(this.cfg){this.cfg.lastSync=0;await this.saveCfg()}toast(n?'The Drive copy is deleted. Each device keeps its own data.':'There was no copy in Google Drive.')}
   catch(e){toast(e&&e.sync?e.message:'Could not delete it. Try again.','bad')}finally{this.busy=false;this.paint()}}};
 if(core){const w=Store.write;Store.write=function(){const r=w.apply(this,arguments);X.touch();return r};
  setInterval(()=>{if(X.ready()&&X.connected()&&!X.busy&&!S.busy)X.now(false)},10*60*1000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&X.dirty&&X.connected()&&!X.busy)X.now(false)});
  window.addEventListener('online',()=>{if(X.dirty&&X.connected()&&!X.busy)X.now(false)})}
 return X}
const DriveSync=typeof window!=='undefined'&&typeof document!=='undefined'&&typeof Store!=='undefined'?driveSyncController():null;
if(typeof module!=='undefined'&&module.exports)module.exports={resumeSyncKit};
