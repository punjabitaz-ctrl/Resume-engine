"use strict";
/* ---------- alerts (0.23.0) ----------
   Reminders that keep a job search moving and keep the user learning: application follow-ups, interviews coming up, roles saved but not
   applied to, quiet spells with no job-search activity, the weekly application goal, certifications that expire, learning target dates
   and a weekly learning goal. Everything is worked out in this browser from what the user recorded. Nothing here writes to a job, sends
   a message or changes a resume: an alert only points, and Snooze or Done only change the alert itself.
   Saved in the profile, so backups, restore and the account copy carry it: profile.alerts (settings, snoozes and Done marks, keyed by
   kind and item, dates only), profile.learn (learning and certification items), profile.learnGoal (hours a week) and profile.learnLog.
   PHONE ALERTS. At the hosted address the app can put an alert on the phone even while the app is closed, through Taz's shared push
   service (push-hub, app id "resume", docs/PHONE-ALERTS.md). The service gets only alert times and sends a push with no text. The lines an
   alert shows are kept on this device (IndexedDB "resume-engine-push") and sw.js shows the one that is due. On a copy started on this
   computer (http://localhost) phone alerts are not offered and everything else still works. */
const AL_KINDS=[
 {id:'follow',label:'Application follow-ups',word:'a follow-up',short:'Follow up',lead:0,n:3,nLabel:'Workdays after applying, when no follow-up date is set',nMax:30,go:'dash'},
 {id:'interview',label:'Interviews coming up',word:'an interview',short:'Interview',lead:1,go:'prep'},
 {id:'saved',label:'Roles saved but not applied to',word:'a saved role',short:'Apply',n:5,nLabel:'Days after saving',nMax:60,go:'jobs'},
 {id:'quiet',label:'No job-search activity',word:'a quiet spell',short:'Search',n:7,nLabel:'Days with no activity',nMax:60,go:'jobs'},
 {id:'pace',label:'Weekly application goal',word:'your application goal',short:'Applications',day:4,go:'dash'},
 {id:'cert',label:'Certifications that expire',word:'a certification',short:'Renew',lead:60,go:'alerts'},
 {id:'learn',label:'Learning target dates',word:'a learning date',short:'Learning',lead:7,go:'alerts'},
 {id:'goal',label:'Weekly learning goal',word:'your learning goal',short:'Learning goal',day:5,go:'alerts'}];
const AL_SHOW=[['generic','A general line only'],['kind','The kind of reminder, no names'],['names','Role and item names']];
const AL_KEY=/^[a-z]{2,10}:[A-Za-z0-9_.:-]{1,100}$/,AL_LATE=[1,3,7],AL_AHEAD=8*864e5,AL_MAX=21;
const WEEKDAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const LEARN_KINDS=[['cert','Certification'],['course','Course'],['book','Book or reading'],['other','Other']];
/* dates: local calendar days as yyyy-mm-dd, worked out in UTC so a day is always 24 hours */
const isDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s+'T00:00:00Z'))&&new Date(Date.parse(s+'T00:00:00Z')).toISOString().slice(0,10)===s;
const alP2=n=>String(n).padStart(2,'0');
const dayOf=t=>{const d=new Date(t);return d.getFullYear()+'-'+alP2(d.getMonth()+1)+'-'+alP2(d.getDate())};
const dAdd=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
const dDiff=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/864e5);
const dWeek=s=>{const w=new Date(Date.parse(s+'T00:00:00Z')).getUTCDay();return w===0?7:w};
const dMon=s=>dAdd(s,1-dWeek(s));
const workdays=(s,n)=>{let d=s,k=0;while(k<n){d=dAdd(d,1);if(dWeek(d)<6)k++}return d};
const atLocal=(s,h,m)=>new Date(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10),h,m||0,0,0).getTime();
const intIn=(v,lo,hi,d)=>{v=Number(v);return Number.isInteger(v)&&v>=lo&&v<=hi?v:d};
const fmtDay=s=>{const t=Date.parse(s+'T12:00:00');return isNaN(t)?s:new Date(t).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})};
const fmtTime=t=>new Date(t).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
const isObjA=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const roundsOf=j=>j&&isObjA(j.prep)&&Array.isArray(j.prep.rounds)?j.prep.rounds.filter(isObjA):[];
const alRole=j=>String((j.title||'Untitled role')+(j.company?' at '+j.company:'')).slice(0,160);
const stageName=s=>(STAGES.find(x=>x[0]===s)||STAGES[5])[1];

/* ---- settings and records (read through a cleaner, since saved data and backups are untrusted) ---- */
function alCfg(){const a=S.profile&&isObjA(S.profile.alerts)?S.profile.alerts:{},k=isObjA(a.kinds)?a.kinds:{},kinds={};
 for(const x of AL_KINDS){const y=isObjA(k[x.id])?k[x.id]:{},o={on:y.on!==false};if('lead' in x)o.lead=intIn(y.lead,0,90,x.lead);if('n' in x)o.n=intIn(y.n,1,x.nMax,x.n);if('day' in x)o.day=intIn(y.day,1,7,x.day);kinds[x.id]=o}
 const rec={},r=isObjA(a.rec)?a.rec:{};
 for(const key of Object.keys(r).slice(0,600)){if(!AL_KEY.test(key)||!AL_KINDS.some(x=>key.startsWith(x.id+':')))continue;const v=isObjA(r[key])?r[key]:{},o={};if(isDay(v.snooze))o.snooze=v.snooze;if(isDay(v.ack))o.ack=v.ack;if(o.snooze||o.ack)rec[key]=o}
 return{on:a.on!==false,setAt:Number(a.setAt)>0?Number(a.setAt):0,hour:intIn(a.hour,5,22,9),show:AL_SHOW.some(x=>x[0]===a.show)?a.show:'kind',kinds,rec}}
