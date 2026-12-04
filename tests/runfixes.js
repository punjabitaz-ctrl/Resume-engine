// Fixes from the first real Chrome run: PDF upload on Sources, readable status text in the dark theme.
const fs=require('fs'),path=require('path');const {JSDOM}=require('jsdom');
const html=require('./load')();const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const root=path.join(__dirname,'..'),js=fs.readdirSync(path.join(root,'js')).map(f=>fs.readFileSync(path.join(root,'js',f),'utf8')).join('\n');
const boot=url=>new JSDOM(html,{runScripts:'dangerously',url,pretendToBeVisual:true,beforeParse(w){w.scrollTo=()=>{};
 Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto,configurable:true});w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;
 const f=require('fake-indexeddb');w.indexedDB=new f.IDBFactory();w.structuredClone=w.structuredClone||(o=>JSON.parse(JSON.stringify(o)));
 try{w.localStorage.setItem('resume-engine-prefs',JSON.stringify({tourDone:1}))}catch(e){}}});
(async()=>{
 // PDF reader path: import() in a classic script resolves from js/, so a relative path pointed at js/lib/ and failed in Chrome
 ok(!/import\(\s*['"`]\.{0,2}\//.test(js)&&!/import\(\s*['"`]lib\//.test(js),'no file is loaded with a relative import path');
 ok(/import\(appUrl\('lib\/pdf\.min\.js'\)\)/.test(js)&&/workerSrc=appUrl\('lib\/pdf\.worker\.min\.js'\)/.test(js),'the PDF reader and its worker are addressed from the page');
 ok(fs.existsSync(path.join(root,'lib/pdf.min.js'))&&fs.existsSync(path.join(root,'lib/pdf.worker.min.js')),'both PDF reader files ship with the app');
 let d=boot('http://localhost:8000/');await wait(200);
 ok(d.window.appUrl('lib/pdf.min.js')==='http://localhost:8000/lib/pdf.min.js','on the local copy the reader is at /lib/pdf.min.js, not /js/lib/');
 d.window.close();d=boot('https://resume.example.pages.dev/');await wait(200);
 ok(d.window.appUrl('lib/pdf.worker.min.js')==='https://resume.example.pages.dev/lib/pdf.worker.min.js','on the web address the worker is at the site root');
 const diag=d.window.ruleDiagnosis({code:'lib',label:'Reading source'});
 ok(!/AI side/.test(diag.cause)&&/did not load/.test(diag.cause)&&diag.fixes.includes('report'),'a reader that fails to load is explained as that, not as an AI failure');
 d.window.close();
 d=boot('file:///C:/resume-engine/index.html');await wait(200);
 let msg='';try{await d.window.fileToText({name:'cv.pdf',arrayBuffer:async()=>new ArrayBuffer(0)})}catch(e){msg=e.message||''}
 ok(/start file/.test(msg)&&!/—|–/.test(msg),'opening index.html directly gives a plain reason when a PDF is added');
 d.window.close();
 // contrast: every rule that sets both text and background reads at 4.5 to 1 in both themes
 const css=fs.readFileSync(path.join(root,'app.css'),'utf8');
 const vars=b=>Object.fromEntries([...b.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{3,6})/g)].map(m=>[m[1],m[2]]));
 const light=vars(css.match(/:root\{([\s\S]*?)\n\}/)[1]),dark={...light,...vars(css.match(/:root\[data-theme="dark"\]\{([\s\S]*?)\n\}/)[1])};
 const hx=c=>{c=c.slice(1);if(c.length===3)c=[...c].map(x=>x+x).join('');return[0,2,4].map(i=>parseInt(c.slice(i,i+2),16)/255)};
 const L=c=>{const v=hx(c).map(x=>x<=0.03928?x/12.92:((x+0.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]};
 const cr=(a,b)=>{a=L(a);b=L(b);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
 const res=(v,t)=>{const m=v.match(/^var\(--([\w-]+)\)$/);return m?t[m[1]]:(/^#[0-9a-fA-F]{3,6}$/.test(v)?v:null)};
 const low=[];for(const [,sel,body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)){const bg=body.match(/background(?:-color)?:\s*([^;}\s]+)/),fg=body.match(/(?<![-\w])color:\s*([^;}\s]+)/);if(!bg||!fg)continue;
  for(const [n,t] of [['light',light],['dark',dark]]){if(/data-theme="dark"/.test(sel)&&n==='light')continue;const b=res(bg[1],t),f=res(fg[1],t);if(b&&f&&cr(b,f)<4.5)low.push(n+' '+sel.trim())}}
 ok(low.length===0,'every text colour set on a coloured background reads at 4.5 to 1 in light and dark'+(low.length?' (low: '+low.join(', ')+')':''));
 ok(/\.busy\{[^}]*color:#fff/.test(css)&&/#toast div\{[^}]*color:#fff/.test(css),'the working status bar and pop-up messages use white text');
})();
