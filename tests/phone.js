// Phone layout: compact top bar, sideways tab strip that keeps the open tab in view, jobs as cards, tap targets, readable charts, tour docking.
const fs=require('fs'),path=require('path');const {JSDOM}=require('jsdom');
const html=require('./load')();const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const root=path.join(__dirname,'..'),css=fs.readFileSync(path.join(root,'app.css'),'utf8'),index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const block=(q)=>{const i=css.indexOf(q);if(i<0)return '';let d=0,j=css.indexOf('{',i);for(let k=j;k<css.length;k++){if(css[k]==='{')d++;else if(css[k]==='}'&&!--d)return css.slice(j,k+1)}return ''};
(async()=>{
 ok(/<meta name="viewport" content="width=device-width, initial-scale=1">/.test(index),'the page tells phones to use their own width');
 const ph=block('@media (max-width:640px){\n .wrap'),coarse=block('@media (pointer:coarse){\n button');
 ok(ph.length>0&&/\.tools\{margin-left:auto\}/.test(ph)&&/@media \(max-width:640px\)\{\n \.nav\{position:fixed;left:0;right:0;bottom:0/.test(css)&&/env\(safe-area-inset-bottom/.test(block('@media (max-width:640px){\n .nav')),'on a phone the sections become a bottom bar that clears the home bar, and the top bar keeps one line');
 ok(/\.card\{padding:16px 14px/.test(ph)&&/\.kpis\{grid-template-columns:repeat\(2/.test(ph),'cards are tighter and the dashboard numbers sit two to a row');
 ok(/table\.jt,table\.jt tbody,table\.jt tr,table\.jt td\{display:block/.test(ph)&&/content:attr\(data-label\)/.test(ph)&&/table\.jt\{min-width:0\}/.test(ph),'the job table turns into one labelled card per job instead of a 980px wide table');
 ok(/font-size:16px/.test(block('@media (max-width:640px),(pointer:coarse)')),'text fields are 16px on phones, so typing does not zoom the page');
 ok(/min-height:44px/.test(coarse)&&/width:22px!important/.test(coarse),'buttons and fields are at least 44px tall on touch screens, tick boxes 22px');
 ok(/env\(safe-area-inset-bottom/.test(ph),'the working bar and messages clear the phone home bar');
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost:8000/#dash',pretendToBeVisual:true,beforeParse(w){w.scrollTo=()=>{};
  Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto,configurable:true});w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;
  const f=require('fake-indexeddb');w.indexedDB=new f.IDBFactory();w.structuredClone=w.structuredClone||(o=>JSON.parse(JSON.stringify(o)));
  Object.defineProperty(w.navigator,'storage',{value:{persisted:async()=>true,persist:async()=>true},configurable:true});
  w.localStorage.setItem('resume-engine-prefs',JSON.stringify({tourDone:1}));
  w.innerWidth=375;w.innerHeight=700;w.HTMLElement.prototype.getBoundingClientRect=function(){return{top:90,left:20,width:120,height:30,right:140,bottom:120}}}});
 const w=dom.window,d=w.document;await wait(300);const R=w.__re,S=R.S,now=Date.now(),iso=t=>new Date(t).toISOString().slice(0,10);
 S.jobs.push({id:'j1',company:'Acme',title:'Partner Manager',status:'Applied',statusAt:now,appliedAt:now,addedAt:now,source:'Referral',next:'Email recruiter',nextDate:iso(now)});
 S.jobs.push({id:'j2',company:'Beta',title:'Channel Lead',status:'Saved',addedAt:now,url:'https://jobs.example/2'});
 w.location.hash='#dash';await wait(30);R.render();
 const heads=[...d.querySelectorAll('table.jt thead th')].map(t=>t.textContent),rows=[...d.querySelectorAll('table.jt tbody tr')];
 ok(rows.length===2&&rows.every(r=>[...r.children].slice(1).map(c=>c.getAttribute('data-label')).join('|')===heads.slice(1).join('|')),'every field in a job card carries the same label as its table column');
 ok(rows.every(r=>r.children[0].classList.contains('role')&&!r.children[0].hasAttribute('data-label')),'the role and company head each job card without a label');
 const wide=[...d.querySelectorAll('.chart svg')];ok(wide.length>=3&&wide.every(s=>s.classList.contains('wide')===(s.getAttribute('viewBox').split(' ')[2]==='560')),'the wide bar charts are marked so their text grows on phones, the round chart is left as is');
 ok(/\.chart svg\.wide text\{font-size:19px\}/.test(ph),'chart labels stay about 11px on a phone screen');
 // the tab strip scrolls so the open tab is in view
 const strip=d.querySelector('#tabs');Object.defineProperty(strip,'scrollWidth',{value:1200,configurable:true});Object.defineProperty(strip,'clientWidth',{value:360,configurable:true});Object.defineProperty(strip,'offsetLeft',{value:0,configurable:true});
 const place=()=>{for(const [i,a] of [...strip.children].entries()){Object.defineProperty(a,'offsetLeft',{value:i*100,configurable:true});Object.defineProperty(a,'offsetWidth',{value:80,configurable:true})}};
 w.location.hash='#calls';await wait(30);R.render();const s1=strip;Object.defineProperty(s1,'scrollWidth',{value:1200,configurable:true});Object.defineProperty(s1,'clientWidth',{value:360,configurable:true});place();w.centerTab();
 const cur=strip.querySelector('[aria-current]');ok(cur&&cur.textContent.includes('Outreach')&&strip.scrollLeft===Math.max(0,cur.offsetLeft-(360-80)/2),'opening a tab far along the strip scrolls it into the middle of the screen');
 w.location.hash='#dash';await wait(30);R.render();place();w.centerTab();ok(strip.scrollLeft===0,'the first tab scrolls the strip back to the start');
 // tour card docks across the full width of a phone, away from the control it explains
 const nav=[...d.querySelectorAll('#nav a')];ok(nav.length===5&&nav.every(a=>a.querySelector('svg')&&a.querySelector('span').textContent.trim())&&nav.filter(a=>a.getAttribute('aria-current')).length===1,'five sections, each with an icon and a text label, one marked as open');
 w.location.hash='#data';await wait(30);R.render();ok(d.querySelector('#subnav').hidden,'Settings has one page, so no tab row shows under the bar');
 d.querySelector('#tourBtn').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));await wait(30);
 d.querySelector('[data-tour=next]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));await wait(30);
 const card=d.querySelector('#tour .tour-card');ok(card&&card.style.left==='12px'&&parseInt(card.style.top)>300,'on a phone the tour card spans the screen and sits below a control near the top');
 w.HTMLElement.prototype.getBoundingClientRect=function(){return{top:560,left:20,width:120,height:30,right:140,bottom:590}};R.Tour.place();
 ok(card.style.top==='12px','and above a control near the bottom');
 w.innerWidth=1280;R.Tour.place();ok(card.style.left!=='12px'||parseInt(card.style.top)!==12,'on a wide screen the card still sits beside the control');
 d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape'}));
 ok(!/[–—]/.test(css.slice(css.indexOf('/* Phone layout'))),'no long dashes in the new styles');
 w.close();
})();
