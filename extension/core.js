(() => {
'use strict';
const S=globalThis.PR_SCHEMA, enc=new TextEncoder(), dec=new TextDecoder();
const id=()=>crypto.randomUUID();
const nowMonth=()=>new Date().toISOString().slice(0,7);
const empty=()=>({format:'immirelay-case-v1',schema:S.version,id:id(),program:'pnp',label:'New case',marital:'Single',partner:false,children:[],adults:[{id:id(),role:'Principal applicant',data:{},rows:{}}],modules:{},documents:{},attachments:[]});
function configure(c,{program,marital,partner,count,label}){
 c.program=program;c.marital=marital;c.partner=partner;c.label=label||'New case';
 if(partner&&!c.adults.some(p=>p.role==='Spouse / partner'))c.adults.push({id:id(),role:'Spouse / partner',data:{},rows:{}});
 if(!partner)c.adults=c.adults.filter(p=>p.role!=='Spouse / partner');
 while(c.children.length<count)c.children.push({id:id(),role:'Dependent '+(c.children.length+1),data:{},rows:{}});
 c.children=c.children.slice(0,count);
 return c;
}
function personName(p){return [p.data.given,p.data.surname].filter(Boolean).join(' ')||p.role}
function monthN(s){if(!/^\d{4}-\d{2}$/.test(s||''))return null;let [y,m]=s.split('-').map(Number);return m>=1&&m<=12?y*12+m-1:null}
function monthS(n){return Math.floor(n/12)+'-'+String(n%12+1).padStart(2,'0')}
function historyStart(dob,now=nowMonth()){
 const current=monthN(now); if(!/^\d{4}-\d{2}-\d{2}$/.test(dob||''))return null;
 const birth=monthN(dob.slice(0,7)); return birth===null?null:monthS(Math.max(current-120,birth+216));
}
function gaps(rows,start,end=nowMonth()){
 const a=monthN(start), b=monthN(end);if(a===null||b===null||a>b)return [];
 const covered=new Set();for(const r of rows||[]){let x=monthN(r.from),y=r.to?monthN(r.to):b;if(x===null||y===null||x>y)continue;for(let n=Math.max(x,a);n<=Math.min(y,b);n++)covered.add(n);}
 let missing=[];for(let i=a;i<=b;){if(covered.has(i)){i++;continue;}let s=i;while(i<=b&&!covered.has(i))i++;missing.push({from:monthS(s),to:monthS(i-1)});}return missing;
}
function applicableAdult(p,c){return c.program==='prcard'?S.adult.filter(x=>['identity','contact','travel'].includes(x.id)):S.adult}
function adultChild(p){if(!p.data.dob)return false;const t=new Date(p.data.dob+'T00:00:00Z'),n=new Date();let age=n.getUTCFullYear()-t.getUTCFullYear();if(n.getUTCMonth()<t.getUTCMonth()||(n.getUTCMonth()===t.getUTCMonth()&&n.getUTCDate()<t.getUTCDate()))age--;return age>=18}
function issues(c){
 let out=[],total=0,done=0;const add=(p,section,message)=>out.push({person:personName(p),section,message});
 const validate=(p,sections)=>{for(const sec of sections){for(const f of sec.fields){if(!f.r)continue;total++;if(String(p.data[f.k]||'').trim())done++;else add(p,sec.title,f.l+' is missing');if(f.detail&&p.data[f.k]==='Yes'&&!p.data[f.k+'_details'])add(p,sec.title,'Explanation needed: '+f.l);}
 for(const t of sec.tables){if(t.required){total++;if(p.rows[t.k]?.length)done++;else add(p,sec.title,t.title+' needs entries or an explanation');}for(const row of p.rows[t.k]||[]){for(const col of t.columns){if(['from','activity','address','location','status','name','departure','destination'].includes(col.k)&&!row[col.k])add(p,sec.title,t.title+': '+col.l+' missing in a row');}if(row.from&&row.to&&row.from>row.to)add(p,sec.title,t.title+': start date is after end date');if(row.departure&&row.return&&row.departure>row.return)add(p,sec.title,t.title+': departure is after return');}}
 if(sec.id==='personal'||sec.id==='addresses'){let start=historyStart(p.data.dob);if(start){for(const g of gaps(p.rows[sec.id],start))add(p,sec.title,'Uncovered months: '+g.from+' through '+g.to);}}
 if(sec.id==='family'){if(p.data.siblings_answer==='Yes'&&!p.rows.siblings?.length)add(p,sec.title,'Sibling details required');if(p.data.children_answer==='Yes'&&!p.rows.children?.length)add(p,sec.title,'Children details required');if((p.rows.parents?.length||0)<2)add(p,sec.title,'Confirm both parent records or explain');for(const r of p.rows.parents||[])if(r.relationship?.toLowerCase().includes('mother')&&!r.maiden)add(p,sec.title,'Mother’s birth / maiden surname missing');}
 if(sec.id==='travel'&&p.data.travel_answer==='Yes'&&!p.rows.travel?.length)add(p,sec.title,'Travel details required');
 if(sec.id==='national'&&p.data.national_id==='Yes'&&!p.data.national_id_number)add(p,sec.title,'National ID number required; do not invent dates');
 if(sec.id==='organizations')for(const [answer,row] of [['org_answer','org'],['gov_answer','gov'],['mil_answer','mil']])if(p.data[answer]==='Yes'&&!p.rows[row]?.length)add(p,sec.title,'Details required: '+row);
 }};
 for(const p of c.adults)validate(p,applicableAdult(p,c));
 for(const p of c.children){validate(p,[S.child]);if(adultChild(p))validate(p,S.adult.filter(s=>!['identity'].includes(s.id)))}
 return {items:out,total,done,percent:total?Math.round(done/total*100):0};
}
function moduleList(c){let list=['special_core'];if(c.partner||c.marital!=='Single')list.push('relationship_core');if(c.children.length||c.marital==='Common-law')list.push('custody');return [...new Set([...list,...(S.programs.find(p=>p.id===c.program)?.modules||[]),'extra'])]}
function checklist(c){let p=S.programs.find(x=>x.id===c.program);let ids=c.program==='prcard'?['107']:['102',...(p?.checks||[]).map(String)];return ids.flatMap(i=>S.checklists[i].map((label,j)=>({key:i+'-'+j,label,group:i==='102'?'Identity & civil status':{'103':'Economic evidence','104':'Family sponsorship','105':'Business & financial','106':'Protection & special pathways','107':'PR card / PRTD'}[i]})))}
const b64=a=>{let s='';for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode(...a.subarray(i,i+32768));return btoa(s)};
const un64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
async function key(password,salt,usage){let m=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},m,{name:'AES-GCM',length:256},false,[usage])}
async function seal(c,password){if(password.length<12)throw Error('Use a password of at least 12 characters.');const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('immirelay-v1')},await key(password,salt,'encrypt'),enc.encode(JSON.stringify(c))));return JSON.stringify({format:'immirelay-encrypted-v1',salt:b64(salt),iv:b64(iv),ciphertext:b64(ciphertext)})}
async function unseal(input,password){if(input.length>60*1024*1024)throw Error('Case exceeds 60 MB.');let x=JSON.parse(input);if(x.format!=='immirelay-encrypted-v1')throw Error('Unsupported encrypted case format');try{const buf=await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(x.iv),additionalData:enc.encode('immirelay-v1')},await key(password,un64(x.salt),'decrypt'),un64(x.ciphertext));let c=JSON.parse(dec.decode(buf));if(c.format!=='immirelay-case-v1'||!Array.isArray(c.adults)||!c.adults.length||!Array.isArray(c.children)||!Array.isArray(c.attachments)||!c.modules||!c.documents||!S.programs.some(p=>p.id===c.program))throw Error('Invalid record');for(const p of [...c.adults,...c.children])if(!p.data||!p.rows||typeof p.id!=='string')throw Error('Invalid person');const persons=[...c.adults,...c.children];
 const obj=o=>o&&typeof o==='object'&&!Array.isArray(o);
 const values=o=>obj(o)&&Object.values(o).every(s=>typeof s==='string');
 const entry=o=>obj(o)&&values(o.data)&&obj(o.rows)&&Object.values(o.rows).every(list=>Array.isArray(list)&&list.length<=2000&&list.every(values));
 if(!/^[a-f0-9-]{36}$/i.test(c.id)||typeof c.label!=='string'||typeof c.partner!=='boolean'||c.adults.length!==(c.partner?2:1)||c.children.length>30||new Set(persons.map(p=>p.id)).size!==persons.length||!persons.every(p=>entry(p)&&typeof p.role==='string'&&/^[a-f0-9-]{36}$/i.test(p.id))||!obj(c.modules)||!Object.values(c.modules).every(entry)||!values(c.documents))throw Error();
 let total=0;for(const a of c.attachments){if(!['owner','category','name','data'].every(k=>typeof a[k]==='string')||!/[.](pdf|png|jpe?g)$/i.test(a.name)||a.size!==un64(a.data).length||(total+=a.size)>20971520)throw Error()}
 return c}catch(e){throw Error('Unable to open case. Check password or file integrity.');}}