function alSave(fn,quiet){const c=alCfg();fn(c);S.profile.alerts=c;S.profile.alerts=alCfg();alTidy();Store.state('profile');if(!quiet)render()}
function learnItems(){const xs=S.profile&&Array.isArray(S.profile.learn)?S.profile.learn:[];
 return xs.filter(x=>isObjA(x)&&typeof x.id==='string'&&SAFE_ID.test(x.id)&&typeof x.title==='string'&&x.title.trim()).slice(0,200).map(x=>({id:x.id,kind:LEARN_KINDS.some(k=>k[0]===x.kind)?x.kind:'other',title:x.title.trim().slice(0,160),target:isDay(x.target)?x.target:'',expires:isDay(x.expires)?x.expires:'',done:x.done===true,doneOn:isDay(x.doneOn)?x.doneOn:''}))}
function learnLog(){const xs=S.profile&&Array.isArray(S.profile.learnLog)?S.profile.learnLog:[];return xs.filter(x=>isObjA(x)&&isDay(x.d)&&Number.isInteger(x.min)&&x.min>0&&x.min<=600).slice(-500).map(x=>({d:x.d,min:x.min,id:typeof x.id==='string'&&SAFE_ID.test(x.id)?x.id:''}))}
const learnGoal=()=>intIn(S.profile&&S.profile.learnGoal,0,40,0);
const learnMinutes=mon=>learnLog().filter(x=>x.d>=mon&&x.d<dAdd(mon,7)).reduce((a,x)=>a+x.min,0);
const hrs=m=>{const h=Math.round(m/6)/10;return (h===Math.floor(h)?String(h):h.toFixed(1))+(h===1?' hour':' hours')};
function appsInWeek(mon){const a=atLocal(mon,0),b=atLocal(dAdd(mon,7),0);return S.jobs.filter(j=>{if(!isObjA(j))return false;const t=appliedOn(j);return t>=a&&t<b}).length}
/* The last time the user did anything in the search: a job added, applied to or moved, an interview held, a version written or sent. */
function lastActivity(){const now=Date.now();let m=0;const see=t=>{t=Number(t)||0;if(t>m&&t<=now)m=t};
 for(const j of S.jobs){if(!isObjA(j))continue;see(j.addedAt);see(j.appliedAt);see(j.statusAt);for(const r of roundsOf(j))if(r.done)see(whenOf(r.date))}
 for(const v of S.resumes)if(isObjA(v)){see(v.createdAt);see(v.editedAt);see(v.sentAt)}return m}

/* ---- what can alert: every open dated thing, as { kind, id, name, date, what, go } ---- */
function alSources(day){const c=alCfg(),K=c.kinds,out=[],add=(kind,id,name,date,what,go,extra)=>{if(isDay(date)&&name)out.push(Object.assign({kind,id:String(id),name:String(name).slice(0,160),date,what:String(what||'').slice(0,160),go},extra||{}))};
 for(const j of S.jobs){if(!isObjA(j)||!j.id)continue;const st=j.status||'Saved',rs=roundsOf(j);
  if(st!=='Rejected'&&st!=='Offer'){
   if(isDay(j.nextDate))add('follow',j.id,alRole(j),j.nextDate,j.next?j.next:'follow-up date','dash');
   else if(st==='Applied'&&!rs.length){const t=appliedOn(j);if(t)add('follow','auto-'+j.id,alRole(j),workdays(dayOf(t),K.follow.n),'follow up on your application','dash')}
   if(st==='Saved'&&j.addedAt)add('saved',j.id,alRole(j),dAdd(dayOf(j.addedAt),K.saved.n),'saved, not applied to yet','jobs')}
  if(st!=='Rejected')for(const r of rs){if(r.done)continue;const t=whenOf(r.date);if(!t)continue;const timed=/T\d/.test(String(r.date));add('interview',j.id+'.'+r.id,alRole(j),dayOf(t),stageName(r.stage)+(r.who?' with '+r.who:'')+(timed?' at '+fmtTime(t):''),'prep',{at:timed?t:0,job:j.id})}}
 if(S.jobs.length&&!S.jobs.some(j=>isObjA(j)&&j.status==='Offer')){const last=lastActivity();if(last)add('quiet','search','Your job search',dAdd(dayOf(last),K.quiet.n),'no activity since '+fmtDay(dayOf(last)),'jobs')}
 const goal=intIn(S.profile&&S.profile.weekGoal,0,99,0),mon=dMon(day);
 if(goal>0){const n=appsInWeek(mon);if(n<goal)add('pace',mon,'Weekly application goal',dAdd(mon,K.pace.day-1),n+' of '+goal+' applications this week','dash')}
 for(const x of learnItems()){if(x.expires)add('cert',x.id,x.title,x.expires,'expires '+fmtDay(x.expires),'alerts');if(!x.done&&x.target)add('learn',x.id,x.title,x.target,x.kind==='cert'?'exam or target date':'target date','alerts')}
 const lg=learnGoal();if(lg>0){const m=learnMinutes(mon);if(m<lg*60)add('goal',mon,'Weekly learning goal',dAdd(mon,K.goal.day-1),hrs(m)+' of '+lg+' hours this week','alerts')}
 return out}
