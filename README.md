<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/ImmiRelay-Reverse.svg">
    <img src="brand/ImmiRelay-Primary.svg" width="325" alt="ImmiRelay">
  </picture>
  <p>Developed by <strong>Flownex</strong></p>
  <p><strong>PR Portal · Express Entry · TRV · Free for RCICs and immigration teams</strong></p>
  <p><a href="https://jainishkumar.github.io/ImmiRelay/">Website</a> · <a href="https://jainishkumar.github.io/ImmiRelay/install.html">Installation guide</a> · <a href="https://jainishkumar.github.io/ImmiRelay/#videos">Watch demo and setup videos</a> · <a href="https://jainishkumar.github.io/ImmiRelay/ImmiRelay.html">Try the sample</a> · <a href="https://jainishkumar.github.io/ImmiRelay/ImmiRelay.zip">Get ImmiRelay</a> · <a href="https://jainishkumar.github.io/ImmiRelay/Portal-Copilot.zip">Get Portal Copilot</a></p>
  <a href="https://github.com/jainishkumar/ImmiRelay/actions/workflows/check.yml"><img src="https://github.com/jainishkumar/ImmiRelay/actions/workflows/check.yml/badge.svg" alt="Portal Copilot browser tests"></a>
</div>

## Latest development preview: v0.15.3

