# Portal Copilot 0.5.0 · supervised entry candidate

Developed by Flownex for ImmiRelay. The public release links still point to the read-only product. The operator edition is for testing an English, Non-Express Entry PNP principal applicant draft. It does not verify government authorization, a saved application or an independent privacy review.

## Rebuild

Run `python build.py --verification ../entry-check.zip` from this checkout with Python 3. The operator archive is kept outside the project. Use the matching offline `docs/ImmiRelay.html` with that archive. Normal builds have no write action. Unpacked extension copies require a manual upgrade.

## Check a permitted draft

1. Use an authorized test record and approved environment only. Never enter invented identity details into a real filing. Do not make a new file, issue an invitation or submit anything for this test.
2. In the offline intake, select the PNP pathway and complete the principal applicant identity and **PR Portal profile**. Check consistency with **Contact & status**. Only separately supplied answers are eligible. Older files need the optional profile fields before you export. Keep an original backup since older releases cannot read the new fields.
3. Use **Share answers** with a unique passphrase. Send credentials separately if transferring the encrypted answers. The encrypted file excludes documents but can contain answers for every household member.
4. Extract the archive. In Chrome, disable older copies, open Manage extensions, enable Developer mode, choose **Load unpacked** and select the folder containing manifest.json. Check version 0.5.0 and the **Entry check** title.
5. On the intended tab activate the extension icon or its assigned shortcut, normally Ctrl+Shift+Y (Command+Shift+Y on Mac). Open the shared file in **Open case**. Select the principal applicant and IMM 0008. Choose **Check active form**.
6. Compare the role, applicant, file, individual labels and values. A blank draft gives the extension no independent way to establish the person's identity. Deselect unwanted answers, confirm and choose **Fill selected fields** within 45 seconds. The portal could save an edit immediately. Inspect the result before any further action.
7. Check again after Country activates Province/State. Different residential addresses and unsupported options remain manual. Inspect any partial changes directly. There is no automatic retry, rollback, save, click-through, signature or submission.
8. Record the version, role, section, counts and outcome only. No names, screenshots, URLs, credentials or case files. Clear both sessions and manage local downloads under your privacy policy.

## Coverage and evidence

The draft profile recognizes three identity fields, correspondence language, nine mailing controls and one residential-same question. Only recognized principal applicant identity fields are supported on IMM 0008. Representative setup, spouse/dependant entry, history tables and every other form stay manual. The date mask is recognized only on the English profile. An updated page, expired approval, unknown role, conflicting existing identity, changed tab or ambiguous target blocks the action. Navigation alone does not grant access.

Run `node tests/test_core.cjs`, `node tests/privacy.cjs` and the Playwright scripts with CHROME set to an isolated test browser. The packaged test uses a disposable CI display and intercepted pages. The test cannot establish IRCC acceptance. Use only a separately authorized session to check insertion and persistence for each role. Independent security and privacy review must be reported separately.