const alKey=s=>s.kind+':'+String(s.id).replace(/[^A-Za-z0-9_.:-]/g,'_').slice(0,100);
/* What shows on a day: each item from its heads-up day on, most urgent first. It alerts on the heads-up day, the day before, the day itself,
   and after it on days 1, 3 and 7, then once a week until it is done or snoozed. Snoozed and done items are left out. */
function alList(day){day=isDay(day)?day:dayOf(Date.now());const c=alCfg(),out=[];if(!c.on)return out;
 for(const s of alSources(day)){const k=c.kinds[s.kind];if(!k||!k.on)continue;const key=alKey(s),r=c.rec[key]||{},lead=k.lead||0,days=dDiff(s.date,day);
  if(days>lead)continue;if(r.snooze&&day<r.snooze)continue;if(r.ack&&r.ack===s.date)continue;
  const late=-days,status=days>0?'soon':days===0?'today':'late',kind=AL_KINDS.find(x=>x.id===s.kind);
  const alerts=days===lead||days===1||days===0||(late>0&&(AL_LATE.includes(late)||late%7===0))||(!!r.snooze&&day===r.snooze);
  out.push(Object.assign({},s,{key,label:kind.label,word:kind.word,short:kind.short,lead,days,status,alerts,what:s.kind==='interview'&&days<0?'mark it done and write the debrief':s.what}))}
 const rank={late:0,today:1,soon:2};
 return out.sort((a,b)=>rank[a.status]-rank[b.status]||a.days-b.days||AL_KINDS.findIndex(x=>x.id===a.kind)-AL_KINDS.findIndex(x=>x.id===b.kind)||a.name.localeCompare(b.name)||a.key.localeCompare(b.key))}
function alTidy(){const c=S.profile.alerts;if(!isObjA(c)||!isObjA(c.rec))return 0;const d=dayOf(Date.now()),live=new Map(alSources(d).map(s=>[alKey(s),s.date]));let n=0;
 for(const k of Object.keys(c.rec)){const r=c.rec[k],date=live.get(k),keep=date!==undefined&&((r.ack&&r.ack===date)||(r.snooze&&r.snooze>d));if(!keep){delete c.rec[k];n++}}return n}
function alSnooze(key,n){const d=dayOf(Date.now());if(!alList(d).some(x=>x.key===key))return false;n=intIn(n,1,30,1);alSave(c=>{c.rec[key]=Object.assign({},c.rec[key],{snooze:dAdd(d,n)})});return true}
function alDone(key){const x=alList(dayOf(Date.now())).find(i=>i.key===key);if(!x)return false;alSave(c=>{c.rec[key]={ack:x.date}});return true}
const alBadge=()=>{try{const n=alList().filter(x=>x.status!=='soon').length;return n?' <b class="tabn" aria-label="'+n+' due">'+n+'</b>':''}catch(e){return ''}};

/* ---- the phone's lines: one alert a day at the user's hour for everything that alerts that day, and one two hours before an interview
   that has a time. At most 21 in the next 8 days (the push service's limit). ---- */
const plural=(n,one,many)=>n+' '+(n===1?one:many);
const joinList=xs=>xs.length<=1?xs.join(''):xs.slice(0,-1).join(', ')+' and '+xs[xs.length-1];
function alLine(xs,show){const late=xs.filter(x=>x.status==='late').length,today=xs.filter(x=>x.status==='today').length,soon=xs.length-late-today,parts=[];
 if(late)parts.push(plural(late,'overdue','overdue'));if(today)parts.push(plural(today,'due today','due today'));if(soon)parts.push(plural(soon,'coming up','coming up'));
 const title=show==='generic'?'Resume Engine':'Resume Engine: '+plural(xs.length,'thing needs you','things need you');let body;
 if(show==='generic')body=joinList(parts)+'. Open Resume Engine to see them.';
 else if(show==='kind'){const w=[...new Set(xs.map(x=>x.word))];body=joinList(w.slice(0,4)).replace(/^./,c=>c.toUpperCase())+(w.length>4?' and more':'')+': '+joinList(parts)+'.'}
 else body=xs.slice(0,3).map(x=>x.short+': '+x.name+' ('+(x.status==='late'?'overdue':x.status==='today'?'today':fmtDay(x.date))+')').join('; ')+(xs.length>3?'; and '+(xs.length-3)+' more':'')+'.';
 return{title,body:body.slice(0,180)}}
