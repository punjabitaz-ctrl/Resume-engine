// Alerts (0.23.0): follow-ups, interviews, saved roles, quiet spells, weekly goals, certifications and learning; snooze and done; settings;
// the phone's lines and times; the calendar file; the first-run guide and tour; phone alerts at the hosted address (and graceful on a
// local copy or where the push service is not set up); the service worker; untrusted saved data.
const fs=require('fs'),path=require('path'),vm=require('vm');const {JSDOM}=require('jsdom');
const html=require('./load')();const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const root=path.join(__dirname,'..');
function mk(url,opt={}){const calls=[];const dom=new JSDOM(html,{runScripts:'dangerously',url,pretendToBeVisual:true,beforeParse(w){w.scrollTo=()=>{};
  Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto,configurable:true});w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;
  const f=require('fake-indexeddb');w.indexedDB=new f.IDBFactory();w.structuredClone=w.structuredClone||(o=>JSON.parse(JSON.stringify(o)));
  Object.defineProperty(w.navigator,'storage',{value:{persisted:async()=>true,persist:async()=>true},configurable:true});
  w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.__saved=[];w.HTMLAnchorElement.prototype.click=function(){w.__saved.push(this.download)};
  w.localStorage.setItem('resume-engine-prefs',JSON.stringify({tourDone:1}));
  if(opt.push){const sub={endpoint:'https://fcm.googleapis.com/fcm/send/abc',unsubscribe:async()=>{w.__unsub=1;return true}};let have=null;
   const reg={pushManager:{getSubscription:async()=>have,subscribe:async o=>{w.__subOpts=o;have=sub;return sub}}};
   Object.defineProperty(w.navigator,'serviceWorker',{value:{register:async s=>{w.__sw=s;return reg},ready:Promise.resolve(reg),getRegistration:async()=>reg,addEventListener:(t,fn)=>{w.__swMsg=fn}},configurable:true});
   w.PushManager=function(){};w.Notification={permission:'default',requestPermission:async()=>{w.Notification.permission=opt.perm||'granted';return w.Notification.permission}}}
  w.fetch=async(u,o={})=>{calls.push({u:String(u),m:o.method||'GET',b:o.body?JSON.parse(o.body):null});return opt.fetch?opt.fetch(String(u),o):{ok:false,status:404,type:'basic',headers:{get:()=>'text/html'},json:async()=>{throw new Error('html')}}}}});
 const w=dom.window;return{w,d:w.document,calls}}
