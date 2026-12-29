// Ephemeral run state lives in the side panel. Nothing is queued in a worker.
'use strict';
function newPRPlan(){
  return {done:new Set(),approved:new Set(),rechecked:new Set(),required:new Set(),consulted:new Set(),healed:new Set(),
    goal:null,hubRefreshes:new Set(),lengthLimits:new Map(),personDone:new Set(),personRetries:new Map(),pendingTransition:null,pendingOpen:null,phase:'',question:null,rows:0,screenCount:0,matchedByModel:0,completed:false,notes:[]};
}
// Local transformations for portal split fields. Stop on ambiguous formats.
// No case-specific constants or inferred personal details.
function prDerivedAnswer(record,member,key,page={}){
  const d=member.data||{}, rows=member.rows||{},trim=x=>String(x||'').trim();
  const date=x=>{const v=trim(x).replaceAll('/','-');return /^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v?v:'';};
  const parts=trim(d.birthplace).split(',').map(trim).filter(Boolean);
  const birthCity=parts.length>=2?parts[0]:'',birthCountry=parts.length>=2?parts.at(-1):'';
  const residence=trim(d.residence_status).match(/^([^/;]+)\s*[/;]\s*([^/;]+)$/);
  const country=trim(residence?.[1]);
  const statusText=trim(residence?.[2]);
  const statusAliases={'Work Permit':'Worker','Post Graduation Work Permit':'Worker','Post-Graduation Work Permit':'Worker','Spousal Open Work Permit':'Worker','Open Work Permit':'Worker','Employer-Specific Work Permit':'Worker','Study Permit':'Student','Visitor Record':'Visitor','Citizen':'Citizen','Permanent resident':'Permanent resident','Worker':'Worker','Student':'Student','Visitor':'Visitor'};
  const status=Object.entries(statusAliases).find(([k])=>k.toLowerCase()===statusText.toLowerCase())?.[1]||'';
  const interval=trim(d.status_dates).match(/^(\d{4}[-/]\d{2}[-/]\d{2})\s*(?:to|[-–])\s*(\d{4}[-/]\d{2}[-/]\d{2})(?:\s*;|$)/i);
  const entry=trim(d.last_entry);
  let entryDate='',entryPlace='';
  const iso=entry.match(/^(\d{4}[-/]\d{2}[-/]\d{2})(?:\s*[;,]\s*|\s+)(.+)$/);
  const written=entry.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s+(\d{4})\s+(.+)$/i);
  if(iso){entryDate=date(iso[1]);entryPlace=iso[2];}
  else if(written){
    const month=['january','february','march','april','may','june','july','august','september','october','november','december'].indexOf(written[2].toLowerCase())+1;
    if(month){entryDate=date(written[3]+'-'+String(month).padStart(2,'0')+'-'+written[1].padStart(2,'0'));entryPlace=written[4];}
  }
  const citizens=trim(d.citizenship).split(/[,;|/]/).map(trim).filter(Boolean);
  const spouse=record.adults.filter(p=>p.id!==member.id&&['Principal applicant','Spouse / partner'].includes(p.role));
  // A 'No' to prior foreign residence may be recovered only if the reviewed
  // full address history covers EVERY month and every address in that period
  // ends in a verified current country or citizenship. Never treat empty rows as No.
  function previousResidence(){
    if(['Yes','No'].includes(d.previous_residence_answer))return d.previous_residence_answer;
    if(!country||!citizens.length||rows.other_residence?.length)return '';
    const now=new Date(),end=now.getFullYear()*12+now.getMonth(),start=end-60;
    const month=x=>{const m=String(x||'').match(/^(\d{4})-(0[1-9]|1[0-2])$/);return m?Number(m[1])*12+Number(m[2])-1:null;};
    const covered=new Set(),allowed=new Set([country,...citizens].map(x=>x.toLowerCase()));
    for(const a of rows.addresses||[]){
      const from=month(a.from),to=a.to?month(a.to):end;if(from===null||to===null||to<from)return '';
      if(to<start||from>end)continue;
      const c=trim(a.address).split(',').at(-1)?.trim().toLowerCase();
      if(!allowed.has(c))return '';
      for(let m=Math.max(from,start);m<=Math.min(to,end);m++)covered.add(m);
    }
    return covered.size===end-start+1?'No':'';
  }
  // The intake's explicit highest-completed-education field is the source,
  // not an inferred level from age, occupation, or incomplete history rows.
  const education=trim(d.education_level);
  const firstLevel=education.split(/[;,]/)[0].trim().replace(/[’‘]/g,"'");
  const educationAliases=[
    [/^none$/i,'None'],[/^secondary or less$|^secondary school$|^high school$/i,'Secondary or less'],
    [/^trade\/apprenticeship certificate\/diploma$/i,'Trade/Apprenticeship Certificate/Diploma'],
    [/^non-university certificate\/diploma$/i,'Non-University Certificate/Diploma'],
    [/^post-secondary [–-] no degree$/i,'Post-Secondary – No Degree'],
    [/^bachelor's degree$|^bachelor of [a-z][a-z .&-]*(?:\s*\([a-z]+\))?$/i,'Bachelor’s Degree'],
    [/^post graduate [–-] no degree$/i,'Post Graduate – No Degree'],
    [/^master's degree$|^master of [a-z][a-z .&-]*(?:\s*\([a-z]+\))?$/i,'Master’s Degree'],
    [/^doctorate(?: [–-] ph d)?$|^ph\.?d\.?$/i,'Doctorate - Ph D']
  ];
  const educationChoice=educationAliases.find(([re])=>re.test(firstLevel))?.[1]||'';
  const totals=[...education.matchAll(/\b(\d{1,2})\s+(?:whole\s+)?years(?: of education)?\s+(?:recorded )?for portal\b/gi)].map(m=>Number(m[1]));
  const yearsParts=['primary_years','secondary_years','college_years','other_years'].map(k=>trim(d[k]));
  const hasBreakdown=yearsParts.every(v=>/^\d{1,2}$/.test(v));
  const sum=hasBreakdown?yearsParts.reduce((n,v)=>n+Number(v),0):null;
  const exactTotal=totals.length===1?totals[0]:null;
  const educationTotal=totals.length>1||exactTotal!==null&&sum!==null&&sum!==exactTotal?'':exactTotal!==null?String(exactTotal):sum!==null&&sum<=99?String(sum):'';
  const phone=trim(d.phone).match(/^\+1[ ()-]*((?:\d[ ()-]*){10})$/);
  const language=trim(d.languages),test=trim(d.test);
  const languageAbility=/^(?:both|english and french|french and english|english\s*\/\s*french)$/i.test(language)?'Both':/^(?:english|french|neither)$/i.test(language)?language[0].toUpperCase()+language.slice(1).toLowerCase():'';
  const languageTest=/^(?:no|none|not taken|not applicable|n\/a)$/i.test(test)?'No':/^yes(?:[ ,;:.]|$)/i.test(test)||/^(?:IELTS|CELPIP|PTE Core|TEF Canada|TCF Canada)\b/i.test(test)&&/\d/.test(test)?'Yes':'';
  const values={
    language_ability:languageAbility,language_test_answer:languageTest,language_ease:languageAbility==='Both'?trim(d.official_language_ease):'',
    education_level_choice:educationChoice,education_total_years:educationTotal,
    passport_valid:['Yes','No'].includes(d.passport_valid)?d.passport_valid:trim(d.passport)&&date(d.passport_issue)&&date(d.passport_expiry)&&date(d.passport_expiry)>=new Date().toISOString().slice(0,10)?'Yes':'',
    other_names_answer:['none','no','n/a','not applicable'].includes(trim(d.aliases).toLowerCase())?'No':trim(d.aliases)?'Yes':'',
    birth_city:birthCity,birth_country:birthCountry,
    citizenship:/\/imm0008\/(?:page[1-9]\d?|dependant\/[a-f0-9]{24})(?:[?#]|$)/i.test(page.url||'')?(citizens.length<=2?citizens[0]:''):trim(d.citizenship),
    citizenship_second:citizens.length===2?citizens[1]:'',
    residence_country:country,residence_category:status,
    residence_from_date:date(interval?.[1]),residence_to_date:date(interval?.[2]),
    last_entry_date:entryDate,last_entry_place:entryDate?entryPlace:'',
    previous_residence_answer:previousResidence(),
    spouse_surname:spouse.length===1&&record.partner?spouse[0].data.surname:'',
    spouse_given:spouse.length===1&&record.partner?spouse[0].data.given:'',
    phone_region:phone?'Canada/US':'',phone_country_code:phone?'1':'',
    phone_local_number:phone?phone[1].replace(/\D/g,''):'',phone_extension:'',
    phone_type:trim(d.phone_type)||(/\b(?:mobile|cellular)\b/i.test(d.phone||'')?'Cellular':''),
    alternate_region:'',alternate_type:'',alternate_country_code:'',alternate_number:'',alternate_extension:'',
    fax_region:'',fax_country_code:'',fax_number:'',fax_extension:'',
    email_contact_answer:['Yes','No'].includes(d.email_contact_answer)?d.email_contact_answer:'',
    national_id_expiry:date(d.national_id_expiry)||(/^(?:no expiry shown|no expiry printed)$/i.test(trim(d.national_id_expiry))?date(d.national_id_portal_no_expiry):'')
  };
  return Object.hasOwn(values,key)?{section:'Portal details',label:key.replaceAll('_',' '),value:trim(values[key]),key}:null;
}
// Family and travel conversions are kept separate from generic field
// matching. No arbitrary truncation of names, addresses, IDs, or evidence.
function prFamilyAnswer(record,member,key,form){
  const d=member.data||{},rows=member.rows||{},trim=x=>String(x||'').trim();
  const parent=relation=>(rows.parents||[]).filter(r=>trim(r.relationship).toLowerCase()===relation);
  const splitCountry=x=>{const p=trim(x).split(',').map(trim).filter(Boolean);return p.length?p.at(-1):'';};
  const splitCity=x=>{const p=trim(x).split(',').map(trim).filter(Boolean);return p.length>=2?p[0]:'';};
  function cityCountry(value,verifiedResidence=''){
    const a=trim(value).split(',').map(trim).filter(Boolean);
    // A missing country can be recovered only when independent residence data agrees with a recognizable Canadian province/postcode suffix.
    const canadaRegion=/^(?:AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT|Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland and Labrador|Nova Scotia|Northwest Territories|Nunavut|Ontario|Prince Edward Island|Quebec|Saskatchewan|Yukon)(?:\s+[A-Z]\d[A-Z] ?\d[A-Z]\d)?$/i;
    if(/^Canada\s*[/;]/i.test(verifiedResidence)&&(canadaRegion.test(a.at(-1)||'')||/^[A-Z]\d[A-Z] ?\d[A-Z]\d$/i.test(a.at(-1)||'')&&canadaRegion.test(a.at(-2)||'')))a.push('Canada');
    const c=a.at(-1);
    if(a.length<3||!c||/deceased|died/i.test(value))return '';
    let city='';
    if(c.toLowerCase()==='canada'){
      const prov=/^(?:AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT|Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland and Labrador|Nova Scotia|Northwest Territories|Nunavut|Ontario|Prince Edward Island|Quebec|Saskatchewan|Yukon)(?:\s+[A-Z]\d[A-Z] ?\d[A-Z]\d)?$/i;
      const indexes=a.map((x,i)=>prov.test(x)?i:-1).filter(i=>i>=1);
      if(indexes.length===1)city=a[indexes[0]-1];
    }else if(c.toLowerCase()==='india'){
      const state=/^(?:Gujarat|Maharashtra|Punjab|Delhi|Haryana|Rajasthan|Madhya Pradesh|Uttar Pradesh|Tamil Nadu|Karnataka|Kerala|Andhra Pradesh|Telangana|West Bengal|Bihar|Odisha)(?:[ -]+\d{6})?$/i;
      if(state.test(a.at(-2)||''))city=a.at(-3);
    }
    return city?city+', '+c:'';
  }
  const family=key.match(/^family_(self|partner|father|mother)_(name|dob|birth_country|marital|email|address)$/);
  if(form==='IMM 5406'&&family){
    const [,rel,col]=family;let row,adult;
    if(rel==='self')adult=member;
    else if(rel==='partner'){
      const other=record.adults.filter(p=>p.id!==member.id&&['Principal applicant','Spouse / partner'].includes(p.role));
      if(record.partner&&other.length===1)adult=other[0];
    }else{const found=parent(rel);if(found.length===1)row=found[0];}
    const x=adult?.data||row||{};
    let value='';
    if(col==='name')value=adult?trim(x.given+' '+x.surname):trim(x.name);
    else if(col==='dob')value=trim(x.dob);
    else if(col==='birth_country')value=splitCountry(x.birthplace);
    else if(col==='marital'){
      value=trim(x.marital);
      if(adult&&value==='Married')value=x.marriage_presence==='Yes'?'Married - Physically Present':x.marriage_presence==='No'?'Married - Not Physically Present':'';
      if(value==='Separated')value='Legally Separated';
    }else if(col==='email')value=trim(x.email);
    else if(col==='address')value=cityCountry(x.address,adult?x.residence_status:'');
    return {section:'Family information',label:rel+' '+col.replaceAll('_',' '),value,key};
  }
  const relative=key.match(/^(siblings|children)\.(\d+)\.(relation|name|dob|birth_country|marital|email|city_country)$/);
  if(form==='IMM 5406'&&relative){
    const [,table,index,col]=relative,x=(rows[table]||[])[Number(index)]||{};
    const values={relation:x.relation,name:x.name,dob:x.dob,birth_country:splitCountry(x.birthplace),marital:x.marital==='Separated'?'Legally Separated':x.marital,email:x.email,city_country:cityCountry(x.address)};
    return {section:'Family information',label:table+' '+(Number(index)+1)+' '+col,value:trim(values[col]),key};
  }
  if(form==='IMM 5669'&&key==='questionnaire_details'){
    const positive=Array.from({length:11},(_,i)=>'q'+(i+1)).filter(k=>d[k]==='Yes');
    const details=positive.map(k=>trim(d[k+'_details']));
    return {section:'Schedule A · questionnaire',label:'Details of Yes answers',value:details.every(Boolean)?details.map((v,i)=>positive[i].toUpperCase()+': '+v.replace(/\s*\r?\n\s*/g,' ')).join('; '):'',key};
  }
  const educationRow=key.match(/^education\.(\d+)\.(from_month|to_month|institution|city_country|credential_type|field_of_study)$/);
  if(form==='IMM 5669'&&educationRow){
    const [,i,col]=educationRow,x=(rows.education||[])[Number(i)]||{};
    const edu=IR.educationAnswers(x);
    // Legacy intake exports can repeat the entire address in the name
    // and location cells, followed by a named university affiliation.
    // Derive location only from the recognized geographic portion; retain
    // the full institution source for the adapter's equivalence check.
    const location=trim(x.location);
    const tail=location.match(/^(.*?,\s*)(India|Canada)\s+(.+?\b(?:University|College|Institute|Institution|Academy)(?:\s*\([A-Z]{2,8}\))?)$/i);
    const geographic=tail?tail[1]+tail[2]:location;
    const city=cityCountry(geographic)||(/^([^,]+),\s*([^,]+)$/.test(geographic)?geographic:'');
    const values={from_month:x.from,to_month:x.to,institution:x.institution,city_country:trim(x.city_country)||city,...edu};
    return {section:'Education history',label:'Education '+(Number(i)+1)+' '+col.replaceAll('_',' '),value:trim(values[col]),key,
      institutionLocation:['institution','city_country'].includes(col)&&city&&(!trim(x.city_country)||trim(x.city_country).toLowerCase()===city.toLowerCase())?location:''};
  }
  if(form==='IMM 5669'&&['org_answer','gov_answer','mil_answer'].includes(key))return {section:'Schedule A · history',label:key.replaceAll('_',' '),value:trim(d[key]),key};
  // Normalize composite history entries without changing the intake. Only
  // use explicit delimiters, known captions and stated names. Never invent a
  // company or alter legal status just to make a field shorter.
  function personalParts(x){
    let activity=trim(x.activity),organization=trim(x.organization),location=trim(x.location);
    const orgWord=/\b(?:college|university|school|institute|academy|hospital|clinic|centre|center|company|corporation|inc\.?|ltd\.?|limited|llc|restaurant|pizza|caf[eé]|shop|store|employer)\b/i;
    const stripPeriod=v=>trim(v).replace(/\.$/,'');
    const named=v=>stripPeriod(v).replace(/^employer\s*[:–-]?\s*/i,'').trim();
    const workload=/^(?:\d+(?:[–-]\d+)?\+?\s*(?:hrs?|hours)\s*\/\s*week)\.?$/i;
    const existing=organization.split(';').map(trim).filter(Boolean);
    if(existing.length>1&&existing.slice(1).every(s=>workload.test(s)))organization=existing[0];
    // A workload-only cell is not an organisation. An explicit employer
    // or school in the composite activity can supply the missing value.
    const noOrg=!organization||workload.test(organization);
    const job=activity.match(/^(.+?),\s*((?:full|part)[ -]time(?:\s*\([^)]*\))?)\s*,\s*(.+)$/i);
    const jobWithNamedOrg=!job&&activity.match(/^(.+?),\s*((?:full|part)[ -]time)\s+(.+)$/i);
    const study=activity.match(/^(.+?\b(?:program|studies|training|study|education)),\s*(.+)$/i);
    const candidate=job||jobWithNamedOrg&&orgWord.test(jobWithNamedOrg[3])&&jobWithNamedOrg;
    if(candidate){
      const employer=named(candidate[3]);
      // After an explicit employment-time qualifier and separator the
      // remaining text is supplied employer context. If the separate cell
      // contains another organisation, preserve it instead of overwriting.
      const explicitName=orgWord.test(candidate[3])||/^employer\s*[:–-]?\s*\S/i.test(candidate[3])||
        /\b(?:caregiver|care worker|personal support worker|home support|PSW)\b/i.test(candidate[1])&&/^\p{Lu}[\p{L}'’.-]+(?:\s+\p{Lu}[\p{L}'’.-]+){1,4}$/u.test(employer);
      if(employer&&explicitName&&noOrg){
        organization=employer;activity=stripPeriod(candidate[1])+', '+candidate[2];
      }else if(employer&&organization.toLowerCase()===employer.toLowerCase()){
        activity=stripPeriod(candidate[1])+', '+candidate[2];
      }
    }else if(study&&orgWord.test(study[2])&&noOrg){
      organization=stripPeriod(study[2]);activity=stripPeriod(study[1]);
    }
    if(!organization&&/^self[ -]employed\b/i.test(activity))organization='Self-employed';
    if(!organization&&/^settling in\b.*\b(?:searching for work|seeking employment)\b/i.test(activity)&&!/\b(?:employed|working as|employer|studying|student)\b/i.test(activity))organization='N/A';
    // Indian geography in a legacy combined field may explicitly contain
    // city, state and country plus school/hospital text. Accept only a
    // recognized state with the exact country, and separate named institutions.
    const state='(?:Andhra Pradesh|Assam|Bihar|Chandigarh|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jammu and Kashmir|Jharkhand|Karnataka|Kerala|Madhya Pradesh|Maharashtra|Odisha|Punjab|Rajasthan|Tamil Nadu|Telangana|Uttar Pradesh|Uttarakhand|West Bengal)';
    const geo=location.match(new RegExp('^(?:(.+),\\s*)?([^,]+?)(?:[- ]\\d{6})?,\\s*('+state+')(?:[- ]\\d{6})?,\\s*India(?:[.]|\\s+Indian)?(?:\\s+(.+))?$','i'));
    if(geo&&(!geo[1]||orgWord.test(geo[1]))&&(!geo[4]||orgWord.test(geo[4]))){
      location=trim(geo[2])+', '+geo[3]+', India';
      const institutions=[geo[1],geo[4]].map(trim).filter(Boolean);
      if(institutions.length&&!organization)organization=institutions.join(' / ');
    }
    return {activity,organization,location};
  }
  const history=key.match(/^(personal|org|gov|mil|addresses)\.(\d+)\.([a-z_]+)$/);
  if(form==='IMM 5669'&&history){
    const [,table,i,col]=history,x=(rows[table]||[])[Number(i)]||{};
    const parts=table==='personal'?personalParts(x):{location:x.location,activity:x.activity,organization:x.organization};
    const city=cityCountry(parts.location)||(/^([^,]+),\s*([^,]+)$/.test(trim(parts.location))?trim(parts.location):'');
    const values={from_month:x.from,to_month:x.to,activity:parts.activity,city_country:x.city_country||city,status:x.status,organization:parts.organization,name:x.organization_name,organization_type:x.organization_type,role:x.role,jurisdiction:x.jurisdiction,department_name:x.department_name,country:x.country,branch:x.branch,rank:x.rank,reason_end:x.reason_end,combat_details:x.combat_details};
    // The intake explicitly labels the personal/address To column
    // "blank = present". IRCC's history FAQ (qnum=015, top=4) directs
    // ongoing activities/addresses to use today's date or signing date.
    // Preserve the reviewed open interval; derive only its portal month.
    // Never treat an absent row, an invalid start, or another table's
    // unqualified missing end date as present.
    const now=new Date(),month=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
    const validFrom=/^\d{4}-(0[1-9]|1[0-2])$/.test(trim(x.from))&&trim(x.from)<=month;
    const isOpen=Object.hasOwn(x,'to')&&(!trim(x.to)||/^present$/i.test(trim(x.to)));
    const addressClear=table!=='addresses'||Number(i)===0&&(rows.addresses||[]).filter(r=>Object.hasOwn(r,'to')&&(!trim(r.to)||/^present$/i.test(trim(r.to)))).length===1;
    const ongoingEnd=col==='to_month'&&['personal','addresses'].includes(table)&&validFrom&&isOpen&&addressClear;
    if(ongoingEnd)values.to_month=month;
    let addressProfile=null;
    if(table==='addresses'){
      // Parse only recognized, explicitly supplied postal/region/country
      // tails. Preserve every leading street/locality component; never
      // guess a city from the last word of an undelimited street.
      const caRegion=/^(?:AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT|Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland and Labrador|Nova Scotia|Northwest Territories|Nunavut|Ontario|Prince Edward Island|Quebec|Saskatchewan|Yukon)$/i;
      const caPostal=/^[A-Z]\d[A-Z] ?\d[A-Z]\d$/i;
      const inRegion=/^(?:Andhra Pradesh|Assam|Bihar|Chandigarh|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jammu and Kashmir|Jharkhand|Karnataka|Kerala|Madhya Pradesh|Maharashtra|Odisha|Punjab|Rajasthan|Tamil Nadu|Telangana|Uttar Pradesh|Uttarakhand|West Bengal)$/i;
      const inPostal=/^(?:PIN(?: CODE)?\s*:\s*)?(\d{6})$/i;
      const a=trim(x.address).split(',').map(trim);
      let derived={};
      if(a.length>=4&&a.every(Boolean)&&/^Canada$/i.test(a.at(-1))&&caPostal.test(a.at(-2))&&caRegion.test(a.at(-3))){
        const country=a.at(-1),postal=a.at(-2),region=a.at(-3),front=a.slice(0,-3);
        if(front.length>=2){derived={street:front.slice(0,-1).join(', '),city:front.at(-1),region,postal,country};}
        else{
          const cities=new Set();
          if(trim(x.city))cities.add(trim(x.city));
          for(const r of rows.addresses||[]){
            if(r===x)continue;
            const v=trim(r.address).split(',').map(trim);
            if(v.length>=5&&/^Canada$/i.test(v.at(-1))&&caPostal.test(v.at(-2))&&caRegion.test(v.at(-3))&&v.at(-3).toLowerCase()===region.toLowerCase())cities.add(v.at(-4));
            if(trim(r.city)&&trim(r.country).toLowerCase()==='canada'&&trim(r.region).toLowerCase()===region.toLowerCase())cities.add(trim(r.city));
          }
          const matches=[...cities].filter(city=>front[0].toLowerCase().endsWith(' '+city.toLowerCase())).map(city=>({city,street:front[0].slice(0,-city.length).trim()})).filter(z=>/\b(?:street|st|road|rd|drive|dr|avenue|ave|boulevard|blvd|crescent|cres|court|ct|lane|ln|way|place|pl|terrace|terr|circle|cir)\.?(?:\s+(?:north|south|east|west|[nsew]))?$/i.test(z.street));
          if(matches.length===1)derived={...matches[0],region,postal,country};
        }
      }else if(a.length>=5&&a.every(Boolean)&&/^India$/i.test(a.at(-1))){
        const tail=a.slice(-3,-1),region=tail.find(v=>inRegion.test(v)),postal=tail.find(v=>inPostal.test(v))?.match(inPostal)?.[1],front=a.slice(0,-3);
        if(region&&postal&&front.length>=2&&tail.length===2){
          // The last explicitly comma-delimited locality is the city/
          // district as supplied; preserve preceding towns, house names,
          // landmarks and street components rather than dropping them.
          derived={street:front.slice(0,-1).join(', '),city:front.at(-1),region,postal,country:a.at(-1)};
        }
      }
      for(const k of ['street','city','region','postal','country'])values[k]=trim(x[k])||derived[k]||'';
      // A locked current-address projection can omit the profile's
      // separate apartment/unit. Supply only an independently reviewed
      // profile address, not a guessed unit. The injected adapter checks
      // all row siblings and the exact full source before accepting it.
      const principal=record.adults.find(p=>p.role==='Principal applicant'),profile=principal?.data||{};
      if(Number(i)===0&&isOpen&&addressClear&&col==='street'&&profile.res_same==='Yes'&&
         (member===principal||record.partner&&member.role==='Spouse / partner')&&
         ['mail_unit','mail_no','mail_street','mail_city','mail_region','mail_postal','mail_country'].every(k=>trim(profile[k]))){
        addressProfile={unit:trim(profile.mail_unit),number:trim(profile.mail_no),street:trim(profile.mail_street),city:trim(profile.mail_city),region:trim(profile.mail_region),country:trim(profile.mail_country),postal:trim(profile.mail_postal)};
      }
    }
    // Explicit institution abbreviations in the same person's reviewed
    // history can compact a matching institution name, without inventing
    // an acronym or borrowing a different person's school.
    const organizationAliases=[];
    if(table==='personal'&&col==='organization'&&parts.organization){
      const evidence=[...(rows.education||[]),...(rows.personal||[])].flatMap(r=>[r.institution,r.location,r.organization,r.activity]).filter(v=>typeof v==='string');
      const names=parts.organization.split(/[,/]/).map(s=>trim(s).replace(/\s*\([A-Z][A-Z0-9]{1,7}\)\s*$/,''));
      for(const name of names){
        if(!/\b(?:university|college|institute|institution|hospital|centre|center|school|academy|association|company|foundation)\b/i.test(name))continue;
        const acronym=name.split(/\s+/).filter(w=>!(/^(?:of|the|and|for|&)$/i.test(w))).map(w=>w[0]||'').join('').toUpperCase();
        if(!/^[A-Z]{2,8}$/.test(acronym))continue;
        const match=name.split(/\s+/).map(w=>w.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&')).join('\\s+');
        const re=new RegExp('(?:^|[^\\p{L}\\p{N}])'+match+'\\s*\\('+acronym+'\\)(?=$|[^\\p{L}\\p{N}])','iu');
        if(evidence.some(v=>re.test(v)))organizationAliases.push({name,short:acronym});
      }
    }
    return {section:table==='personal'?'Personal history':table==='addresses'?'Address history':'Schedule A · history',label:table+' '+(Number(i)+1)+' '+col.replaceAll('_',' '),value:trim(values[col]),key,ongoingEnd,organizationAliases,addressProfile,historySplit:table==='personal'&&(col==='activity'&&parts.activity!==trim(x.activity)||col==='organization'&&parts.organization!==trim(x.organization)||col==='city_country'&&parts.location!==trim(x.location))};
  }
  const schedule=key.match(/^(father|mother)_(surname|given|dob|deceased_date|birth_city|birth_country)$/);
  if(form==='IMM 5669'&&schedule){
    const [,rel,col]=schedule,found=parent(rel),x=found.length===1?found[0]:{};
    const val={surname:rel==='mother'?x.maiden:x.surname,given:x.given,dob:x.dob,deceased_date:x.deceased_date,birth_city:splitCity(x.birthplace),birth_country:splitCountry(x.birthplace)};
    return {section:'Schedule A · parent',label:rel+' '+col.replaceAll('_',' '),value:trim(val[col]),key};
  }
  if(form==='IMM 5562'){
    const a=key.match(/^travel\.(\d+)\.(from_month|to_month|duration|purpose|destination)$/);
    if(!a)return null;
    const trip=(rows.travel||[])[Number(a[1])]||{},reason=trim(trip.reason);
    const day=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x?Date.parse(x):NaN;
    const f=day(trip.departure),t=day(trip.return);
    // Explicit supplied duration takes priority. Date difference is a
    // deterministic calendar-day duration; preserve source wording if given.
    const explicit=reason.match(/^(.*?)\s*[-–;]\s*((?:approximately\s+)?\d+(?:\+)?\s*(?:hours?|days?|weeks?|months?))$/i);
    const duration=trim(trip.duration)||explicit?.[2]||(Number.isFinite(f)&&Number.isFinite(t)&&t>f?((t-f)/86400000)+' days':'');
    const value={from_month:Number.isFinite(f)?trip.departure.slice(0,7):'',to_month:Number.isFinite(t)?trip.return.slice(0,7):'',duration,purpose:explicit?trim(explicit[1]):reason,destination:trim(trip.destination)}[a[2]];
    return {section:'Travel history',label:'Trip '+(Number(a[1])+1)+' · '+a[2].replaceAll('_',' '),value:trim(value),key};
  }
  return null;
}
// Check every reviewed history row against known and learned field-family
// limits before running the portal. No actual client answers leave the side
// panel; the same formatter is used for preflight, entry and readback.
function prKnownLengthPreflight(record,learned=new Map()){
  const checks=[];
  const defaults={education:{institution:24,credential_type:17},personal:{activity:21,organization:27},addresses:{street:100},travel:{duration:16,purpose:31}};
  const columns={education:['institution','credential_type','field_of_study','city_country'],personal:['activity','organization','status','city_country'],addresses:['street','city','region','postal','country'],travel:['duration','purpose','destination']};
  for(const member of [...record.adults,...record.children])for(const [table,cols] of Object.entries(columns)){
    const form=table==='travel'?'IMM 5562':'IMM 5669';
    for(let i=0;i<(member.rows?.[table]||[]).length;i++){
      const prefix=table+'.'+i+'.';
      const answer=col=>prFamilyAnswer(record,member,prefix+col,form);
      for(const col of cols){
        const key=prefix+col,a=answer(col),known=defaults[table]?.[col]||0,limit=learned.get(form+'|'+table+'.#.'+col)||0;
        const cap=known&&limit?Math.min(known,limit):known||limit;
        if(!a?.value||!cap)continue;
        checks.push({person:member.role,form,label:a.label,key,value:a.value,limit:cap,context:{cityCountry:answer('city_country')?.value,organization:answer('organization')?.value,activity:answer('activity')?.value,organizationAliases:a.organizationAliases,institutionLocation:a.institutionLocation}});
      }
    }
  }
  if(!checks.length)return {checked:0,adapted:0,issues:[]};
  const result=prStep({operation:'localLengthPreflight',checks});
  return {checked:result.checked,adapted:result.adapted.length,issues:result.issues.map(i=>({person:checks[i].person,form:checks[i].form,label:checks[i].label,limit:checks[i].limit}))};
}
async function drivePR({record,plan,pin,bind,model,review,save,addRows,revisit,live,note,report,seen}){
  const A=PRAgent,roster=[...record.adults,...record.children];
  const stop=s=>{throw Error(s);};
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  if(record.demo||record.program!=='pnp')stop('Only a reviewed real Non-Express Entry PNP case may use live form entry. Synthetic and unverified pathways stay offline.');
  const formFor=(page,f)=>f.sourceForm||(page.form==='Your profile'?A.forms[0]:page.form);
  const id=(page,f)=>[page.form,f.person,f.key].join('|');
  const lengthKey=(page,f)=>page.form+'|'+f.key.replace(/\.\d+\./g,'.#.');
  plan.lengthLimits||=new Map();
  if(!review){
    const preflight=prKnownLengthPreflight(record,plan.lengthLimits);
    if(preflight.issues.length){
      const listed=preflight.issues.slice(0,8).map(q=>q.form+' · '+q.person+' · '+q.label+' ('+q.limit+' chars)').join('; ');
      stop('Length preflight: '+preflight.issues.length+' fields need a reviewed shorter equivalent: '+listed+(preflight.issues.length>8?'; '+(preflight.issues.length-8)+' more':'')+'. No portal entries changed in this run.');
    }
    if(preflight.checked)note('Length preflight · '+preflight.checked+' known-limit history fields checked across the household; '+preflight.adapted+' have compatible shorter representations.');
  }

  const learnLength=(page,f,max)=>{if(!Number.isInteger(max)||max<1||max>5000)return;const k=lengthKey(page,f);plan.lengthLimits.set(k,Math.min(plan.lengthLimits.get(k)||max,max));};
  const known=new Map();
  const field=(page,f)=>{
    const key=[formFor(page,f),f.person].join('|');
    if(!known.has(key)){
      const users=roster.filter(p=>p.role===f.person);
      if(users.length!==1)stop('No unique '+f.person+' in this case. Check the household.');
      known.set(key,new Map(IR.guide(record,formFor(page,f),users[0].id).map(a=>[a.key,a])));
    }
    const raw=known.get(key).get(f.key);
    // Only route-scoped actual split fields can use the deterministic local
    // formatter. Never use it to re-interpret arbitrary mapped legal answers.
    if(formFor(page,f)==='IMM 0008'){
      const member=roster.find(p=>p.role===f.person);
      const derived=member&&prDerivedAnswer(record,member,f.key,page);
      if(derived&&(f.key!=='citizenship'||raw?.value))return derived;
    }
    const member=roster.find(p=>p.role===f.person);
    const adapted=member&&prFamilyAnswer(record,member,f.key,formFor(page,f));
    return adapted||raw;
  };
  const checking=()=>review||plan.phase==='recheck';
  function verifyReviewFindings(page,finish=false){
    if(checking()||!A.forms.slice(1).includes(page.form)||typeof IR.issues!=='function')return;
    const unresolved=IR.issues(record).items.filter(q=>q.form===page.form);
    // Do not block an entire form because another person or a later section
    // has a missing answer. Stop at the actual section before writing.
    const scope=new Set();
    const sections=[...PR_SCHEMA.adult,PR_SCHEMA.child];
    for(const f of page.fields||[]){
      const member=roster.find(p=>p.role===f.person),key=f.key.split('.')[0];
      for(const sec of sections.filter(s=>s.form===page.form))
        if(sec.fields.some(x=>x.k===key)||sec.tables.some(t=>t.k===key))
          scope.add((member?.id||'')+'|'+sec.id);
    }
    const relevant=finish?unresolved:unresolved.filter(q=>scope.has(q.personId+'|'+q.sectionId));
    if(relevant.length){
      const where=finish?'Form completion':relevant[0].section;
      stop(page.form+' · '+where+' · '+relevant.length+' verified answers or intake corrections still needed. Review the listed items together, then resume this draft. Earlier sections are preserved.');
    }
  }
  let tabId=pin?.id,settling=false;
  async function active(){
    live();
    const [t]=await chrome.tabs.query({active:true,currentWindow:true});
    live();
    if(!t?.id||tabId&&t.id!==tabId||!t.url?.startsWith('https://prson-srpel.apps.cic.gc.ca/en/'))
      stop('Select the same English PR draft and click the Copilot toolbar icon to grant access.');
    tabId=t.id;
    return t;
  }
  async function send(arg={},doc){
    const t=await active();
    if(t.status==='loading')stop('Page still loading. Wait for it to settle, then resume.');
    const req={...arg,transitionRead:!arg.operation&&(settling||!!plan.pendingTransition||!!plan.pendingOpen),owner:plan.goal?.owner||'',ownerPath:plan.goal?.targetPath||'',ownerRef:plan.goal?.ownerRef||'',completedPeople:[...plan.personDone],contactEmail:record.adults[0]?.data.email||'',rules:PR_ROW_RULES,limits:A.limits,lengthRules:Object.fromEntries(plan.lengthLimits),vocabulary:A.vocabulary,draft:pin?.draft||'',role:pin?.role||'',roster:roster.map(p=>({role:p.role,given:p.data.given||'',surname:p.data.surname||'',dob:p.data.dob||'',relation:p.role==='Spouse / partner'?(record.marital==='Married'?'Spouse':record.marital==='Common-law'?'Common-Law Partner':''):p.data.relationship||'',accompanying:p.data.accompanying||'',childrenAnswer:p.data.children_answer||'',siblingsAnswer:p.data.siblings_answer||'',childRows:(p.rows.children||[]).length,siblingRows:(p.rows.siblings||[]).length,orgAnswer:p.data.org_answer||'',orgRows:(p.rows.org||[]).length,govAnswer:p.data.gov_answer||'',govRows:(p.rows.gov||[]).length,milAnswer:p.data.mil_answer||'',milRows:(p.rows.mil||[]).length}))};
    const [frame]=await chrome.scripting.executeScript({target:{tabId,...(doc?{documentIds:[doc]}:{})},func:prStep,args:[req]});
    live();
    if(!frame?.documentId||!frame.result)stop('The document changed. Check the page before resuming.');
    const r=frame.result;
    if(r.error){const e=Error(r.error);e.code=r.code||'';e.beforeAction=r.beforeAction===true;throw e;}
    // The tab URL can lag SPA navigation. Never label a read of a wizard
    // as an overview using a URL sampled before the script executed.
    if(!arg.operation&&r.observedUrl&&r.observedUrl!==t.url)
      stop('The portal route is still loading. Re-read the current document.');
    return {...r,doc:frame.documentId,url:r.observedUrl||t.url};
  }
  async function observe(doc){
    let page,recoveredLoad=false,dismissed=false;
    const transition=!!pin&&(settling||!!plan.pendingTransition||!!plan.pendingOpen);
    const attempts=transition?80:40;
    for(let attempt=0;attempt<attempts;attempt++){
      try{
        page=await send({},doc);
        if(pin&&(page.draft!==pin.draft||page.role!==pin.role))stop('The draft or account changed. No further action taken.');
        // A generic overview can render before the real digital-form table.
        // On a live case route, never use generic fallback links or conclude
        // that no forms remain until the initiated PNP table is verified.
        const caseOverview=/^https:\/\/prson-srpel\.apps\.cic\.gc\.ca\/en\/(?:rep\/)?application\/case\/\d+\/?(?:[?#].*)?$/i.test(page.url);
        const liveForm=page.url.match(/^https:\/\/prson-srpel\.apps\.cic\.gc\.ca\/en\/(?:rep\/)?application\/case\/\d+\/imm(0008|5406|5669|5562)(?:[/?]|$)/i);
        if(page.form==='Application forms'&&(!caseOverview||!page.liveHub)||
          caseOverview&&(page.form!=='Application forms'||!page.liveHub))
          stop('The actual portal section is still loading. Wait for the verified form or overview.');
        if(liveForm&&page.form!=='IMM '+liveForm[1])
          stop('The current form route is still loading. Wait for its verified heading.');
        if(!pin){pin={id:tabId,role:page.role,draft:page.draft};bind(pin);}
        if(page.successNotice){
          if(!dismissed){
            const close=await send({operation:'dismissSuccess',token:page.token},page.doc);
            if(!close.dismissed)stop('The success notification was not closed. Check the current overview.');
            dismissed=true;
          }
          if(attempt===attempts-1)stop('The success notification is still visible after one close attempt. Verify the current overview.');
          await delay(350);continue;
        }
        if(dismissed){
          plan.healed.add('success|'+page.url+'|'+plan.done.size+'|'+plan.screenCount);
          note('Self-healing · closed the verified success notification; continuing on the same draft.');
        }
        if(recoveredLoad&&!plan.healed.has('load|'+page.url)){plan.healed.add('load|'+page.url);note('Self-healing · confirmed the loaded portal screen.');}break;
      }
      catch(e){
        if(!(/still loading|wait for the authorized form table|Success notification changed/i.test(e.message)||!doc&&/frame.*(?:removed|detached)|no document|document changed/i.test(e.message)||transition&&e.code==='transition-wait')||attempt===attempts-1)throw e;
        recoveredLoad=true;
        await delay(500);
      }
    }
    if(!pin){pin={id:tabId,role:page.role,draft:page.draft};bind(pin);}
    if(page.depEditor&&page.sectionOwner){
      if(plan.goal?.owner&&plan.goal.owner!==page.sectionOwner)stop('The dependant identity changed.');
      plan.goal={kind:'person',dest:'IMM 0008',owner:page.sectionOwner,targetPath:page.sectionPath};
    }
    if(page.personFormRef&&page.sectionOwner){
      if(plan.goal?.owner&&plan.goal.owner!==page.sectionOwner)stop('The form person identity changed.');
      plan.goal={kind:'person',dest:page.form,owner:page.sectionOwner,ownerRef:page.personFormRef};
    }
    if(page.blocked)stop(page.form+' has '+page.blocked+' unrecognized or locked controls. Review this section manually. No uncertain control will be filled.');
    if(plan.goal?.owner&&page.form!=='Application forms'&&page.fields.some(f=>f.person!==plan.goal.owner))
      stop('The displayed person differs from the selected form link. Check the household.');
    const emailChoice=page.fields.find(f=>f.key==='email_contact_answer');
    if(emailChoice&&field(page,emailChoice)?.value==='Yes'&&page.contactEmailMatch!==true)
      stop('The selected account email could not be verified against the reviewed applicant email. Check the contact choice before continuing.');
    const distinct=new Set();
    for(const f of page.fields){
      if(f.caption){
        const result=await model.resolve(page.form,f);
        live();
        if(!result.key){
          const choices=result.choices.map(k=>({k,a:field(page,{...f,key:f.prefix+k})})).filter(x=>x.a?.value&&x.a.value!=='Unsure'&&x.a.value!=='Present');
          if(!choices.length)stop(page.form+' · '+f.person+' · No safe intake match for “'+f.caption+'”. Complete the section manually.');
          plan.question={form:page.form,f:{...f},choices,selected:result.recommendation,via:result.via};
          stop('Confirm the question below. I will re-read the page before using the answer.');
        }
        f.mapping=result.key;f.key=f.prefix+result.key;
        if(result.via==='local'&&!plan.consulted.has(id(page,f))){
          plan.consulted.add(id(page,f));plan.matchedByModel++;
          note('Local match · '+page.form+' · '+f.person+' · '+(field(page,f)?.label||f.key));
        }
      }
      if(f.detectedLimit)learnLength(page,f,f.detectedLimit);
      if(distinct.has(id(page,f)))stop('Two controls map to one answer. Check the page.');
      distinct.add(id(page,f));
    }
    return page;
  }
  function packet(page){
    const missing=[],mappings=[],organizationAliases=[],addressProfiles=[],institutionLocations=[];
    const answers=page.fields.map((f,i)=>{
      mappings.push(f.mapping||'');
      const a=field(page,f);
      organizationAliases.push(a?.organizationAliases||[]);
      institutionLocations.push(a?.institutionLocation||'');
      addressProfiles.push(a?.addressProfile?{...a.addressProfile,unitChecked:plan.required.has('IMM 0008|Principal applicant|mail_unit')||plan.required.has('Your profile|Principal applicant|mail_unit')}:null);
      if(f.key==='questionnaire_details'&&!a?.value&&Array.from({length:11},(_,j)=>'q'+(j+1)).some(k=>roster.find(p=>p.role===f.person)?.data[k]==='Yes')){missing.push(i);return '';}
      if(a?.value==='Present'&&f.ongoing&&!f.required)return '';
      if(!a||a.value==='Unsure'||a.value==='Present'||f.key==='national_id'&&!['Yes','No'].includes(a.value)){
        missing.push(i);return '';
      }
      return a.value.trim();
    });
    return {answers,missing,mappings,organizationAliases,addressProfiles,institutionLocations,token:page.token};
  }
  function saveResult(page,r,writing){
    plan.unitReview||=new Set();
    for(const i of r.inheritedUnit||[]){
      const f=page.fields[i],k=id(page,f),checked=plan.required.has('IMM 0008|Principal applicant|mail_unit')||plan.required.has('Your profile|Principal applicant|mail_unit');
      if(checked)plan.unitReview.delete(k);else plan.unitReview.add(k);
      const proof='unit-projection|'+k;
      if(!plan.healed.has(proof)){plan.healed.add(proof);note('Self-healing · locked current street matches the reviewed profile building. Apartment is stored separately; '+(checked?'profile unit verified this run.':'verify the upstream profile apartment in final review.'));}
    }
    const name=page.form+' · '+[...new Set(page.fields.map(f=>f.person))].join(', ');
    const mark=(i,status)=>report.set(id(page,page.fields[i]),status);
    for(const i of r.inherited||[]){
      const f=page.fields[i];if(field(page,f)?.ongoingEnd)continue;
      const key='inherited|'+id(page,f);
      if(!plan.healed.has(key)){
        plan.healed.add(key);
        note('Self-healing · inherited read-only answer verified: '+(field(page,f)?.label||f.key)+'.');
      }
    }
    for(const i of r.legacyRepaired||[]){
      const f=page.fields[i],key='legacy-institution|'+id(page,f);
      if(!plan.healed.has(key)){plan.healed.add(key);note('Self-healing · verified prior school abbreviation on the same education record and restored the fuller reviewed institution identifier.');}
    }
    for(const i of r.lengthAdapted||[]){
      const f=page.fields[i],key='length|'+id(page,f);
      if(!plan.healed.has(key)){plan.healed.add(key);note('Self-healing · verified character-limit recovery for '+(field(page,f)?.label||f.key)+(f.limit?' ('+f.limit+' characters)':'')+'.');}
    }
    const ongoingVerified=(r.verified||[]).filter(i=>field(page,page.fields[i])?.ongoingEnd);
    for(const i of ongoingVerified){
      const f=page.fields[i],key='ongoing-month|'+id(page,f);
      if(!plan.healed.has(key)){plan.healed.add(key);note('Self-healing · verified current-month representation of the ongoing '+(field(page,f)?.section||'history')+' entry. Original intake remains open-ended.');}
    }
    const historyVerified=(r.verified||[]).filter(i=>field(page,page.fields[i])?.historySplit);
    for(const i of historyVerified){
      const f=page.fields[i],key='history-split|'+id(page,f);
      if(!plan.healed.has(key)){plan.healed.add(key);note('Self-healing · verified separated personal-history field: '+(field(page,f)?.label||f.key)+'.');}
    }
    for(const i of (r.adapted||[]).filter(i=>!(r.lengthAdapted||[]).includes(i)&&!ongoingVerified.includes(i)&&!historyVerified.includes(i))){
      const f=page.fields[i],key='format|'+id(page,f);
      if(!plan.healed.has(key)){plan.healed.add(key);note('Self-healing · verified compatible portal format: '+(field(page,f)?.label||f.key)+'.');}
    }
    for(const i of r.verified){
      const f=page.fields[i],k=id(page,f);
      if(writing&&r.empty.includes(i))plan.approved.add(k);
      if(plan.phase==='recheck'&&plan.required.has(k))plan.rechecked.add(k);
      mark(i,plan.rechecked.has(k)?'Rechecked':plan.approved.has(k)?'Entered':'Matched');
    }
    const empty=r.empty.filter(i=>!r.verified.includes(i));
    for(const [set,status] of [[empty,'Blank on portal'],[r.conflicts,'Different'],[r.blank,'Check format or answer']]){
      for(const i of set){plan.rechecked.delete(id(page,page.fields[i]));mark(i,status);}
    }
    if(r.rejected!==undefined){const f=page.fields[r.rejected],a=field(page,f);stop(name+' · '+(a?.label||f.key)+(r.rejection==='readback'?' displayed a different value after entry. The new value was not accepted as equivalent.':' was rejected by the portal validation.')+' Review the exact field before resuming.');}
    if(r.interrupted)stop('The page changed during entry. Check the last fields manually. Some may have been saved.');
    const missingAgain=plan.phase==='recheck'?empty.filter(i=>plan.required.has(id(page,page.fields[i]))):[];
    if(r.conflicts.length||r.blank.length||missingAgain.length){
      const i=r.conflicts[0]??r.blank[0]??missingAgain[0],f=page.fields[i],a=field(page,f);
      if(!a?.value&&a&&r.blank.includes(i)&&!checking()){
        const p=roster.find(p=>p.role===f.person);
        const [table,n,k]=f.key.split('.');
        const section=PR_SCHEMA.adult.concat(PR_SCHEMA.child);
        const meta=k?section.flatMap(s=>s.tables).find(t=>t.k===table)?.columns.find(c=>c.k===k):
          section.flatMap(s=>s.fields).find(c=>c.k===f.key);
        if(meta&&['text','month','date','textarea','select','yesno'].includes(meta.t))
          plan.question={input:true,f,form:page.form,label:a.section+' · '+a.label,type:meta.t,options:meta.t==='yesno'?['Yes','No']:meta.o||[],
            target:k?p.rows[table][+n]:p.data,key:k||f.key,context:table==='education'&&k?{index:+n,from:p.rows[table][+n].from,to:p.rows[table][+n].to,institution:p.rows[table][+n].institution,source:p.rows[table][+n].credential}:null};
      }
      if(r.limitFailures?.[i])stop(name+' · '+(a?.label||f.key)+' exceeds the portal limit of '+r.limitFailures[i]+' characters. Verify a shorter equivalent; nothing was truncated.');
      if(f.key==='national_id_expiry'&&!a?.value)stop(name+' · National identity document expiry is not stated in the intake. IRCC requires a date. Obtain a verified answer; no date was invented.');
      const partial=r.changed>0&&page.form==='IMM 5669'&&page.fields.every(x=>x.key.startsWith('personal.'))?' Verified available fields were entered; Save was not clicked.':'';
      stop(name+' · '+(a?a.section+' · '+a.label:'check this row')+
        (r.conflicts.length?' differs. Existing value preserved.':r.blank.length?' needs a verified answer or compatible format.':' was blank when reopened. Check whether the portal saved it.')+partial);
    }
    if(page.fields.length)note(name+' · '+r.matched+' matched, '+r.changed+' entered'+(checking()?', '+empty.length+' blank':'')+'.');
  }
  const visited=new Set(),layoutRetries=new Map(),actionRetries=new Map(),lengthRetries=new Set();
  const signature=p=>JSON.stringify([p.form,p.depSection||'',p.fields.map(({limit,detectedLimit,...f})=>f)]);
  const nextDep={personal:'education',education:'language',language:'passport',passport:'national',national:'roster'};
  const routeKey=p=>p.url+'|'+signature(p);
  let expected=plan.pendingOpen?.dest||'',growth=null;
  plan.personRetries||=new Map();
  // Large households and extensive histories need more than the small-case
  // budget. A finite per-run cap remains, and no uncertain action is replayed.
  const rowBudget=roster.reduce((n,p)=>n+Object.values(p.rows||{}).reduce((m,rows)=>m+(Array.isArray(rows)?rows.length:0),0),0);
  const stepBudget=Math.min(2500,Math.max(400,100+roster.length*35+rowBudget*3));
  for(let step=0;step<stepBudget;step++){
    let page=await observe();
    // Opening a form can briefly render the previous overview again.
    // Read only until the expected form is visible; never click twice.
    if(expected&&A.forms.includes(expected)&&page.form==='Application forms'){
      settling=true;
      note('Waiting for '+expected+' to open on the same draft…');
      for(let n=0;n<80&&page.form==='Application forms';n++){
        await delay(500);page=await observe();
      }
      if(page.form===expected){plan.healed.add('open-form|'+page.draft+'|'+expected);note('Self-healing · verified the delayed '+expected+' screen.');}
    }
    settling=false;
    if(expected&&page.form!==expected)stop('The requested form did not open on the same draft. No navigation was repeated. Confirm the current form before resuming.');
    if(plan.pendingOpen&&page.form===plan.pendingOpen.dest)plan.pendingOpen=null;
    expected='';
    const hub=page.form==='Application forms';
    // A reopened wizard is not proof of form completion. Revalidate
    // the current form, including any completion flag from a stale run.
    if(!hub&&A.forms.includes(page.form)&&plan.done.delete(A.task({dest:page.form}))){
      for(const k of [...plan.personDone])if(k.startsWith(page.form+'|'))plan.personDone.delete(k);
      note('Self-healing · corrected stale completion for '+page.form+'; verifying the current screen instead.');
    }
    if(!hub&&!page.rosterPage)verifyReviewFindings(page);
    // A transition is evidence, never a click alone. Keep the pending
    // transition through Pause/Resume, but do not repeat an uncertain click.
    const transition=plan.pendingTransition;
    if(transition){
      if(hub&&transition.form!=='Application forms'){
        if(transition.kind!=='finish'||!page.liveHub)stop('The portal returned before the recognized form completion action. No form was marked complete.');
        if(page.liveHub&&!page.hubReady.includes(transition.form)){
          for(let n=0;n<40;n++){await delay(500);page=await observe();if(page.form!=='Application forms')stop('The form changed during completion verification.');if(page.hubReady.includes(transition.form))break;}
          if(!page.hubReady.includes(transition.form))stop(transition.form+' did not reach Ready to submit. Review the saved form before continuing.');
          plan.healed.add('completion|'+page.draft+'|'+transition.form);note('Self-healing · verified delayed form completion before opening the next form.');
        }
        plan.done.add(A.task({dest:transition.form}));
      }else if(page.rosterPage&&transition.person&&transition.form===page.form){
        const k=A.task({dest:page.form,owner:transition.person});
        // The roster can render before the saved status is refreshed. Wait
        // read-only for a bounded interval; never re-click the last Save.
        let entry=page.rosterPeople.find(r=>r.role===transition.person);
        if(page.depRoster&&transition.terminal&&entry?.status!=='complete'){
          for(let i=0;i<8;i++){
            await delay(500);page=await observe();
            if(!page.depRoster||page.form!==transition.form)stop('The portal changed while checking the final dependant save.');
            entry=page.rosterPeople.find(r=>r.role===transition.person);
            if(entry?.status==='complete')break;
          }
        }
        if(!entry)stop('The returning person is not in the verified roster.');
        if(!transition.terminal||page.depRoster&&entry.status!=='complete'){
          plan.personDone.delete(k);
          if(!page.depRoster)stop('The person form returned before its final verified section. No person was marked complete.');
          const retries=(plan.personRetries.get(k)||0)+1;plan.personRetries.set(k,retries);
          if(retries>1)stop('IRCC still shows Missing Information after rechecking '+transition.person+'. The final save was not confirmed. Reopen the dependant to identify the unsaved section; cancel any Leave-page warning. No person was marked complete.');
          note('Self-healing · IRCC did not confirm completion for '+transition.person+'. Reopening that person once to verify saved answers.');
          // Recheck the actual controls from the beginning, not the previous
          // in-memory visited-state or assumed saved answers.
          visited.clear();
        }else{
          plan.personDone.add(k);plan.personRetries.delete(k);
        }
        plan.goal=null;
        page=await observe(page.doc);
      }
      plan.pendingTransition=null;
    }
    if(page.depRoster){
      // Old or interrupted runs may retain stale personDone flags; live
      // Missing Information always takes precedence over in-memory state.
      let changed=false;
      for(const p of page.rosterPeople){
        if(p.status!=='complete'&&plan.personDone.delete(A.task({dest:page.form,owner:p.role}))){
          changed=true;note('Self-healing · cleared stale completion for '+p.role+' because IRCC reports missing information.');
        }
      }
      if(changed){visited.clear();page=await observe(page.doc);}
    }
    if(growth){
      // Angular may momentarily redraw existing rows with empty values or
      // delay the new row's controls. Re-observe only, never click Add again.
      const oldIds=new Set(growth.before.fields.map(f=>id(growth.before,f)));
      let problem='',verified=false;
      for(let n=0;n<20;n++){
        if(page.url!==growth.before.url||page.draft!==growth.before.draft||page.role!==growth.before.role||page.form!==growth.before.form)
          stop('The application changed while adding a row. No second action was attempted.');
        try{
          A.verifyGrowth(growth.before,page,growth.job);
          const before=await send({...packet(page),operation:'compare'},page.doc);
          const oldProblem=[...before.conflicts,...before.blank].some(i=>oldIds.has(id(page,page.fields[i])));
          if(oldProblem||growth.matched.some(k=>!before.verified.some(i=>id(page,page.fields[i])===k)))
            throw Error('A previously verified record changed while adding a row. Check the existing record before continuing.');
          verified=true;break;
        }catch(e){
          problem=e.message;
          if(!/new row did not match|previously verified record changed|still loading|document changed|no document|frame.*(?:removed|detached)/i.test(problem))throw e;
          if(n===19)break;
          await delay(500);page=await observe();
        }
      }
      if(!verified)stop(problem);
      note('Self-healing · previous records verified after adding a new row. Checking the new row separately.');
      plan.rows++;growth=null;continue;
    }
    const mark=routeKey(page);
    if(!hub&&!page.rosterPage&&visited.has(mark))stop('Already checked this screen. Review it before continuing.');
    visited.add(mark);
    let fresh=page,job=null,action;
    if(page.rosterPage){
      const candidates=page.actions.filter(a=>a.kind==='person'&&!plan.personDone.has(A.task(a)));
      if(!candidates.length){
        const finish=page.actions.filter(a=>a.kind==='finish');
        if(finish.length!==1)stop('IRCC has not enabled form completion. No application was submitted. Check the roster status and the final saved section.');
        action=finish[0];plan.goal=null;
      }else{action=candidates[0];plan.goal=action;}
    }else if(!hub){
      const input=packet(page);
      const result=await send({...input,operation:checking()?'compare':'fill'},page.doc);
      // If the portal exposes an Angular-only maximum after the first
      // write, learn it for this form/field family and re-inspect. A new
      // write is allowed only for the same rejected source/equivalent and
      // only once for that exact limit. Never repeat the previous Save.
      if(result.lengthRecovery&&!checking()){
        const {index,limit}=result.lengthRecovery,f=page.fields[index];
        if(!f||!Number.isInteger(limit)||limit<1||limit>5000)stop('The portal length warning could not be attributed to one field.');
        const key=id(page,f)+'|'+limit;
        if(lengthRetries.has(key))stop(page.form+' · '+(field(page,f)?.label||f.key)+' still exceeds the verified '+limit+'-character limit. Review a shorter equivalent.');
        lengthRetries.add(key);learnLength(page,f,limit);
        note('A field-specific '+limit+'-character limit was detected. Rechecking the exact field before a safe recovery…');
        await delay(300);
        const after=await observe(page.doc);
        if(routeKey(after)!==mark||after.role!==page.role||after.draft!==page.draft)stop('The application changed during length recovery. No second write was attempted.');
        const check=await send({...packet(after),operation:'compare'},after.doc);
        const prior=result.verified.map(i=>id(page,page.fields[i]));
        if(prior.some(k=>!check.verified.some(i=>id(after,after.fields[i])===k))||check.conflicts.length)stop('An existing answer differs during length recovery. No unrelated fields were changed.');
        visited.delete(mark);continue;
      }
      saveResult(page,result,!checking());
      if(result.layoutChanged){
        const retryKey=routeKey(page);const attempts=(layoutRetries.get(retryKey)||0)+1;layoutRetries.set(retryKey,attempts);
        if(attempts>12||!result.changed)stop('The conditional form did not stabilize. Check the last answer before resuming.');
        await delay(350);
        const after=await observe(page.doc);
        if(after.url!==page.url||after.form!==page.form)stop('The page changed beyond the current section. Review before continuing.');
        const check=await send({...packet(after),operation:'compare'},after.doc);
        const previous=result.verified.map(i=>id(page,page.fields[i]));
        if(previous.some(k=>!check.verified.some(i=>id(after,after.fields[i])===k))||check.conflicts.length)
          stop('The portal changed an already verified answer. Existing values preserved.');
        const recovery='layout|'+page.url+'|'+attempts;
        plan.healed.add(recovery);note('Self-healing · conditional fields re-read after a verified change.');
        visited.delete(mark);continue;
      }
      if(result.rescan){
        let after;
        for(let n=0;n<20;n++){
          await delay(500);
          after=await observe(page.doc);
          if(after.url!==page.url||after.form!==page.form)stop('The page changed while waiting for its dependent menu.');
          if(!after.regionWaiting&&after.fields.some(f=>f.key===page.waitDependent))break;
        }
        const trigger=after.fields.findIndex(f=>f.key===page.waitTrigger);
        if(after.url!==page.url||after.form!==page.form||trigger<0||after.regionWaiting||!after.fields.some(f=>f.key===page.waitDependent))
          stop('The dependent choices have not loaded. Review the current section and resume.');
        const check=await send({...packet(after),operation:'compare'},after.doc);
        if(!check.verified.includes(trigger))stop('The parent choice was not confirmed. Check the section.');
        const recovery='dependent|'+after.url+'|'+after.waitDependent;
        if(!plan.healed.has(recovery)){plan.healed.add(recovery);note('Self-healing · dependent menu loaded; parent choice verified.');}
        visited.delete(mark);continue;
      }
      await delay(350);
      const proof=await observe(page.doc);
      if(routeKey(proof)!==mark)stop('The portal changed the form. Review it and resume.');
      const read=await send({...packet(proof),operation:'compare'},page.doc);
      const lost=plan.phase==='recheck'&&read.empty.some(i=>plan.required.has(id(page,page.fields[i])));
      if(read.conflicts.length||read.blank.length||lost||!checking()&&read.empty.length){
        saveResult(page,read,false);stop('An entered answer did not persist on screen. Check the field.');
      }
      if(!checking())for(const i of read.verified)plan.required.add(id(page,page.fields[i]));
      fresh=await observe(page.doc);
      if(routeKey(fresh)!==mark)stop('The page changed during verification. Check the displayed answers.');
      job=A.grow(fresh,roster);
      if(job){
        if(checking()||!addRows)stop('Another '+job.table+' row is needed for '+job.owner+'. Review the records before adding it.');
        action=job.action;
        growth={before:fresh,job,matched:read.verified.map(i=>id(page,page.fields[i]))};
        note('Adding '+job.table+' row '+(job.index+1)+' for '+job.owner+'…');
      }else{
        plan.screenCount++;seen.add(page.form);
        const forward=fresh.actions.filter(a=>!['add','back'].includes(a.kind));
        const back=fresh.actions.filter(a=>a.kind==='back');
        if(forward.length>1||checking()&&!forward.length&&back.length>1)stop('More than one next action. Choose the correct page and resume.');
        // Never leave a writable section by a Back link just because its
        // Continue button is disabled. That may discard unsaved entries.
        action=forward[0]||(checking()?back[0]:null);
        if(!action){
          const retry=(actionRetries.get(mark)||0)+1;actionRetries.set(mark,retry);
          if(retry<=8){visited.delete(mark);await delay(600);continue;}
          stop(page.form+' · The portal has not enabled a verified Save/Continue action. Current entries are preserved. Check validation messages; do not choose Leave.');
        }
      }
    }else{
      plan.goal=null;
      // An IRCC Ready to submit badge is a portal status, NOT proof that
      // Copilot verified the intake against the stored answers. In a fresh
      // or resumed run, reopen unverified Ready forms as well as incomplete
      // forms. A genuine completion is recorded only after a verified finish.
      // A temporarily stale status must not erase verified progress and
      // cause reopening of earlier completed forms. Wait for the saved
      // status to reappear; never infer it solely from the local plan.
      plan.hubRefreshes||=new Set();
      const completed=()=>A.forms.filter(f=>plan.done.has(A.task({dest:f})));
      const priorStable=()=>!fresh.liveHub||completed().every(f=>fresh.hubReady.includes(f));
      const links=()=>fresh.actions.filter(a=>plan.phase!=='recheck'||!a.button);
      const unfinished=()=>A.forms.filter(f=>!plan.done.has(A.task({dest:f}))||fresh.liveHub&&!fresh.hubReady.includes(f));
      const choose=()=>{
        if(fresh.liveHub&&!checking()){
          if(!priorStable())return null;
          const next=unfinished()[0];
          if(!next)return null;
          const candidates=links().filter(a=>a.kind==='form'&&a.dest===next&&!a.owner);
          return candidates.length===1?candidates[0]:null;
        }
        return A.next(links(),plan.done,roster);
      };
      action=choose();
      if(!action&&fresh.liveHub&&unfinished().length&&!checking()){
        const waitFor=()=>unfinished()[0],initial=waitFor(),overview=page.url;
        note('Waiting for the verified '+initial+' Start/Edit control; no form will be skipped…');
        settling=true;
        const retry=async(count,ms)=>{
          const started=Date.now();
          for(let n=0;n<count&&Date.now()-started<ms&&!action;n++){
            await delay(500);fresh=await observe();
            if(fresh.form!=='Application forms'||fresh.url!==overview||fresh.draft!==page.draft||fresh.role!==page.role)
              stop('The portal changed while waiting for the next form. No navigation was attempted.');
            action=choose();
          }
        };
        await retry(60,35000);
        // One recovery refresh per form in this run, including resumes.
        // Only after verified earlier completion, only a unique missing/
        // disabled row, no unknown matching or editable controls, and no
        // pending click. Never repeat a form's Save or create a new draft.
        const target=waitFor(),key=page.draft+'|'+target;
        if(!action&&target&&priorStable()&&fresh.hubRefreshSafe&&completed().length&&
          ['missing','disabled'].includes(fresh.hubDiagnostics?.[target]?.reason)&&
          !plan.pendingTransition&&!plan.pendingOpen&&!plan.hubRefreshes.has(key)&&typeof chrome.tabs.reload==='function'){
          let proof;
          try{proof=await send({operation:'prepareHubRefresh',token:fresh.token,nextForm:target,completedForms:completed()},fresh.doc);}
          catch(e){
            // The read-only capability can expire if the real button
            // appears in the meantime. Continue rechecking, never reload.
            if(!/overview is not safe to refresh|page changed|still loading|notification needs a fresh read|frame.*(?:removed|detached)|no document/i.test(e.message))throw e;
          }
          const current=await active();
          if(current.url!==overview)stop('The portal changed before overview recovery. No navigation was attempted.');
          if(proof?.refreshAllowed&&current.status==='complete'){
            plan.hubRefreshes.add(key);
            note('The saved overview is stalled. Reopening the same overview once, without repeating any Save or form action…');
            await chrome.tabs.reload(tabId);
            await delay(500);fresh=await observe();
            if(fresh.form!=='Application forms'||fresh.url!==overview||fresh.draft!==page.draft||fresh.role!==page.role)
              stop('The portal changed during overview recovery. No navigation was attempted.');
            action=choose();
          }
        }
        if(!action)await retry(120,65000);
        settling=false;
        if(action){
          plan.healed.add('hub-control|'+fresh.draft+'|'+action.dest);
          note('Self-healing · verified the available '+action.dest+' Start/Edit control; continuing automatically.');
          page=fresh;
        }else if(!priorStable())stop('The overview no longer confirms all previously completed forms. Earlier entries are preserved. Verify the saved status before continuing.');
      }
      if(!action&&!review&&revisit&&plan.phase==='entry'&&plan.required.size&&links().some(a=>!a.button)&&!unfinished().length){
        plan.phase='recheck';plan.done.clear();visited.clear();
        note('Entry pass ended. Reopening linked pages without writing…');
        action=A.next(links(),plan.done,roster);
      }
      if(!action){
        const left=unfinished();
        const audit=plan.phase==='recheck'?' Rechecked '+plan.rechecked.size+' of '+plan.required.size+' previously matched fields.':'';
        if(left.length){
          const reason=fresh.hubDiagnostics?.[left[0]]?.reason;
          const explanation={missing:'no visible control',disabled:'control is disabled',ambiguous:'multiple competing controls',unrecognized:'control label or destination could not be verified'}[reason];
          stop('The next required form '+left[0]+' has no uniquely verified Start/Edit control after rechecking the same overview.'+(explanation?' Reason: '+explanation+'.':'')+' Remaining unverified: '+left.join(', ')+'. Earlier verified entries are preserved. No final submission.');
        }
        plan.completed=true;
        return 'All four recognized digital forms completed and returned to the application overview.'+audit+(plan.unitReview?.size?' The locked inherited street matches the profile building; verify the separately stored apartment/unit in the profile before final submission.':'')+' Review the draft. Nothing was submitted.';
      }
      if(fresh.liveHub&&!checking()&&fresh.hubReady.includes(action.dest)&&!plan.done.has(A.task(action)))
        note('Reopening '+action.dest+' to verify saved answers; the portal status alone is not a Copilot completion.');
      plan.goal=action;
    }
    if(!hub&&action.kind==='finish')verifyReviewFindings(page,true);
    if(checking()&&action.button)stop('Review stops before buttons. Open the next page manually and resume.');
    if(['save','finish'].includes(action.kind)&&!save)stop('Save requires your approval. Review the page and save it yourself or grant permission on resume.');
    if(!job)note('Opening '+(action.dest||({back:'application forms',save:'the next saved section',next:'the next section',link:'the next page'})[action.kind])+(action.owner?' · '+action.owner:'')+'…');
    await delay(175);
    if(hub&&action.kind==='form')plan.pendingOpen={dest:action.dest};
    if(!hub&&!job)plan.pendingTransition={form:page.form,kind:action.kind,person:!page.rosterPage&&plan.goal?.kind==='person'?plan.goal.owner:'',terminal:!!page.personTerminal&&['save','next'].includes(action.kind)};
    let move;
    try{
      move=await send({...packet(fresh),operation:'move',readOnly:checking(),allowSave:!!save,
        allowAdd:!!job&&!!addRows,addTable:job?.table||'',addOwner:job?.owner||'',index:fresh.actions.indexOf(action)},page.doc);
      if(!move.moved)stop('The page changed. Check before continuing.');
    }catch(e){
      if(e.code==='transition-wait'&&e.beforeAction){
        // The injected guard returned before any click. Wait read-only, verify
        // the identical screen, discard the stale capability and re-inspect.
        const retry=(actionRetries.get(mark)||0)+1;actionRetries.set(mark,retry);
        if(retry>3)throw e;
        settling=true;const samePage=await observe(page.doc);settling=false;
        if(routeKey(samePage)!==mark)stop('The screen changed while waiting for a portal dialog. No navigation was repeated.');
        plan.pendingTransition=null;plan.pendingOpen=null;growth=null;visited.delete(mark);continue;
      }
      // A navigation click may destroy its own source document before the
      // response returns. Re-observe only; never send the click a second time.
      if(/verified navigation control is not ready; no navigation was attempted|page changed when the save control received focus|page changed\. Check the current screen and resume/i.test(e.message)){
        const retry=(actionRetries.get(mark)||0)+1;actionRetries.set(mark,retry);
        if(retry<=5){plan.pendingTransition=null;plan.pendingOpen=null;growth=null;visited.delete(mark);await delay(600);continue;}
      }
      if(!/frame.*(?:removed|detached)|no document|document changed|page still loading/i.test(e.message))throw e;
      note('Self-healing · waiting for the result of the last action; no second click.');
    }
    settling=true;
    expected=action.dest||(action.kind==='back'?'Application forms':'');
    let advanced=false;
    const depNext=fresh.depEditor&&nextDep[fresh.depSection];
    for(let n=0;n<126;n++){
      await delay(240);
      const t=await active();
      if(t.status==='loading')continue;
      if(depNext){
        if(![1,5,12,25,40,51,75,100,125].includes(n)&&t.url===fresh.url)continue;
        const next=await observe();
        if(next.depRoster&&next.form===fresh.form){
          // A premature return is handled by verified roster recovery.
          advanced=true;break;
        }
        if(!next.depEditor||next.sectionOwner!==fresh.sectionOwner||next.sectionPath!==fresh.sectionPath)stop('The dependant changed during navigation. No next action was taken.');
        if(next.depSection===depNext){advanced=true;break;}
        if(next.depSection!==fresh.depSection)stop('The dependant wizard skipped a section. Check the current screen; no further action was taken.');
        // Same heading with changing controls is a render, not navigation.
        continue;
      }
      if(t.url!==fresh.url){advanced=true;break;}
      if([1,5,12,25,40,51,75,100,125].includes(n)){
        const next=await observe();
        if(next.doc!==fresh.doc||signature(next)!==signature(fresh)){advanced=true;break;}
      }
    }
    if(!advanced)stop('The portal did not advance. If Chrome asks Leave or Cancel, choose Cancel to preserve unsaved answers. The last click was not repeated.');
    await delay(185);
  }
  stop('Run limit reached. Check the application before resuming.');
}