function alOutbox(now){now=now||Date.now();const c=alCfg(),out=[],today=dayOf(now),end=now+AL_AHEAD-120000;if(!c.on)return out;
 for(let i=0;i<9;i++){const d=dAdd(today,i),at=atLocal(d,c.hour,0);if(at<=now+60000||at>end)continue;const xs=alList(d).filter(x=>x.alerts);if(!xs.length)continue;const l=alLine(xs,c.show);out.push({id:'d'+d.replace(/-/g,''),at,title:l.title,body:l.body})}
 if(c.kinds.interview.on)for(const s of alSources(today)){if(s.kind!=='interview'||!s.at)continue;const at=s.at-2*36e5,r=c.rec[alKey(s)]||{};if(at<=now+60000||at>end||(r.ack&&r.ack===s.date))continue;
  out.push({id:('i'+at.toString(36)+out.length.toString(36)).slice(0,24),at,title:c.show==='generic'?'Resume Engine':'Resume Engine: interview in 2 hours',body:(c.show==='names'?s.what+', '+s.name+'.':c.show==='kind'?'An interview starts at '+fmtTime(s.at)+'.':'Something starts in 2 hours. Open Resume Engine to see it.').slice(0,180)})}
 out.sort((a,b)=>a.at-b.at);const seen=new Set();return out.filter(e=>!seen.has(e.at)&&seen.add(e.at)).slice(0,AL_MAX)}

/* ---- calendar file: the dated reminders as events with an alarm, for any calendar app ---- */
function alIcs(){const c=alCfg(),today=dayOf(Date.now()),stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,''),L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Resume Engine//Alerts//EN','CALSCALE:GREGORIAN','X-WR-CALNAME:Resume Engine'];
 const tx=s=>String(s).replace(/[\r\n]+/g,' ').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,');
 const fold=l=>{const o=[];let s=l;while(s.length>73){o.push(s.slice(0,73));s=' '+s.slice(73)}o.push(s);return o.join('\r\n')};
 const ymd=s=>s.replace(/-/g,''),loc=t=>{const d=new Date(t);return d.getFullYear()+alP2(d.getMonth()+1)+alP2(d.getDate())+'T'+alP2(d.getHours())+alP2(d.getMinutes())+'00'};
 let n=0;
 for(const s of alSources(today)){if(!['follow','interview','cert','learn'].includes(s.kind))continue;const k=c.kinds[s.kind];if(!c.on||!k.on)continue;const key=alKey(s),r=c.rec[key]||{};if(r.ack&&r.ack===s.date)continue;if(dDiff(s.date,today)<-30)continue;
  const kind=AL_KINDS.find(x=>x.id===s.kind),lead=k.lead||0;
  L.push('BEGIN:VEVENT','UID:'+key.replace(/[^A-Za-z0-9_.-]/g,'-')+'@resume-engine','DTSTAMP:'+stamp,'SUMMARY:'+tx(kind.short+': '+s.name),'DESCRIPTION:'+tx(s.what));
  if(s.at)L.push('DTSTART:'+loc(s.at),'DURATION:PT1H','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+tx(kind.short),'TRIGGER:-PT2H','END:VALARM');
  else L.push('DTSTART;VALUE=DATE:'+ymd(s.date),'DTEND;VALUE=DATE:'+ymd(dAdd(s.date,1)),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+tx(kind.short),'TRIGGER:PT9H','END:VALARM');
  if(lead>0)L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+tx(kind.short),'TRIGGER:'+(s.at?'-P'+lead+'D':'-P'+(lead-1)+'DT15H'),'END:VALARM');
  L.push('END:VEVENT');n++}
 L.push('END:VCALENDAR');return{n,text:L.map(fold).join('\r\n')+'\r\n'}}
async function alCalendar(){const r=alIcs();if(!r.n){toast('Nothing with a date to add yet. Follow-up dates, interviews, certifications and learning targets go in the calendar file.');return}await save('resume-engine-reminders-'+dayOf(Date.now())+'.ics',new Blob([r.text],{type:'text/calendar'}))}