const J=o=>({ok:true,status:200,type:'basic',headers:{get:()=>'application/json'},json:async()=>o});
(async()=>{
 // ---------- a local copy (http://localhost) ----------
 let {w,d,calls}=mk('http://localhost:8000/#alerts');await wait(300);let R=w.__re,S=R.S;
 const click=(sel,doc=d)=>{const el=doc.querySelector(sel);if(!el)throw new Error('no '+sel);el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}))};
 const change=(sel,v)=>{const el=d.querySelector(sel);if(!el)throw new Error('no '+sel);if(el.type==='checkbox')el.checked=v;else el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}))};
 const view=()=>d.querySelector('#view').innerHTML,go=async h=>{w.location.hash=h;await wait(20);R.render()};
 ok(d.querySelectorAll('#tabs a').length===2&&[...d.querySelectorAll('#tabs a')][1].getAttribute('href')==='#alerts'&&[...d.querySelectorAll('#tabs a')][1].textContent.includes('Alerts')&&d.querySelector('#nav a[aria-current]').textContent.includes('Home'),'Alerts has its own tab under Home, next to the Overview');
 ok(!!d.querySelector('#alertsSetup')&&view().includes('These alerts suit me'),'a fresh copy shows the alert setup step');
 ok(d.querySelector('#pushNo')&&d.querySelector('#pushNo').textContent.includes('hosted web address')&&!d.querySelector('[data-act=alPushOn]'),'on a copy started on this computer, phone alerts are not offered and the page says where they work');
 ok(!calls.some(c=>c.u.includes('/push/')),'a local copy never calls the phone alert server');
 const today=R.dayOf(Date.now()),T=n=>R.dAdd(today,n),at=(s,h)=>new Date(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10),h||9).getTime();
 // seed jobs
 const old=at(T(-20));
 S.jobs.push({id:'jA',company:'Acme',title:'Partner Manager',jdText:'x',status:'Applied',appliedAt:at(T(-9)),statusAt:at(T(-9)),addedAt:old},
  {id:'jB',company:'Beta',title:'Channel Lead',jdText:'x',status:'Interview',next:'Send the case study',nextDate:today,addedAt:old},
  {id:'jC',company:'Gamma',title:'Alliances Director',jdText:'x',status:'Saved',addedAt:at(T(-6))},
  {id:'jD',company:'Delta',title:'Sales Engineer',jdText:'x',status:'Interview',addedAt:old,prep:{rounds:[{id:'r1',stage:'manager',date:T(1)+'T14:00',who:'Sam',debrief:{}}],practice:{}}},
  {id:'jE',company:'Echo',title:'Account Lead',jdText:'x',status:'Rejected',nextDate:today,addedAt:old});
 let L=R.alList(),key=k=>L.find(x=>x.key===k);
 ok(key('follow:auto-jA')&&key('follow:auto-jA').status==='late'&&key('follow:auto-jA').date===R.workdays(R.dayOf(at(T(-9))),3),'an application with no follow-up date gets one 3 workdays after applying, shown as overdue once passed');
 ok(key('follow:jB')&&key('follow:jB').status==='today'&&key('follow:jB').what==='Send the case study','a follow-up date set in the table alerts on its day with its next step');
 ok(key('saved:jC')&&key('saved:jC').status==='late','a role saved 6 days ago and not applied to alerts after 5 days');
 ok(key('interview:jD.r1')&&key('interview:jD.r1').status==='soon'&&key('interview:jD.r1').alerts&&/with Sam at/.test(key('interview:jD.r1').what),'an interview tomorrow shows a day ahead, with who and when');
 ok(!L.some(x=>x.id&&x.id.includes('jE')),'a rejected job never alerts');
 ok(L[0].status==='late'&&L.findIndex(x=>x.status==='today')>L.findIndex(x=>x.status==='late'),'overdue items come first');
 await go('alerts');ok(d.querySelector('#tabs a[href="#alerts"] .tabn')&&d.querySelector('#tabs a[href="#alerts"] .tabn').textContent===String(L.filter(x=>x.status!=='soon').length),'the tab shows how many are overdue or due today');
 ok(d.querySelectorAll('#alertsList [data-key]').length===L.length&&view().includes('Partner Manager at Acme'),'the Needs you list shows each one');
 // quiet spell
 ok(!L.some(x=>x.kind==='quiet'),'no quiet-spell alert while the search is active');
 for(const j of S.jobs){j.addedAt=old;if(j.appliedAt)j.appliedAt=old;if(j.statusAt)j.statusAt=old}
 L=R.alList();ok(L.some(x=>x.key==='quiet:search'&&x.status==='late'),'after 7 days with no job-search activity, a quiet-spell alert shows');
 S.jobs.push({id:'jF',company:'Fox',title:'Partner Director',jdText:'x',status:'Saved',addedAt:Date.now()});L=R.alList();
 ok(!L.some(x=>x.kind==='quiet'),'adding a job ends the quiet spell');
 // weekly application goal
 const mon=R.dMon(today),thu=R.dAdd(mon,3);S.profile.weekGoal=5;
 ok(R.alList(thu).some(x=>x.key==='pace:'+mon&&x.what.includes('of 5 applications')),'with a weekly application goal, Thursday checks the week and alerts when behind');
 ok(!R.alList(R.dAdd(mon,2)).some(x=>x.kind==='pace'),'the goal check waits for its day');
 // snooze and done
 click('[data-act=alSnooze][data-id="follow:jB"][data-n="1"]');await wait(30);
 ok(!R.alList().some(x=>x.key==='follow:jB')&&R.alList(T(1)).some(x=>x.key==='follow:jB'&&x.alerts),'Tomorrow snoozes an alert to the next day, when it alerts again');
 ok(S.jobs.find(j=>j.id==='jB').nextDate===today,'snoozing does not change the job');
 click('[data-act=alDone][data-id="saved:jC"]');await wait(30);
 ok(!R.alList().some(x=>x.key==='saved:jC')&&!R.alList(T(14)).some(x=>x.key==='saved:jC'),'Done quiets an alert');
 click('[data-act=alDone][data-id="follow:auto-jA"]');await wait(30);ok(!R.alList().some(x=>x.key==='follow:auto-jA'),'Done on a follow-up quiets it');
 S.jobs.find(j=>j.id==='jA').nextDate=T(2);ok(R.alList(T(2)).some(x=>x.key==='follow:jA'),'a new follow-up date brings a new alert');
 ok(S.profile.alerts&&S.profile.alerts.rec['saved:jC'].ack&&R.snapshot().profile.alerts,'snoozes and done marks are saved with the profile, so backups carry them');
 // settings
 await go('alerts');change('[data-chg=alKind][data-id=interview][data-k=on]',false);await wait(20);
 ok(!R.alList().some(x=>x.kind==='interview')&&R.alCfg().kinds.interview.on===false,'switching a kind off removes its alerts');
 change('[data-chg=alKind][data-id=interview][data-k=on]',true);await wait(20);
 change('[data-chg=alKind][data-id=follow][data-k=n]','5');await wait(20);ok(R.alCfg().kinds.follow.n===5,'the follow-up workdays can be changed');
 change('[data-chg=alKind][data-id=cert][data-k=lead]','500');await wait(20);ok(R.alCfg().kinds.cert.lead===60&&d.querySelector('#toast').textContent.includes('0 to 90'),'an out-of-range heads-up is refused and says the range');
 change('[data-chg=alKind][data-id=cert][data-k=lead]','30');await wait(20);ok(R.alCfg().kinds.cert.lead===30,'heads-up days can be changed per kind');
 // learning and certifications
 Object.assign(S.ui.draft,{l_kind:'cert',l_title:'AWS Certified Cloud Practitioner',l_expires:T(20),l_target:''});click('[data-act=alLearnAdd]');await wait(20);
 Object.assign(S.ui.draft,{l_kind:'course',l_title:'Negotiation course',l_target:T(3),l_expires:''});click('[data-act=alLearnAdd]');await wait(20);
 Object.assign(S.ui.draft,{l_kind:'book',l_title:'Later reading',l_target:T(40),l_expires:''});click('[data-act=alLearnAdd]');await wait(20);
 Object.assign(S.ui.draft,{l_kind:'course',l_title:'',l_target:''});click('[data-act=alLearnAdd]');await wait(20);
 ok(R.learnItems().length===3&&d.querySelector('#toast').textContent.includes('name'),'learning items are added; one with no name is refused');
 L=R.alList();const cert=R.learnItems()[0],course=R.learnItems()[1];
 ok(L.some(x=>x.key==='cert:'+cert.id&&x.status==='soon')&&L.some(x=>x.key==='learn:'+course.id)&&!L.some(x=>x.name==='Later reading'),'a certification expiring in 20 days and a course due in 3 show; reading due in 40 days waits');
 click('[data-act=alLearnDone][data-id="'+course.id+'"]');await wait(20);ok(!R.alList().some(x=>x.key==='learn:'+course.id)&&R.learnItems()[1].done,'marking a course done ends its target-date alert');
 change('#learnGoal','2');await wait(20);const fri=R.dAdd(mon,4);
 ok(S.profile.learnGoal===2&&R.alList(fri).some(x=>x.key==='goal:'+mon),'a weekly learning goal checks on Friday and alerts when behind');
 S.ui.draft.l_min='120';click('[data-act=alLog]');await wait(20);
 ok(R.learnLog().length===1&&!R.alList(fri).some(x=>x.kind==='goal')&&view().includes('2 hours'),'logging two hours meets the goal and the alert goes');
 // the phone's lines
 const box=R.alOutbox(),now=Date.now();
 ok(box.length>0&&box.length<=21&&box.every(e=>e.at>now&&e.at<=now+8*864e5)&&new Set(box.map(e=>e.at)).size===box.length,'phone alerts: at most 21, all within the next 8 days, one per time');
 const ivAt=at(T(1),14)-2*36e5;ok(box.some(e=>e.at===ivAt&&/interview/i.test(e.title)),'an interview with a time gets its own alert two hours before');
 const day=box.find(e=>e.id.startsWith('d'));ok(day&&new Date(day.at).getHours()===9&&day.title.startsWith('Jobs'),'the daily alert comes at 9 by default');
 const txt=box.map(e=>e.title+' '+e.body).join(' ');ok(!/Acme|Beta|Delta|Gamma|Sam/.test(txt),'by default an alert names the kind of reminder, never a company or person');
 click('[data-act=alSetupDone]');await wait(20);change('[data-chg=alShow]','names');await wait(20);
 ok(R.alOutbox().some(e=>/Sales Engineer at Delta/.test(e.body)),'with names chosen, the alert names the role');
 change('[data-chg=alShow]','generic');await wait(20);ok(R.alOutbox().every(e=>e.title==='Jobs'&&!/Delta|Acme|interview/i.test(e.body)),'with a general line chosen, the alert says only that something needs you');
 change('[data-chg=alHour]','7');await wait(20);ok(R.alOutbox().filter(e=>e.id.startsWith('d')).every(e=>new Date(e.at).getHours()===7),'the daily alert hour can be changed');
 ok(!/[–—]/.test(view()+JSON.stringify(R.alOutbox())+R.alLine(R.alList(),'kind').body),'no em or en dash anywhere in alert text');
 // calendar file
 const ics=R.alIcs();ok(ics.n>=3&&ics.text.startsWith('BEGIN:VCALENDAR\r\n')&&/SUMMARY:Interview: Sales Engineer at Delta/.test(ics.text)&&/TRIGGER:-PT2H/.test(ics.text)&&/DTSTART;VALUE=DATE:/.test(ics.text)&&!/quiet|pace/.test(ics.text)&&ics.text.split('\r\n').every(l=>l.length<=75),'the calendar file holds dated reminders with alarms, in a form calendar apps read');
 click('[data-act=alIcs]');await wait(50);ok(w.__saved.some(n=>/^resume-engine-reminders-\d{4}-\d{2}-\d{2}\.ics$/.test(n)),'Download calendar file saves an .ics file');
 // first-run guide and tour
 ok(R.guideSteps()[6][1]==='Set up your alerts'&&R.guideSteps()[6][0]===true&&!d.querySelector('#alertsSetup'),'These alerts suit me ticks the alerts step in the start guide and closes the setup card');
 click('[data-act=alSetupAgain]');await wait(20);ok(R.guideSteps()[6][0]===false&&!!d.querySelector('#alertsSetup')&&R.alCfg().kinds.cert.lead===30,'Run alert setup again brings the setup step back and keeps the settings');
 await go('dash');ok(view().includes('href="#alerts"')&&view().includes('of 8 done'),'the start checklist links to the alerts step');
 ok(R.TOUR.some(s=>s.tab==='alerts'&&s.sel==='#alertsList'),'the guided tour has an alerts step');
 R.Tour.start();for(let i=0;i<30&&!((d.querySelector('#tourTitle')||{}).textContent||'').includes('Stay on track');i++)d.querySelector('[data-tour=next]').click();
 ok(d.querySelector('#tourTitle').textContent.includes('Stay on track')&&w.location.hash==='#alerts'&&!!d.querySelector('#alertsList'),'the tour opens the Alerts tab and points at the list');R.Tour.end();
 // untrusted data
 S.profile.alerts={on:true,hour:'99',show:'<b>',kinds:{follow:{n:-4,lead:'x'},quiet:'bad'},rec:{'__proto__':{ack:today},'evil key':{ack:today},'follow:jB':{snooze:'<img>',ack:'2026-99-99'}},setAt:'x'};
 S.profile.learn=[{id:'bad id"><img',title:'x'},{id:'l1',title:'<img src=x onerror=alert(1)>',kind:'<script>',target:T(2)},'str',null];
 const c=R.alCfg();ok(c.hour===9&&c.show==='kind'&&c.kinds.follow.n===3&&c.kinds.follow.lead===0&&c.kinds.quiet.on===true&&!Object.keys(c.rec).length&&c.setAt===0,'saved alert settings are cleaned before use: bad values fall back to defaults and bad records are dropped');
 await go('alerts');ok(R.learnItems().length===1&&R.learnItems()[0].kind==='other'&&!d.querySelector('#view img')&&view().includes('&lt;img'),'a crafted learning item cannot add markup to the page');
 S.profile.learn[1].title='Course \u2014 part one';const ds=R.dashScan();ok(ds.where.includes('1 in learning plan')&&!ds.where.some(x=>/contact header/.test(x)),'the no-dash check covers learning items, under their own name');
 w.close();

 // ---------- the hosted address, push service set up ----------
 const KEY='B'+'x'.repeat(86),DEV='0123456789abcdef0123456789abcdef',srv={sched:[],test:0,del:0};
 const fetchOk=(u,o)=>{const b=o.body?JSON.parse(o.body):null;if(u.endsWith('/push/key'))return J({key:KEY});if(u.endsWith('/push/subscribe'))return J({id:DEV});if(u.endsWith('/push/schedule')){srv.sched.push(b);return J({count:b.times.length})}if(u.endsWith('/push/test')){srv.test++;return J({sent:true})}if(u.endsWith('/push/device')){srv.del++;return J({removed:true})}return J({})};
 ({w,d,calls}=mk('https://resume.example/#alerts',{push:true,fetch:fetchOk}));await wait(300);R=w.__re;S=R.S;
 const clickP=sel=>d.querySelector(sel).dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
 S.jobs.push({id:'jD',company:'Delta',title:'Sales Engineer',jdText:'x',status:'Interview',addedAt:Date.now(),prep:{rounds:[{id:'r1',stage:'screen',date:T(1)+'T15:00',who:'Pat',debrief:{}}],practice:{}}},{id:'jB',company:'Beta',title:'Channel Lead',jdText:'x',status:'Applied',nextDate:T(2),addedAt:Date.now()});
 R.render();ok(!!d.querySelector('[data-act=alPushOn]'),'at the hosted address, a phone can turn on alerts');
 clickP('[data-act=alPushOn]');await wait(150);
 ok(w.__sw==='sw.js'&&w.__subOpts&&w.__subOpts.userVisibleOnly===true&&w.__subOpts.applicationServerKey.length===65,'turning on registers the service worker and subscribes with the server key');
 const sub=calls.find(c=>c.u==='/push/subscribe');ok(sub&&sub.m==='POST'&&sub.b.endpoint==='https://fcm.googleapis.com/fcm/send/abc'&&Object.keys(sub.b).length===1,'the phone sends only its push address to subscribe');
 const sent=srv.sched[0];ok(sent&&sent.id===DEV&&Array.isArray(sent.times)&&sent.times.length===R.alOutbox().length&&sent.times.length>0&&Object.keys(sent).length===2,'the server gets only the device id and the alert times');
 ok(!calls.some(c=>c.b&&/Delta|Beta|Sales|Pat/.test(JSON.stringify(c.b))),'no role, company or name ever goes to the alert server');
 const stored=await R.Push.get('outbox');ok(Array.isArray(stored)&&stored.length===sent.times.length&&stored.every(e=>typeof e.title==='string'&&typeof e.body==='string'),'the lines the phone shows are kept on this device');
 R.render();ok(d.querySelector('#pushOn')&&d.querySelector('#pushOn').textContent.includes('On for this device')&&/Next alert/.test(d.querySelector('#pushOn').textContent),'the card shows alerts on and the next alert time');
 clickP('[data-act=alPushTest]');await wait(80);ok(srv.test===1&&(await R.Push.get('outbox'))[0].test===true,'Send a test alert saves a test line and asks the server for one push');
 S.jobs.find(j=>j.id==='jB').nextDate=T(1);R.render();await wait(3300);
 ok(srv.sched.length===2&&srv.sched[1].times.length>=1,'a changed date sends the new week of times a few seconds later');
 R.render();await wait(3300);ok(srv.sched.length===2,'nothing is sent again when nothing changed');
 // the service worker
 const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8'),shown=[],opened=[];const f2=require('fake-indexeddb');
 const ctx={URL,Date,Promise,console,indexedDB:new f2.IDBFactory(),self:null};const hs={};
 ctx.self={location:{href:'https://resume.example/sw.js',origin:'https://resume.example'},addEventListener:(t,fn)=>{hs[t]=fn},skipWaiting(){},registration:{showNotification:async(t,o)=>{shown.push({t,o})}},clients:{claim:async()=>{},matchAll:async()=>[],openWindow:async u=>{opened.push(u)}}};
 vm.createContext(ctx);vm.runInContext(sw,ctx);
 ok(!hs.fetch&&hs.push&&hs.notificationclick,'the service worker handles pushes and taps only, and never touches a page request');
 await ctx.set('outbox',[{id:'d20261209',at:Date.now()-60000,title:'Jobs: 2 things need you',body:'A follow-up and an interview: 2 due today.'},{id:'d20261210',at:Date.now()+864e5,title:'later',body:'later'}]);
 const push=async()=>{let p;hs.push({waitUntil:x=>{p=x}});await p};
 await push();ok(shown[0]&&shown[0].t==='Jobs: 2 things need you'&&shown[0].o.body.includes('2 due today')&&shown[0].o.tag==='resume-alerts','an empty push shows the line saved for the alert that is due');
 await push();ok(shown[1]&&shown[1].t==='Jobs'&&!/later/.test(shown[1].o.body),'a push with nothing due shows a general line, never a future one');
 let pc;hs.notificationclick({notification:{close(){}},waitUntil:x=>{pc=x}});await pc;ok(opened[0]==='https://resume.example/#alerts','tapping an alert opens the app at its Alerts tab');
 // turning off and deleting everything
 clickP('[data-act=alPushOff]');await wait(100);ok(srv.del===1&&w.__unsub===1&&!(await R.Push.get('device'))&&!(await R.Push.get('outbox')),'turning off tells the server to forget the phone, drops the push address and the saved lines');
 w.close();

 // ---------- hosted, but the push service is not set up (the page answers in place of /push/) ----------
 ({w,d,calls}=mk('https://resume.example/#alerts',{push:true,fetch:()=>({ok:true,status:200,type:'basic',headers:{get:()=>'text/html; charset=utf-8'},json:async()=>{throw new Error('html')}})}));await wait(300);R=w.__re;S=R.S;
 S.jobs.push({id:'jB',company:'Beta',title:'Channel Lead',jdText:'x',status:'Applied',nextDate:today,addedAt:Date.now()});R.render();
 d.querySelector('[data-act=alPushOn]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));await wait(150);
 ok(d.querySelector('#toast').textContent.includes('not set up at this address')&&!R.Push.dev&&!!d.querySelector('[data-act=alPushOn]'),'where the push service is not set up, turning on says so and nothing breaks');
 ok(R.alList().some(x=>x.key==='follow:jB')&&d.querySelectorAll('#alertsList [data-key]').length===1,'alerts in the app still work there');
 w.close();
 // notifications refused
 ({w,d,calls}=mk('https://resume.example/#alerts',{push:true,perm:'denied',fetch:fetchOk}));await wait(300);R=w.__re;
 d.querySelector('[data-act=alPushOn]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));await wait(100);R.render();
 ok(!calls.some(c=>c.u.includes('/push/'))&&d.querySelector('#pushBlocked'),'when notifications are refused, nothing is sent and the card says how to allow them');
 w.close();
 // files the hosted copy needs
 const man=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8')),idx=fs.readFileSync(path.join(root,'index.html'),'utf8');
 ok(man.display==='standalone'&&man.icons.every(i=>fs.existsSync(path.join(root,i.src)))&&/rel="manifest"/.test(idx)&&/apple-touch-icon/.test(idx),'the app can be added to a phone home screen (needed for alerts on iPhone)');
 ok(/\.webmanifest/.test(fs.readFileSync(path.join(root,'serve.py'),'utf8')),'the local server serves the manifest with its type');
 ok(fs.existsSync(path.join(root,'docs/PHONE-ALERTS.md'))&&/ACCESS_AUD_RESUME/.test(fs.readFileSync(path.join(root,'docs/PHONE-ALERTS.md'),'utf8')),'the phone alert setup steps are written down');
})();
