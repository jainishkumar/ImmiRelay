(() => {
  'use strict';
  const S = globalThis.PR_SCHEMA,
    enc = new TextEncoder(),
    dec = new TextDecoder();
  const id = () => crypto.randomUUID();
  const nowMonth = () => new Date().toISOString().slice(0, 7);
  const empty = () => ({
    format: 'immirelay-case-v1',
    schema: S.version,
    id: id(),
    program: 'pnp',
    label: 'New case',
    marital: 'Single',
    partner: false,
    children: [],
    adults: [{ id: id(), role: 'Principal applicant', data: {}, rows: {} }],
    modules: {},
    documents: {},
    attachments: [],
  });
  // Preserve legacy case files, but store the exact selected portal branch in
  // new cases. A broad planning category is never silently treated as a route.
  const pathway = c => S.pathways.find(p => p.id === (c.pathway || (c.program === 'pnp' ? 'pnp' : '')));
  const pathwayValue = c => pathway(c)?.id === 'pnp' ? 'pnp' : c.pathway ? 'pathway:'+c.pathway : c.program;
  const pathwayTitle = c => pathway(c)?.title || S.programs.find(p=>p.id===c.program)?.title || 'Other';
  function pathwayOptions(){
    return [...S.pathways.map(p=>({id:p.id==='pnp'?'pnp':'pathway:'+p.id,title:p.title})),
      ...S.programs.filter(p=>p.id!=='pnp').map(p=>({id:p.id,title:p.title+' (planning only)'}))];
  }
  function pathwayChoice(value){
    if(value==='pnp')return {program:'pnp',pathway:'pnp'};
    if(String(value).startsWith('pathway:')){
      const p=S.pathways.find(p=>p.id===value.slice(8));
      if(!p)throw Error('Unknown portal pathway.');
      return {program:p.program,pathway:p.id};
    }
    if(!S.programs.some(p=>p.id===value))throw Error('Unknown planning category.');
    return {program:value};
  }
  function configure(c, { program, pathway: exact, marital, partner, count, label }) {
    if(exact!==undefined&&!S.pathways.some(p=>p.id===exact&&p.program===program))throw Error('Pathway and program do not match.');
    if(exact!==undefined)c.pathway=exact;
    else if(c.program!==program||c.pathway)c.pathway=undefined;
    if(c.pathway===undefined)delete c.pathway;
    c.program = program;
    c.marital = marital;
    c.partner = partner;
    c.label = label || 'New case';
    if (partner && !c.adults.some((p) => p.role === 'Spouse / partner'))
      c.adults.push({ id: id(), role: 'Spouse / partner', data: {}, rows: {} });
    if (!partner) c.adults = c.adults.filter((p) => p.role !== 'Spouse / partner');
    while (c.children.length < count)
      c.children.push({ id: id(), role: 'Dependent ' + (c.children.length + 1), data: {}, rows: {} });
    c.children = c.children.slice(0, count);
    if(program!=='pnp') delete c.collection;
    else {
      const valid=new Set(pnpPlan(c,true).map(x=>x.key));
      for(const records of [c.documents,c.collection?.status]) {
        for(const key of Object.keys(records||{})) if(key.startsWith('pnp-')&&!valid.has(key)) delete records[key];
      }
    }
    return c;
  }
  function personName(p) {
    return [p.data.given, p.data.surname].filter(Boolean).join(' ') || p.role;
  }
  function monthN(s) {
    if (!/^\d{4}-\d{2}$/.test(s || '')) return null;
    let [y, m] = s.split('-').map(Number);
    return m >= 1 && m <= 12 ? y * 12 + m - 1 : null;
  }
  function monthS(n) {
    return Math.floor(n / 12) + '-' + String((n % 12) + 1).padStart(2, '0');
  }
  function historyStart(dob, now = nowMonth()) {
    const current = monthN(now);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob || '')) return null;
    const birth = monthN(dob.slice(0, 7));
    return birth === null ? null : monthS(Math.max(current - 120, birth + 216));
  }
  function gaps(rows, start, end = nowMonth()) {
    const a = monthN(start),
      b = monthN(end);
    if (a === null || b === null || a > b) return [];
    const covered = new Set();
    for (const r of rows || []) {
      let x = monthN(r.from),
        y = r.to ? monthN(r.to) : b;
      if (x === null || y === null || x > y) continue;
      for (let n = Math.max(x, a); n <= Math.min(y, b); n++) covered.add(n);
    }
    let missing = [];
    for (let i = a; i <= b;) {
      if (covered.has(i)) {
        i++;
        continue;
      }
      let s = i;
      while (i <= b && !covered.has(i)) i++;
      missing.push({ from: monthS(s), to: monthS(i - 1) });
    }
    return missing;
  }
  function applicableAdult(p, c) {
    const sections=c.program==='prcard'
      ? S.adult.filter(x=>['identity','contact','travel'].includes(x.id)).map(x=>({...x,form:'Program-specific'}))
      : S.adult.filter(s=>s.id!=='profile'||(p===c.adults[0]&&c.program==='pnp'));
    return sections.map(s=>s.id==='identity'?{...s,fields:s.fields.filter(f=>f.scope!=='pnp-spouse'||(c.program!=='prcard'&&p.role==='Spouse / partner'))}:s);
  }
  function adultChild(p) {
    if (!p.data.dob) return false;
    const t = new Date(p.data.dob + 'T00:00:00Z'),
      n = new Date();
    let age = n.getUTCFullYear() - t.getUTCFullYear();
    if (
      n.getUTCMonth() < t.getUTCMonth() ||
      (n.getUTCMonth() === t.getUTCMonth() && n.getUTCDate() < t.getUTCDate())
    )
      age--;
    return age >= 18;
  }
  // Treat the level/type of a credential and the discipline as two distinct
  // facts. Only explicit credential wording may supply a missing type.
  function educationAnswers(row) {
    const clean=x=>String(x??'').trim();
    const verified=x=>{const v=clean(x);return /[\p{L}]/u.test(v)&&!/^(?:unsure|unknown|present|not sure|to be confirmed)$/i.test(v)?v:'';};
    const original=clean(row.credential);
    const resultPrefix=/^(?:\d+(?:\.\d+)?%|First Class|Pass Class|Distinction|Second Class)\s*\/\s*/i;
    const source=original.replace(resultPrefix,'');
    // Legacy "score / program" values have a recorded course name, not
    // proof of the award type. Preserve the named discipline verbatim.
    // Do not reinterpret school levels, grade ranges, or attendance as a
    // discipline or as a certificate award.
    const course=source.match(/^[A-Z]{2,12}\s*\(([\p{L}][\p{L} .&-]+)\)$/u)?.[1]||source;
    const explicitCourse=resultPrefix.test(original)&&
      /^[\p{L}][\p{L} .&'’()-]{2,100}$/u.test(course)&&
      !/\b(?:grade|grades|standard|standards|elementary|primary|secondary|high school|school|board|certificate|diploma|degree|bachelor|master|unknown|unsure|none|passed|class)\b/i.test(course)
      ?course:'';

    const degree=source.match(/^(?:[A-Z]{2,12}\s*\()?((?:Bachelor|Master)(?:s|['’]s)?)(?: degree)? (?:of|in) ([\p{L}][\p{L} .&,-]+)\)?$/iu);
    const cert=source.match(/^(Ontario College Graduate Certificate|Ontario College Certificate|College Graduate Certificate|College Certificate|Graduate Certificate|Postgraduate Diploma|Post-graduate Diploma|Advanced Diploma|College Diploma|High School Diploma|Secondary School Certificate|Higher Secondary Certificate|No certificate issued)(?:(?:\s+(?:in|of)\s+|\s*[-–—:]\s*)(.+))?$/i);
    const degreeLevel=degree?/^bachelor/i.test(degree[1])?'Bachelor’s degree':'Master’s degree':'';
    return {credential_type:verified(row.credential_type)||degreeLevel||(cert&&!cert[2]?cert[1]:cert&&verified(cert[2])?cert[1]:''),
      field_of_study:verified(row.field_of_study)||verified(degree?.[2])||verified(cert?.[2])||explicitCourse};
  }
  function issues(c) {
    let out = [],
      total = 0,
      done = 0;
    const validate = (p, sections) => {
      for (const sec of sections) {
        const add = (person,section,message) => out.push({person:personName(person),personId:person.id,section,sectionId:sec.id,message,form:sec.form||''});
        for (const f of sec.fields) {
          if (!f.r) continue;
          if (f.k === 'dob' && p.data.dob > new Date().toISOString().slice(0, 10))
            add(p, sec.title, 'Date of birth is in the future');
          if (f.k === 'marital' && p === c.adults[0] && p.data.marital && p.data.marital !== c.marital)
            add(p, sec.title, 'Marital status differs from case setup');
          total++;
          if (String(p.data[f.k] || '').trim() && p.data[f.k] !== 'Unsure') done++;
          else add(p, sec.title, f.l + ' is missing');
          if (f.detail && p.data[f.k] === 'Yes' && !p.data[f.k + '_details'])
            add(p, sec.title, 'Explanation needed: ' + f.l);
        }
        for (const t of sec.tables) {
          if (t.required) {
            total++;
            if (p.rows[t.k]?.length) done++;
            else add(p, sec.title, t.title + ' needs entries or an explanation');
          }
          for (const [index,row] of (p.rows[t.k] || []).entries()) {
            if(c.program==='pnp'&&t.k==='education'){
              const edu=educationAnswers(row);
              const label='Education '+(index+1)+(row.institution?' · '+row.institution:'');
              total+=3;
              if(edu.credential_type)done++;else add(p,sec.title,label+': exact certificate or diploma issued is missing (not years or grades)');
              if(edu.field_of_study)done++;else add(p,sec.title,label+': field of study is missing');
              if(row.institution?.trim())done++;else add(p,sec.title,label+': institution is missing');
            }
            for (const col of t.columns) {
              if (
                [
                  'from',
                  'activity',
                  'address',
                  'location',
                  'status',
                  'name',
                  'departure',
                  'destination',
                ].includes(col.k) &&
                !row[col.k]?.trim()
              )
                add(p, sec.title, t.title + ': ' + col.l + ' missing in a row');
            }
            if (
              ['personal', 'addresses'].includes(sec.id) &&
              (row.from > nowMonth() || row.to > nowMonth())
            )
              add(p, sec.title, t.title + ' includes a future month');
            if (row.from && row.to && row.from > row.to)
              add(p, sec.title, t.title + ': start date is after end date');
            if (row.departure && row.return && row.departure > row.return)
              add(p, sec.title, t.title + ': departure is after return');
          }
        }
        if (sec.id === 'personal' || sec.id === 'addresses') {
          let start = historyStart(p.data.dob);
          if (start) {
            for (const g of gaps(p.rows[sec.id], start))
              add(p, sec.title, 'Uncovered months: ' + g.from + ' through ' + g.to);
          }
        }
        if (sec.id === 'family') {
          if (p.data.siblings_answer === 'Yes' && !p.rows.siblings?.length)
            add(p, sec.title, 'Sibling details required');
          if (p.data.children_answer === 'Yes' && !p.rows.children?.length)
            add(p, sec.title, 'Children details required');
          if ((p.rows.parents?.length || 0) < 2)
            add(p, sec.title, 'Confirm both parent records or explain');
          for (const r of p.rows.parents || [])
            if (r.relationship?.toLowerCase().includes('mother') && !r.maiden)
              add(p, sec.title, 'Mother’s birth / maiden surname missing');
        }
        if (sec.id === 'travel' && p.data.travel_answer === 'Yes' && !p.rows.travel?.length)
          add(p, sec.title, 'Travel details required');
        if (sec.id === 'national' && p.data.national_id === 'Yes' && !p.data.national_id_number)
          add(p, sec.title, 'National ID number required; do not invent dates');
        if (sec.id === 'organizations')
          for (const [answer, row] of [
            ['org_answer', 'org'],
            ['gov_answer', 'gov'],
            ['mil_answer', 'mil'],
          ])
            if (p.data[answer] === 'Yes' && !p.rows[row]?.length)
              add(p, sec.title, 'Details required: ' + row);
      }
    };
    for (const p of c.adults) validate(p, applicableAdult(p, c));
    for (const p of c.children) {
      validate(p, [S.child]);
      if (adultChild(p))
        validate(
          p,
          S.adult.filter((s) => !['identity', 'profile'].includes(s.id)),
        );
    }
    // Required program-only fields are reviewed separately from applicant
    // fields; the sponsor/referral partner is never a second applicant.
    for(const mid of moduleList(c)){
      const sec=S.modules[mid],data=c.modules[mid]?.data||{},p=c.adults[0];
      for(const f of sec.fields.filter(f=>f.r)){
        total++;
        if(String(data[f.k]||'').trim()&&data[f.k]!=='Unsure'&&
           (f.k!=='authorized_referral_partner'||data[f.k]==='Yes'))done++;
        else out.push({person:personName(p),personId:p.id,section:sec.title,sectionId:mid,message:f.l+' — confirm the required answer',form:sec.form||'Program-specific'});
      }
    }
    return { items: out, total, done, percent: total ? Math.round((done / total) * 100) : 0 };
  }
  function moduleList(c) {
    let list = ['special_core'];
    if (c.partner || c.marital !== 'Single') list.push('relationship_core');
    if (c.children.length || c.marital === 'Common-law') list.push('custody');
    return [
      ...new Set([...list, ...(pathway(c)?.moduleOverride || S.programs.find((p) => p.id === c.program)?.modules || []), ...(pathway(c)?.modules || []), 'extra']),
    ];
  }
  // Only the Non-Express Entry PNP intake uses this plan. Keep case-specific
  // readiness separate from staff receipt. Key by UUID, never by display name.
  const extras = {
    employment: 'Job offer, current employer letter and recent pay statements',
    education: 'Canadian education credentials and transcripts',
    language: 'Language test report, if available',
    assessment: 'Canadian notice of assessment for the year requested',
    medical: 'Medical information sheet if an exam was already completed',
  };
  const conditions = {
    translation: 'Does anyone have records outside English or French?',
    registry: 'Does your country issue a family or household register that applies to you?',
    changed: 'Has anyone legally changed a name or date of birth?',
    receipt: 'Did you pay the application fees yourself?',
  };
  const readyStates = ['To check', 'I have it', 'Requested', 'I need help', 'Does not apply'];
  function pnpPlan(c, all = false) {
    const items = [], prefs = c.collection || {}, info = prefs.conditions || {};
    let owner = 'family', group = 'Household', person = '';
    function add(id, label, kind = 'Collect', include) {
      if (all || arguments.length<4 || include) items.push({key:'pnp-' + owner + '-' + id, group, person, label, kind});
    };
    const union = c.marital;
    add('nomination', 'Provincial or territorial nomination confirmation or approval letter');
    add('marriage','Marriage certificate for the current marriage', 'Collect', ['Married','Separated'].includes(union));
    add('cohabit','Joint records showing at least 12 consecutive months of living together, such as a lease or joint statements','Collect', union === 'Common-law');
    add('separated','Separation records or court orders, if available','Confirm with firm', union === 'Separated');
    add('prior','Previous marriage certificates and final divorce or annulment records, where applicable','Confirm with firm',
        ['Divorced','Annulled'].includes(union) || c.adults.some(p=>p.data.prior_relationship && !/^(no|none|n\/a)$/i.test(p.data.prior_relationship.trim())) || !!c.modules.relationship_core?.rows.previous?.length);
    add('death','Death certificate of a former spouse or partner, if applicable','Confirm with firm',
        union === 'Widowed' || c.adults.some(p=>/deceas|death|widow/i.test(p.data.prior_relationship||'')) || !!c.modules.relationship_core?.rows.previous?.some(r=>/deceas|death/i.test(r.reason)));
    for (const [id,label] of Object.entries({
      changed:'Legal records for each name or date of birth change',
      registry:'Family or household register, if applicable',
      translation:'For each affected record, provide the English or French translation and a certified copy of the original. Check translator affidavit requirements with your consultant.',
      receipt:'Fee receipt showing the amount you paid, if you paid directly',
    })) add(id,label,info[id]==='Yes'?'Collect':'Confirm with firm',info[id]!=='No');
    add('name','Evidence explaining differences across identity documents','Confirm with firm',
      info.changed!=='Yes' && c.adults.some(p=>p.data.aliases && !/^(none|no|n\/a)$/i.test(p.data.aliases.trim())));
    for (const p of [...c.adults, ...c.children]) {
      owner=p.id;group=p.role;person=personName(p);
      const child=c.children.includes(p), minor=child && !adultChild(p);
      add('passport','Passport or travel document pages with number, issue and expiry dates, photo, birth details and any amendments');
      add('birth',child?'Birth certificate naming the parents':'Birth certificate');
      add('photo','PR photo taken within 12 months of filing, including for non-accompanying family. Keep the photographer details and date.');
      add('visa','Visa or status document if living outside the country of citizenship','Confirm with firm');
      add('identity','National identity document, where applicable','Confirm with firm',!child && p.data.national_id!=='No');
      add('police','Police certificates for applicable countries since age 18. Confirm countries, issue dates and timing before ordering.','Confirm with firm',!minor || !p.data.dob);
      add('custody','Custody and permission to leave the court jurisdiction for a minor child','Confirm with firm',minor);
      add('consent','If the other parent stays behind, obtain signed consent and a copy of their photo ID showing their signature. Check exceptions with the firm.','Confirm with firm',minor && p.data.accompanying!=='No');
      add('adoption','Legal adoption order or adoption papers if adopted','Confirm with firm',child && (/adopt/i.test(p.data.relationship||'') || !p.data.relationship || !!c.modules.custody?.data.adoption_details_country_date_final_order_authority_consent_and_any_ongoing_proceedings));
      add('dependency','Evidence of continued dependency, such as support records or school records, if requested for your circumstances','Confirm with firm',child && (!minor || !p.data.dob));
      for (const [id,label] of Object.entries(extras))
        add(id,label,'Firm request', (prefs.requests || []).includes(id) && (p===c.adults[0] || id==='medical'));
    }
    return items;
  }
  function checklist(c) {
    if(c.program==='pnp') return pnpPlan(c);
    return oldChecklist(c);
  }
  function validateCollection(c) {
    const plan = c.collection;
    keys(plan,['conditions','requests','status']);
    keys(plan.conditions,Object.keys(conditions));
    check(Object.values(plan.conditions).every(v=>['Yes','No','Unsure',''].includes(v)));
    check(Array.isArray(plan.requests) && plan.requests.length<=Object.keys(extras).length &&
      plan.requests.every(k=>typeof k==='string' && Object.hasOwn(extras,k)) &&
      new Set(plan.requests).size===plan.requests.length);
    keys(plan.status,pnpPlan(c,true).map(x=>x.key));
    check(Object.values(plan.status).every(s=>readyStates.includes(s)));
  }
  function oldChecklist(c) {
    let p = S.programs.find((x) => x.id === c.program);
    let ids = c.program === 'prcard' ? ['107'] : ['102', ...(p?.checks || []).map(String)];
    return ids.flatMap((i) =>
      S.checklists[i].map((label, j) => ({
        key: i + '-' + j,
        label,
        group:
          i === '102'
            ? 'Identity & civil status'
            : {
                103: 'Economic evidence',
                104: 'Family sponsorship',
                105: 'Business & financial',
                106: 'Protection & special pathways',
                107: 'PR card / PRTD',
              }[i],
      })),
    );
  }
  const b64 = (a) => {
    let s = '';
    for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768));
    return btoa(s);
  };
  const un64 = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
  async function key(password, salt, usage) {
    let m = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
      m,
      { name: 'AES-GCM', length: 256 },
      false,
      [usage],
    );
  }
  // Use the same limits when saving and importing. A valid password is not
  // evidence that a record came from a trusted sender.
  function check(ok) {
    if (!ok)
      throw Error(
        'Unexpected case structure, version, attachment or size. Check the record before continuing.',
      );
  }
  const obj = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
  const validText = (s, n = 12000) =>
    typeof s === 'string' &&
    s.length <= n &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/.test(s);
  const keys = (o, allowed) => check(obj(o) && Object.keys(o).every((k) => allowed.includes(k)));
  const uuid = (s) => typeof s === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(s);
  const maxBytes = 20 * 1024 * 1024;
  function validAttachment(name, bytes) {
    if (!validText(name, 240) || /[\\/:*?"<>|\r\n]/.test(name) || !bytes.length) return false;
    const starts = (magic) => magic.every((v, i) => v === bytes[i]);
    return (
      (/\.pdf$/i.test(name) && starts([37, 80, 68, 70, 45])) ||
      (/\.jpe?g$/i.test(name) && starts([255, 216, 255])) ||
      (/\.png$/i.test(name) && starts([137, 80, 78, 71, 13, 10, 26, 10]))
    );
  }
  function validateCase(c) {
    keys(c, [
      'format',
      'schema',
      'id',
      'program',
      'pathway',
      'label',
      'marital',
      'partner',
      'children',
      'adults',
      'modules',
      'documents',
      'collection',
      'attachments',
      'demo',
      'handoff',
    ]);
    check(
      c.format === 'immirelay-case-v1' &&
        c.schema === S.version &&
        uuid(c.id) &&
        validText(c.label, 160) &&
        S.programs.some((p) => p.id === c.program),
    );
    check(c.pathway===undefined||S.pathways.some(p=>p.id===c.pathway&&p.program===c.program));
    check(
      ['Single', 'Married', 'Common-law', 'Separated', 'Divorced', 'Widowed', 'Annulled'].includes(
        c.marital,
      ),
    );
    check(
      typeof c.partner === 'boolean' &&
        Array.isArray(c.adults) &&
        c.adults.length === (c.partner ? 2 : 1) &&
        Array.isArray(c.children) &&
        c.children.length <= 30,
    );
    check([undefined, true, false].includes(c.demo) && [undefined, 'answers'].includes(c.handoff));
    let cells = 0,
      chars = 0,
      rows = 0;
    function values(data, fields) {
      const allowed = new Map();
      for (const f of fields) {
        allowed.set(f.k, f);
        if (f.detail) allowed.set(f.k + '_details', { t: 'textarea' });
      }
      check(obj(data));
      for (const [key, v] of Object.entries(data)) {
        const f = allowed.get(key);
        check(f && validText(v) && ++cells <= 40000 && (chars += v.length) <= 2000000);
        if (!v) continue;
        if (f.t === 'date')
          check(
            /^\d{4}-\d{2}-\d{2}$/.test(v) &&
              Number.isFinite(Date.parse(v)) &&
              new Date(v).toISOString().slice(0, 10) === v,
          );
        if (f.t === 'month') check(monthN(v) !== null);
        if (f.t === 'yesno') check(['Yes', 'No', 'Unsure'].includes(v));
        if (f.t === 'select') check(f.o.includes(v));
      }
    }
    function entry(p, sections) {
      check(obj(p.rows));
      values(
        p.data,
        sections.flatMap((s) => s.fields),
      );
      const tables = sections.flatMap((s) => s.tables);
      for (const [k, list] of Object.entries(p.rows)) {
        const table = tables.find((t) => t.k === k);
        check(table && Array.isArray(list) && list.length <= 500 && (rows += list.length) <= 3000);
        for (const row of list) values(row, table.columns);
      }
    }
    const persons = [...c.adults, ...c.children],
      ids = new Set([c.id]);
    persons.forEach((p, i) => {
      keys(p, ['id', 'role', 'data', 'rows']);
      check(uuid(p.id) && !ids.has(p.id));
      ids.add(p.id);
      const child = i >= c.adults.length;
      check(
        p.role ===
          (child
            ? 'Dependent ' + (1 + i - c.adults.length)
            : i
              ? 'Spouse / partner'
              : 'Principal applicant'),
      );
      entry(p, child ? [...S.adult, S.child] : S.adult);
    });
    keys(c.modules, Object.keys(S.modules));
    for (const [id, m] of Object.entries(c.modules)) {
      keys(m, ['data', 'rows']);
      entry(m, [S.modules[id]]);
    }
    if (c.collection!==undefined) {
      check(c.program==='pnp' && !c.handoff);
      validateCollection(c);
    }
    // Retain old full-backup keys without treating them as verified new items.
    const allowed = oldChecklist(c).map(x=>x.key);
    if(c.program==='pnp') allowed.push(...pnpPlan(c,true).map(x=>x.key));
    keys(c.documents,allowed);
    check(
      Object.values(c.documents).every((s) =>
        ['Not reviewed', 'Received', 'Missing', 'Not applicable'].includes(s),
      ),
    );
    check(
      Array.isArray(c.attachments) &&
        c.attachments.length <= 100 &&
        (!c.handoff || !c.attachments.length),
    );
    let total = 0;
    for (const a of c.attachments) {
      keys(a, ['owner', 'category', 'name', 'data', 'size']);
      check(
        validText(a.owner, 300) &&
          validText(a.category, 100) &&
          !/[\r\n]/.test(a.owner + a.category) &&
          Number.isSafeInteger(a.size) &&
          a.size > 0 &&
          (total += a.size) <= maxBytes,
      );
      check(typeof a.data === 'string' && a.data.length === Math.ceil(a.size / 3) * 4);
      const b = un64(a.data);
      check(b.length === a.size && validAttachment(a.name, b));
    }
    return c;
  }
  function handoff(c) {
    const {collection, ...answers}=c;
    return { ...answers, handoff: 'answers', label: 'Reviewer copy', documents: {}, attachments: [] };
  }
  async function seal(c, password) {
    if (typeof password !== 'string' || password.trim().length < 12 || password.length > 256)
      throw Error('Use a passphrase of 12 to 256 characters.');
    validateCase(c);
    const raw = enc.encode(JSON.stringify(c));
    check(raw.length <= 42 * 1024 * 1024);
    const salt = crypto.getRandomValues(new Uint8Array(16)),
      iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: enc.encode('immirelay-v1') },
        await key(password, salt, 'encrypt'),
        raw,
      ),
    );
    return JSON.stringify({
      format: 'immirelay-encrypted-v1',
      salt: b64(salt),
      iv: b64(iv),
      ciphertext: b64(ciphertext),
    });
  }
  async function unseal(input, password, answersOnly = false) {
    try {
      check(
        typeof input === 'string' &&
          input.length <= 60 * 1024 * 1024 &&
          typeof password === 'string' &&
          password.length <= 256,
      );
      const x = JSON.parse(input);
      keys(x, ['format', 'salt', 'iv', 'ciphertext']);
      check(
        x.format === 'immirelay-encrypted-v1' &&
          typeof x.salt === 'string' &&
          x.salt.length === 24 &&
          typeof x.iv === 'string' &&
          x.iv.length === 16 &&
          typeof x.ciphertext === 'string',
      );
      const salt = un64(x.salt),
        iv = un64(x.iv);
      check(salt.length === 16 && iv.length === 12 && x.ciphertext.length >= 24);
      const buf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv, additionalData: enc.encode('immirelay-v1') },
        await key(password, salt, 'decrypt'),
        un64(x.ciphertext),
      );
      const c = JSON.parse(dec.decode(buf));
      if (answersOnly && c?.attachments?.length) throw Error('attachments');
      return validateCase(c);
    } catch (e) {
      throw Error(
        e.message === 'attachments'
          ? 'Open the full case offline and choose Share answers. Portal Copilot does not accept attachments.'
          : 'Unable to open case. Check the passphrase, file integrity and case version.',
      );
    }
  }
  // Drafts include questions only. No answer values or identification numbers.
  function followUp(c, personId) {
    const p = [...c.adults, ...c.children].find((x) => x.id === personId);
    if (!p) return '';
    const questions = [];
    const fmt = (month) =>
      new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(month + '-01T00:00:00Z'),
      );
    const start = historyStart(p.data.dob);
    for (const k of ['personal', 'addresses']) {
      if (!start || !p.rows[k]?.length) continue;
      for (const g of gaps(p.rows[k], start)) {
        const when =
          g.from === g.to ? 'in ' + fmt(g.from) : 'from ' + fmt(g.from) + ' through ' + fmt(g.to);
        questions.push(
          k === 'personal'
            ? 'What were you doing ' +
                when +
                '? Please include the activity, city, country and immigration status.'
            : 'Where did you live ' + when + '? Please include the full address and dates.',
        );
      }
    }
    if (p.data.siblings_answer === 'Yes' && !p.rows.siblings?.length)
      questions.push(
        'You mentioned siblings. Please complete the sibling details in the family section.',
      );
    if (p.data.children_answer === 'Yes' && !p.rows.children?.length)
      questions.push('Please complete the details for each child in the family section.');
    if (p.rows.parents?.some((r) => /mother/i.test(r.relationship) && !r.maiden?.trim()))
      questions.push('What was your mother’s family name at birth? If unknown, please explain.');
    if (p.data.travel_answer === 'Yes' && !p.rows.travel?.length)
      questions.push(
        'Please complete the travel table with dates, destinations and reasons for each trip.',
      );
    if (!questions.length) return '';
    return (
      'Before we continue with your PR intake, please confirm the following.\n\n' +
      questions.map((q, i) => i + 1 + '. ' + q).join('\n\n') +
      '\n\nPlease reply through our agreed secure channel. If you are unsure, explain what you can confirm.'
    );
  }
  function guide(c, form, personId) {
    const p = [...c.adults, ...c.children].find((x) => x.id === personId) || c.adults[0];
    const sections = p.role.startsWith('Dependent')
      ? [S.child, ...(adultChild(p) ? S.adult.filter((s) => !['identity', 'profile'].includes(s.id)) : [])]
      : applicableAdult(p, c);
    let out = [];
    for (const s of sections) {
      if (form !== 'All' && s.form !== form) continue;
      for (const f of s.fields) {
        out.push({ section: s.title, label: f.l, value: p.data[f.k] || '', key: f.k, form: s.form });
        if (f.detail && p.data[f.k] === 'Yes')
          out.push({
            section: s.title,
            label: 'Explanation: ' + f.l,
            value: p.data[f.k + '_details'] || '',
            key: f.k + '_details',
            form: s.form,
          });
      }
      for (const t of s.tables) {
        for (const [i, r] of (p.rows[t.k] || []).entries()) {
          for (const f of t.columns)
            out.push({
              section: t.title + ' · entry ' + (i + 1),
              label: f.l,
              value: r[f.k] || (f.k === 'to' && r.from ? 'Present' : ''),
              key: t.k + '.' + i + '.' + f.k,
              form: s.form,
            });
        }
      }
    }
    if (p === c.adults[0] && (form === 'All' || ['Schedule 4', 'Program-specific'].includes(form))) {
      for (const mid of moduleList(c)) {
        const s = S.modules[mid];
        if (form !== 'All' && form !== s.form) continue;
        let m = c.modules[mid] || { data: {}, rows: {} };
        for (const f of s.fields)
          out.push({
            section: s.title,
            label: f.l,
            value: m.data[f.k] || '',
            key: mid + '.' + f.k,
            form: s.form,
          });
        for (const t of s.tables)
          for (const [i, r] of (m.rows[t.k] || []).entries())
            for (const f of t.columns)
              out.push({
                section: t.title + ' · entry ' + (i + 1),
                label: f.l,
                value: r[f.k] || '',
                key: mid + '.' + t.k + '.' + i + '.' + f.k,
                form: s.form,
              });
      }
    }
    return out;
  }
  const mapping = {
    surname: ['family name', 'surname', 'last name'],
    given: ['given names', 'given name', 'first and middle names'],
    dob: ['date of birth', 'birth date'],
    citizenship: ['citizenship', 'nationality', 'country of citizenship'],
    marital: ['marital status', 'current marital status'],
    passport: ['passport number', 'travel document number'],
  };
  function norm(s) {
    return s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }
  function match(fields, p) {
    return fields.map((f) => {
      let label = norm(f.label),
        matches = Object.keys(mapping).filter((k) => mapping[k].includes(label));
      if (
        matches.length !== 1 ||
        f.context !== 'principal' ||
        (f.type !== 'date' && matches[0] === 'dob') ||
        (f.type === 'date' && matches[0] !== 'dob')
      )
        return { ...f, status: 'blocked', reason: 'Unrecognized or ambiguous question / context' };
      let k = matches[0],
        value = p.data[k];
      if (!value) return { ...f, status: 'blocked', reason: 'Missing approved value' };
      if (f.options && !f.options.includes(value))
        return { ...f, status: 'blocked', reason: 'Option mismatch' };
      return { ...f, key: k, value, status: 'matched', reason: 'Approved semantic alias' };
    });
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  function crc(bytes) {
    let n = 0xffffffff;
    for (const v of bytes) n = crcTable[(n ^ v) & 255] ^ (n >>> 8);
    return (n ^ 0xffffffff) >>> 0;
  }
  function zip(entries) {
    let local = [],
      central = [],
      offset = 0,
      centralLen = 0;
    const hdr = (n) => new Uint8Array(n),
      w = (a, o, v, s = 4) =>
        new DataView(a.buffer).setUint32
          ? s === 2
            ? new DataView(a.buffer).setUint16(o, v, true)
            : new DataView(a.buffer).setUint32(o, v, true)
          : 0;
    for (const e of entries) {
      let n = enc.encode(e.name),
        b = e.bytes,
        r = crc(b),
        a = hdr(30),
        c = hdr(46);
      w(a, 0, 0x04034b50);
      w(a, 4, 20, 2);
      w(a, 6, 0x800, 2);
      w(a, 14, r);
      w(a, 18, b.length);
      w(a, 22, b.length);
      w(a, 26, n.length, 2);
      local.push(a, n, b);
      w(c, 0, 0x02014b50);
      w(c, 4, 20, 2);
      w(c, 6, 20, 2);
      w(c, 8, 0x800, 2);
      w(c, 16, r);
      w(c, 20, b.length);
      w(c, 24, b.length);
      w(c, 28, n.length, 2);
      w(c, 42, offset);
      central.push(c, n);
      offset += a.length + n.length + b.length;
      centralLen += c.length + n.length;
    }
    let e = hdr(22);
    w(e, 0, 0x06054b50);
    w(e, 8, entries.length, 2);
    w(e, 10, entries.length, 2);
    w(e, 12, centralLen);
    w(e, 16, offset);
    return new Blob([...local, ...central, e], { type: 'application/zip' });
  }
  function clean(s) {
    return s.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 95) || 'document';
  }
  function makeUpload(c) {
    validateCase(c);
    let files = c.attachments.map((a, i) => ({
      name:
        String(i + 1).padStart(2, '0') +
        '_' +
        clean(a.owner) +
        '_' +
        clean(a.category) +
        '_' +
        clean(a.name),
      bytes: un64(a.data),
    }));
    const lines = [
      'IMMIRELAY PREPARATION INDEX — INTERNAL, DO NOT UPLOAD',
      'Confirm actual portal categories, required documents, translations, sizes, and expiry dates. No automatic filing.',
      ...files.map((f, i) => f.name + ' — ' + c.attachments[i].category + ' — ' + c.attachments[i].owner),
    ];
    return zip([{ name: '00_INTERNAL_INDEX.txt', bytes: enc.encode(lines.join('\n')) }, ...files]);
  }
  globalThis.IR = {
    validateCase,
    validAttachment,
    handoff,
    followUp,
    empty,
    configure,
    pathway, pathwayValue, pathwayTitle, pathwayOptions, pathwayChoice,
    personName,
    educationAnswers,
    historyStart,
    gaps,
    issues,
    adultChild,
    applicableAdult,
    moduleList,
    checklist, conditions, extras, readyStates,
    seal,
    unseal,
    guide,
    match,
    b64,
    un64,
    zip,
    makeUpload,
  };
})();