/* ---- phone alerts through the shared push service at this site's own /push/ address ---- */
const Push={DB:'resume-engine-push',dev:null,perm:'default',next:0,sig:null,deb:null,chain:Promise.resolve(),ready:false,
 supported(){try{return !IN_CLAUDE&&location.protocol==='https:'&&'serviceWorker' in navigator&&typeof PushManager!=='undefined'&&typeof Notification!=='undefined'}catch(e){return false}},
 where(){if(IN_CLAUDE)return 'claude';try{if(location.protocol!=='https:')return 'local'}catch(e){}return this.supported()?'ok':'browser'},
 db(){return new Promise((res,rej)=>{try{const r=indexedDB.open(this.DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('kv'))r.result.createObjectStore('kv')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error||new Error('no storage'))}catch(e){rej(e)}})},
 async tx(mode,fn){const d=await this.db();return new Promise((res,rej)=>{const t=d.transaction('kv',mode),q=fn(t.objectStore('kv'));t.oncomplete=()=>{d.close();res(q&&q.result!==undefined?q.result:null)};t.onerror=t.onabort=()=>{d.close();rej(t.error)}})},
 get(k){return this.tx('readonly',s=>s.get(k)).then(v=>v==null?null:v)},set(k,v){return this.tx('readwrite',s=>s.put(v,k))},del(k){return this.tx('readwrite',s=>s.delete(k))},
 perms(){try{return typeof Notification==='undefined'?'default':Notification.permission}catch(e){return 'default'}},
 async api(method,path,body){let r;
  try{r=await fetch(path,{method,credentials:'same-origin',redirect:'manual',cache:'no-store',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined})}catch(e){throw new Error('The phone alert server could not be reached. Check the connection and try again.')}
  if(r.type==='opaqueredirect'||(r.status>=300&&r.status<400))throw new Error('Your sign-in to this site has expired. Reload the page, then try again.');
  const ct=(r.headers&&r.headers.get&&r.headers.get('content-type'))||'';let j=null;if(/json/i.test(ct)){try{j=await r.json()}catch(e){j=null}}
  if(!isObjA(j)){const e=new Error('Phone alerts are not set up at this address yet. Alerts in the app still work.');e.code='push_off';e.status=r.status||0;throw e}
  if(!r.ok){const e=new Error(typeof j.error==='string'?scrub(j.error).slice(0,200):'The phone alert server did not answer. Try again later.');e.status=r.status;throw e}return j},
 async load(){this.perm=this.perms();try{const d=await this.get('device');this.dev=d&&/^[0-9a-f]{32}$/.test(d.id)?d:null;const box=await this.get('outbox'),n=Date.now(),up=(Array.isArray(box)?box:[]).filter(e=>e&&e.at>n);this.next=up.length?up[0].at:0}catch(e){this.dev=null}this.ready=true},
 // Works out the next week's alerts, keeps their lines on this device and sends only their times. Quiet on failure unless asked.
 refresh(loud){this.chain=this.chain.then(async()=>{if(!this.dev)return 0;const box=alOutbox();this.sig=JSON.stringify(box);
  try{await this.set('outbox',box);await this.api('POST','/push/schedule',{id:this.dev.id,times:box.map(e=>e.at)});this.next=box.length?box[0].at:0;return box.length}
  catch(e){if(e&&(e.status===404||e.status===410)&&e.code!=='push_off'){this.dev=null;this.del('device').catch(()=>{})}logErr('phone alerts',e);if(loud)throw e;return 0}});return this.chain},
 async turnOn(){if(!this.supported())throw new Error(this.where()==='local'?'Phone alerts work only at the hosted web address. Alerts in the app still work here.':'This browser cannot show alerts. On iPhone, add the app to the Home Screen first and open it from there.');
  const p=await Notification.requestPermission();this.perm=p;if(p!=='granted')throw new Error('Alerts stay off: notifications are not allowed for this site. You can allow them in the browser settings.');
  await navigator.serviceWorker.register('sw.js');const[reg,j]=await Promise.all([navigator.serviceWorker.ready,this.api('GET','/push/key')]);const key=j&&j.key;
  if(typeof key!=='string'||!/^[A-Za-z0-9_-]{80,100}$/.test(key))throw new Error('Phone alerts are not set up at this address yet. Alerts in the app still work.');
  const old=await reg.pushManager.getSubscription(),sub=old||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(key)});
  const r=await this.api('POST','/push/subscribe',{endpoint:sub.endpoint});if(!r||!/^[0-9a-f]{32}$/.test(r.id))throw new Error('The phone alert server did not answer. Try again later.');
  this.dev={id:r.id};await this.set('device',this.dev);return this.refresh(true)},
 // Off on this device: the server forgets it, the browser drops the push address, and the stored lines go.
 async forget(callServer){const id=this.dev&&this.dev.id;this.dev=null;this.next=0;this.sig=null;
  if(callServer&&id)await this.api('DELETE','/push/device',{id}).catch(()=>null);
  try{const reg=navigator.serviceWorker&&navigator.serviceWorker.getRegistration?await navigator.serviceWorker.getRegistration():null,s=reg&&reg.pushManager?await reg.pushManager.getSubscription():null;if(s)await s.unsubscribe()}catch(e){}
  await Promise.all([this.del('device'),this.del('outbox'),this.del('shown')]).catch(()=>{})},
 async erase(){await this.forget(true).catch(()=>{});await new Promise(res=>{try{const r=indexedDB.deleteDatabase(this.DB);r.onsuccess=r.onerror=r.onblocked=()=>res()}catch(e){res()}})},
 async test(){if(!this.dev)throw new Error('Turn phone alerts on first.');const box=((await this.get('outbox'))||[]).filter(e=>e&&!e.test);box.unshift({id:'test'+Date.now().toString(36).slice(-6),test:true,at:Date.now(),title:'Resume Engine',body:'Phone alerts work on this device.'});await this.set('outbox',box);await this.api('POST','/push/test',{id:this.dev.id})},
 // After any change that moves an alert, the week's alerts are sent again a few seconds later.
 afterRender(){if(!this.dev)return;let sig;try{sig=JSON.stringify(alOutbox())}catch(e){return}if(sig===this.sig)return;this.sig=sig;clearTimeout(this.deb);this.deb=setTimeout(()=>this.refresh(),3000);if(this.deb&&this.deb.unref)this.deb.unref()},
 listen(){try{if(navigator.serviceWorker&&navigator.serviceWorker.addEventListener)navigator.serviceWorker.addEventListener('message',ev=>{if(ev&&ev.data&&ev.data.type==='resume-alerts'){location.hash='alerts';render()}})}catch(e){}},
 async start(){this.listen();await this.load();if(this.dev)await this.refresh();if(S.ready&&route()==='alerts')render()}};
