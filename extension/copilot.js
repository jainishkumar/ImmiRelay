// The public ZIP can inspect supported layouts only. The operator acceptance
// package adds a supervised single-field action and has a different name.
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
    'Click the toolbar icon on the intended tab. The check reads identity labels, formats and blank status locally.',
  );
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
        func: inspectPrincipal,
        args: [null],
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
      for (const f of fields)
        add(out, 'div', f.name + ' · ' + f.format + ' · ' + (f.available ? 'blank' : 'skip'));
      if (!DRAFT_VERIFICATION || !context.opened || !context.pnp || context.demo || role === 'unknown') {
        add(out, 'div', 'Read only. No answers transferred.');
        return;
      }
      const ready = fields.filter(
        (f) =>
          f.available && ['surname', 'given', 'dob'].includes(f.key) && principal.data[f.key]?.trim(),
      );
      if (!ready.length) return;
      const actions = add(out, 'div', '');
      const label = add(actions, 'label', '');
      const approved = add(label, 'input', '');
      approved.type = 'checkbox';
      add(
        label,
        'span',
        'I have authorization for this test draft. I verified the account, file, applicant and permission to enter data. The portal may save changes.',
      );
      const expire = setTimeout(() => {
        if (actions.isConnected) out.textContent = 'Check expired. Scan the intended tab again.';
      }, 45000);
      for (const f of ready) {
        const action = add(actions, 'button', 'Review ' + f.name, 'btn small');
        action.disabled = true;
        approved.addEventListener('change', () => (action.disabled = !approved.checked));
        action.onclick = async (ev) => {
          if (!ev.isTrusted || !approved.checked || !actions.isConnected) return;
          clearTimeout(expire);
          out.replaceChildren();
          const value = principal.data[f.key];
          const shown = f.format === 'YYYY/MM/DD' ? value.replaceAll('-', '/') : value;
          if (
            !confirm(
              'Authorized test draft only · ' +
                role +
                ' · ' +
                kind +
                '\nPrincipal applicant: ' +
                IR.personName(principal) +
                '\n' +
                f.name +
                ' → ' +
                shown +
                '\n\nFill only this blank field? It may be saved automatically.',
            )
          )
            return;
          scan.disabled = true;
          try {
            const current = await target();
            if (current.id !== tab.id || current.url !== tab.url || !root.isConnected) throw Error();
            const [res] = await chrome.scripting.executeScript({
              target: { tabId: tab.id, documentIds: [frame.documentId] },
              func: inspectPrincipal,
              args: [{ token, key: f.key, value, role }],
            });
            out.textContent = res?.result?.verified
              ? 'Value read back. Verify visually. Saving was not checked.'
              : res?.result?.error || 'Could not verify. Inspect the draft manually before continuing.';
          } catch {
            out.textContent =
              'Check the destination manually. Do not retry until you have checked its value.';
          } finally {
            scan.disabled = false;
          }
        };
      }
    } catch {
      fail();
    } finally {
      scan.disabled = false;
    }
  };
}
