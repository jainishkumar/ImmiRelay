// The public ZIP can inspect supported layouts only. The operator acceptance
// package adds a supervised selected-field entry and has a different name.
const DRAFT_VERIFICATION = false;
function attachCopilot(principal, context) {
  const root = document.getElementById('portalControls');
  if (!root) return;
  const add = (parent, tag, text, cls = '') => {
    const n = document.createElement(tag);
    n.textContent = text;
    n.className = cls;
    parent.append(n);
    return n;
  };
  add(
    root,
    'strong',
    DRAFT_VERIFICATION
      ? 'Verification build · authorized test drafts only'
      : 'Read-only compatibility check',
  );
  add(
    root,
    'small',
    'Open the extension on the intended tab with the icon or Ctrl+Shift+Y (Mac ⌘⇧Y). Review matching blanks. Existing names, birth dates and mailing country are compared locally before entry.',
  );
  const rows=['IMM 5669','IMM 5406','IMM 5562'].includes(context.form);
  const spec=rows?{form:context.form,person:context.person}:null;
  const rowAnswers=new Map((context.answers||[]).filter(a=>a.form===context.form&&a.key.includes('.')).map(a=>[a.key,a.value]));
  const invoke = req => rows ? {func:inspectRows,args:[spec,req]} : {func:inspectPrincipal,args:[req]};
  if(rows)add(root,'small','Only explicitly numbered, fully blank rows can be matched. Confirm the person and every row number. Add rows manually. Background questions, declarations, signatures and unrecognized fields stay manual.');
  const scan = add(root, 'button', 'Check active form', 'btn primary small');
  const out = add(root, 'output', '');
  out.setAttribute('aria-live', 'polite');
  const fail = () =>
    (out.textContent =
      'Unable to verify this tab. Reopen the intended English form and click the extension icon.');
  async function target() {
    const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (
      !t?.url ||
      !/^https:\/\/prson-srpel\.apps\.cic\.gc\.ca\/en\/(?:rep\/)?applications?\//.test(t.url)
    )
      throw Error();
    return t;
  }
  scan.onclick = async () => {
    scan.disabled = true;
    out.replaceChildren();
    try {
      const tab = await target();
      const [frame] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        ...invoke(null),
      });
      if (!root.isConnected) return;
      const result = frame?.result;
      if (!frame?.documentId || !result?.fields) {
        out.textContent = result?.error || 'Unknown form. Use manual review.';
        return;
      }
      if (result.manual) {
        out.textContent =
          'Representative setup detected. Confirm the program, category, client email and title manually. Copilot cannot create applications or send invitations.';
        return;
      }
      const { kind, role, fields, token } = result;
      add(out, 'div', kind + ' · ' + role + ' role · ' + fields.length + ' recognized');
      const enabled = DRAFT_VERIFICATION && context.opened && context.pnp && !context.demo && role !== 'unknown';
      if (!enabled) {
        for (const f of fields)
          add(out, 'div', f.name + ' · ' + f.format + ' · ' + (f.available ? 'blank' : 'skip'));
        add(out,'div',!DRAFT_VERIFICATION ? 'Read only. No answers transferred.'
          : context.demo ? 'Example data is blocked.' : role === 'unknown' ?
          'Account role unclear. Review manually.' :
          'Open a PNP file exported with Share answers. Full backups and other programs stay read only.');
        return;
      }
      if(rows&&context.issues){
        add(out,'div','Resolve the intake review findings before entering history rows.');
        return;
      }
      const actions = add(out, 'div', '', 'entry');
      add(actions,'strong',(context.person||'Principal applicant') + ' · ' + IR.personName(principal));
      add(actions,'small','Confirm the intended file and each answer. Uncheck any value you want to leave out.');
      const choices = [];
      const skipped = [];
      for (const f of fields) {
        const value = rows ? rowAnswers.get(f.key) : principal.data[f.key];
        if (!f.available || typeof value !== 'string' || !value.trim() || (rows && value==='Present')) {
          skipped.push(f.name + (!f.available ? ' · already set or unavailable' : value==='Present'?' · confirm ongoing manually':' · no separate answer'));
          continue;
        }
        const row = add(actions,'label','');
        const box = add(row,'input','');
        box.type = 'checkbox';
        box.dataset.entry = f.key;
        box.checked = !rows || choices.length < 100;
        const pair = add(row,'span','');
        add(pair,'small', f.name + ' · ' + f.format + ' · blank');
        add(pair,'bdi',f.format === 'YYYY/MM/DD' ? value.replaceAll('-', '/') : value);
        choices.push({key:f.key, value, box});
      }
      if (skipped.length) {
        const more=add(actions,'details','');
        add(more,'summary',skipped.length+' skipped');
        for (const line of skipped) add(more,'small',line);
      }
      if (!choices.length) {
        add(actions,'div','No eligible blank fields with separate answers. Check the draft manually.');
        return;
      }
      const approvals = add(actions,'label','', 'entry-confirm');
      const approved = add(approvals,'input','');
      approved.type = 'checkbox';
      approved.id = 'authorizeEntry';
      add(approvals,'span','I verified the role, file, person and selected answers. I am authorized to enter these details in this test draft. IRCC may save changes automatically.');
      const apply = add(actions,'button','', 'btn primary small');
      const selected = () => choices.filter(({box}) => box.checked).map(({key,value}) => ({key,value}));
      function refresh() {
        const n=selected().length;
        apply.disabled=!approved.checked || n===0 || n>100;
        apply.textContent='Fill '+n+' selected field'+(n===1?'':'s');
      }
      for (const {box} of choices) box.onchange = () => {approved.checked=false; refresh();};
      approved.onchange = refresh;
      refresh();
      add(actions,'small','Check expires in 45 seconds. A new check is needed for any additional entry.');
      const expire = setTimeout(() => {
        if (actions.isConnected) out.textContent = 'Check expired. Scan the intended tab again.';
      },45000);
      apply.onclick = async (ev) => {
        if (!ev.isTrusted || !approved.checked || !actions.isConnected || apply.disabled) return;
        const batch=selected();
        if (!batch.length) return;
        clearTimeout(expire);
        const needsAddress = batch.some((a) => a.key.startsWith('mail_') || a.key === 'res_same');
        const compare = {};
        for (const f of fields) {
          if (f.compare && ['surname','given','dob',...(needsAddress ? ['mail_country'] : [])].includes(f.key))
            compare[f.key]=principal.data[f.key] || '';
        }
        out.textContent='Checking the destination again…';
        scan.disabled=true;
        try {
          const current = await target();
          if (current.id !== tab.id || current.url !== tab.url || !root.isConnected) throw Error();
          const [res] = await chrome.scripting.executeScript({
            target:{tabId:tab.id,documentIds:[frame.documentId]},
            ...invoke({token,batch,role,compare}),
          });
          const r = res?.result;
          if (r?.error) out.textContent = r.error;
          else if (r?.verified) {
            out.textContent=r.count+' of '+r.selected+' read back. Check the values on screen. Saving was not checked.' +
              (batch.some((a) => a.key==='mail_country') ? ' Scan again for the province or state.' : '') +
              (batch.some((a) => a.key==='res_same' && a.value==='No') ? ' Enter the separate residential address manually.' : '');
          } else if (Number.isInteger(r?.attempted)) {
            out.textContent='Stopped. '+r.count+' verified after '+r.attempted+' attempts out of '+r.selected+
              ' selected. Inspect every field before continuing. Changes may remain.';
          } else throw Error();
        } catch {
          out.textContent='The intended tab could not be confirmed. Inspect it manually before retrying.';
        } finally { scan.disabled=false; }
      };
    } catch { fail(); } finally { scan.disabled=false; }
  };
}