function b64u(s){const t=String(s).replace(/-/g,'+').replace(/_/g,'/'),b=atob(t+'===='.slice(0,(4-t.length%4)%4)),o=new Uint8Array(b.length);for(let i=0;i<b.length;i++)o[i]=b.charCodeAt(i);return o}

/* ---- screen ---- */
function vAlerts(){const c=alCfg(),xs=alList(),today=dayOf(Date.now());let h='<div class="stack">';
 if(!c.setAt)h+='<div class="card" id="alertsSetup"><h2>Set up your alerts</h2><p class="lede">Alerts keep your search moving and keep you learning: follow-ups after you apply, interviews coming up, roles you saved but did not apply to, quiet spells, certifications that expire and a weekly learning goal. Choose what you want under Alert settings below, then tap the button. You can change any of it later.</p><ol class="small"><li>Switch off the kinds you do not want, and set how many days ahead each one warns you.</li><li>Add your certifications and learning plans under Learning and certifications.</li><li>On your phone, open the hosted web address and turn on phone alerts, or download the calendar file.</li></ol><div class="row"><button class="primary" data-act="alSetupDone">These alerts suit me</button></div></div>';
 h+='<div class="card" id="alertsList"><h2>Needs you</h2>'+(!c.on?'<p class="lede">Alerts are switched off. Switch them on under Alert settings.</p>':xs.length?'<div class="due al">'+xs.map(x=>'<div data-key="'+esc(x.key)+'"><b class="'+(x.status==='late'?'late':'soon')+'">'+(x.status==='late'?'Overdue':x.status==='today'?'Today':esc(fmtDay(x.date)))+'</b><span><span class="small">'+esc(x.label)+'.</span> '+esc(x.name)+(x.what?', '+esc(x.what):'')+'</span><span class="row al-acts"><button class="quiet" data-act="alOpen" data-id="'+esc(x.go)+'">Open</button><button class="quiet" data-act="alSnooze" data-id="'+esc(x.key)+'" data-n="1">Tomorrow</button><button class="quiet" data-act="alSnooze" data-id="'+esc(x.key)+'" data-n="7">Next week</button><button data-act="alDone" data-id="'+esc(x.key)+'">Done</button></span></div>').join('')+'</div><p class="small">Done quiets an alert until its date changes. It does not change the job itself: set a new follow-up date in the Dashboard table when you need another.</p>':'<p class="lede">Nothing needs you right now. Set follow-up dates in the Dashboard table, log interview times in Interview prep, and add learning plans below.</p>')+'</div>';
 // learning and certifications
 const L=learnItems(),goal=learnGoal(),mon=dMon(today),mins=learnMinutes(mon);
 h+='<div class="card" id="learnCard"><h2>Learning and certifications</h2><p class="lede">Keep developing while you search. Certifications with an expiry date warn you ahead of time; courses and reading with a target date remind you to finish.</p>'
  +'<div class="grid2"><label>Weekly learning goal (hours)<input type="text" inputmode="numeric" id="learnGoal" data-chg="alGoal" value="'+(goal||'')+'" placeholder="3"></label><div><span class="small">This week</span><p><b>'+hrs(mins)+'</b>'+(goal?' of '+goal+' hours':'')+'</p>'+(goal?'<div class="bar"><span style="width:'+Math.min(100,Math.round(100*mins/(goal*60)))+'%"></span></div>':'')+'</div></div>'
  +'<div class="row"><label>Minutes<input type="text" inputmode="numeric" id="l_min" data-draft="l_min" value="'+esc(D('l_min'))+'" placeholder="30" style="width:90px"></label><label>On<select id="l_logItem" data-draft="l_logItem"><option value="">General learning</option>'+L.filter(x=>!x.done).map(x=>'<option value="'+esc(x.id)+'"'+(D('l_logItem')===x.id?' selected':'')+'>'+esc(x.title)+'</option>').join('')+'</select></label><button data-act="alLog">Log learning</button></div>'
  +(L.length?'<div class="due al">'+L.map(x=>'<div><b class="'+(x.done?'':'soon')+'">'+esc((LEARN_KINDS.find(k=>k[0]===x.kind)||LEARN_KINDS[3])[1])+'</b><span>'+esc(x.title)+(x.target?'<span class="small">, target '+esc(fmtDay(x.target))+'</span>':'')+(x.expires?'<span class="small">, expires '+esc(fmtDay(x.expires))+'</span>':'')+(x.done?'<span class="small">, done'+(x.doneOn?' '+esc(fmtDay(x.doneOn)):'')+'</span>':'')+'</span><span class="row al-acts"><button class="quiet" data-act="alLearnDone" data-id="'+esc(x.id)+'">'+(x.done?'Not done':'Mark done')+'</button><button class="quiet" data-act="alLearnDel" data-id="'+esc(x.id)+'" data-confirm="Delete?">Delete</button></span></div>').join('')+'</div>':'<p class="small">No learning items yet.</p>')
  +'<h3>Add an item</h3><div class="grid2"><label>Kind<select id="l_kind" data-draft="l_kind">'+LEARN_KINDS.map(k=>'<option value="'+k[0]+'"'+(D('l_kind')===k[0]?' selected':'')+'>'+k[1]+'</option>').join('')+'</select></label><label>Name<input type="text" id="l_title" data-draft="l_title" value="'+esc(D('l_title'))+'" placeholder="For example: AWS Certified Cloud Practitioner"></label><label>Target date (optional)<input type="date" id="l_target" data-draft="l_target" value="'+esc(D('l_target'))+'"></label><label>Expires on (optional, for a certification)<input type="date" id="l_expires" data-draft="l_expires" value="'+esc(D('l_expires'))+'"></label></div><div class="row"><button class="primary" data-act="alLearnAdd">Add</button></div></div>';
 // settings
 h+='<div class="card" id="alertSettings"><h2>Alert settings</h2><label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="alOn" data-chg="alOn"'+(c.on?' checked':'')+'> Alerts on</label><div class="tablewrap"><table class="al-set"><thead><tr><th>Alert</th><th>On</th><th>Setting</th></tr></thead><tbody>'
  +AL_KINDS.map(x=>{const k=c.kinds[x.id],f=[];if('lead' in x)f.push('<label class="small">Days ahead<input type="text" inputmode="numeric" data-chg="alKind" data-id="'+x.id+'" data-k="lead" value="'+k.lead+'" style="width:64px"></label>');if('n' in x)f.push('<label class="small">'+esc(x.nLabel)+'<input type="text" inputmode="numeric" data-chg="alKind" data-id="'+x.id+'" data-k="n" value="'+k.n+'" style="width:64px"></label>');if('day' in x)f.push('<label class="small">Check on<select data-chg="alKind" data-id="'+x.id+'" data-k="day">'+WEEKDAYS.map((w,i)=>'<option value="'+(i+1)+'"'+(k.day===i+1?' selected':'')+'>'+w+'</option>').join('')+'</select></label>'+(x.id==='pace'?'<span class="small">'+(+S.profile.weekGoal?'Goal: '+(+S.profile.weekGoal)+' a week, set on the Dashboard.':'Set a weekly goal on the Dashboard to use this.')+'</span>':'<span class="small">'+(goal?'Goal: '+goal+' hours a week.':'Set a weekly learning goal above to use this.')+'</span>'));
   return '<tr><td>'+esc(x.label)+'</td><td><input type="checkbox" data-chg="alKind" data-id="'+x.id+'" data-k="on" aria-label="'+esc(x.label)+' on"'+(k.on?' checked':'')+'></td><td>'+f.join(' ')+'</td></tr>'}).join('')+'</tbody></table></div>'
  +(c.setAt?'<div class="row"><button class="quiet" data-act="alSetupAgain">Run alert setup again</button></div>':'')+'</div>';
 h+=vPushCard(c);
 h+='<div class="card" id="alertsCal"><h2>Add to your calendar</h2><p class="lede">Download a calendar file with your follow-up dates, interviews, certification expiries and learning targets, each with a reminder. Open it with Google Calendar, Outlook or your phone\u2019s calendar. It is a copy: download it again after you change dates.</p><div class="row"><button data-act="alIcs">Download calendar file</button></div></div>';
 return h+'</div>'}
