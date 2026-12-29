(() => {
  'use strict';
  const S = PR_SCHEMA,
    R = IR,
    $ = (q) => document.querySelector(q),
    esc = (v) =>
      String(v ?? '').replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
      );
  const clientMode = !!globalThis.createClient;
  const hostedOffice = !clientMode && location.protocol==='https:' && window.isSecureContext &&
    window.top===window.self && location.href===globalThis.IMMIRELAY_HOSTED?.office;
  const online = !clientMode && ['https:', 'http:'].includes(location.protocol) && !hostedOffice;
  const panel = !clientMode && location.pathname.endsWith('sidepanel.html');
  if (panel) document.body.classList.add('panel');
  let c = R.empty(),
    view = panel ? 'guide' : 'setup',
    personId = c.adults[0].id,
    section = 'identity',
    moduleId = 'pnp',
    form = 'IMM 0008',
    query = '',
    changed = false,
    caseLoaded = false,
    modal = null,
    simChanged = false,
    simFilled = false,
    simMatches = null,
    simUnknown = false,
    simValues = {},
    toastTimer;
  let clearWorkspace=null,caseSession=null;
  const nav = [
    ['setup', 'Case setup'],
    ['intake', 'Client intake'],
    ['program', 'Program questions'],
    ['documents', 'Documents'],
    ['review', 'Review & validate'],
    ['guide', 'Filing assistant'],
  ];
  if (online) nav.splice(0, 1);
  const allPeople = () => [...c.adults, ...c.children];
  const cur = () => allPeople().find((p) => p.id === personId) || c.adults[0];
  const label = () => R.pathwayTitle(c);
  const dl = (blob, name) => {
    let u = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = u;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 10000);
  };
  function loadCase(record, start) {
    resetView();
    c = record;
    personId = c.adults[0].id;
    changed = true;
    caseLoaded = true;
    view = start;
    render();
  }
  const local = {esc, dl, show, render, context: () => c};
  function clearActiveCase(){
    resetView();c=R.empty();personId=c.adults[0].id;changed=caseLoaded=false;view='office';render();
  }
  const office = !panel && !online && globalThis.createOffice?.({
    ...local,loadReturn:(record,start)=>loadCase(record,start),
    go:start=>{view=start;render();},clearCase:clearActiveCase,onSaved:()=>{changed=false;}
  });
  const client = globalThis.createClient?.({...local, load: loadCase, mark: v => changed=v});
  const caseNav=[['setup','Household'],['intake','Personal information'],['program','Program questions'],['documents','Documents'],['review','Review decision']];
  const workflowOf=v=>['setup','intake','program','documents','review'].includes(v)?'review':v==='guide'?'handoff':v;
  if(office){nav.splice(0,nav.length,['office','Firm Workspace'],['invitations','Client Intake'],['review','Review Centre'],['handoff','Portal Copilot']);view='office';}
  if (client) nav.splice(0, nav.length, ...['setup','intake','program','review','documents'].map(k=>[k,k]));
  function show(t) {
    clearTimeout(toastTimer);
    $('.toast')?.remove();
    let n = document.createElement('div');
    n.className = 'toast';
    n.setAttribute('role', 'status');
    n.textContent = t;
    document.body.append(n);
    toastTimer = setTimeout(() => n.remove(), 3500);
  }
  function header(title, desc) {
    return (
      (client ? '<h1>' : '<div class="eyebrow">Case workspace</div><h1>') +
      esc(title) +
      '</h1><p class="intro">' +
      esc(desc) +
      '</p>'
    );
  }
  function button(t, a, cls = '') {
    return '<button class="btn ' + cls + '" data-action="' + esc(a) + '">' + esc(t) + '</button>';
  }
  function field(f, v, path = 'data', isRow = false) {
    let type = f.t || 'text',
      options = type === 'yesno' ? ['Yes', 'No', 'Unsure'] : f.o;
    const attr =
      ' data-bind="' + esc(path) + '" data-key="' + esc(f.k) + '"' + (isRow ? ' data-row="yes"' : '');
    let h =
      '<div class="field ' +
      (type === 'textarea' && !isRow ? 'span2' : '') +
      '"><label>' +
      esc(f.l) +
      ((f.r || f.requiredReview) ? ' <span class="req">*</span>' : '') +
      '</label>';
    if (type === 'select' || type === 'yesno')
      h +=
        '<select' +
        attr +
        '><option value="">Select…</option>' +
        options
          .map((x) => '<option' + (v === x ? ' selected' : '') + '>' + esc(x) + '</option>')
          .join('') +
        (!options.includes(v) && v ? '<option selected>' + esc(v) + '</option>' : '') +
        '</select>';
    else if (type === 'textarea')
      h += '<textarea' + attr + ' placeholder="Enter details">' + esc(v) + '</textarea>';
    else
      h +=
        '<input type="' +
        (['date', 'month', 'number', 'email'].includes(type) ? type : 'text') +
        '"' +
        attr +
        ' value="' +
        esc(v) +
        '" placeholder="' +
        (type === 'date' || type === 'month' ? '' : 'Enter answer') +
        '">';
    if (f.h) h += '<div class="hint">' + esc(f.h) + '</div>';
    return h + '</div>';
  }
  const fieldList = (sec, obj, path) =>
    '<div class="grid">' +
    sec.fields.filter(f=>R.condition(f,obj.data))
      .map(
        (f) =>
          field(f, obj.data[f.k], path) +
          (f.detail && obj.data[f.k] === 'Yes'
            ? field(
                { k: f.k + '_details', l: 'Explanation for: ' + f.l, t: 'textarea', r: true },
                obj.data[f.k + '_details'],
                path,
              )
            : ''),
      )
      .join('') +
    '</div>';
  function tables(sec, obj, path) {
    return sec.tables.filter(t=>R.condition(t,obj.data))
      .map((t) => {
        let rows = obj.rows[t.k] || [];
        return (
          '<article class="card"><div class="cardhead"><h2>' +
          esc(t.title) +
          '</h2>' +
          button('+ Add entry', 'rowadd|' + path + '|' + t.k, 'small') +
          '</div>' +
          (t.help ? '<p class="mini">' + esc(t.help) + '</p>' : '') +
          (!rows.length
            ? '<div class="empty">No entries yet. Add a record or explain if not applicable.</div>'
            : rows
                .map(
                  (r, i) =>
                    '<div class="record"><div class="recordHead"><strong>Entry ' +
                    (i + 1) +
                    '</strong>' +
                    button('Remove', 'rowremove|' + path + '|' + t.k + '|' + i, 'small danger') +
                    '</div><div class="grid">' +
                    t.columns.map((f) => field(f, r[f.k], path + '|' + t.k + '|' + i, true)).join('') +
                    '</div></div>',
                )
                .join('')) +
          '</article>'
        );
      })
      .join('');
  }
  function selectPeople() {
    return (
      '<div class="pills">' +
      allPeople()
        .map(
          (p) =>
            '<button class="pill ' +
            (p.id === cur().id ? 'active' : '') +
            '" data-action="person|' +
            esc(p.id) +
            '">' +
            esc(R.personName(p)) +
            '</button>',
        )
        .join('') +
      '</div>'
    );
  }
  function setup() {
    if (client) return client.setup(c);
    return (
      (office ? '<div class="inviteCall"><div><strong>Collect answers directly from clients</strong><p>Make a signed invitation or import an encrypted return for a Non-Express Entry PNP case.</p></div>' +
      button('Client invitations','office')+'</div>' : '') +
      header(
        'Set up an immigration case',
        'Choose the application pathway and household. The intake adapts to the family and selected program.',
      ) +
      '<div class="card"><div class="cardhead"><h2>Application profile</h2>' +
      '</div><div class="grid">' +
      '<div class="field span2"><label>Case reference / client label</label><input id="label" value="' +
      esc(c.label) +
      '" placeholder="e.g. Client initials / reference"></div>' +
      '<div class="field span2"><label>Application category</label><select id="program">' +
      R.pathwayOptions()
        .map(
          (p) =>
            '<option value="' +
            p.id +
            '"' +
            (R.pathwayValue(c) === p.id ? ' selected' : '') +
            '>' +
            esc(p.title) +
            '</option>',
        )
        .join('') +
      '</select><div class="hint">Exact portal categories are listed. Automatic live form entry is currently available only for Non-Express Entry PNP; other routes are intake planning and manual review.</div></div>' +
      '<div class="field"><label>Relationship status</label><select id="marital">' +
      ['Single', 'Married', 'Common-law', 'Separated', 'Divorced', 'Widowed', 'Annulled']
        .map((x) => '<option' + (c.marital === x ? ' selected' : '') + '>' + x + '</option>')
        .join('') +
      '</select></div>' +
      '<div class="field"><label>Additional spouse / partner applicant profile?</label><select id="partner"><option value="no"' +
      (!c.partner ? ' selected' : '') +
      '>No</option><option value="yes"' +
      (c.partner ? ' selected' : '') +
      '>Yes — accompanying or not</option></select><div class="hint">For family sponsorship, collect a sponsoring spouse in Program questions → Sponsor and file details, not as a duplicate applicant.</div></div>' +
      '<div class="field"><label>Dependent children (accompanying or not)</label><input id="count" type="number" min="0" max="30" step="1" value="' +
      c.children.length +
      '"></div>' +
      '</div><div class="banner">Before entering client information, confirm your firm has approved this workflow and you have authority to collect it. Use a trusted device. Save an encrypted copy before closing.</div><div class="bottom">' +
      button('Create / update case', 'applysetup', 'primary') +
      '</div></div>' +
      '<div class="grid"><div class="card"><h2>Client intake</h2><p class="muted">One profile for each applicant, partner and dependant. Includes timelines, family members and program-specific questions.</p></div><div class="card"><h2>Filing assistant</h2><p class="muted">Review answers by person and form, then export a reviewed, encrypted answers-only case for Portal Copilot.</p></div></div>'
    );
  }
  const chooseSection = (sections, active) =>
    '<div class="clientSection field"><label for="clientSection">Question group</label><select id="clientSection">' +
    sections.map(s=>'<option value="'+esc(s.id)+'" '+(active===s.id?'selected':'')+'>'+esc(s.title)+'</option>').join('')+'</select></div>';
  function intake() {
    let p = cur(),
      secs = p.role.startsWith('Dependent')
        ? [S.child, ...(R.adultChild(p) ? S.adult.filter((s) => !['identity', 'profile'].includes(s.id)) : [])]
        : R.applicableAdult(p, c);
    if (!secs.some((s) => s.id === section)) section = secs[0].id;
    let sec = secs.find((s) => s.id === section);
    return (
      header(
        'Client intake',
        client ? 'Use one profile per person. Enter names as shown on travel documents. Leave uncertain answers for discussion with your consultant.' :
        'Complete the relevant fields. Add as many history or family records as needed. If a question is inapplicable, explain rather than inventing an answer.',
      ) +
      selectPeople() +
      (client ? chooseSection(secs,section) : '') +
      '<div class="pills intakePills">' +
      secs
        .map(
          (s) =>
            '<button class="pill ' +
            (section === s.id ? 'active' : '') +
            '" data-action="section|' +
            s.id +
            '">' +
            esc(s.title) +
            '</button>',
        )
        .join('') +
      '</div>' +
      '<article class="card"><div class="cardhead"><h2>' +
      esc(sec.title) +
      '</h2><span class="mini">' +
      esc(sec.form) +
      '</span></div>' +
      (sec.id === 'profile'
        ? '<div class="banner">Optional for the principal applicant. Enter each mailing detail separately. Compare with Contact &amp; status before sharing. Copilot never guesses from a combined address or language note.</div>'
        : '') +
      (sec.id === 'personal' || sec.id === 'addresses'
        ? '<div class="banner">Expected history starts: <strong>' +
          esc(R.historyStart(p.data.dob) || 'Enter date of birth first') +
          '</strong>. Blank end month means ongoing; do not leave gaps.</div>'
        : '') +
      (sec.fields.length ? fieldList(sec, p, 'person') : '<p class="muted">Add each period below.</p>') +
      '</article>' +
      tables(sec, p, 'person') +
      '<div class="bottom">' +
      button('Next section', 'nextsec', 'primary') +
      '</div>'
    );
  }
  function program() {
    let ids = R.moduleList(c);
    if (!ids.includes(moduleId)) moduleId = ids[0];
    let sec = S.modules[moduleId],
      obj = c.modules[moduleId] || (c.modules[moduleId] = { data: {}, rows: {} });
    return (
      header(
        'Program questions',
        client ? 'Answer the questions that apply to your pathway and household. If you need help, ask your consultant.' :
        'The selected pathway controls which supplementary sections appear. Verify the current official form requirements before filing.',
      ) +
      '<div class="pills">' +
      ids
        .map(
          (i) =>
            '<button class="pill ' +
            (moduleId === i ? 'active' : '') +
            '" data-action="module|' +
            i +
            '">' +
            esc(S.modules[i].title) +
            '</button>',
        )
        .join('') +
      '</div><div class="card"><h2>' +
      esc(sec.title) +
      '</h2>' +
      fieldList(sec, obj, 'module') +
      '</div>' +
      tables(sec, obj, 'module') +
      '<div class="bottom">' +
      button(client && moduleId===ids.at(-1) ? 'Review my answers' : 'Next module', 'nextmod', 'primary') +
      '</div>'
    );
  }
  function docs() {
    if (client) return client.documents(c);
    let list = R.checklist(c),
      groups = [...new Set(list.map((x) => x.group))];
    return (
      header(
        'Document checklist',
        'Mark items as received, missing or not applicable. This is a planning checklist, not the official program-specific IRCC upload checklist.',
      ) +
      '<div class="card"><div class="cardhead"><h2>Attach documents</h2><span class="mini">' +
      c.attachments.length +
      ' files</span></div><div class="grid"><div class="field"><label>Document owner</label><select id="owner">' +
      allPeople()
        .map((p) => '<option>' + esc(R.personName(p)) + '</option>')
        .join('') +
      '<option>Joint / sponsor</option></select></div><div class="field"><label>Category</label><select id="category">' +
      [
        'Passport',
        'Birth certificate',
        'Marriage / civil status',
        'Police certificate',
        'Photo',
        'Immigration status',
        'Nomination / approval',
        'Employment',
        'Education',
        'Language',
        'Medical',
        'Financial',
        'Other',
      ]
        .map((a) => '<option>' + a + '</option>')
        .join('') +
      '</select></div><div class="field span2"><label>Select files (PDF / JPG / PNG; total 20 MB)</label><input id="attachments" type="file" multiple accept=".pdf,.jpg,.jpeg,.png"></div></div>' +
      c.attachments
        .map(
          (a, i) =>
            '<div class="rowline"><div><strong>' +
            esc(a.name) +
            '</strong><div class="mini">' +
            esc(a.owner + ' · ' + a.category) +
            ' · ' +
            Math.ceil(a.size / 1024) +
            ' KB</div></div>' +
            button('Remove', 'removefile|' + i, 'small danger') +
            '</div>',
        )
        .join('') +
      '<div class="bottom">' +
      button('Export renamed upload ZIP', 'uploadzip', 'primary') +
      '</div><p class="mini">Upload ZIP is unencrypted; store it securely. This tool preserves original file bytes; it does not certify, merge or compress documents.</p></div>' +
      groups
        .map(
          (g) =>
            '<div class="card"><h2>' +
            esc(g + ((list.find(x=>x.group===g)?.person && list.find(x=>x.group===g).person!==g) ? ' · '+list.find(x=>x.group===g).person : '')) +
            '</h2>' +
            list
              .filter((x) => x.group === g)
              .map(
                (x) =>
                  '<div class="rowline"><div><label>' +
                  esc(x.label) +
                  '</label><div class="mini">'+esc([x.kind,c.collection?'Client reported '+(c.collection.status[x.key]||'To check'):''].filter(Boolean).join(' · '))+'</div></div><select data-doc="' +
                  esc(x.key) +
                  '">' +
                  ['Not reviewed', 'Received', 'Missing', 'Not applicable']
                    .map(
                      (v) =>
                        '<option' +
                        ((c.documents[x.key] || 'Not reviewed') === v ? ' selected' : '') +
                        '>' +
                        v +
                        '</option>',
                    )
                    .join('') +
                  '</select></div>',
              )
              .join('') +
            '</div>',
        )
        .join('')
    );
  }
  function draft() {
    const text = R.followUp(c, cur().id);
    return (
      '<section class="card request"><div class="cardhead"><h2>Client follow-up</h2><span class="mini">Draft only · nothing is sent</span></div>' +
      selectPeople() +
      (text
        ? '<label class="mini" for="request">Suggested questions for ' +
          esc(R.personName(cur())) +
          ' · Check the recipient and edit before sharing. Edits are temporary.</label><textarea id="request" rows="7" spellcheck="false" ' +
          (online ? 'readonly' : '') +
          '>' +
          esc(text) +
          '</textarea><div class="bottom">' +
          button('Copy questions', 'request', 'primary') +
          '</div>'
        : '<p>No suggested questions for this person. Check all findings separately.</p>') +
      '</section>'
    );
  }
  function review() {
    if(client) return client.review(c);
    let v = R.issues(c),
      d = R.checklist(c);
    let marked = d.filter((x) => ['Received', 'Not applicable'].includes(c.documents[x.key])).length;
    return (
      header(
        office?'Review Centre':'Review & validate',
        'Check completeness, timeline gaps and missing records. Results are not an eligibility decision or confirmation that the application is ready for submission.',
      ) +
      (office ? office.approvalPanel() : '') +
      '<div class="stats"><div class="card"><div class="mini">Core prompts answered</div><div class="stat">' +
      v.percent +
      '%</div><div class="progress"><i style="width:' +
      v.percent +
      '%"></i></div></div><div class="card"><div class="mini">Validation findings</div><div class="stat">' +
      v.items.length +
      '</div><div class="mini">Review before filing</div></div><div class="card"><div class="mini">Checklist items resolved</div><div class="stat">' +
      marked +
      '/' +
      d.length +
      '</div><div class="mini">Firm review status</div></div></div>' +
      '<div class="card"><div class="cardhead"><h2>Findings to review</h2>' +
      button('Return to intake', 'intake', 'small') +
      '</div>' +
      (!v.items.length
        ? '<div class="banner">No core rule findings. Review all applicable official questions and documents manually.</div>'
        : v.items
            .map(
              (x) =>
                '<div class="rowline"><div><strong>' +
                esc(x.message) +
                '</strong><div class="mini">' +
                esc(x.person + ' · ' + x.section) +
                '</div></div><span class="bad">Review</span></div>',
            )
            .join('')) +
      '</div>' +
      draft()
    );
  }
  const copilotLogo = () =>
    '<img class="copilot-logo" alt="Portal Copilot" src="' + BRAND['Portal-Copilot'] + '">';
  function guide() {
    let rows = R.guide(c, form, cur().id).filter(
      (x) =>
        !query || (x.section + ' ' + x.label + ' ' + x.value).toLowerCase().includes(query.toLowerCase()),
    );
    return (
      header(
        'Filing assistant',
        'Confirm the person, form and exact question before copying an answer. Keep example answers out of live files.',
      ) +
      (panel
        ? '<div class="banner">Portal Copilot · Developed by Flownex<br>Non-Express Entry PR Portal · Check the person and form. No signatures or submission.<div id="portalControls"></div></div>'
        : '') +
      selectPeople() +
      '<div class="card"><div class="grid"><div class="field"><label>Application form</label><select id="form">' +
      [...new Set(['IMM 0008', 'IMM 5669', 'IMM 5406', 'IMM 5562', 'Schedule 4', 'Program-specific', ...(R.pathway(c)?.formReview||[]), 'All'])]
        .map((x) => '<option' + (x === form ? ' selected' : '') + '>' + x + '</option>')
        .join('') +
      '</select></div><div class="field"><label>Filter answers</label><input id="filter" value="' +
      esc(query) +
      '" placeholder="Search labels / sections"></div></div><p class="mini">Never copy an answer without confirming it belongs to the correct person and exact portal question. Missing fields stay blank.</p><div id="guideRows">' +
      renderGuideRows(rows) +
      '</div></div>'
    );
  }
  function renderGuideRows(rows) {
    return rows.length
      ? rows
          .map(
            (x) =>
              '<div class="rowline"><div><div class="mini">' +
              esc(x.section) +
              '</div><label>' +
              esc(x.label) +
              '</label><div class="copyvalue ' +
              (!x.value ? 'bad' : '') +
              '">' +
              esc(x.value || 'Not provided') +
              '</div></div><button class="btn small copy" data-copy="' +
              esc(x.value) +
              '" ' +
              (!x.value ? 'disabled' : '') +
              '>Copy</button></div>',
          )
          .join('')
      : '<div class="empty">No matching answers.</div>';
  }
  const simFields = () => {
    let labels = simChanged
      ? [
          'Surname',
          'First and middle names',
          'Birth date',
          'Nationality',
          'Current marital status',
          'Travel document number',
        ]
      : [
          'Family name',
          'Given names',
          'Date of birth',
          'Citizenship',
          'Marital status',
          'Passport number',
        ];
    let a = labels.map((label, i) => ({
      label,
      type: i === 2 ? 'date' : 'text',
      context: 'principal',
      id: (simChanged ? 'changed-' : 'old-') + i,
    }));
    if (simChanged) a = [a[3], a[0], a[5], a[1], a[4], a[2]];
    if (simUnknown)
      a.push({
        label: 'New program-specific declaration',
        type: 'text',
        context: 'principal',
        id: 'new-question',
      });
    return a;
  };
  function practice() {
    let fields = simFields();
    return (
      header(
        'Form preview',
        'Check how the principal applicant’s answers map to six fields. The preview runs locally and does not update IRCC.',
      ) +
      '<div class="demo"><article class="card"><div class="mockhead">Local preview · Principal applicant</div>' +
      fields
        .map(
          (f) =>
            '<div class="field mockfield"><label>' +
            esc(f.label) +
            '</label><input data-sim="' +
            esc(f.id) +
            '" type="' +
            f.type +
            '" value="' +
            esc(simValues[f.id] || '') +
            '" ' +
            (f.id === 'new-question' ? 'placeholder="Requires human review"' : '') +
            '></div>',
        )
        .join('') +
      '<div class="banner">' +
      (simChanged
        ? 'Layout changed: labels, IDs and order were modified.'
        : 'Original field order.') +
      '</div></article><article class="card"><h2>' +
      copilotLogo() +
      '</h2><p class="mini">Selected: ' +
      esc(R.personName(c.adults[0])) +
      '</p>' +
      button('Scan preview', 'scan', 'primary') +
      ' ' +
      button('Simulate layout change', 'change', 'small') +
      ' ' +
      button('Introduce unknown question', 'unknown', 'small') +
      (simMatches
        ? '<div class="banner">' +
          simMatches.filter((x) => x.status === 'matched').length +
          ' / ' +
          simMatches.length +
          ' fields matched' +
          (simFilled ? '<span data-verification> · Read-back verified</span>' : '') +
          '</div>' +
          simMatches
            .map(
              (x) =>
                '<div class="matchrow"><span class="' +
                (x.status === 'matched' ? 'good' : 'bad') +
                '">' +
                (x.status === 'matched' ? '✓' : '⚠') +
                '</span><div><strong>' +
                esc(x.label) +
                '</strong><div class="mini">' +
                esc(x.status === 'matched' ? x.value : x.reason) +
                '</div></div></div>',
            )
            .join('') +
          button('Approve and fill matched fields', 'fill', 'primary')
        : '<div class="empty" style="margin-top:16px">Scan to preview the proposed answers.</div>') +
      '</article></div>'
    );
  }
  function resetView() {
    caseSession=null;
    clearTimeout(toastTimer);
    $('.toast')?.remove();
    query = '';
    form = 'IMM 0008';
    moduleId = 'pnp';
    section = 'identity';
    simChanged = simFilled = simUnknown = false;
    simMatches = null;
    simValues = {};
  }
  function render() {
    let p = cur();
    if (client && !client.active()) {
      $('#app').innerHTML = client.gate();
      window.scrollTo(0,0);
      return;
    }
    if(client) client.drop();
    const sub=({setup,intake,program,documents:docs,review,guide,practice})[view];
    const body=office?(view==='office'?office.view():view==='invitations'?office.invitations():view==='handoff'?office.portalView():
      !office.active()?office.selection(workflowOf(view)):((workflowOf(view)==='review'?'<div class="work-tabs" role="navigation" aria-label="Case review sections">'+caseNav.map(([k,t])=>'<button class="work-tab '+(view===k?'active':'')+'" data-action="'+k+'">'+esc(t)+'</button>').join('')+'</div>':view==='guide'?'<div class="work-tabs">'+button('Back to Portal Copilot','handoff','small')+'</div>':'')+(sub||review)())):(sub||setup)();

    $('#app').innerHTML = client ? client.layout(view, body) :
      '<div class="shell"><aside class="sidebar"><div class="brand"><img alt="ImmiRelay" src="' +
      BRAND['ImmiRelay-Primary'] +
      '" style="width:174px;max-width:100%"></div><div class="subbrand">Non-Express Entry PR Portal</div><div class="navlabel">Workspace</div>' +
      nav
        .map(
          (x, i) =>
            '<button class="navbtn ' +
            ((office?workflowOf(view):view) === x[0] ? 'active' : '') +
            '" data-action="' +
            x[0] +
            '">' +
            (office?'':'<span class="navnum">'+String(i+1).padStart(2,'0')+'</span>') +
            x[1] +
            '</button>',
        )
        .join('') +
      '<div class="footer">ImmiRelay · v0.15.2-dev<br>Developed by Flownex<br>Independent of IRCC<br>Local case workspace</div></aside><main class="main"><header class="topbar"><div><strong>' +
      (panel?copilotLogo():office&&!office.active()?'ImmiRelay':esc(c.label)) +
      '</strong><small>' +
      (office?esc(office.caseStatus()||'Local workspace'):esc(label()))+
      '</small></div><div class="actions"><span class="badge">Local session</span>' +
      (office?(office.hasKeys()?'<button class="btn small primary" data-office="vaultSave">Save vault</button>':'')+button('Open case','open','small')+(office.active()?button('Save case','save','small'):''):button('Open case','open','small')+(panel?'':button('Save encrypted','save','small primary')+button('Export Copilot answers','share','small'))) +
      button('Clear session', 'clear', 'small') +
      (panel ? button('Example', 'demo', 'small') : '') +
      '</div></header><div class="notice">Non-Express Entry PR Portal intake &nbsp; / &nbsp; '+(hostedOffice?'Hosted development preview · Fictional test data only · Save before closing':c.demo?'Example case · Keep separate from client files':'Local session · Save before closing')+' · Clears after 15 idle minutes</div><div class="content">' +
      body +
      '</div></main></div>';
    document.querySelectorAll('.field').forEach((node, i) => {
      const f = node.querySelector('input,select,textarea'),
        l = node.querySelector('label');
      if (f && l) {
        if (!f.id) f.id = 'entry-' + i;
        l.htmlFor = f.id;
      }
    });
    document
      .querySelectorAll('[data-doc]')
      .forEach((f) =>
        f.setAttribute('aria-label', f.closest('.rowline').querySelector('label').textContent),
      );
    document.querySelectorAll('input,textarea').forEach((el) => {
      el.autocomplete = 'off';
      el.spellcheck = false;
      if (!el.hasAttribute('maxlength') && ['text', 'textarea', 'email'].includes(el.type)) el.maxLength = el.id === 'label' ? 160 : 12000;
    });
    if (online) {
      document
        .querySelectorAll(
          '.actions .btn,[data-action^="row"],[data-action^="removefile"],[data-action="uploadzip"],[data-action="applysetup"],[data-action="demo"]',
        )
        .forEach((el) => el.remove());
      document
        .querySelectorAll('[data-bind],[data-doc],[data-sim]')
        .forEach((el) => (el.disabled = true));
      if (view === 'documents') document.getElementById('attachments')?.closest('.card')?.remove();
      document.querySelector('.actions').innerHTML =
        '<a class="btn small" href="./">Home</a> <a class="btn small primary" href="ImmiRelay.zip" download>Get offline tool</a>';
      document.querySelector('.notice').textContent =
        'Non-Express Entry PR Portal • Example file • Read-only answers • Download the intake to start a new file';
    }
    if (panel) {
      const bar = document.querySelector('.actions');
      bar.appendChild(
        Object.assign(document.createElement('button'), {
          className: 'btn small',
          textContent: view === 'practice' ? 'Filing assistant' : 'Form preview',
          onclick: () => {
            view = view === 'practice' ? 'guide' : 'practice';
            render();
          },
        }),
      );
      if (
        view === 'guide' &&
        ((cur() === c.adults[0] && form === 'IMM 0008') ||
         (['IMM 5669', 'IMM 5406', 'IMM 5562'].includes(form) &&
          (c.adults.includes(cur()) || R.adultChild(cur())))) &&
        typeof attachCopilot === 'function'
      )
        attachCopilot(cur(), {
          form, person: cur().role,
          roster: allPeople().map(p => ({role:p.role, name:R.personName(p)})),
          answers: R.guide(c,form,cur().id),
          issues: R.issues(c).items.length > 0,
          opened: caseLoaded && c.handoff === 'answers',
          pnp: c.program === 'pnp',
          demo: !!c.demo || /^demo\b/i.test(c.label) || /^DEMO-/i.test(cur().data.passport || ''),
        });
      else if (view === 'guide' && $('#portalControls')) {
        $('#portalControls').textContent = form === 'IMM 0008'
          ? 'Only the principal applicant can be checked here. Switch to that person or review these answers manually.'
          : 'Manual review for this selection. Choose an eligible person with IMM 0008, IMM 5669, IMM 5406 or IMM 5562 to check the active form.';
      }
    }
    window.scrollTo(0, 0);
  }
  function demoCase() {
    resetView();
    c = R.empty();
    R.configure(c, {
      program: 'pnp',
      marital: 'Married',
      partner: true,
      count: 0,
      label: 'Example · Morgan household',
    });
    c.demo = true;
    const a = c.adults[0],
      b = c.adults[1];
    Object.assign(a.data, {
      surname: 'Morgan',
      given: 'Alex',
      dob: '1995-08-14',
      birthplace: 'Example City, Canada',
      citizenship: 'United Kingdom',
      gender: 'Other',
      marital: 'Married',
      passport: 'DEMO-000001',
      passport_country: 'United Kingdom',
      passport_expiry: '2030-08-14',
      address: '42 Example Lane, Hamilton, ON, Canada',
      residence_status: 'Canada — worker',
      occupation: 'Office coordinator',
      mother_tongue: 'English',
      languages: 'English',
      national_id: 'No',
      siblings_answer: 'Yes',
      children_answer: 'No',
      travel_answer: 'No',
      org_answer: 'No',
      gov_answer: 'No',
      mil_answer: 'No',
    });
    Object.assign(b.data, {
      surname: 'Morgan',
      given: 'Jordan',
      dob: '1996-04-12',
      birthplace: 'Example City, UK',
      citizenship: 'United Kingdom',
      marital: 'Married',
      passport: 'DEMO-000002',
      passport_country: 'United Kingdom',
      passport_expiry: '2030-04-12',
      address: '42 Example Lane, Hamilton, ON, Canada',
      residence_status: 'Canada — worker',
      occupation: 'Designer',
      mother_tongue: 'English',
      languages: 'English',
      national_id: 'No',
      siblings_answer: 'No',
      children_answer: 'No',
      travel_answer: 'No',
      org_answer: 'No',
      gov_answer: 'No',
      mil_answer: 'No',
    });
    for (let x of [a, b])
      for (let f of S.adult.find((s) => s.id === 'background').fields) x.data[f.k] = 'No';
    let start = R.historyStart(a.data.dob);
    a.rows.personal = [
      {
        from: start,
        to: '2021-06',
        activity: 'Student',
        organization: 'Example College',
        location: 'Example City, UK',
        status: 'Citizen',
      },
      {
        from: '2021-09',
        to: '',
        activity: 'Office coordinator',
        organization: 'Example Company',
        location: 'Hamilton, Canada',
        status: 'Worker',
      },
    ];
    a.rows.addresses = [
      { from: start, to: '2023-08', address: '1 Sample Road, Example City, UK' },
      { from: '2023-09', to: '', address: '42 Example Lane, Hamilton, ON, Canada' },
    ];
    a.rows.parents = [
      {
        relationship: 'Father',
        name: 'Pat Morgan',
        dob: '1970-01-01',
        address: 'Example City, UK',
        maiden: 'Morgan',
      },
      { relationship: 'Mother', name: 'Robin Morgan', dob: '1972-01-01', address: 'Example City, UK' },
    ];
    b.rows.personal = [
      {
        from: R.historyStart(b.data.dob),
        to: '',
        activity: 'Designer',
        organization: 'Example Studio',
        location: 'Example City / Canada (clarify dates)',
        status: 'Worker',
      },
    ];
    b.rows.addresses = [
      { from: R.historyStart(b.data.dob), to: '', address: 'Example address — clarify residence change' },
    ];
    b.rows.parents = [
      { relationship: 'Father', name: 'Sample Parent', address: 'Example City, UK' },
      { relationship: 'Mother', name: 'Sample Parent', maiden: 'Example', address: 'Example City, UK' },
    ];
    c.modules.pnp = {
      data: { province_territory_and_exact_nomination_stream: 'Ontario — example PNP nomination' },
      rows: {},
    };
    c.documents['102-0'] = 'Received';
    c.documents['102-1'] = 'Received';
    c.documents['102-5'] = 'Not applicable';
    personId = a.id;
    changed = true;
    caseLoaded = true;
    simChanged = false;
    simUnknown = false;
    simValues = {};
    simMatches = null;
    simFilled = false;
    view = panel ? 'guide' : 'intake';
    section = 'identity';
    render();
    show('Example loaded. Clear the session to start a client file.');
  }
  function closeModal() {
    modal?.querySelectorAll('input').forEach((e) => (e.value = ''));
    modal?.remove();
    modal = null;
    $('#app').inert = false;
  }
  function passwordModal(mode) {
    closeModal();
    modal = document.createElement('div');
    modal.className = 'modalveil';
    const reuse=mode==='save'&&caseSession?.record.id===c.id;
    modal.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true"><h2>' +
      (mode !== 'open'
        ? mode === 'share'
          ? 'Share answers'
          : 'Save encrypted case'
        : 'Open encrypted case') +
      '</h2><p class="muted">' +
      (mode === 'share'
        ? 'Downloads an encrypted copy with answers for everyone in this case. It excludes attachments, the case label and document statuses. Confirm authorization to share every household member’s answers. Use an approved secure channel. This does not back up the full case. Use a unique passphrase of at least 12 characters and share it separately.'
        : mode === 'save'
          ? reuse?'Save using this case’s existing passphrase. The unlocked session is local and clears when you switch cases or close the page.':'Choose a unique password (12+ characters). Share it separately if you send the case file to a practitioner. There is no recovery service.'
          : 'Use a trusted .immirelay file. Enter its passphrase. Portal Copilot needs a copy without attachments. Opening replaces the current in-memory case.') +
      '</p>' +
      (mode === 'open'
        ? '<div class="field"><label>Case file</label><input type="file" id="casefile" accept=".immirelay"></div>'
        : '') +
      (reuse?'':'<div class="field"><label>'+ (mode==='open'?'Existing case passphrase':'New case passphrase')+'</label><input id="password" maxlength="256" type="password" autocomplete="off" minlength="12"></div>') +
      (mode !== 'open'&&!reuse
        ? '<div class="field"><label>Confirm password</label><input id="confirmPassword" maxlength="256" type="password" autocomplete="off"></div>'
        : '') +
      '<div class="mini" id="modalStatus" role="status"></div><div class="bottom">' +
      button('Cancel', 'cancelmodal') +
      button(mode !== 'open' ? 'Encrypt & download' : 'Decrypt & open', 'modalgo|' + mode, 'primary') +
      '</div></div>';
    document.body.append(modal);
    $('#app').inert = true;
    ($('#password')||modal.querySelector('button:last-child'))?.focus();
  }
  function ownerObj(path) {
    if (path === 'person') return cur();
    return c.modules[moduleId] || (c.modules[moduleId] = { data: {}, rows: {} });
  }
  document.addEventListener('input', (e) => {
    let el = e.target;
    if (el.dataset.bind) {
      simMatches = null;
      simValues = {};
      simFilled = false;
      let [path, t, i] = el.dataset.bind.split('|'),
        obj = ownerObj(path);
      if (t) obj.rows[t][+i][el.dataset.key] = el.value;
      else obj.data[el.dataset.key] = el.value;
      changed = true;office?.markChanged();
    }
    if (el.id === 'filter') {
      query = el.value;
      $('#guideRows').innerHTML = renderGuideRows(
        R.guide(c, form, cur().id).filter((x) =>
          (x.section + ' ' + x.label + ' ' + x.value).toLowerCase().includes(query.toLowerCase()),
        ),
      );
    }
    if (el.dataset.sim) {
      simValues[el.dataset.sim] = el.value;
      simFilled = false;
      document.querySelectorAll('[data-verification]').forEach((x) => x.remove());
    }
  });
  document.addEventListener('change', async (e) => {
    let el = e.target;
    if (el.dataset.bind && el.dataset.key === 'dob' && cur().role.startsWith('Dependent')) render();
    if (el.dataset.bind && el.tagName === 'SELECT') {
      let [path] = el.dataset.bind.split('|'),
        o = ownerObj(path);
      if (!el.dataset.row) o.data[el.dataset.key] = el.value;
      changed = true;office?.markChanged();
      if (el.dataset.key.startsWith('q') || el.dataset.key === 'dob' || path==='module') render();
    }
    if (client && el.id === 'clientSection') { section=el.value;render(); }
    if (el.id === 'form') {
      form = el.value;
      query = '';
      render();
    }
    if (el.id === 'marital')
      $('#partner').value = ['Married', 'Common-law', 'Separated'].includes(el.value) ? 'yes' : 'no';
    if (el.dataset.doc) {
      c.documents[el.dataset.doc] = el.value;
      changed = true;office?.markChanged();
    }
    if (!online && el.id === 'attachments') {
      const target = c;
      let added = 0;
      let owner = $('#owner').value,
        category = $('#category').value;
      for (let f of el.files) {
        let size = c.attachments.reduce((a, b) => a + b.size, 0);
        if (size + f.size > 20 * 1024 * 1024) {
          show('Attachment limit is 20 MB');
          break;
        }
        if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) {
          show('Unsupported file type');
          continue;
        }
        const a = new Uint8Array(await f.arrayBuffer());
        if (target !== c) return;
        if (c.attachments.reduce((a, b) => a + b.size, 0) + f.size > 20971520) break;
        if (c.attachments.length >= 100 || !R.validAttachment(f.name, a)) {
          show('Unsupported file or attachment limit reached');
          continue;
        }
        added++;
        c.attachments.push({ name: f.name, owner, category, size: f.size, data: R.b64(a) });
        changed = true;office?.markChanged();
      }
      render();
      show(
        added
          ? added + ' file(s) added. Verify the list below.'
          : 'No files added. Check format and 20 MB total limit.',
      );
    }
  });
  document.addEventListener('click', async (e) => {
    let copy = e.target.closest('[data-copy]');
    if (copy) {
      try {
        await navigator.clipboard.writeText(copy.dataset.copy);
        show('Answer copied — verify before pasting');
      } catch {
        show('Clipboard blocked: select and copy the answer manually');
      }
      return;
    }
    let el = e.target.closest('[data-action]');
    if (!el) return;
    let [act, a, b, i] = el.dataset.action.split('|');
    if (
      online &&
      !nav.some((n) => n[0] === act) &&
      ![
        'request',
        'person',
        'module',
        'section',
        'nextsec',
        'nextmod',
        'scan',
        'change',
        'unknown',
        'fill',
      ].includes(act)
    )
      return;
    if (client && (!client.active() || !['setup','intake','program','review','documents','person','section','nextsec','module','nextmod','applysetup','rowadd','rowremove'].includes(act)))return;
    if (office?.hasPending?.() && !['office','clear'].includes(act)){
      show('Verify the new backup or cancel setup before continuing.');return;
    }
    if (nav.some((n) => n[0] === act)||office&&['setup','intake','program','documents','guide'].includes(act)) {
      view = act;
      render();
      return;
    }
    try {
      switch (act) {
        case 'request': {
          if (!$('#request')?.value.trim()) break;
          try {
            await navigator.clipboard.writeText($('#request').value);
            show('Questions copied. Verify the recipient and clear your clipboard after use.');
          } catch {
            $('#request')?.select();
            show('Copy the selected text manually.');
          }
          break;
        }
        case 'fourtest': {
          if(!office||!caseLoaded||c.program!=='pnp'||!globalThis.PracticeSession||!clearWorkspace)break;
          const previousTitle=document.title;
          document.title='Four-form practice | ImmiRelay';
          document.querySelector('.toast')?.remove();
          globalThis.PracticeSession.start(c,note=>{
            document.title=previousTitle;
            render();
            if(note)show(note);
          },()=>{
            if(changed&&!confirm('Clear the open intake and practice run? Unsaved changes will be lost.'))return;
            document.title=previousTitle;
            clearWorkspace();
            show('Session cleared');
          });
          break;
        }
        case 'share':
          if(office){view='handoff';render();break;}
          passwordModal('share');
          break;
        case 'clear':
          if (
            confirm(
              'Clear this session? Unsaved work will be lost. Downloads and clipboard must be cleared separately.',
            )
          ) {
            if(office) office.lock();
            resetView();
            c = R.empty();
            personId = c.adults[0].id;
            changed = caseLoaded = false;
            view = panel ? 'guide' : office?'office':'setup';
            render();
            show('Session cleared');
          }
          break;
        case 'applysetup': {
          if(!$('#count').value.trim())throw Error('Enter the number of dependants, or zero.');
          let count = Number($('#count').value);
          if (!Number.isInteger(count) || count < 0 || count > 30) throw Error('Enter 0–30 dependants.');
          const selected=R.pathwayChoice($('#program').value), pathwayChanged=R.pathwayValue(c)!==$('#program').value;
          let partner = $('#partner').value === 'yes';
          if (['Married', 'Common-law'].includes($('#marital').value) && !partner) {
            if(selected.program!=='family')throw Error('Include a partner profile for this relationship status.');
            if(!confirm('Confirm no additional spouse/partner applicant profile is needed. Record a sponsoring spouse separately in Sponsor and file details. Do not omit other family members who must be disclosed.'))return;
          }
          if (
            (c.children.length > count || (c.partner && !partner)) &&
            !confirm('Removing family profiles discards their entered data from this session. Continue?')
          )
            return;
          if (
            ((c.partner && !partner) || count < c.children.length || pathwayChanged) &&
            c.attachments.length
          )
            throw Error('Remove attached files before changing the program or removing people.');
          if(office?.active()?.invitation&&pathwayChanged){show('This case has an issued invitation. Create a new case for a different program.');return;}
          if (
            pathwayChanged &&
            (Object.keys(c.modules).length || Object.keys(c.documents).length)
          ) {
            if (!confirm('Changing pathway clears program answers and document statuses. Continue?'))
              return;
            c.modules = {};
            c.documents = {};
          }
          resetView();
          R.configure(c, {
            ...selected,
            marital: $('#marital').value,
            partner,
            count,
            label: $('#label').value,
          });
          if (client) c.adults[0].data.marital=c.marital;
          personId = c.adults[0].id;
          section = 'identity';
          changed = true;office?.markChanged();
          caseLoaded = true;
          view = 'intake';
          render();
          break;
        }
        case 'demo':
          if (changed && !confirm('Replace this session with the household example? Save your case first.'))
            return;
          demoCase();
          break;
        case 'person':
          personId = a;
          render();
          break;
        case 'section':
          section = a;
          render();
          break;
        case 'nextsec': {
          let ss = cur().role.startsWith('Dependent')
            ? [S.child, ...(R.adultChild(cur()) ? S.adult.filter((x) => !['identity','profile'].includes(x.id)) : [])]
            : R.applicableAdult(cur(), c);
          let n = ss.findIndex((x) => x.id === section) + 1;
          if (n >= ss.length && client && cur()!==allPeople().at(-1)) {
            personId=allPeople()[allPeople().indexOf(cur())+1].id;
            section='identity';
          } else if (n >= ss.length) view = 'program';
          else section = ss[n].id;
          render();
          break;
        }
        case 'module':
          moduleId = a;
          render();
          break;
        case 'nextmod': {
          let ids = R.moduleList(c),
            n = ids.indexOf(moduleId) + 1;
          if (n >= ids.length) view = client ? 'review' : 'documents';
          else moduleId = ids[n];
          render();
          break;
        }
        case 'rowadd': {
          let obj = ownerObj(a);
          if (obj.rows[b]?.length >= 500) throw Error('Limit of 500 entries per table');
          (obj.rows[b] || (obj.rows[b] = [])).push({});
          changed = true;office?.markChanged();
          render();
          break;
        }
        case 'rowremove': {
          ownerObj(a).rows[b].splice(+i, 1);
          changed = true;office?.markChanged();
          render();
          break;
        }
        case 'removefile':
          c.attachments.splice(+a, 1);
          changed = true;office?.markChanged();
          render();
          break;
        case 'uploadzip':
          if (!c.attachments.length) throw Error('Attach at least one document first.');
          if (
            !confirm(
              'Export an unencrypted ZIP for local filing? Do not share it through insecure channels.',
            )
          )
            return;
          dl(R.makeUpload(c), 'ImmiRelay_upload_package.zip');
          show('Upload package exported');
          break;
        case 'save':
          passwordModal('save');
          break;
        case 'open':
          if (!office?.hasKeys()&&changed && !confirm('Opening another case replaces unsaved data. Continue?')) return;
          passwordModal('open');
          break;
        case 'cancelmodal':
          closeModal();
          break;
        case 'modalgo': {
          let pending = modal;
          let pwd = $('#password')?.value||'';
          let status = $('#modalStatus');
          el.disabled = true;
          status.textContent = 'Processing securely on this device…';
          try {
            if (a === 'save' || a === 'share') {
              const reuse=a==='save'&&!$('#password')&&caseSession?.record.id===c.id;
              if(!reuse&&(!$('#confirmPassword')||pwd!==$('#confirmPassword').value))throw Error('Passwords do not match.');
              const saved=c;
              let out=reuse?await caseSession.save(saved):await R.seal(a==='share'?R.handoff(saved):saved,pwd);
              if(modal!==pending||c!==saved)return;
              if(a==='save'&&!reuse){
                const session=await R.openCaseSession(out,pwd);
                if(modal!==pending||c!==saved)return;
                caseSession=session;
              }
              dl(
                new Blob([out], { type: 'application/json' }),
                (a === 'share' ? 'ImmiRelay_answers_' : 'ImmiRelay_') + c.id.slice(0, 8) + '.immirelay',
              );
              if (a === 'save') changed = false;
              closeModal();
              show(
                a === 'share'
                  ? 'Answers exported without attachments. Save your full case separately.'
                  : 'Encrypted case exported',
              );
            } else {
              let file = $('#casefile').files[0];
              if (!file) throw Error('Select an encrypted case file.');
              if (file.size > 60 * 1024 * 1024) throw Error('File exceeds size limit');
              const session=await R.openCaseSession(await file.text(),pwd,panel),incoming=session.record;
              if (modal !== pending) return;
              if(!panel)delete incoming.handoff;
              if(office){office.adopt(incoming);caseSession=session;closeModal();changed=false;show('Encrypted case opened in Review Centre.');return;}
              resetView();
              c = incoming;
              caseSession=session;
              personId = c.adults[0].id;
              section = 'identity';
              caseLoaded = true;
              changed = false;
              closeModal();
              view = panel ? 'guide' : 'intake';
              render();
              show('Encrypted case opened');
            }
          } catch (err) {
            status.textContent = err.message;
            el.disabled = false;
          }
          break;
        }
        case 'scan':
          simMatches = R.match(simFields(), c.adults[0]);
          simFilled = false;
          render();
          break;
        case 'change':
          simChanged = !simChanged;
          simValues = {};
          simMatches = R.match(simFields(), c.adults[0]);
          simFilled = false;
          render();
          show('Layout changed; semantic matching rescanned');
          break;
        case 'unknown':
          simUnknown = true;
          simMatches = R.match(simFields(), c.adults[0]);
          simFilled = false;
          render();
          break;
        case 'fill':
          if (!simMatches) break;
          for (let x of simMatches)
            if (x.status === 'matched' && !simValues[x.id]) simValues[x.id] = x.value;
          simFilled =
            simMatches.some((x) => x.status === 'matched') &&
            simMatches.filter((x) => x.status === 'matched').every((x) => simValues[x.id] === x.value);
          render();
          for (let x of simMatches)
            if (
              x.status === 'matched' &&
              document.querySelector('[data-sim="' + x.id + '"]').value !== x.value
            )
              simFilled = false;
          if (!simFilled) {
            render();
            show('Read-back verification failed');
          } else show('Preview verified. Unknown fields left blank.');
          break;
      }
    } catch (err) {
      show(err.message || 'Action failed');
    }
  });
  if (!online) {
    let lastTouch = Date.now();
    function forget() {
      globalThis.PracticeSession?.stop();
      if(office)document.title='ImmiRelay | Non-Express Entry PR Portal intake';
      $('#idleNotice')?.remove();
      if (client) client.clear();
      if (office) office.lock();
      closeModal();
      resetView();
      c = R.empty();
      personId = c.adults[0].id;
      changed = caseLoaded = false;
      view = panel ? 'guide' : office?'office':'setup';
      render();
    }
    function expired() {
      const now = Date.now();
      if (now < lastTouch || now - lastTouch >= 900000) {
        lastTouch = now;
        forget();
        show('Idle session cleared. Reopen a saved file to continue.');
        return true;
      }
      if (now-lastTouch>=780000 && !$('#idleNotice')) {
        const notice=document.createElement('div');
        notice.id='idleNotice';notice.className='toast';notice.setAttribute('role','alert');
        notice.textContent='This session will clear soon. Interact now and save your work.';
        document.body.append(notice);
      }
      return false;
    }
    for (const event of ['pointerdown', 'keydown', 'input', 'wheel', 'click'])
      window.addEventListener(
        event,
        (e) => {
          if (expired()) {
            e.preventDefault();
            e.stopImmediatePropagation();
            return;
          }
          if (e.isTrusted) {
            lastTouch = Date.now();
            $('#idleNotice')?.remove();
          }
        },
        true,
      );
    clearWorkspace=forget;
    setInterval(expired, 10000);
    document.addEventListener('visibilitychange', expired);
    window.addEventListener('pageshow', expired);
    window.addEventListener('pagehide', forget);
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && modal) closeModal();
    });
  }
  window.addEventListener('beforeunload', (e) => {
    if ((changed || office?.hasPending?.() || office?.isDirty?.()) && !online) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  if (client) { client.start(); } else if (online) {
    demoCase();
    changed = false;
  } else render();
})();
