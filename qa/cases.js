// Fictional cases for the intake and extension. No actual person, contact channel,
// document number or client file is needed. Every source file carries demo=true.
(() => {
 const R=globalThis.IR;
 const specs=[
  ['Single · no trips',{}],
  ['Single · multiple trips',{trips:4}],
  ['Married · spouse travelling',{m:'Married',sp:1,trips:2}],
  ['Married · spouse staying behind',{m:'Married',sp:1,away:true,trips:3}],
  ['Common-law · different surnames',{m:'Common-law',sp:1,diff:true,trips:1}],
  ['Married · two minor children',{m:'Married',sp:1,kids:[6,13],trips:2}],
  ['Divorced · one minor child',{m:'Divorced',kids:[12],other:true}],
  ['Widowed · child staying behind',{m:'Widowed',kids:[9],awayChild:true}],
  ['Married · adult dependant',{m:'Married',sp:1,kids:[19],trips:3}],
  ['Mixed ages · 17, 18 and 21',{m:'Married',sp:1,kids:[17,18,21],awayChild:true,trips:4}],
  ['Separated · prior relationship',{m:'Separated',kids:[7],other:true}],
  ['Adopted child and stepchild',{m:'Married',sp:1,kids:[8,10],blended:true,diff:true}],
  ['Same surnames · twins',{m:'Married',sp:1,kids:[8,8],twins:true,trips:1}],
  ['Accents · native script · name change',{unicode:true,m:'Common-law',sp:1,diff:true,trips:2}],
  ['Leap day · identity document',{leap:true,nid:true}],
  ['Prior refusal · explanation',{refusal:true,trips:1}],
  ['Government and military history',{positions:true,trips:2}],
  ['Large family · 6 children · 12 trips',{m:'Married',sp:1,kids:[3,5,10,15,18,20],trips:12,diff:true}],
  ['Deceased parent · half and step siblings',{deceased:true,extended:true}],
  ['Different mailing address · French',{mail:true,fr:true,trips:1}],
  ['Young principal · short history',{young:true,trips:1}],
  ['Former marriage · new partner',{m:'Married',sp:1,former:true,diff:true,kids:[4]}],
  ['No trips · partner has trips',{m:'Common-law',sp:1,partnerTrip:true}],
  ['Fourteen profile answers · Ontario',{fr:true,mail:true,nid:true}],
  ['Missing passport expiry',{fault:'expiry',rule:'expiry',form:'0008'}],
  ['Missing ID number',{nid:true,fault:'national',rule:'national id number',form:'0008'}],
  ['Gap in personal history',{fault:'history',rule:'uncovered months',form:'5669'}],
  ['Missing address interval',{fault:'address',rule:'uncovered months',form:'5669'}],
  ['Refusal with no explanation',{refusal:true,fault:'explanation',rule:'explanation needed',form:'5669'}],
  ['Missing second parent',{fault:'parent',rule:'both parent',form:'5406'}],
  ['Sibling listed without details',{fault:'sibling',rule:'sibling details',form:'5406'}],
  ['Travel declared without rows',{fault:'trips',rule:'travel details',form:'5562'}],
  ['Return before departure',{trips:2,fault:'reverse',rule:'departure is after return',form:'5562'}],
  ['Spouse missing travel rows',{m:'Married',sp:1,fault:'partner',rule:'travel details',form:'5562'}],
  ['Adult child missing personal history',{kids:[19],fault:'adult',rule:'needs entries',form:'5669'}],
  ['Missing child in family list',{kids:[8],fault:'child',rule:'children details',form:'5406'}],
 ];
 const names=['Alex','Priya','Morgan','Amal','Ari','Dev','Rowan','Riley','Lou','Noor','Ellis','Fern','Sam','Éloïse','Dara','Ira','Jo','Avery','Ash','Ana','Kai','Remy','Finn','Jean'];
 const all=c=>[...c.adults,...c.children];
 const yes=b=>b?'Yes':'No';
 const pad=n=>String(n).padStart(2,'0');
 const adult=(c,p)=>c.adults.includes(p)||R.adultChild(p);
 const forms=['IMM 0008','IMM 5669','IMM 5406','IMM 5562'];
 const fixedDay=new Date().toISOString().slice(0,10);
 function make(i){
  const [title,q]=specs[i],c=R.empty(),id=pad(i+1),m=q.m||'Single';
  R.configure(c,{program:'pnp',marital:m,partner:!!q.sp,count:(q.kids||[]).length,label:'DEMO '+id+' · '+title});
  c.demo=true;
  c.modules.pnp={data:{province_territory_and_exact_nomination_stream:'Ontario • fictional PNP employee stream',nomination_number_issue_and_expiry_dates:'DEMO-'+id+' • 2026-10-01 to 2027-04-01',approved_employer_legal_and_operating_name:'Example Workshop '+id,approved_job_title_and_noc:'Illustrative analyst • classification requires review',employment_start_date_yyyy_mm_dd:'2023-09-01',approved_hourly_wage_current_hourly_wage:'32 / 33 CAD',approved_weekly_hours_current_weekly_hours:'37.5 / 37.5',approved_and_current_work_location_s:'Ottawa, Ontario',other_settlement_plans_ties_to_nominated_province:'Intended residence in Ottawa, Ontario'},rows:{}};
  if(q.sp)c.modules.relationship_core={data:{date_you_began_living_together_if_married_common_law:'2018-05-01',...(m==='Married'?{current_legal_marriage_date_yyyy_mm_dd:'2019-03-15',place_of_marriage_city_region_country:'Example City, UK',both_applicants_physically_present_at_marriage_ceremony:'Applicant Yes / Partner Yes'}:{})},rows:{}};
  const people=all(c);
  for(const [j,p] of people.entries()){
   const kid=c.children.indexOf(p),inside=kid>=0,age=inside?q.kids[kid]:q.young?20:0;
   const dob=inside?String(Number(fixedDay.slice(0,4))-age)+'-01-01':
      j?'1982-04-09':q.leap?'1984-02-29':q.young?'2006-03-04':(q.kids||[]).some(a=>a>=17)?'1980-08-19':'1990-08-19';
   const given=inside?['Lake','Sky','June','Parker','Reed','Brook'][kid]:j?'Jordan':names[i%names.length];
   const surname=q.unicode&&!j?'D’Amour-Lévy':q.diff&&j===1?'Sample':'Example';
   const away=inside?!!q.awayChild&&kid===0:j===1&&!!q.away;
   const roleID=id+'-'+j, home=away?'9 Fiction Lane, Example City, UK':'5B, 319 Example Avenue, Ottawa, Ontario, Canada';
   const d=p.data={surname,given,native_name:q.unicode?'ઉદાહરણ '+given:given+' '+surname,aliases:q.unicode?'Previous name • Sample':'None',dob,birthplace:'Example City, United Kingdom',citizenship:'United Kingdom',marital:inside?'Single':m,passport:'DEMO-'+roleID,uci:'',national_id:'No',address:home};
   if(inside)Object.assign(d,{appearance:'X, brown eyes, '+(age>=16?168:96+age*4)+' cm',relationship:q.blended?(kid?'Stepchild':'Adopted child'):'Child',accompanying:yes(!away),dependency:'Under 22, single',has_children:'No',passport_dates:'United Kingdom / 2025-01-01 to 2029-12-31',full_name:given+' '+surname,status:away?'Citizen in UK':'Canada, student',residence:'UK and Canada',entry:away?'None':'2024-01-01, Ottawa',education:age<5?'Preschool':'School',activity:age<5?'Daycare':'Student',occupation:age<5?'None':'Student',language:'English',guardians:'Fictional guardian • '+people[0].data.given,custody:q.other?'Check custody documentation':'Parent or guardian',other_parent:q.other?'Other parent remains abroad':'No separate information',medical:'None',biometrics:'None',other:away?'Not accompanying • schooling':'None'});
   else Object.assign(d,{gender:'X',height:String(170+j),eyes:'Brown',relationship_date:q.sp?(m==='Married'?'2019-03-15':'2018-05-01'):'',prior_relationship:(q.former||(!q.sp&&m!=='Single'))?'Example Former • 2008 to 2015':'None',passport_country:'United Kingdom',passport_issue:'2024-01-01',passport_expiry:'2034-01-01',passport_other:'None'});
   if(!adult(c,p)) continue;
   const start=R.historyStart(dob),recent=start>'2023-01';
   const count=q.partnerTrip?(j?2:0):q.trips||0;
   Object.assign(d,{mailing:q.mail?'Suite 5B, 319 Example Avenue, Ottawa, Ontario, Canada':'Same',email:'fixture-'+roleID+'@example.invalid',phone:'+1 613 555 01'+pad(j),alternate:'None',
     residence_status:away?'United Kingdom • citizen':inside?'Canada • student':'Canada • worker',status_dates:away?'Citizen since birth':'2024-01-01 to 2027-01-01 • DEMO-'+roleID,
     first_entry:away?'None':'2024-01-01, Ottawa',last_entry:away?'None':'2026-07-31, Ottawa',education_level:inside||q.young?'Secondary • 12 years':'Bachelor • 16 years',occupation:inside?'Student':j?'Designer':'Analyst',intended_occupation:inside?'Student':j?'Designer':'Analyst',mother_tongue:q.fr?'French':'English',languages:q.fr?'Both':'English',preferred_language:q.fr?'French / French / No':'English / English / No',test:'No',
     prior_status:'None',siblings_answer:yes(!!q.extended||inside&&c.children.length>1),children_answer:yes(!inside&&c.children.length>0),
     primary_years:'6',secondary_years:'6',college_years:inside||q.young?'0':'4',other_years:'0',travel_answer:yes(count>0),org_answer:yes(!!q.positions),gov_answer:yes(!!q.positions),mil_answer:yes(!!q.positions),previous_ime_umi_and_exam_date_country_if_known:'None',prior_biometrics_date_and_country_if_known:'None',other_pending_immigration_applications_if_any:'None'});
   if(!j){
    Object.assign(d,{correspondence_lang:q.fr?'French':'English',mail_unit:'5B',mail_no:'319',mail_street:'Example Avenue',mail_city:'Ottawa',mail_country:'Canada',mail_region:'Ontario',mail_postal:'K1A 0Z0',mail_box:'57',mail_district:'East',res_same:yes(!q.mail)});
    if(q.mail)d.address='22 Test Lane, Ottawa, Ontario, Canada';
    if(q.nid)Object.assign(d,{national_id:'Yes',national_id_type:'Sample document',national_id_country:'United Kingdom',national_id_number:'DEMO-ID-'+id,national_id_issue:'2023-01-01',national_id_expiry:'2030-01-01'});
   }
   for(let k=1;k<=13;k++)d['q'+k]='No';
   if(q.refusal){d.q4='Yes';d.q4_details='Fictional visitor visa refusal dated 2019-07-01. Review the sample decision.';}
   const rows=p.rows;
   const location=away?'Example City, UK':'Ottawa, Canada';
   const past=inside||q.young?'Student':'Analyst';
   rows.personal=[{from:recent?start:'2024-01',to:'',activity:d.occupation,organization:'Example Studio '+roleID,location,status:away?'Citizen':inside?'Student':'Worker'}];
   rows.addresses=[{from:recent?start:'2024-01',to:'',address:d.address}];
   if(!recent){
    rows.personal.push({from:start,to:'2023-12',activity:past,organization:'Example College '+id,location:'Example City, UK',status:'Citizen'});
    rows.addresses.push({from:start,to:'2023-12',address:'9 Fiction Lane, Example City, UK'});
   }
   rows.status_history=[{from:recent?start:'2024-01',to:'',status:d.residence_status,details:'Test only'}];
   rows.other_residence=recent?[]:[{from:'2021-12',to:'2023-12',country:'United Kingdom',status:'Citizen'}];
   const year=Number(dob.slice(0,4));
   rows.education=[{from:(year+12)+'-09',to:(year+18)+'-06',institution:'Example Secondary',location:'Example City, UK',credential:'Secondary'}];
   if(!inside&&!q.young)rows.education.unshift({from:(year+18)+'-09',to:(year+22)+'-06',institution:'Example College',location:'Example City, UK',credential:'Bachelor, design'});
   rows.travel=Array.from({length:count},(_,t)=>({departure:'2026-'+pad(12-t)+'-01',return:'2026-'+pad(12-t)+'-04',destination:['Paris, France','Bern, Switzerland','Dublin, Ireland'][(j+t)%3],reason:'Visit • 4 days'}));
   rows.parents=['Mother','Father'].map((relationship,k)=>({relationship,name:(k?'Robin':'Lee')+' '+surname,native:(k?'Robin':'Lee')+' '+surname,maiden:k?surname:'Sample',dob:k?'1953-02-01':'1956-04-08',birthplace:'Example City, UK',marital:k&&q.deceased?'Deceased':'Married',address:k&&q.deceased?'Died 2018-07-01 • Example City, UK':'15 Example Street, UK',email:k&&q.deceased?'':'parent-'+roleID+k+'@example.invalid'}));
   if(q.extended)rows.siblings=['Half-sister','Stepbrother'].map((relation,k)=>({relation,name:k?'Blake Mock':'Casey Sample',native:k?'Blake Mock':'Casey Sample',dob:k?'1998-06-03':'1988-04-01',birthplace:'United Kingdom',marital:'Single',address:'17 Fiction Street, UK',email:'sibling'+k+'@example.invalid'}));
   if(q.positions){
    rows.org=[{from:'2018-03',to:'2019-01',name:'Example Society',location:'Example City, UK',role:'Member'}];
    rows.gov=[{from:'2020-02',to:'2021-01',department:'Example Town Hall',role:'Clerk'}];
    rows.mil=[{from:'2015-03',to:'2015-06',service:'Example Service',details:'Training only, fictional record'}];
   }
  }
  const rowFor=(p,relation)=>({relation,name:R.personName(p),native:p.data.native_name,dob:p.data.dob,birthplace:p.data.birthplace,marital:p.data.marital,address:p.data.address,email:p.data.email||''});
  for(const p of c.adults)if(c.children.length)p.rows.children=c.children.map(ch=>rowFor(ch,ch.data.relationship));
  for(const p of c.children.filter(R.adultChild)){
    p.rows.siblings=c.children.filter(x=>x!==p).map(x=>rowFor(x,'Sibling'));
    p.rows.parents=c.adults.map((x,k)=>({relationship:k?'Parent 2':'Parent 1',name:R.personName(x),native:x.data.native_name,maiden:x.data.surname,dob:x.data.dob,birthplace:x.data.birthplace,marital:x.data.marital,address:x.data.address,email:x.data.email}));
    if(p.rows.parents.length===1)p.rows.parents.push({relationship:'Parent 2',name:'Robin Sample',maiden:'Sample',dob:'1978-05-06',address:'15 Example Street, UK'});
  }
  const a=c.adults[0],d=a.data,rr=a.rows;
  switch(q.fault){
   case 'expiry': d.passport_expiry='';break;
   case 'national':d.national_id_number='';break;
   case 'history':rr.personal[1].to='2023-10';break;
   case 'address':rr.addresses[1].to='2023-10';break;
   case 'explanation':d.q4_details='';break;
   case 'parent':rr.parents.pop();break;
   case 'sibling':d.siblings_answer='Yes';rr.siblings=[];break;
   case 'trips':d.travel_answer='Yes';rr.travel=[];break;
   case 'reverse':rr.travel[0].return='2025-01-01';break;
   case 'partner':c.adults[1].data.travel_answer='Yes';break;
   case 'adult':c.children[0].rows.personal=[];break;
   case 'child':a.rows.children=[];break;
  }
  R.validateCase(c);
  return c;
 }
 globalThis.ImmiQA={specs,make,forms,adult,all,pad};
})();
