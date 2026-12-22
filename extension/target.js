// Serialized by chrome.scripting. State stays in the extension's isolated world.
// Return fixed metadata only. A scan authorizes at most one attempt on the same
// nodes for 45 seconds. Check the document, route, role and form again on use.
function inspectPrincipal(request) {
  const deny = (error) => ({ error });
  const previous = globalThis.__immiRelayPending;
  delete globalThis.__immiRelayPending;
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
  const profile =
    /^\/en\/(?:rep\/)?application\/profile\/[^/]+\/?$/.test(location.pathname) &&
    /\byour profile\b/i.test(body) &&
    /\bprincipal applicant\b/i.test(body) &&
    !/\bIMM\s*0008\b/i.test(body);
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
    const editable =
      typeOK &&
      !el.matches(':disabled,[readonly],[aria-disabled=true],[aria-readonly=true]') &&
      !el.closest('[aria-disabled=true]') &&
      el.value === '';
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
    if (
      !['Family name(s)', 'Given name(s)', 'Date of birth (YYYY/MM/DD)'].every((expected) =>
        items.some((f) => f.label === expected),
      ) ||
      !items.find((f) => f.key === 'dob')?.slash
    )
      return deny('Unable to confirm profile fields and date format.');
  } else {
    const principal = headings.filter((el) => /^principal applicant$/i.test(text(el)));
    if (principal.length !== 1 || !headings.some((el) => /\bIMM\s*0008\b/i.test(text(el))))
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
  if (!items.length || new Set(items.map((f) => f.key)).size !== items.length)
    return deny('Missing or ambiguous identity fields.');
  const fields = items.map((f) => ({
    key: f.key,
    name: f.name,
    format: f.slash ? 'YYYY/MM/DD' : f.key === 'dob' ? 'YYYY-MM-DD' : 'text',
    available: f.editable,
  }));
  const snapshot = JSON.stringify([
    location.href,
    role,
    kind,
    fields,
    items.map((f) => [f.label, f.el.maxLength, f.el.name, f.el.id, f.el.pattern, f.el.min, f.el.max]),
  ]);
  const nodes = items.map((f) => f.el);
  if (!request) {
    const token = crypto.randomUUID();
    globalThis.__immiRelayPending = { token, scope, nodes, snapshot, expiry: performance.now() + 45000 };
    return { kind, role, fields, token };
  }
  if (
    !previous ||
    previous.expiry < performance.now() ||
    previous.token !== request.token ||
    previous.scope !== scope ||
    previous.snapshot !== snapshot ||
    previous.nodes.some((node, i) => node !== nodes[i])
  )
    return deny('Page changed or check expired. Scan again.');
  if (role === 'unknown' || request.role !== role || document.visibilityState !== 'visible')
    return deny('Confirm the account role on the intended visible tab.');
  const item = items.find((f) => f.key === request.key);
  if (!item?.editable) return deny('Only unique, blank, editable identity fields are supported.');
  const el = item.el;
  let value = request.value;
  if (
    typeof value !== 'string' ||
    !value ||
    value !== value.trim() ||
    value.length > 150 ||
    /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value)
  )
    return deny('Check the approved answer.');
  if (item.key === 'dob') {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value ||
      value > new Date().toISOString().slice(0, 10)
    )
      return deny('Check the date of birth.');
    if (item.slash) value = value.replaceAll('-', '/');
  } else if (!/^[\p{L}\p{M} .’'\u2010-]+$/u.test(value)) return deny('Please review this name manually.');
  if ((el.maxLength >= 0 && el.maxLength < value.length) || el.minLength > value.length)
    return deny('Check the field length.');
  const clone = el.cloneNode(false);
  clone.value = value;
  if (clone.value !== value || !clone.validity.valid) return deny('Value does not fit the field.');
  const box = el.getBoundingClientRect();
  if (
    box.left < 0 ||
    box.top < 0 ||
    box.right > innerWidth ||
    box.bottom > innerHeight ||
    document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) !== el
  )
    return deny('Scroll to the full field and check again.');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  if (el.isConnected && el.value === value) el.dispatchEvent(new Event('change', { bubbles: true }));
  return new Promise((resolve) =>
    setTimeout(
      () =>
        resolve({
          verified: !!(
            visible(el) &&
            el.value === value &&
            el.validity.valid &&
            scope.contains(el) &&
            field(el)?.key === item.key &&
            location.href === JSON.parse(snapshot)[0]
          ),
        }),
      350,
    ),
  );
}
