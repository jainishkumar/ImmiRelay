// The program schema is shared by the editor, local assistant, validation and
// entry preview. A field without explicit English aliases is manual only.
(() => {
  'use strict';
  const titles = {pr:'PR Portal · Non-Express Entry PNP', ee:'Express Entry profile', ita:'Express Entry · post-ITA', trv:'Visitor visa · TRV'};
  const f = (key,label,type='text',aliases=[],condition=null,optional=false) =>
    ({key,label,type,aliases,condition,optional});
  const yes = ['Yes','No'];
  const group = (id,label,fields,repeat=false) => ({id,label,fields,repeat});
  const person = group('person','Principal applicant',[
    f('surname','Family name','text',['Family name','Family name(s)','Last name','Surname / last name']),
    f('given','Given names','text',['Given names','Given name(s)','First name(s)'],null,true),
    f('dob','Date of birth','date',['Date of birth']),
    f('birthplace','Place of birth'), f('citizenship','Citizenship','text',['Country of citizenship']),
    f('marital','Marital status'),f('address','Residential address'),
    f('email','Contact email','email'),f('phone','Telephone number','tel'),
    f('residence_status','Current country and status'), f('uci','UCI if assigned','text',[],null,true)
  ]);
  const passport = group('passport','Travel document',[
    f('passport','Passport number','text',['Passport number','Passport / travel document number']),
    f('passport_country','Issuing country','text',['Country of issue']),
    f('passport_issue','Passport issue date','date',['Passport issue date']),
    f('passport_expiry','Passport expiry date','date',['Passport expiry date'])
  ]);
  const household = group('household','Family',[
    f('partner','Spouse or common-law partner?',yes), f('spouse','Partner’s name','text',[],['partner','Yes']),
    f('accompany','Partner accompanying?',yes,[],['partner','Yes']),
    f('dependants','Number of dependent children','count'),
    f('kids','Names, dates of birth and accompanying status','notes',[],['dependants','positive'])
  ]);
  const work = group('work','Work history',[
    f('organization','Employer','text',['Name of employer','Employer name']),
    f('activity','Job title','text',['Job title','Occupation / job title']),
    f('from','From month','month'),f('current','Current job?',yes),
    f('to','To month','month',[],['current','No']),f('location','City and country'),
    f('hours','Hours per week','hours',['Hours per week']),f('noc','NOC code','noc',['NOC code'],null,true)
  ],true);
  const study = group('study','Education',[
    f('institution','Institution','text',['Name of institution','School name']),
    f('location','City and country'),f('from','From month','month'),f('to','To month','month'),
    f('credential','Credential','text',['Name of credential'])
  ],true);
  const trips = group('travel','Travel history',[
    f('departure','Departure date','date',['Departure date']), f('return','Return date','date',['Return date']),
    f('destination','Destination','text',['Destination']),f('reason','Purpose of travel')
  ],true);
  const addresses = group('addresses','Address history',[f('from','From month','month'),f('current','Current address?',yes),
    f('to','To month','month',[],['current','No']),f('address','Full address')],true);
  const personal = group('personal','Personal history',[f('from','From month','month'),f('current','Ongoing?',yes),
    f('to','To month','month',[],['current','No']), f('activity','Activity'),f('organization','Employer, school or N/A'),
    f('location','City and country'),f('status','Status')],true);
  const background = group('review','Items for manual review',[
    f('refusal','Any refusal or denied entry to discuss?',yes),
    f('explain','Dates, decisions and supporting records','notes',[],['refusal','Yes']),
    f('prior','Previous applications or status changes?',yes),
    f('details','Previous applications and outcomes','notes',[],['prior','Yes']),
    f('notes','Other questions for the client','notes',[],null,true)
  ]);
  const province = f('province','Destination province or territory','text',['Province or territory','Province or territory of destination','Province of destination']);
  const amount = f('funds','Available funds in CAD','money',['Funds available for my stay (CAD)','Funds available (CAD)','Settlement funds (CAD)']);
  const ee = [
    group('eligibility','Eligibility worksheet',[province,f('test','Language test','text',['Language test','First language test']),
      f('testdate','Test date','date',['Date of test','Test date']),
      ...['Speaking','Listening','Reading','Writing'].map(x=>f(x.toLowerCase(),x,'score',[x,x+' score'])),
      f('second','Second language results?',yes),f('otherTest','Second test, date and scores','notes',[],['second','Yes']),
      f('canadian','Skilled years in Canada in the last 3 years','years3'),
      f('world','Skilled years in the last 10 years','years10'),f('noc','Primary NOC code','noc',['Primary occupation NOC code','Primary NOC code'])
    ]), person, passport, household,
    group('profile','Profile and settlement',[
      f('education_level','Highest level of education'),f('eca','Education assessment details if applicable','text',[],null,true),
      f('nomination','Provincial nomination?',yes),f('certificate','Certificate and province','text',[],['nomination','Yes']),
      f('offer','Job offer?',yes),f('offerDetails','Employer and offer terms','notes',[],['offer','Yes']),amount,
      f('testref','Language test report number','text',['Language test report number'])
    ]),study,work
  ];
  const routes = {
    pr:[group('setup','PR Portal setup',[
      f('title','Custom application title','text',['Custom application title']),province,
      f('stream','Nomination stream'),f('certificate','Nomination certificate number'), f('expiry','Nomination expiry','date')]),
      person,passport,household,personal,addresses,trips,background],
    ee:[...ee,background],
    ita:[group('invitation','Invitation to apply',[f('issued','Invitation date','date'),f('deadline','Deadline shown by IRCC','date'),
      f('program','Invited program'),f('changes','Changes since invitation or none','notes')]),...ee,personal,addresses,trips,background],
    trv:[group('setup','APR application setup',[
      f('caseid','Firm case ID','integer',['Case ID','Client case ID','Client’s case ID']),
      f('count','Applicants in this submission','people',['Number of applicants']),
      f('minor','Is this applicant a minor?',yes),f('guardian','Guardian and travel arrangements','notes',[],['minor','Yes'])
    ]),person,passport,group('visit','Visit to Canada',[
      f('purpose','Purpose of visit','text',['Purpose of visit','Purpose of my visit']),
      f('start','Arrival date','date',['Intended date of arrival','Arrival date']),
      f('end','Departure from Canada','date',['Intended date of departure']),amount,
      f('host','Visiting someone?',yes),f('contact','Host name and contact information','notes',[],['host','Yes']),
      f('payer','Who pays for this trip?'),f('ties','Employment, ties and return plans','notes')
    ]),household,study,work,trips,background]
  };
  const steps = {
    pr:'Open the representative PR Portal. Start a new application, select the non-Express Entry nominee category and verify the client email yourself. After setup, use the PNP filing assistant with the reviewed answers file for IMM 0008, 5669, 5406 and 5562.',
    ee:'In your APR account choose Apply for Express Entry. Complete the eligibility questions. Only continue to create the profile if IRCC offers this option. Check the client and all answers before saving.',
    ita:'Open the invited profile in APR. Check the invitation, deadline and changes. Use the existing invitation to continue to permanent residence. Never create a second profile for this step.',
    trv:'In APR choose Apply for a visitor visa, study or work permit. Confirm the case ID, group size and each client. Choose the visitor visa route manually. Complete a separate application for each person. Use IRCC’s checklist and validate any required PDF separately.'
  };
  const check = ok => { if(!ok) throw Error('Check the draft format, contents and version.'); };
  function blank(route,accepted=false) {
    check(Object.hasOwn(routes,route) && (route!=='ita'||accepted===true));
    const sections = Object.fromEntries(routes[route].map(g=>[g.id,g.repeat?[]:[{}]]));
    return {version:'desk-1',route,sections,sample:false};
  }
  function schema(d) { return routes[d.route]; }
  const active = (r,f) => !f.condition || (f.condition[1]==='positive' ? Number(r[f.condition[0]])>0 : r[f.condition[0]]===f.condition[1]);
  function valid(field,v) {
    if(typeof v!=='string'||v.length>(field.type==='notes'?2600:240)||/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(v)) return false;
    if(!v)return true;
    if(field.type!=='notes' && /\n/.test(v))return false;
    if(Array.isArray(field.type))return field.type.includes(v);
    switch(field.type){
      case 'date': return /^(19|20|21)\d\d-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
      case 'month': return /^(19|20|21)\d\d-(0[1-9]|1[0-2])$/.test(v);
      case 'email':return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
      case 'integer':return /^\d{1,20}$/.test(v);
      case 'count':return /^(0|[1-9]\d?)$/.test(v);
      case 'people':return /^[1-9]\d?$/.test(v);
      case 'years3':case 'years10':return /^\d{1,2}$/.test(v)&&Number(v)<=(field.type==='years3'?3:10);
      case 'hours':return /^\d{1,3}(\.\d{1,2})?$/.test(v)&&Number(v)>0&&Number(v)<=168;
      case 'money':return /^\d{1,11}(\.\d{1,2})?$/.test(v);
      case 'noc':return /^\d{5}$/.test(v);
      case 'score':return /^\d{1,3}(\.\d{1,2})?$/.test(v);
      default:return true;
    }
  }
  function validate(d) {
    const obj=x=>x && typeof x==='object'&&!Array.isArray(x);
    check(obj(d)&&Object.keys(d).sort().join()==='route,sample,sections,version'&&d.version==='desk-1'&&typeof d.sample==='boolean'&&
      typeof d.route==='string'&&Object.hasOwn(routes,d.route)&&obj(d.sections)&&Object.keys(d.sections).length===schema(d).length);
    for(const g of schema(d)){
      const rows=d.sections[g.id];
      check(Array.isArray(rows)&&(g.repeat?rows.length<=100:rows.length===1));
      for(const row of rows){
        check(obj(row));
        for(const [k,v] of Object.entries(row)){
          const field=g.fields.find(x=>x.key===k);
          check(field&&active(row,field)&&valid(field,v));
        }
      }
    }
    return d;
  }
  function change(d,g,i,key,v) {
    const row=d.sections[g.id][i], field=g.fields.find(x=>x.key===key);
    check(field && active(row,field) && typeof v==='string');
    row[key]=v;
    for (const x of g.fields) if(!active(row,x)) delete row[x.key];
  }
  const monthN = s => 12*Number(s.slice(0,4))+Number(s.slice(5,7));
  function review(d,today=new Date().toISOString().slice(0,10)) {
    const missing=[],errors=[],checks=[];
    let answered=0;
    for(const g of schema(d)){
      const rows=d.sections[g.id];
      if(!rows.length)checks.push(g.label+' · confirm whether any records apply.');
      rows.forEach((r,i)=>{
        const rowLabel=g.label+(g.repeat?' '+(i+1):'');
        for(const x of g.fields){
          if(!active(r,x))continue;
          const v=r[x.key]||'';
          const name=rowLabel+' · '+x.label;
          if(!v.trim()&&!x.optional)missing.push({name,group:g.id,i,key:x.key});
          else if(!valid(x,v))errors.push(name+' · check the format.');
          else if(v.trim())answered++;
        }
        for(const [a,b] of [['from','to'],['start','end'],['issued','deadline'],['departure','return'],['passport_issue','passport_expiry']])
          if(r[a]&&r[b]&&r[b]<r[a])errors.push(rowLabel+' · end precedes start.');
      });
    }
    const s=d.sections, p=s.person[0], pass=s.passport[0];
    if(p.dob>=today)errors.push('Date of birth must be in the past.');
    if(pass.passport_expiry && pass.passport_expiry<=today)errors.push('Review expired passport before entry.');
    if(pass.passport_issue>today)errors.push('Passport issue date is in the future.');
    if(s.eligibility?.[0].testdate>today)errors.push('Language test date is in the future.');
    if(s.invitation?.[0].deadline && s.invitation[0].deadline<today)errors.push('Review invitation deadline before entry.');
    if(s.visit?.[0].end && pass.passport_expiry && s.visit[0].end>pass.passport_expiry)errors.push('Passport expires before the planned visit ends.');
    if(s.review[0].refusal==='Yes')checks.push('Review decision letters and the actual background questions manually.');
    if(+s.setup?.[0].count>1)checks.push('This draft covers one applicant. Verify separate group members individually.');
    for(const g of ['personal','addresses']){
      const ranges=(s[g]||[]).filter(r=>r.from&&(r.to||r.current==='Yes')).map(r=>[r.from,r.to||today.slice(0,7)]).sort();
      let end='';
      for(const [a,b] of ranges){
        if(end&&monthN(a)>monthN(end)+1)checks.push((g==='personal'?'Personal':'Address')+' history · check the gap between '+end+' and '+a+'.');
        if(b>end)end=b;
      }
    }
    return {missing,errors,checks,answered};
  }
  function list(d) {
    const s=d.sections;
    const docs=['Passport and relevant status records'];
    if(d.route==='pr')docs.push('Nomination certificate and stream evidence','Civil status, employment and family records');
    if(s.eligibility){
      docs.push('Official language results','Education credentials and applicable assessments','Work references and hours');
      if(s.profile[0].nomination==='Yes')docs.push('Nomination records');
      if(s.profile[0].offer==='Yes')docs.push('Offer and employer records');
      if(d.route==='ita')docs.push('Invitation and personalized document checklist','Police, medical and funds evidence as requested');
    }
    if(s.visit){
      docs.push('Purpose, itinerary and available funds','Employment, ties and status evidence');
      if(s.visit[0].host==='Yes')docs.push('Host details and invitation if applicable');
      if(s.setup[0].minor==='Yes')docs.push('Guardian, custody and consent evidence as applicable');
    }
    if(s.household[0].partner==='Yes')docs.push('Relationship evidence if applicable');
    if(+s.household[0].dependants>0)docs.push('Children’s birth records and any required consent');
    if(s.review[0].refusal==='Yes')docs.push('Previous decisions and explanations for review');
    return docs;
  }
  function promote(old) {
    check(old.route==='ee');
    const d=blank('ita',true);
    for(const g of schema(old))d.sections[g.id]=structuredClone(old.sections[g.id]);
    d.sample=old.sample;
    return validate(d);
  }
  function fromCase(c,route) {
    IR.validateCase(c);
    check(c.handoff==='answers'&&!c.attachments.length&&route!=='ita');
    const d=blank(route),p=c.adults[0];
    d.sample=!!c.demo||/^demo\b/i.test(c.label)||/^DEMO-/i.test(p.data.passport||'');
    for(const g of schema(d)){
      const source=g.repeat?(p.rows[g.id]||[]):['person','passport','profile'].includes(g.id)?[p.data]:[];
      if(g.repeat)d.sections[g.id]=source.map(()=>({}));
      source.forEach((r,i)=>{
        for(const x of g.fields) {
          const v=x.key==='current'&&r.to?'No':r[x.key];
          if(v&&valid(x,v)&&active(d.sections[g.id][i],x))change(d,g,i,x.key,v);
        }
      });
    }
    // Household flags require explicit confirmation, even for a single applicant.
    return validate(d);
  }
  // A separate file type and authenticated context prevent a worksheet from
  // being opened as an approved PR handoff. Only explicit user saves persist.
  const enc=new TextEncoder(), context='immirelay-draft-v1';
  async function derive(password,salt,usage) {
    check(typeof password==='string'&&password.trim().length>=12&&password.length<=256);
    const root=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},root,
      {name:'AES-GCM',length:256},false,[usage]);
  }
  async function seal(d,password) {
    const raw=enc.encode(JSON.stringify(validate(d)));
    check(raw.length<=3000000);
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
    const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(context)},await derive(password,salt,'encrypt'),raw);
    return JSON.stringify({format:context,salt:IR.b64(salt),iv:IR.b64(iv),data:IR.b64(new Uint8Array(data))});
  }
  async function open(text,password) {
    try {
      check(typeof text==='string'&&text.length<=4200000);
      const box=JSON.parse(text);
      check(box.format===context&&Object.keys(box).sort().join()==='data,format,iv,salt'&&typeof box.data==='string'&&
        typeof box.iv==='string'&&box.iv.length===16&&typeof box.salt==='string'&&box.salt.length===24);
      const salt=IR.un64(box.salt),iv=IR.un64(box.iv);
      check(salt.length===16&&iv.length===12);
      const data=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode(context)},await derive(password,salt,'decrypt'),IR.un64(box.data));
      return validate(JSON.parse(new TextDecoder().decode(data)));
    } catch { throw Error('Cannot open draft. Check the file and passphrase.'); }
  }
  globalThis.Desk={titles,steps,blank,schema,change,active,valid,validate,review,list,fromCase,promote,seal,open};
})();