function vPushCard(c){const w=Push.where();let body;
 if(w==='claude')body='<p class="small" id="pushNo">Phone alerts are not available inside Claude. The calendar file below can carry your reminders to your phone.</p>';
 else if(w==='local')body='<p class="small" id="pushNo">Phone alerts work at the hosted web address, not on a copy started on this computer. Everything on this page still works here, and the calendar file below can carry your reminders to your phone.</p>';
 else if(w!=='ok')body='<p class="small" id="pushNo">This browser cannot show alerts. On Android, open the web address in Chrome. On iPhone, add it to the Home Screen first (Share, then Add to Home Screen) and open it from there.</p>';
 else if(Push.dev)body='<p class="small" id="pushOn"><span class="chip hit">On for this device</span> '+(Push.next?'Next alert: '+esc(fmtDay(dayOf(Push.next)))+' at '+esc(fmtTime(Push.next))+'.':'Nothing is due in the next week.')+'</p><div class="row"><button data-act="alPushTest">Send a test alert</button><button class="quiet" data-act="alPushOff">Turn off on this device</button></div>';
 else if(Push.perm==='denied')body='<p class="small" id="pushBlocked">Notifications are blocked for this site. Allow them in the browser settings for this site, then come back here.</p>';
 else body='<div class="row"><button class="primary" data-act="alPushOn">Turn on phone alerts on this device</button></div>';
 return '<div class="card" id="pushCard"><h2>Phone alerts</h2><p class="lede">One alert a day at your chosen hour for what is due, plus one two hours before an interview that has a time, even while the app is closed. The alert server gets only the times. What an alert says is kept on this device.</p><div class="grid2"><label>Alert hour<select data-chg="alHour">'+Array.from({length:18},(_,i)=>i+5).map(hh=>'<option value="'+hh+'"'+(c.hour===hh?' selected':'')+'>'+esc(fmtTime(new Date(2026,0,1,hh).getTime()))+'</option>').join('')+'</select></label><label>What an alert shows<select data-chg="alShow">'+AL_SHOW.map(s=>'<option value="'+s[0]+'"'+(c.show===s[0]?' selected':'')+'>'+s[1]+'</option>').join('')+'</select></label></div>'+body+'<p class="small">Alert times are worked out when you open the app, for the next week. Open it at least once a week to keep them coming.</p></div>'}