- [Watch the complete privacy-redacted PR Portal walkthrough](https://jainishkumar.github.io/ImmiRelay/how-it-works.html) (recorded v0.15.2 test draft; all four recognized digital forms completed, no final submission).
- [Download Portal Copilot v0.15.3 dev](https://jainishkumar.github.io/ImmiRelay/preview/v0.15.3/Portal-Copilot-v0.15.3-dev.zip) · [Matching firm workspace](https://jainishkumar.github.io/ImmiRelay/preview/v0.15.3/ImmiRelay.html) · [Client intake](https://jainishkumar.github.io/ImmiRelay/preview/v0.15.3/intake.html).
- Dedicated synthetic regression passed. Live regression of v0.15.3 and independent security review remain pending. Other pathways are not verified for live entry. The previous toolkit remains available below.

## ImmiRelay and Portal Copilot v0.11.1 for RCICs

**[Download the complete ZIP ↓](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot-v0.11.1.zip)** &nbsp; · &nbsp; **[Download the step-by-step PDF ↓](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot-v0.11.1-Field-Guide.pdf)** &nbsp; · &nbsp; [Read the illustrated guide](https://jainishkumar.github.io/ImmiRelay/install.html)

## Practice all four forms without signing in

1. Extract the ZIP and open **ImmiRelay.html** in desktop Chrome. Keep the IRCC portal closed. Select **Open example** for a fictional case or **Open case** to unlock an approved, previously saved PNP intake on your own device. For an encrypted client return, use **Client invitations → Decrypt & review**.
2. Select **Test all 4 forms** above the case. Confirm the people, choose the simulated applicant or representative view, then select **Run all 4 forms**. No second import, extension installation or permissions are needed.
3. The tool builds a temporary practice draft, follows links, fills supported blanks, adds numbered records and reopens the pages. Review **Forms visited**, **Answers entered** and **Rechecked on return**. Select each form to inspect answers by household member. Check **Needs review** and **Blank or ongoing** separately.
4. **Back to intake** returns to the local workspace. **Download counts** omits answers and names. **Clear case** clears the in-memory intake and practice run. Save any edits first.

Practice uses the Portal Copilot controller and field recognition with a simulated tab, temporary controls and local navigation. The screens are examples. They cannot establish eligibility, complete coverage, IRCC data persistence or compatibility. Signing in does not create an official application. Never duplicate a submitted case for testing.

## Local PR agent for Non-Express Entry PNP

![Start a household review using Open PR case](docs/media/agent-start.png)

1. Open the kit in Chrome and choose **Open PR case**. Sign in to the official portal using your own role. Open the intended unsubmitted English PNP draft. Click the extension icon on that tab for temporary access.
2. Open one encrypted **.immirelay** case without attachments. For an encrypted client return, use **Decrypt & review** in ImmiRelay.html first. Export answers only if your case includes documents. Check the household and address any outstanding questions.
3. Confirm the person, program, draft and authorization. Choose **Review portal** for read-only comparison or **Run PR agent** for assisted entry. It can follow multiple form links, handle separate adult sections, add supported numbered rows and recheck accessible pages. Save and continue requires a separate opt-in. Assume any edit can autosave immediately.
4. If a caption is unfamiliar, compare the proposed intake question with the portal. Approve the mapping only if it is equivalent. Use **Pause run** at any time. Resolve unsupported questions yourself. Stay on the same draft to resume. Export any corrected intake before closing.
5. Check the four-form review and ask, for example, “What is left for my spouse on IMM 5669?” The local case assistant can list unchecked fields, intake problems and document prompts. Check the actual draft separately before relying on it.

The bundled English classifier uses weighted word similarity against labelled examples and abstains when it lacks a strong match. The optional Chrome on-device model can rank a shortlist on compatible devices. Model suggestions cannot click, create answers or direct navigation. Reopening a form checks the visible controls again. It cannot establish server persistence, legal eligibility or application completeness. Live portal compatibility and independent review are unverified. No account creation, client invitations from the extension, signatures, fees, uploads or submission.

The ZIP includes the Chrome extension, ImmiRelay v0.8.2 offline intake, the PDF with 20 checklist boxes, [36 practice cases](https://jainishkumar.github.io/ImmiRelay/household-tests.html) and test notes. Extract it once. Open **START-HERE.html**. No account or email request is needed for the download.

> [!IMPORTANT]
> **Supervised entry preview** · The extension can change selected blank controls after authorization. The portal can save edits immediately. Live creation, entry and persistence are unverified. Independent security and privacy assessment remains outstanding. Use synthetic examples only in offline tests.

[Latest kit, stable link](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot.zip) · [Latest PDF, stable link](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot-Field-Guide.pdf) · [SHA-256 checksums](https://jainishkumar.github.io/ImmiRelay/SHA256SUMS.txt) · [Test scope](release/TEST-RESULTS.txt)

## Local applications and AI

1. Extract the kit. In Chrome, open `chrome://extensions`, disable older copies, enable Developer mode and select **Load unpacked → Portal-Copilot**. Pin the extension. Open **Open drafts & AI**.
2. Choose the workflow below. Create a local draft or use matching answers from an open, reviewed intake. Check the principal applicant and authority to reuse the data. Worksheet edits stay separate from the intake.
3. Use **Ask → Next question**, confirm a reply and inspect **Review** for blank prompts, date checks and document suggestions. The offline intent classifier works without a model download. Optional Chrome AI uses the on-device Prompt API where available and can require an initial download. No API key, paid subscription or cloud inference fallback. Keep identifying data out of chat. Verify all model output yourself.
4. Choose **Save encrypted** to download a separate .irwork file. Store the passphrase independently and verify reopening. Clear the session when finished. Unsaved work clears after 15 idle minutes.
5. **Portal** opens the official sign-in page. Use your own authorized account, start or open the actual application manually and match the section. Activate the extension on that tab. Use **Check selected section**, review one blank and authorize **Fill one blank**. Do this only where permitted. Verify the displayed value. Unsupported controls stay manual.

| Worksheet | What it prepares | Portal boundary |
|---|---|---|
| Non-Express Entry PNP | Nomination setup, identity, family, histories and a document list | Representative setup title only in this view. Use the original PNP filing assistant and its reviewed handoff for four IMM forms. |
| Express Entry profile | Eligibility prompts, test results, work, education and settlement | Use the APR eligibility steps and follow the actual result. Selected English controls only. |
| After an invitation | Carry a profile into a separate worksheet for the invited application. Review changes and histories. | Confirm a real invitation and deadline. Never reuse the profile as a submitted application. |
| Visitor visa (TRV) | APR case setup, visitor identity, trip details, funds, family and document prompts | One worksheet per visitor. Complete all mandatory questions and validate any required IMM 5257 separately. |

The new entry checks use representative layouts. They do not handle a client’s GCKey. No eligibility ruling, automatic creation of an IRCC record, uploads, signatures, payments or submission. See [IRCC’s APR workflow](https://www.canada.ca/en/immigration-refugees-citizenship/corporate/partners-service-providers/authorized-paid-representatives-portal/user-guide.html) and [Chrome’s model requirements](https://developer.chrome.com/docs/ai/prompt-api). See [how data is handled](SECURITY.md).

## Send a client invitation

An English Non-Express Entry PNP client can complete the questionnaire on a phone or computer, download a household checklist, and return a single encrypted file through the firm's existing delivery channel. The RCIC imports the answers locally without entering them again. Neither party needs an ImmiRelay account.

1. **Set up once.** Extract the ZIP and open **ImmiRelay.html** on your computer. Select **Client invitations → Create my workspace**. Use public firm details. Set a master password of at least 14 characters. Download and verify the .immikey backup. Store its recovery code separately. For a new computer, unlock the existing file.
2. **Create the invitation.** Choose a method below and select any extra documents you need. Send the complete link or generated file. Confirm the expected site or file source and firm verification code independently by calling a number the client already knows.
3. **Client completes intake.** Confirm the firm and household, answer each person's questions, review gaps and complete the checklist at the end. Use **Save draft** to pause. Keep the private .immidraft file and its unique code separately. Use the original invitation to resume. Idle tabs clear after 15 minutes.
4. **Client returns answers.** Select **Prepare encrypted return → Download encrypted file**. Send the Intake file as a document using approved email, WhatsApp or file exchange. On compatible devices a native sharing option is available. Confirm delivery. The PDF and supporting records are separate.
5. **Review locally.** Verify the sender, unlock the workspace, select the returned file and click **Decrypt & review**. Review individual answers, missing periods and document progress against the originals. The client’s selections never count as verified documents. Save a full case backup before opening another return.
6. **Open in Copilot.** Choose **Prepare Portal Copilot file**. Open this new file in the extension using the password shown on the local review screen. The private key stays out of the extension. Changes require a fresh export.

| Delivery method | What to send |
|---|---|
| ImmiRelay hosted | Signed link to the GitHub Pages preview. Use fictional information here. |
| Firm website | Signed link to your own reviewed HTTPS page. [Deployment instructions](HOSTING.md) |
| Fully offline | Generated client HTML invitation, opened in a current desktop browser. Confirm your delivery service permits HTML attachments. |

![Delivery options and optional firm requests in the local workspace](docs/media/intake-controls.png)

The English PNP list uses [IMM 0199](https://www.canada.ca/en/immigration-refugees-citizenship/services/application/application-forms-guides/imm0199.html) as a planning reference. Confirm applicability and current official instructions. The client PDF omits names but may disclose family circumstances. Protect it separately. The official checklist and any required declarations still belong in the filing workflow.

**Available today** · Portal Copilot includes local PR, Express Entry and visitor visa worksheets. The signed ImmiRelay invitation and household intake cover the Non-Express Entry PR Portal PNP workflow.

**Which intake files?** The guided PR example follows a non-Express Entry provincial nominee family. Additional planning categories have different requirements.

ImmiRelay brings client intake and file review together. Start a household file, check work and address histories, organize supporting records and open the same answers in a Chrome side panel. Open ImmiRelay.html locally from the kit. No ImmiRelay account is required.

> [!IMPORTANT]
> **Before using client data, confirm your firm’s privacy and security approval.** ImmiRelay is independent of Immigration, Refugees and Citizenship Canada (IRCC). It does not determine eligibility, certify a complete application, sign or submit. Check the [official IRCC guide](https://www.canada.ca/en/immigration-refugees-citizenship/services/application/pr-portal.html) for actual filing requirements.

[How it works](#how-it-works) · [Offline intake](#offline-intake) · [Portal Copilot](#portal-copilot) · [Coverage](#coverage) · [Privacy](#privacy) · [Troubleshooting](#troubleshooting) · [Development](#development)

**[Would you catch this gap in Schedule A?](https://jainishkumar.github.io/ImmiRelay/case-review.html)** Review Alex’s Non-Express Entry PNP intake in seven pages. See a client follow-up message, the dates ImmiRelay flags and a location mismatch that needs your judgment. [Download the PDF](https://jainishkumar.github.io/ImmiRelay/media/ImmiRelay-RCIC-Carousel.pdf) or [save the PDF with all seven images](https://jainishkumar.github.io/ImmiRelay/media/ImmiRelay-Carousel.zip).

[Offline practice tests](https://github.com/jainishkumar/ImmiRelay/actions/workflows/practice.yml) exercise two simulated roles with networking disabled. The [installed extension suite](https://github.com/jainishkumar/ImmiRelay/actions/workflows/check.yml) is separate.

## What the installed test verified

The [v0.11.0 browser run](https://github.com/jainishkumar/ImmiRelay/actions/runs/52191552248) installed the extension in a disposable Chrome profile. With two fictional adults and one child, the representative example filled 44 controls, added two numbered rows and matched 44 controls again on a second pass. Separate applicant and representative examples checked navigation after an authorized Save and continue. The review suite displayed 36 household files with 71 people. The runner intercepted the portal pages locally. These results cannot confirm live IRCC compatibility, saving or filing readiness.

## Which tool should I open?

| Your goal | Start here | What you can do |
|---|---|---|
| See the workflow without installing anything | [Online sample](https://jainishkumar.github.io/ImmiRelay/ImmiRelay.html) | Inspect a read-only family case, review findings and interact with the local form preview. |
| Create and edit a household file | [Offline intake ZIP](https://jainishkumar.github.io/ImmiRelay/ImmiRelay.zip) | Edit answers, add attachments, generate a checklist and save an encrypted case. |
| Hand off answers to a reviewer | [Portal Copilot ZIP](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot.zip) | Open the exported case in a Chrome side panel, filter answers by person and form, and check field matches. |

## How it works

### 1. Start with a household or review the manual example

For the manual route, choose **Case setup** in the extracted app, select the pathway, confirm the household and select **Create / update case**. To see how these profiles work, open the [Morgan family example](https://jainishkumar.github.io/ImmiRelay/ImmiRelay.html). In **Client intake**, select Alex and then Jordan. Each person has a separate profile. The offline version lets you add dependants, change the pathway and repeat rows for dates, addresses, travel and family members.

![Example household with separate Alex and Jordan profiles](brand/screens/intake.png)

### 2. Find the question that a completion score misses

Choose **Review & validate**. Alex finished school in June 2021 and began work in September. Every core prompt has an answer, but July and August are uncovered. Ask what Alex was doing, where Alex was living and which dates apply. Do not assume the missing period was unemployment.

The same example flags incomplete sibling information and a missing birth surname. A percentage counts answered prompts. It cannot resolve a discrepancy or establish that evidence is sufficient.

![Review results showing the two-month gap and family information findings](brand/screens/review.png)

### 3. Organize supporting documents

Under **Documents**, mark each planning item as received, missing, not applicable or not reviewed. In the offline version, choose a document owner and category before attaching PDF, JPEG or PNG files. The combined attachment limit is 20 MB.

| Output | Intended use | Important limit |
|---|---|---|
| Encrypted `.immirelay` file | Reopen the full case offline, including any attachments | The recipient needs the password. There is no recovery service. |
| Share answers | Give a reviewer an encrypted copy of every household member’s answers | Leaves out attachments, file label and checklist statuses. Keep a separate backup. |
| Renamed document ZIP | Review filenames and original attachments locally | Unencrypted. The internal index is for review only. No automatic upload, compression of document content or malware scan. |

### 4. Review proposed answers

Choose **Form preview → Scan preview**. Compare the proposed answers with the selected person. Approve the matches, then choose **Simulate layout change** and **Introduce unknown question**. The six preview questions have known alternate labels. The seventh declaration should remain blank.

![Offline Form preview showing the sample principal applicant](brand/screens/practice.png)

**Draft follow-up questions.** In Review & validate, select the intended person under Client follow-up. Review the suggested questions about missing dates and family or travel details. Copy them only after checking the recipient. Edits to the draft are temporary. The tool sends no messages.

### Watch the process

- [LinkedIn demo](https://jainishkumar.github.io/ImmiRelay/media/demo.mp4) shows how a gap becomes a question.
- [Narrated installation walkthrough](https://jainishkumar.github.io/ImmiRelay/media/setup.mp4) covers extracting the single kit, installing Portal Copilot and trying the offline practice file.
- [Installed extension test](https://jainishkumar.github.io/ImmiRelay/media/installed-test.mp4) shows the Morgan practice case in the [tested Chromium build](https://github.com/jainishkumar/ImmiRelay/actions/runs/52191552248). The 29-second recording is silent. It does not show live IRCC entry.

## Offline intake

1. [Download ImmiRelay.zip](https://jainishkumar.github.io/ImmiRelay/ImmiRelay.zip). Extract it completely and open **ImmiRelay.html** in desktop Chrome or Edge. Keep the file local. The hosted version intentionally starts in sample mode.
2. Select **Open example** or choose the category, relationship status, partner profile and number of children. Select **Create / update case**.
3. Enter the applicable information for each person. Review the program questions and supporting document checklist.
4. Select **Save encrypted**. Enter a unique passphrase of at least 12 characters twice and choose **Encrypt & download**.
5. Verify that the new file opens with **Open case** before clearing the original session. Keep the passphrase separate from the file. The app does not save changes automatically.

> [!TIP]
> Use a separate file for each household. Save an encrypted full backup before sending an answers-only copy.

## Portal Copilot

[Illustrated installation guide](https://jainishkumar.github.io/ImmiRelay/install.html) · [Checksums](https://jainishkumar.github.io/ImmiRelay/SHA256SUMS.txt) · [Privacy](https://jainishkumar.github.io/ImmiRelay/privacy.html)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/Portal-Copilot-Reverse.svg">
  <img src="brand/Portal-Copilot.svg" width="250" alt="Portal Copilot">
</picture>

Portal Copilot is ImmiRelay’s optional Chrome extension. This is a **developer installation**. Review the [permissions and privacy notes](SECURITY.md) first and use a dedicated profile.

1. [Download the v0.11.1 ZIP](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot-v0.11.1.zip), extract it to a permanent folder and open **START-HERE.html**.
2. Go to `chrome://extensions` and disable previous copies. Enable **Developer mode**, choose **Load unpacked** and select the inner **Portal-Copilot** folder containing `manifest.json`.
3. Confirm **Entry check** and version **0.11.1**. Pin the extension. Try **Household-tests.html** locally first. Keep example data out of live accounts.
4. For client returns, follow [Send a client invitation](#send-a-client-invitation). For manual cases, complete the household and **PR Portal profile**. Resolve review findings, save a full backup and use **Share answers** with a separate passphrase.
5. On an authorized English draft, activate the pinned extension on the intended tab. Choose **Open case** and **Decrypt & open** using the answers file. Full backups and examples cannot enable entry. Attachments are refused.
6. Match the person and form. **Check active form** inspects the page without entering answers. Verify the account role, file, name and birth date. Confirm the person again for a household. On a supported profile clear **Select all eligible fields** and start with one verified blank.
7. Confirm authorization and choose **Fill 1 selected field** within 45 seconds. Review the displayed result. Read-back does not prove saving. If a check expires, the page changes or the person changes, check again. Inspect any partial changes before retrying.
8. Use **Download report** for local status and counts. Review the JSON before sharing. Clear both sessions and manage downloads and clipboard history separately.

| Form | What the supervised preview can offer |
| --- | --- |
| IMM 0008 | Principal applicant surname, given names and date of birth. Separate profile controls include selected mailing fields and language. |
| IMM 5669 | Recognized numbered rows for education, personal history, addresses, organizations, government and military roles. |
| IMM 5406 | Recognized numbered parent, child and sibling rows for the selected person. |
| IMM 5562 | Recognized numbered trips, dates and combined destination and purpose fields. |

Add needed rows manually. Confirm explicit row numbers, the correct household member and every individual field. Partially filled rows, ambiguous controls, missing answers, background questions and declarations require manual handling. This single-section assistant has no navigation or save action. [Read the detailed limits](ENTRY-CHECK.md).

<details>
<summary>See the one-field review screen with fictional details</summary>

<img src="docs/media/field-review.png" width="660" alt="An offline test shows one field read back and thirteen controls skipped.">
</details>

**Updating and removing it.** Extract the new ZIP into a clean folder. Disable older versions under `chrome://extensions`, then load the new folder and verify its version. Use the matching offline intake and keep your original backups. Older tools cannot read all new fields. To uninstall, click Remove, handle files under the firm’s retention policy and turn off Developer mode if you no longer need it.

## Coverage

The offline setup has **14 planning categories**. They organize intake questions and do not indicate that a pathway is open or that an applicant qualifies.

| Group | Categories |
|---|---|
| Economic and regional | Provincial nominee outside Express Entry, Atlantic and community programs, Quebec-selected, business and self-employed, caregiver and legacy economic |
| Family | Spouse, partner and family sponsorship, parents and grandparents |
| Humanitarian and protection | Humanitarian and compassionate, protected persons, refugee resettlement and private sponsorship, one-year window |
| Additional planning | Public policy and legacy pathways, PR card and travel document, other portal pathway |

The filing assistant groups answers under IMM 0008, IMM 5669, IMM 5406, IMM 5562, Schedule 4 and program-specific prompts. It does not produce validated official forms. The sample covers a non-Express Entry provincial nominee household. Navigation tests cover the category options. Current program rules and every conditional question have not been independently audited.

## Privacy

The public sample uses an example household. The offline tool processes the case in browser memory and has no hosted client inbox or cloud synchronization. A 15-minute inactivity timer clears the offline session. Save frequently. Browser suspension can delay the timer. Downloads, extensions, synchronized folders and clipboard history have their own retention behavior.

Read the [security review and release limits](SECURITY.md) before testing. Never include personal records, passwords or portal screenshots in a public issue.

## Troubleshooting

* **Invitation unavailable** — Reopen the original complete invitation. Confirm the source and code separately. A different address or a modified or incomplete link cannot pass validation.
* **File will not open** — Client drafts use Resume draft, workspace keys use Unlock workspace, and Intake files use Decrypt & review. Open reviewed Copilot files in the side panel. Older password-encrypted cases still use Open case.
* **Code lost** — A firm needs its backup and master password or recovery code. Draft codes have no server reset. Re-export a Copilot copy if its password is no longer visible.

| Symptom | What to check |
|---|---|
| The household cannot be edited | Open the extracted local HTML file instead of the hosted sample. |
| Chrome cannot find the extension manifest | Select the inner folder containing `manifest.json`, after extraction. |
| No Fill action appears | Verify the version and load the reviewed PNP Copilot or Share answers file. Check the selected role, form and person, blank controls and unresolved intake findings. |
| The Copilot icon is missing | Check that the extension is enabled in the same Chrome profile, then pin it. |
| An encrypted case will not open | Check the filename, download completion and passphrase. A ZIP cannot be opened as an encrypted case. |
| An answer is blank or unmatched | Check the person, form and filter. Review the question manually. Do not guess. |
| A checklist differs from the portal | Follow the current official instructions and the personalized checklist. |

## Development

Follow the [release checklist](RELEASING.md) to keep the website, extension, downloadable guide and GitHub aligned.

The app uses HTML, CSS, JavaScript and Web Crypto. No server, account or API key is needed for local intake.

| Path | Purpose |
|---|---|
| [web/](web/) | Shared intake interface, schema, validation and local export logic |
| [extension/](extension/) | Manifest V3 side panel, action handler and compatibility checks |
| [website/](website/) | Shared navigation, page templates, styles and public page generator |
| [docs/](docs/) | Generated GitHub Pages website and downloadable bundles |
| [Video and brand pack](https://jainishkumar.github.io/ImmiRelay/media/ImmiRelay-Videos-and-Logos.zip) | The walkthroughs, social preview and Marine and Jade artwork |
| [Logo kit](https://jainishkumar.github.io/ImmiRelay/ImmiRelay-Logos.zip) | Current transparent wordmarks, dark variants and icons |
| [brand/](brand/) | ImmiRelay and Portal Copilot artwork and screenshots |
| [tests/](tests/) | Synthetic test cases and browser checks |
| [build.py](build.py) | Builds the single-file intake, copies shared assets and packages the two ZIP files |

Run from the repository root with Node 22 and Python 3.12. The following example uses a Bash shell and a disposable development environment.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install playwright==1.56.0 PyMuPDF==1.26.5
python -m playwright install chromium --no-shell
export CHROME="$(python -c 'from playwright.sync_api import sync_playwright; p=sync_playwright().start(); print(p.chromium.executable_path); p.stop()')"
python build.py
python tests/publication.py
node tests/test_core.cjs
node tests/privacy.cjs
python tests/verify_bridge.py
python tests/entry_matrix.py
python tests/hosted.py
python tests/guard.py
python matrix.py
python tests/test_browser.py
python tests/release.py
```

The [browser workflow](https://github.com/jainishkumar/ImmiRelay/actions/workflows/check.yml) checks the packaged extension in an isolated Chromium profile. The offline recording uses the Morgan household example. The [Pages deployment history](https://github.com/jainishkumar/ImmiRelay/deployments) tracks publication from the main branch’s docs folder.

## Feedback and project information

- [Report a reproducible issue or request a feature](https://github.com/jainishkumar/ImmiRelay/issues/new/choose) using redacted examples only.
- Read the [contribution guide](CONTRIBUTING.md) and [change log](CHANGELOG.md).
- Maintained by [jainishkumar](https://github.com/jainishkumar). Independent of IRCC. No government endorsement.
- ImmiRelay is free to use. This repository currently has no separate open-source license.
