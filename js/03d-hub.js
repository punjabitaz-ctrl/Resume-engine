"use strict";
/* ---------- Feed Dashboard (0.28.0) ----------
   Sends a short list of your jobs to Dashboard, so its Job search area shows where each application stands without typing it twice.
   The format and the lock are in 03c-hub-feed.js (the same file is kept in Live, Work, Ppl and Dashboard; docs/HUB-FEED.md).

   What is sent: for each job, its company, title, status, the day it was added, the day you applied and how many resume versions
   it has. Never the job description, the job link, your fact base, resumes, notes, prep or any key. The file goes into the same
   hidden Drive folder as the sync copy, locked with the hub code that Dashboard makes, so Google cannot read it and only Dashboard
   (with that code) can open it. Dashboard only reads it.

   Settings kept in this browser's database (key "hub"): on or off, the hub code, the fingerprint of the last feed sent and when.
   They stay on this device: not synced, not in backups, not in problem reports. "Delete everything" clears them.

   workFeedData() is pure, so tests run it in plain node. */
const WORK_FEED_MAX=500;
function workFeedData(st,statuses){
 const okStatus=Array.isArray(statuses)&&statuses.length?statuses:['Saved','Applied','Interview','Offer','Rejected','No response'];
 const pad=n=>(n<10?'0':'')+n,day=ms=>{if(typeof ms!=='number'||!isFinite(ms)||ms<=0)return null;const d=new Date(ms);return isNaN(d)?null:d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
 const txt=(v,n)=>typeof v==='string'?v.replace(/\s+/g,' ').trim().slice(0,n):'';
 const jobs=st&&Array.isArray(st.jobs)?st.jobs:[],res=st&&Array.isArray(st.resumes)?st.resumes:[];
 const count={};for(const r of res)if(r&&typeof r.jobId==='string')count[r.jobId]=(count[r.jobId]||0)+1;
 const out=[];
 for(const j of jobs){if(!j||typeof j!=='object'||typeof j.id!=='string')continue;const added=day(j.addedAt);if(!added)continue;
  out.push({id:j.id.slice(0,80),company:txt(j.company,120),title:txt(j.title,160),status:okStatus.includes(j.status)?j.status:'Saved',added,applied:day(j.appliedAt),resumes:Math.min(999,count[j.id]||0)})}
 out.sort((a,b)=>a.added<b.added?1:a.added>b.added?-1:0);
 return{jobs:out.slice(0,WORK_FEED_MAX)}}

function hubController(){
 const HF=typeof HubFeed!=='undefined'?HubFeed:null;
 const ago=ms=>{const m=Math.round((Date.now()-ms)/60000);if(m<1)return 'just now';if(m<60)return m+(m===1?' minute':' minutes')+' ago';const h=Math.round(m/60);if(h<36)return h+(h===1?' hour':' hours')+' ago';const d=Math.round(h/24);return d+' days ago'};
 const H={cfg:null,busy:false,error:'',
  avail(){return !!HF&&!!DriveSync&&DriveSync.avail()&&!!DriveSync.core},
  on(){const c=this.cfg;return !!(c&&c.on&&c.code)},
  async load(){if(!this.avail())return;const c=await Local.get('hub');
   this.cfg=c&&typeof c==='object'&&typeof c.code==='string'?{on:c.on===true,code:c.code.slice(0,200),fp:typeof c.fp==='string'?c.fp:'',sent:Number(c.sent)||0}:null},
  async save(){await Local.set(this.cfg?clone(this.cfg):null,'hub');this.paint()},
  paint(){const s=document.getElementById('hubStatus');if(s)s.textContent=this.status()},
  status(){if(!this.on())return 'Off. Send where each job stands to Dashboard.';if(!DriveSync.ready())return 'Set up Sync across devices first. The feed uses the same Google sign-in.';
   if(this.busy)return 'Sending now.';if(this.error)return this.error;
   return this.cfg.sent?'Sent '+ago(this.cfg.sent)+'. Updates after each sync when something changed.':'Sends after the next sync.'},
  // After each sync that worked, and on a tap of Send now (force: send even when nothing changed).
  async send(force){
   if(!this.avail()||this.busy)return false;
   if(!this.on()){if(force)toast('Tick Send to Dashboard and add the hub code first.','bad');return false}
   if(!DriveSync.ready()||!DriveSync.connected()){if(force)toast('Tap Sync now first to sign in to Google, then send.','bad');return false}
   this.busy=true;this.paint();
   try{const r=await HF.publish(DriveSync.core.api,'work',APP_VERSION,workFeedData(S,STATUSES),this.cfg.code,force?'':this.cfg.fp);
    this.error='';if(r.written){this.cfg.fp=r.fp;this.cfg.sent=Date.now();await this.save()}
    if(force)toast(r.written?'Sent to Dashboard.':'Dashboard already has the latest.');return true}
   catch(e){this.error=e&&(e.hub||e.sync)?e.message:'Could not send to Dashboard. It tries again after the next sync.';logErr('hub',e);if(force)toast(this.error,'bad');return false}
   finally{this.busy=false;this.paint()}},
  // Reads the card's fields and saves them. Returns false (with a message) when the code is missing or wrong.
  async form(){const on=document.getElementById('hubOn'),el=document.getElementById('hubCode'),typed=el?HF.cleanCode(el.value):'',want=!!(on&&on.checked);
   const code=typed||(this.cfg?this.cfg.code:'');
   if(want){const p=HF.codeProblem(code);if(p){toast(p,'bad');return false}}
   const was=this.cfg||{};this.cfg={on:want,code,fp:code===was.code?was.fp||'':'',sent:code===was.code?was.sent||0:0};if(el)el.value='';
   if(code!==was.code)this.error='';await this.save();return true},
  async wipe(){if(!DriveSync.connected()){toast('Tap Sync now first to sign in to Google, then remove it.','bad');return}if(this.busy){toast('Sending now. Try again in a moment.','bad');return}
   this.busy=true;this.paint();try{const n=await HF.drive(DriveSync.core.api).remove('work');if(this.cfg){this.cfg.fp='';this.cfg.sent=0;await this.save()}
    toast(n?'The feed is removed from Drive. Turn off Send to Dashboard to stop it for good.':'There was no feed in Drive.')}
   catch(e){toast(e&&(e.hub||e.sync)?e.message:'Could not remove it. Try again.','bad')}finally{this.busy=false;this.paint()}},
  // This device only, for Delete everything.
  async off(){this.cfg=null;this.error='';this.busy=false;if(HF)HF.forget();await Local.set(null,'hub')}};
 return H}
const Hub=typeof window!=='undefined'&&typeof document!=='undefined'&&typeof Store!=='undefined'&&typeof DriveSync!=='undefined'&&DriveSync?hubController():null;
if(typeof module!=='undefined'&&module.exports)module.exports={workFeedData,WORK_FEED_MAX};
