"use strict";
/* ---------- guided tour ----------
   A walkthrough for the first run: it opens each tab in turn, draws a ring around the control that step is about and explains it
   in a card beside it. It starts by itself once, for a new user with no data, and comes back from Settings, under Help.
   It only points and explains: it never types, taps or changes anything for the user. All its text is fixed here. */
const TOUR=[
 {title:'Welcome to Jobs',body:'<p>Your job search workspace. It turns your real experience into tailored resumes, interview prep and practice, and keeps track of every application.</p><p>The bar with <b>Home</b>, <b>Profile</b>, <b>Apply</b>, <b>Interview</b> and <b>Settings</b> takes you around. Each one has a few pages as tabs.</p><p class="small">Your data stays in this browser. Nothing is written or sent without your tap.</p>'},
 {tab:'data',sel:'#aiCard',skip:()=>IN_CLAUDE,title:'Connect your AI engine',body:'<p>In Settings, choose a provider, paste your API key, tap <b>Load models</b>, pick one, then tap <b>Test connection</b>.</p><p class="small">For Claude: at platform.claude.com, buy a small amount of credit under Billing, then create a key under Settings, API keys. A Pro or Max plan does not cover API use. Treat the key like a password.</p>'},
 {tab:'sources',sel:'#srcText',title:'Add your resume',body:'<p>In Profile, upload your resume as a Word file or PDF, or paste its text, then tap <b>Add source and extract facts</b>. Add your LinkedIn text the same way.</p><p>Then open <b>Fact base</b> and confirm or reject what it found. Only facts you confirm can appear in a resume, and every number waits for your tap.</p>'},
 {tab:'wins',sel:'[data-act=newWin]',title:'Write three wins',body:'<p>A win is one story: the situation, what you did and what changed. Two or three per recent role give the writer and your interview prep something real to work with.</p>'},
 {tab:'jobs',sel:'#jobText',title:'Add a job and tailor a resume',body:'<p>In Apply, paste the full text of a posting. Then open <b>Tailor</b>, write a version for it, confirm the flagged lines and export Word or PDF.</p><p class="small"><b>Outreach</b> writes cover letters and notes, and reviews your calls.</p>'},
 {tab:'prep',sel:'#view .card',title:'Prepare for interviews',body:'<p>In Interview, build your story bank and get likely questions for a job. <b>Mock interview</b> asks you questions, follows up and scores you.</p>'},
 {tab:'alerts',sel:'#alertsList',title:'Stay on track',body:'<p>Home shows your pipeline and what is due. Alerts remind you to follow up, prepare and keep learning.</p><p class="small">Keep a backup from Settings at the end of a session. This guide is there too, under Help.</p>'},
 {tab:'data',sel:'#syncCard',skip:()=>IN_CLAUDE||!DriveSync||!DriveSync.avail(),title:'Use it on your phone and computer',body:'<p><b>Sync across devices</b> keeps the same fact base, jobs and resumes on your phone and computer through your own Google Drive, locked with a passphrase you choose. Your AI key stays on each device.</p><p class="small">Set it up once with a Google client ID. The steps are in docs/SYNC-SETUP.md.</p>'}];
/* At most 8 steps, by design: a longer guide stops being read. */
const Tour={i:0,el:null,list:[],
 size(){return TOUR.filter(s=>!(s.skip&&s.skip())).length},
 auto(){const p=Prefs.get();if(p.tourDone||S.facts.length||S.jobs.length||S.sources.length)return;this.start()},
 start(){this.list=TOUR.filter(s=>!(s.skip&&s.skip()));this.i=0;if(!this.el){this.el=document.createElement('div');this.el.id='tour';this.el.addEventListener('click',e=>{const b=e.target.closest('[data-tour]');if(!b)return;e.preventDefault();const a=b.dataset.tour;if(a==='next')this.go(1);else if(a==='back')this.go(-1);else this.end()});document.body.appendChild(this.el);this.onKey=e=>{if(e.key==='Escape')this.end()};document.addEventListener('keydown',this.onKey);this.onMove=()=>{clearTimeout(this.t);this.t=setTimeout(()=>this.place(),60)};window.addEventListener('resize',this.onMove);window.addEventListener('scroll',this.onMove,true)}this.show()},
 go(d){const n=this.i+d;if(n<0)return;if(n>=this.list.length){this.end();return}this.i=n;this.show()},
 end(){Prefs.set({tourDone:Date.now()});if(this.el){this.el.remove();this.el=null}document.removeEventListener('keydown',this.onKey);window.removeEventListener('resize',this.onMove);window.removeEventListener('scroll',this.onMove,true)},
 target(){const s=this.list[this.i];return s&&s.sel?document.querySelector(s.sel):null},
 show(){const s=this.list[this.i],n=this.list.length,last=this.i===n-1;
  if(s.tab&&route()!==s.tab){location.hash=s.tab;render()}
  this.el.innerHTML='<div class="tour-dim"></div><div class="tour-ring" hidden></div><div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tourTitle"><span class="tour-step">Step '+(this.i+1)+' of '+n+'</span><h2 id="tourTitle">'+esc(s.title)+'</h2>'+s.body+'<div class="tour-dots">'+this.list.map((x,k)=>'<i class="'+(k===this.i?'on':'')+'"></i>').join('')+'</div><div class="row">'+(this.i?'<button data-tour="back">Back</button>':'')+'<button class="primary" data-tour="next">'+(last?'Finish':this.i?'Next':'Start the tour')+'</button><button class="quiet" data-tour="end" style="margin-left:auto">'+(last?'Close':'Skip the tour')+'</button></div></div>';
  const t=this.target();if(t&&t.scrollIntoView)try{t.scrollIntoView({block:'center',behavior:'instant'})}catch(e){}
  this.place();const b=this.el.querySelector('[data-tour=next]');if(b)b.focus()},
 place(){if(!this.el)return;const ring=this.el.querySelector('.tour-ring'),card=this.el.querySelector('.tour-card'),dim=this.el.querySelector('.tour-dim'),t=this.target(),W=window.innerWidth||1024,H=window.innerHeight||768;
  const r=t&&t.getBoundingClientRect?t.getBoundingClientRect():null,cw=Math.min(400,W-24),ch=card.offsetHeight||300;
  if(!r||(!r.width&&!r.height)){ring.hidden=true;dim.hidden=false;card.style.left=Math.max(12,(W-cw)/2)+'px';card.style.top=Math.max(12,(H-ch)/2)+'px';return}
  dim.hidden=true;ring.hidden=false;const p=6,top=Math.max(4,r.top-p),left=Math.max(4,r.left-p),h=Math.min(r.height+2*p,H-top-4);
  Object.assign(ring.style,{top:top+'px',left:left+'px',width:Math.min(r.width+2*p,W-left-4)+'px',height:h+'px'});
  if(W<640){card.style.left='12px';card.style.top=(top+h/2<H/2?Math.max(8,H-ch-12):12)+'px';return} // phone: dock the card on the half of the screen away from the control
  let y=top+h+12;if(y+ch>H-8)y=top-ch-12;if(y<8)y=Math.max(8,H-ch-8);
  card.style.top=y+'px';card.style.left=Math.min(Math.max(12,left),W-cw-12)+'px'}};