function guide(c,form,personId){
 const p=[...c.adults,...c.children].find(x=>x.id===personId)||c.adults[0];
 const sections=p.role.startsWith('Dependent')?[S.child,...(adultChild(p)?S.adult.filter(s=>s.id!=='identity'):[])]:applicableAdult(p,c);
 let out=[];for(const s of sections){if(form!=='All'&&s.form!==form)continue;for(const f of s.fields){out.push({section:s.title,label:f.l,value:p.data[f.k]||'',key:f.k,form:s.form});if(f.detail&&p.data[f.k]==='Yes')out.push({section:s.title,label:'Explanation: '+f.l,value:p.data[f.k+'_details']||'',key:f.k+'_details',form:s.form});}
 for(const t of s.tables){for(const [i,r] of (p.rows[t.k]||[]).entries()){for(const f of t.columns)out.push({section:t.title+' · entry '+(i+1),label:f.l,value:r[f.k]||((f.k==='to'&&r.from)?'Present':''),key:t.k+'.'+i+'.'+f.k,form:s.form});}}}
 if(form==='All'||['Schedule 4','Program-specific'].includes(form)){for(const mid of moduleList(c)){const s=S.modules[mid];if(form!=='All'&&form!==s.form)continue;let m=c.modules[mid]||{data:{},rows:{}};for(const f of s.fields)out.push({section:s.title,label:f.l,value:m.data[f.k]||'',key:mid+'.'+f.k,form:s.form});for(const t of s.tables)for(const [i,r] of (m.rows[t.k]||[]).entries())for(const f of t.columns)out.push({section:t.title+' · entry '+(i+1),label:f.l,value:r[f.k]||'',key:mid+'.'+t.k+'.'+i+'.'+f.k,form:s.form});}}
 return out;
}
const mapping={surname:['family name','surname','last name'],given:['given names','given name','first and middle names'],dob:['date of birth','birth date'],citizenship:['citizenship','nationality','country of citizenship'],marital:['marital status','current marital status'],passport:['passport number','travel document number']};
function norm(s){return s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}
function match(fields,p){return fields.map(f=>{let label=norm(f.label),matches=Object.keys(mapping).filter(k=>mapping[k].includes(label));if(matches.length!==1||f.context!=='principal'||(f.type!=='date'&&matches[0]==='dob')||f.type==='date'&&matches[0]!=='dob')return {...f,status:'blocked',reason:'Unrecognized or ambiguous question / context'};let k=matches[0],value=p.data[k];if(!value)return {...f,status:'blocked',reason:'Missing approved value'};if(f.options&&!f.options.includes(value))return {...f,status:'blocked',reason:'Option mismatch'};return {...f,key:k,value,status:'matched',reason:'Approved semantic alias'};});}
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
function crc(bytes){let n=0xffffffff;for(const v of bytes)n=crcTable[(n^v)&255]^(n>>>8);return (n^0xffffffff)>>>0}
function zip(entries){let local=[],central=[],offset=0,centralLen=0;const hdr=n=>new Uint8Array(n),w=(a,o,v,s=4)=>new DataView(a.buffer).setUint32? (s===2?new DataView(a.buffer).setUint16(o,v,true):new DataView(a.buffer).setUint32(o,v,true)):0;for(const e of entries){let n=enc.encode(e.name),b=e.bytes,r=crc(b),a=hdr(30),c=hdr(46);w(a,0,0x04034b50);w(a,4,20,2);w(a,6,0x800,2);w(a,14,r);w(a,18,b.length);w(a,22,b.length);w(a,26,n.length,2);local.push(a,n,b);w(c,0,0x02014b50);w(c,4,20,2);w(c,6,20,2);w(c,8,0x800,2);w(c,16,r);w(c,20,b.length);w(c,24,b.length);w(c,28,n.length,2);w(c,42,offset);central.push(c,n);offset+=a.length+n.length+b.length;centralLen+=c.length+n.length}
 let e=hdr(22);w(e,0,0x06054b50);w(e,8,entries.length,2);w(e,10,entries.length,2);w(e,12,centralLen);w(e,16,offset);return new Blob([...local,...central,e],{type:'application/zip'})}
function clean(s){return s.replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,95)||'document'}
function makeUpload(c){let files=c.attachments.map((a,i)=>({name:String(i+1).padStart(2,'0')+'_'+clean(a.owner)+'_'+clean(a.category)+'_'+clean(a.name),bytes:un64(a.data)}));const lines=['IMMIRELAY PREPARATION INDEX — INTERNAL, DO NOT UPLOAD','Confirm actual portal categories, required documents, translations, sizes, and expiry dates. No automatic filing.',...files.map((f,i)=>f.name+' — '+c.attachments[i].category+' — '+c.attachments[i].owner)];return zip([{name:'00_INTERNAL_INDEX.txt',bytes:enc.encode(lines.join('\n'))},...files])}
globalThis.IR={empty,configure,personName,historyStart,gaps,issues,adultChild,applicableAdult,moduleList,checklist,seal,unseal,guide,match,b64,un64,zip,makeUpload};
})();