/* ---- taps and changes, called from the page's own handlers in 12-events.js ---- */
const AL_ACTS={
 alOpen:id=>{const t=AL_KINDS.some(x=>x.go===id)?id:'alerts';location.hash=t;render()},
 alSnooze:(id,b)=>{if(alSnooze(id,b&&b.dataset.n))toast(b&&b.dataset.n==='7'?'Snoozed for a week.':'Snoozed until tomorrow.')},
 alDone:id=>{if(alDone(id))toast('Done. This alert stays quiet until its date changes.')},
 alSetupDone:()=>{alSave(c=>{c.setAt=Date.now()});toast('Alerts are set. Change them here any time.')},
 alSetupAgain:()=>{alSave(c=>{c.setAt=0});const el=document.getElementById('alertsSetup');if(el&&el.scrollIntoView)try{el.scrollIntoView({block:'start'})}catch(e){}},
 alLearnAdd:()=>{const title=D('l_title').trim().replace(/\s+/g,' ').slice(0,160),target=D('l_target').trim(),expires=D('l_expires').trim(),kind=LEARN_KINDS.some(k=>k[0]===D('l_kind'))?D('l_kind'):'cert';
  if(!title){toast('Give the item a name.','bad');return}if((target&&!isDay(target))||(expires&&!isDay(expires))){toast('Dates are year, month and day, like 2027-03-31.','bad');return}
  const xs=learnItems();if(xs.length>=200){toast('You can keep up to 200 learning items.','bad');return}
  xs.push({id:uid('l'),kind,title,target,expires,done:false,doneOn:''});S.profile.learn=xs;for(const k of ['l_title','l_target','l_expires'])S.ui.draft[k]='';Store.state('profile');render();toast('Added '+title+'.')},
 alLearnDone:id=>{const xs=learnItems(),x=xs.find(i=>i.id===id);if(!x)return;x.done=!x.done;x.doneOn=x.done?dayOf(Date.now()):'';S.profile.learn=xs;Store.state('profile');render()},
 alLearnDel:id=>{const xs=learnItems().filter(i=>i.id!==id);S.profile.learn=xs;S.profile.learnLog=learnLog().map(x=>x.id===id?Object.assign(x,{id:''}):x);alTidy();Store.state('profile');render()},
 alLog:()=>{const min=parseInt(D('l_min'),10),id=D('l_logItem');if(!(min>0&&min<=600)){toast('Minutes: 1 to 600.','bad');return}
  const log=learnLog();log.push({d:dayOf(Date.now()),min,id:learnItems().some(x=>x.id===id)?id:''});S.profile.learnLog=log.slice(-500);S.ui.draft.l_min='';Store.state('profile');render();toast(min+' minutes logged.')},
 alIcs:()=>alCalendar(),
 alPushOn:async()=>{try{const n=await Push.turnOn();toast('Phone alerts are on for this device. '+(n?n+(n===1?' alert is':' alerts are')+' set for the next week.':'Nothing is due in the next week.'))}catch(e){logErr('phone alerts',e);toast(e&&e.message||'Phone alerts could not be turned on.','bad')}render()},
 alPushOff:async()=>{await Push.forget(true);render();toast('Phone alerts are off for this device.')},
 alPushTest:async()=>{try{await Push.test();toast('Test alert sent. It should show on this device in a few seconds.')}catch(e){logErr('phone alerts',e);toast(e&&e.message||'The test alert did not go.','bad')}}};
function AL_CHG(c,t,id,k){if(!/^al[A-Z]/.test(c))return false;
 if(c==='alOn')alSave(x=>{x.on=!!t.checked});
 else if(c==='alKind'){const def=AL_KINDS.find(x=>x.id===id);if(!def)return true;if(k==='on')alSave(x=>{x.kinds[id].on=!!t.checked});
  else if(k in def){const max=k==='lead'?90:k==='n'?def.nMax:7,min=k==='lead'?0:1,v=parseInt(t.value,10);if(!(v>=min&&v<=max)){toast((k==='lead'?'Days ahead':k==='n'?def.nLabel:'Day')+': '+min+' to '+max+'.','bad');render();return true}alSave(x=>{x.kinds[id][k]=v})}}
 else if(c==='alHour')alSave(x=>{x.hour=parseInt(t.value,10)});
 else if(c==='alShow')alSave(x=>{x.show=t.value});
 else if(c==='alGoal'){S.profile.learnGoal=Math.max(0,Math.min(40,parseInt(t.value,10)||0));Store.state('profile');render()}
 return true}
