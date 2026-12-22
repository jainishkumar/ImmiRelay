// Serialized by chrome.scripting. State stays in the extension's isolated world.
// Return fixed metadata only. A scan authorizes at most one attempt on the same
// nodes for 45 seconds. Check the document, route, role and form again on use.
function inspectPrincipal(request) {
  const deny = (error) => ({ error });
  const previous = globalThis.__immiRelayPending;
  if (!request?.watch) {
    previous?.stop?.();
    delete globalThis.__immiRelayPending;
  }
  if (request?.watch && (!previous || previous.token !== request.token)) return {valid:false};
  if (
    window !== top ||
    location.origin !== 'https://prson-srpel.apps.cic.gc.ca' ||
    !/^\/en\/(?:rep\/)?applications?\//.test(location.pathname) ||
    /\/(?:login|logout|signup|dashboard|payment|checkout|sign|signature|declaration|submit|consent|review)(?:\/|$)/i.test(
      location.pathname,
    ) ||
    document.querySelector('input[type=password]')
  )
    return deny('Open an eligible English draft in the intended tab.');
  const visible = (e) =>
    !!e?.isConnected &&
    e.getClientRects().length > 0 &&
    e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    !e.closest('[inert],[hidden],[aria-hidden=true]');
  const all = (sel, base = document) => [...base.querySelectorAll(sel)].filter(visible);
  if (all('dialog[open],[aria-modal=true],[role=alertdialog]').length)
    return deny('Close the dialog and check again.');
  const text = (e) => e.innerText.replace(/\s+/g, ' ').trim();
  const body = document.body.innerText;
  const headings = all('h1,h2,h3,h4,legend,[role=heading]');
  const applicant = /\bmy applications\b/i.test(body);
  const representative =
    /\byour applications dashboard\b|\brepresentative (?:PR |permanent residence )?portal\b|\breturn to (?:your )?clients\b/i.test(
      body,
    ) || location.pathname.startsWith('/en/rep/');
  const role = applicant === representative ? 'unknown' : applicant ? 'applicant' : 'representative';
  // Both roles can use the same application prefix. Creation and client
  // contact are manual regardless of the build. Do not read contact values.
  if (/^\/en\/(?:rep\/)?application\/new\/?$/.test(location.pathname)) {
    const labels = all('label').map(text);
    const known = [
      'Program under which you are applying',
      'Category you’re applying under:',
      "Client's email",
      "Confirm client's email",
      'Custom application title:',
    ];
    if (
      request ||
      role !== 'representative' ||
      !known.every((label) => labels.some((v) => v.replace(/\s*\*$/, '') === label))
    )
      return deny('Application creation is manual. No supported draft fields.');
    return { kind: 'Representative application setup', role, fields: [], manual: true };
  }
  const formIds = () => all('h1,h2,h3,h4,legend,[role=heading]').flatMap(
    e => text(e).match(/\bIMM\s*\d{4}\b/gi) || []);
  const profile =
    /^\/en\/(?:rep\/)?application\/profile\/[^/]+\/?$/.test(location.pathname) &&
    /\byour profile\b/i.test(body) &&
    /\bprincipal applicant\b/i.test(body) &&
    !/\bIMM\s*0008\b/i.test(body) && !formIds().length;
  const allowed = [
    ['surname', 'Family name(s)', /^(?:family name(?:\(s\))?|surname|last name)$/i],
    ['given', 'Given name(s)', /^(?:given name(?:s|\(s\))?|first and middle names)$/i],
    ['dob', 'Date of birth', /^(?:date of birth|birth date)(?: \(YYYY\/MM\/DD\))?$/i],
  ];
  function field(el) {
    if (el.labels?.length !== 1 || !visible(el.labels[0])) return null;
    const label = text(el.labels[0])
      .replace(/\s*(?:\*|\(required\))\s*$/i, '')
      .trim();
    const item = allowed.find((x) => x[2].test(label));
    if (!item) return null;
    const [key, name] = item;
    const date = key === 'dob';
    const slash =
      date &&
      el.type === 'text' &&
      label === 'Date of birth (YYYY/MM/DD)' &&
      el.placeholder === 'YYYY/MM/DD';
    const typeOK = date ? slash || el.type === 'date' : el.type === 'text';
    // The English profile displays this exact value in its untouched DOB field.
    // Never strip placeholders from partial dates or apply this to another form.
    const blankProfileDate = profile && slash && el.value === '____/__/__';
    const editable =
      typeOK &&
      !el.matches(':disabled,[readonly],[aria-disabled=true],[aria-readonly=true]') &&
      !el.closest('[aria-disabled=true]') &&
      (el.value === '' || blankProfileDate);
    return { el, label, key, name, slash, editable };
  }
  let scope, items, kind;
  if (profile) {
    const groups = all('fieldset')
      .map((box) => ({ box, inputs: all('input:not([type=hidden])', box) }))
      .filter((g) => g.inputs.length === 3 && g.inputs.every((el) => field(el)));
    if (groups.length !== 1) return deny('Applicant profile layout changed. Review manually.');
    scope = groups[0].box;
    items = groups[0].inputs.map(field);
    kind = 'Profile';
    if (headings.some(h => scope.contains(h) && /spouse|partner|depend[ae]nt|parent|guardian|signature/i.test(text(h))))
      return deny('Unclear applicant context.');
    if (
      !['Family name(s)', 'Given name(s)', 'Date of birth (YYYY/MM/DD)'].every((expected) =>
        items.some((f) => f.label === expected),
      ) ||
      !items.find((f) => f.key === 'dob')?.slash
    )
      return deny('Unable to confirm profile fields and date format.');
  } else {
    const principal = headings.filter((el) => /^principal applicant$/i.test(text(el)));
    if (principal.length !== 1 || formIds().length !== 1 || !/^IMM\s*0008$/i.test(formIds()[0]))
      return deny('No supported principal applicant section.');
    scope = principal[0].closest('fieldset,section');
    kind = 'IMM 0008';
    if (
      !scope ||
      headings.some(
        (el) =>
          scope.contains(el) &&
          /spouse|partner|depend[ae]nt|parent|guardian|declaration|signature/i.test(text(el)),
      )
    )
      return deny('Unclear applicant context.');
    items = all('input', scope).map(field).filter(Boolean);
  }
  const labelOf = (el) =>
    el.labels?.length === 1 && visible(el.labels[0])
      ? text(el.labels[0]).replace(/\s*(?:\*|\(required\))\s*$/i, '').trim() : '';
  const unlocked = (el) => visible(el) &&
    !el.matches(':disabled,[readonly],[aria-disabled=true],[aria-readonly=true]') &&
    !el.closest('[aria-disabled=true]');
  const placeholder = (el) => el.selectedIndex === 0 && el.options[0]?.text.trim() === 'Select';
  for (const f of items) f.owner = scope;
  const sameQuestion = 'Residential address same as mailing address?';
  function radioBox(box) {
    const members = all('input,select,textarea', box);
    if (members.length !== 2 || !members.every((e) => e.type === 'radio') ||
        !members[0].name || members[0].name !== members[1].name ||
        !['Yes','No'].every((name) => members.some((r) => labelOf(r) === name)) ||
        !all('span,legend',box).some((e) => text(e) === sameQuestion) ||
        [...document.querySelectorAll('input[type=radio]')].some(
          (e) => e.name === members[0].name && e.form === members[0].form && !members.includes(e))) return null;
    return members;
  }
  if (profile) {
    // Deliberately no parsing of the legacy combined contact answers.
    const descriptors = [
      ['correspondence_lang','Preferred language of correspondence','select-one'],
      ['mail_box','P.O. Box','text'], ['mail_unit','Apt./Unit','text'],
      ['mail_no','Street no.','text'], ['mail_street','Street Name','text'],
      ['mail_city','City/Town','text'], ['mail_country','Country','select-one'],
      ['mail_region','Province/State','select-one'], ['mail_postal','Postal Code','text'],
      ['mail_district','District','text'],
    ];
    const boxes = all('fieldset');
    const mailing = boxes.filter((box) =>
      all(':scope > legend',box).some((e) => text(e) === 'Mailing address'));
    if (mailing.length > 1) return deny('Multiple mailing sections. Review manually.');
    for (const [key, label, type] of descriptors) {
      const owner = key === 'correspondence_lang' ? scope : mailing[0];
      if (!owner) continue;
      const matches = all('input,select,textarea',owner).filter(
        (el) => el.closest('fieldset') === owner && labelOf(el) === label);
      if (matches.length > 1) return deny('Duplicate question. Review manually.');
      const el = matches[0];
      if (!el || el.type !== type) continue;
      const select = type === 'select-one';
      const editable = unlocked(el) && (select ? placeholder(el) : el.value === '');
      items.push({key,el,label,owner,select,editable,name: key.startsWith('mail_') ? 'Mailing · '+label : label});
    }
    const same = boxes.filter((box) => radioBox(box));
    if (same.length > 1) return deny('Multiple residential address questions. Review manually.');
    if (same.length === 1) {
      const owner = same[0], radios = radioBox(owner);
      items.push({key:'res_same',el:radios[0],owner,radios,label:sameQuestion,name:sameQuestion,
        editable:radios.every((e) => unlocked(e) && !e.checked)});
    }
  }
  if (!items.length || new Set(items.map((f) => f.key)).size !== items.length)
    return deny('Missing or ambiguous fields.');
  const identity = ['surname', 'given', 'dob'];
  const isBlank = (f) => f.radios ? f.radios.every((e) => !e.checked)
    : f.select ? placeholder(f.el) : f.el.value === '' || (profile && f.slash && f.el.value === '____/__/__');
  const fields = items.map((f) => ({
    key: f.key, name: f.name,
    format: f.slash ? 'YYYY/MM/DD' : f.key === 'dob' ? 'YYYY-MM-DD'
      : f.radios ? 'Yes or No' : f.select ? 'option' : 'text',
    available: f.editable,
    // Only send an availability flag. Never return an existing value.
    compare: !isBlank(f) && (identity.includes(f.key) || f.key === 'mail_country'),
  }));
  const regions = [...new Set(items.map(f => f.owner))];
  const layout = () => regions.map(box => all('legend,h1,h2,h3,h4,[role=heading],label,input,select,textarea',box)
    .map(e => [e.tagName,e.type,e.id,e.getAttribute('for'),e.getAttribute('aria-label'),e.getAttribute('aria-labelledby'),
               e.hasAttribute('required'),e.placeholder,e.readOnly,e.disabled,
               e.matches('legend,h1,h2,h3,h4,[role=heading],label') ? text(e) : '']));
  const snapshot = JSON.stringify([
    location.href, role, kind, fields, layout(),
    items.map((f) => [f.label, f.el.maxLength, f.el.name, f.el.id, f.el.pattern, f.el.min, f.el.max,
      f.select ? [...f.el.options].map((o) => [o.text,o.value,o.disabled,o.hidden]) : undefined]),
  ]);
  const nodes = items.flatMap((f) => [f.owner, ...(f.radios || [f.el])]);
  if (!request) {
    const token = crypto.randomUUID();
    const controller = new AbortController();
    const stop = () => controller.abort();
    const revoke = () => {
      stop();
      if (globalThis.__immiRelayPending?.token === token) delete globalThis.__immiRelayPending;
    };
    for (const name of ['visibilitychange','pagehide','popstate','hashchange','input','change']) {
      window.addEventListener(name, event => {
        if (['input','change'].includes(name) && !regions.some(box => box.contains(event.target))) return;
        revoke();
      }, {capture:true, signal:controller.signal});
    }
    setTimeout(revoke, 45000);
    globalThis.__immiRelayPending = { token, scope, nodes, snapshot, stop, expiry: performance.now() + 45000 };
    return { kind, role, fields, token };
  }
  if (!previous || previous.expiry < performance.now() || previous.token !== request.token ||
    previous.scope !== scope || previous.snapshot !== snapshot || previous.nodes.length !== nodes.length ||
    previous.nodes.some((node, i) => node !== nodes[i]))
    return deny('Page changed or check expired. Scan again.');
  if (role === 'unknown' || request.role !== role || document.visibilityState !== 'visible')
    return deny('Confirm the account role on the intended visible tab.');

  if (request.watch === true) return {valid:true};
  const batch = request.batch || [{key: request.key, value: request.value}];
  if (!Array.isArray(batch) || !batch.length || batch.length > fields.length ||
    new Set(batch.map((a) => a.key)).size !== batch.length) return deny('Review the selection again.');
  const mailingSelected = batch.some((a) => a.key.startsWith('mail_') || a.key === 'res_same');
  const comparisons = items.filter((f) => !isBlank(f) &&
    (identity.includes(f.key) || (mailingSelected && f.key === 'mail_country')));
  const agrees = () => comparisons.every((f) => {
    const v = request.compare?.[f.key];
    return typeof v === 'string' && v.length &&
      (f.select ? f.el.selectedOptions[0]?.text.trim() : f.el.value) === (f.slash ? v.replaceAll('-', '/') : v);
  });
  if (!agrees()) return deny('An existing name, date or country cannot be matched to this intake. Check the file manually.');
  const plans = [];
  for (const answer of batch) {
    const f = items.find((x) => x.key === answer.key);
    if (!f?.editable || !isBlank(f)) return deny('A selected answer cannot be placed safely.');
    let value = answer.value, el = f.el;
    if (typeof value !== 'string' || !value || value !== value.trim() || value.length > 150 ||
        /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value))
      return deny('Check the approved answer.');
    if (f.key === 'dob') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) ||
          new Date(value).toISOString().slice(0,10) !== value || value > new Date().toISOString().slice(0,10))
        return deny('Check the date of birth.');
      if (f.slash) value = value.replaceAll('-', '/');
    } else if (identity.includes(f.key) && !/^[\p{L}\p{M} .’'\u2010-]+$/u.test(value))
      return deny('Please review this name manually.');
    if (f.radios) {
      el = f.radios.find((r) => labelOf(r) === value);
      if (!el) return deny('Select an explicit Yes or No.');
    } else if (f.select) {
      if (f.key === 'correspondence_lang' && !['English','French'].includes(value))
        return deny('Review the preferred correspondence language.');
      if (f.key === 'mail_region' && !comparisons.some((x) => x.key === 'mail_country'))
        return deny('Check the country first, then rescan for its province or state.');
      const options = [...el.options].filter((o) => o.text.trim() === value);
      const option = options[0];
      if (options.length !== 1 || !option.index || !option.value || option.matches(':disabled,[hidden]') ||
          [...el.options].some((o) => o !== option && o.value === option.value))
        return deny('No unique option for ' + f.name + '. Review the exact spelling.');
      value = option.value;
    } else {
      if ((el.maxLength >= 0 && el.maxLength < value.length) || el.minLength > value.length)
        return deny('Check the length of ' + f.name + '.');
      const copy = el.cloneNode(false);
      copy.value = value;
      if (copy.value !== value || !copy.validity.valid) return deny('Check the format of ' + f.name + '.');
    }
    plans.push({f, el, value, display:answer.value});
  }
  // Let country-dependent controls render before offering them in a new check.
  const order = (p) => p.f.key === 'mail_country' ? 2 : p.f.radios ? 1 : 0;
  plans.sort((a,b) => order(a)-order(b));
  const original = location.href;
  const samePerson = () => profile
    ? /\byour profile\b/i.test(document.body.innerText) && /\bprincipal applicant\b/i.test(document.body.innerText) &&
      !formIds().length && !all('h1,h2,h3,h4,legend,[role=heading]',scope).some(h=>/spouse|partner|depend[ae]nt|parent|guardian|signature/i.test(text(h)))
    : formIds().length === 1 && /^IMM\s*0008$/i.test(formIds()[0]) &&
      all('h1,h2,h3,h4,legend,[role=heading]').filter(e=>/^principal applicant$/i.test(text(e))).length === 1 &&
      all('h1,h2,h3,h4,legend,[role=heading]',scope).some(e=>/^principal applicant$/i.test(text(e))) &&
      !all('h1,h2,h3,h4,legend,[role=heading]',scope).some(h=>/spouse|partner|depend[ae]nt|parent|guardian|declaration|signature/i.test(text(h)));
  const here = () => samePerson() && document.visibilityState === 'visible' && location.href === original &&
    visible(scope) && !document.querySelector('input[type=password]') &&
    !all('dialog[open],[aria-modal=true],[role=alertdialog]').length &&
    (applicant === /\bmy applications\b/i.test(document.body.innerText)) &&
    (representative === (/\byour applications dashboard\b|\brepresentative (?:PR |permanent residence )?portal\b|\breturn to (?:your )?clients\b/i.test(document.body.innerText) || location.pathname.startsWith('/en/rep/')));
  function bound({f, el, value, display}) {
    if (!visible(el) || !f.owner.contains(el)) return false;
    if (f.radios) return radioBox(f.owner)?.includes(el) && labelOf(el) === display;
    if (labelOf(el) !== f.label) return false;
    if (f.key.startsWith('mail_') && !all(':scope > legend',f.owner).some((e) => text(e) === 'Mailing address')) return false;
    if (identity.includes(f.key)) return field(el)?.key === f.key && field(el)?.slash === f.slash;
    return !f.select || [...el.options].filter((o) => o.value === value && o.text.trim() === display && !o.matches(':disabled,[hidden]')).length === 1;
  }
  function exposed(el) {
    if (request.batch) el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    const b=el.getBoundingClientRect();
    return b.width>0 && b.height>0 && b.left>=0 && b.top>=0 && b.right<=innerWidth && b.bottom<=innerHeight &&
      document.elementFromPoint(b.left+b.width/2,b.top+b.height/2) === el;
  }
  const canPlace = (p) => here() && agrees() && bound(p) && unlocked(p.el) && isBlank(p.f)
    && (!p.f.radios || p.f.radios.every(unlocked)) && exposed(p.el);
  if (!plans.every(canPlace)) return deny('A control is covered or changed. Check the draft and scan again.');
  let attempted=0;
  const accepted = (p) => bound(p) && p.el.validity.valid &&
    (p.f.radios ? p.el.checked && p.f.radios.filter((e) => e.checked).length === 1 : p.el.value === p.value);
  const report = () => {
    const good = here() && agrees();
    const status = plans.slice(0,attempted).map(p=>({key:p.f.key,ok:good && !!accepted(p)}));
    const verified = status.filter(x=>x.ok).length;
    return {verified: verified === plans.length, count:verified, attempted, selected:plans.length,
      ...(request.explain ? {status} : {})};
  };
  for (const p of plans) {
    if (performance.now()>previous.expiry || !canPlace(p) || !plans.slice(0,attempted).every(accepted)) break;
    const {f, el, value}=p;
    const proto = f.select ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const key = f.radios ? 'checked' : 'value';
    Object.getOwnPropertyDescriptor(proto,key).set.call(el, f.radios ? true : value);
    attempted++;
    el.dispatchEvent(new Event('input',{bubbles:true}));
    if (el.isConnected && (f.radios ? el.checked : el.value === value))
      el.dispatchEvent(new Event('change',{bubbles:true}));
    if (!accepted(p)) break;
  }
  return new Promise((resolve) => setTimeout(() => resolve(report()), 450));
}
