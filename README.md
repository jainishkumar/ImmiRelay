<div align="center">
  <img src="brand/ImmiRelay-Primary.svg" width="390" alt="ImmiRelay">
  <p>Developed by <strong>Flownex</strong></p>
  <p><strong>Non-Express Entry PR Portal intake · Free for RCICs and immigration teams</strong></p>
  <p><a href="https://jainishkumar.github.io/ImmiRelay/">Website</a> · <a href="https://jainishkumar.github.io/ImmiRelay/install.html">Installation guide</a> · <a href="https://jainishkumar.github.io/ImmiRelay/#videos">Watch demo and setup videos</a> · <a href="https://jainishkumar.github.io/ImmiRelay/ImmiRelay.html">Try the sample</a> · <a href="https://jainishkumar.github.io/ImmiRelay/ImmiRelay.zip">Get ImmiRelay</a> · <a href="https://jainishkumar.github.io/ImmiRelay/Portal-Copilot.zip">Get Portal Copilot</a></p>
  <a href="https://github.com/jainishkumar/ImmiRelay/actions/workflows/check.yml"><img src="https://github.com/jainishkumar/ImmiRelay/actions/workflows/check.yml/badge.svg" alt="Portal Copilot browser tests"></a>
</div>

> [!NOTE]
> **Public release 0.5.0** · Portal Copilot checks visible fields and supports manual copying. The separate [0.7.0 supervised entry candidate](ENTRY-CHECK.md) is for authorized test drafts only. Official portal entry, persistence and independent security review remain unverified.

**Available today** · ImmiRelay supports preparation for the Canadian Non-Express Entry PR Portal only. The first tools are the offline intake and Portal Copilot for Chrome. Flownex plans to add more tools to ImmiRelay. Future features have no announced release date.

**Which files?** Canadian permanent residence files prepared through the PR Portal outside Express Entry. The example follows a **Non-Express Entry Provincial Nominee Program (PNP)** household with a spouse. Express Entry profiles and electronic applications after an Express Entry invitation are outside scope. [Read the IRCC instructions for this pathway](https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/provincial-nominees/non-express-entry/apply.html).

ImmiRelay brings client intake and file review together. Start a household file, check work and address histories, organize supporting records and open the same answers in a Chrome side panel. Download the intake and open ImmiRelay.html locally. No ImmiRelay account is required.

> [!IMPORTANT]
> **Before using client data, confirm your firm’s privacy and security approval.** ImmiRelay is independent of Immigration, Refugees and Citizenship Canada (IRCC). It does not determine eligibility, certify a complete application, fill live government forms, sign or submit. Check the [official IRCC guide](https://www.canada.ca/en/immigration-refugees-citizenship/services/application/pr-portal.html) for actual filing requirements.

[How it works](#how-it-works) · [Offline intake](#offline-intake) · [Portal Copilot](#portal-copilot) · [Coverage](#coverage) · [Privacy](#privacy) · [Troubleshooting](#troubleshooting) · [Development](#development)

**[Would you catch this gap in Schedule A?](https://jainishkumar.github.io/ImmiRelay/case-review.html)** Review Alex’s Non-Express Entry PNP intake in seven pages. See a client follow-up message, the dates ImmiRelay flags and a location mismatch that needs your judgment. [Download the PDF](https://jainishkumar.github.io/ImmiRelay/media/ImmiRelay-RCIC-Carousel.pdf) or [save the PDF with all seven images](https://jainishkumar.github.io/ImmiRelay/media/ImmiRelay-Carousel.zip).

## Which tool should I open?

| Your goal | Start here | What you can do |
|---|---|---|
| See the workflow without installing anything | [Online sample](https://jainishkumar.github.io/ImmiRelay/ImmiRelay.html) | Inspect a read-only family case, review findings and interact with the local form preview. |
| Create and edit a household file | [Offline intake ZIP](https://jainishkumar.github.io/ImmiRelay/ImmiRelay.zip) | Edit answers, add attachments, generate a checklist and save an encrypted case. |
| Hand off answers to a reviewer | [Portal Copilot ZIP](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot.zip) | Open the exported case in a Chrome side panel, filter answers by person and form, and check field matches. |

## How it works

### 1. Start with one household

In the extracted app, choose the pathway, confirm the household and select **Create / update case**. To see how these profiles work, open the [Morgan family example](https://jainishkumar.github.io/ImmiRelay/ImmiRelay.html). In **Client intake**, select Alex and then Jordan. Each person has a separate profile. The offline version lets you add dependants, change the pathway and repeat rows for dates, addresses, travel and family members.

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

![Form preview showing six matched fields and an unknown question left for review](brand/screens/practice.png)

**Draft follow-up questions.** In Review & validate, select the intended person under Client follow-up. Review the suggested questions about missing dates and family or travel details. Copy them only after checking the recipient. Edits to the draft are temporary. The tool sends no messages.

### Watch the process

- [LinkedIn demo](https://jainishkumar.github.io/ImmiRelay/media/demo.mp4) shows how a gap becomes a question.
- [Narrated installation guide](https://jainishkumar.github.io/ImmiRelay/media/setup.mp4) covers both ZIP files, the answers-only export and the local form preview.
- [Installed extension test](https://jainishkumar.github.io/ImmiRelay/media/installed-test.mp4) is a silent recording from the [Chromium check](https://github.com/jainishkumar/ImmiRelay/actions/runs/51094055533). It shows the packaged extension page and the Morgan example. No live IRCC data was used.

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

<img src="brand/Portal-Copilot.svg" width="280" alt="Portal Copilot">

Portal Copilot is ImmiRelay’s optional Chrome extension. This is a **developer installation**. Review the [permissions and privacy notes](SECURITY.md) first and use a dedicated profile.

1. Download [Portal-Copilot.zip](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot.zip) and extract it.
2. Enter `chrome://extensions` in Chrome’s address bar. Enable **Developer mode** and select **Load unpacked**.
3. Select the extracted **Portal-Copilot** folder containing `manifest.json`. Keep this folder on disk.
4. In the extensions menu, pin **ImmiRelay | Portal Copilot**. Look for the navy tile with mint and white arrows. Click it to open the side panel.
5. Select **Example** or **Open case**. For an imported case, use **Share answers** in the offline tool first. Portal Copilot rejects attachments. Choose the downloaded `.immirelay` file and enter its passphrase.
6. Check the person and form, filter by question, and copy one answer at a time. Never transfer example values to an actual application.
7. Choose **Form preview** to test matching. Select **Clear session** when finished. Clear downloads and clipboard history separately.

<details>
<summary>See the Portal Copilot side panel</summary>

<img src="brand/screens/copilot.png" width="385" alt="Portal Copilot showing form selection, answer filter and separate household profiles">
</details>

**What does Check active form do?** Activate Portal Copilot on the intended tab using its icon or Ctrl+Shift+Y (Command+Shift+Y on Mac, if assigned). The optional check looks for a supported English applicant profile, the principal applicant section of IMM 0008 or explicitly numbered rows of IMM 5669, IMM 5406 and IMM 5562. It reports limited layout information. It does not establish that every question is mapped. Unsupported screens require manual review. The public ZIP is read-only on portal pages. The separate entry check has no verified government write or persistence result for either account role.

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

| Symptom | What to check |
|---|---|
| The household cannot be edited | Open the extracted local HTML file instead of the hosted sample. |
| Chrome cannot find the extension manifest | Select the inner folder containing `manifest.json`, after extraction. |
| The Copilot icon is missing | Check that the extension is enabled in the same Chrome profile, then pin it. |
| An encrypted case will not open | Check the filename, download completion and passphrase. A ZIP cannot be opened as an encrypted case. |
| An answer is blank or unmatched | Check the person, form and filter. Review the question manually. Do not guess. |
| A checklist differs from the portal | Follow the current official instructions and the personalized checklist. |

## Development

The app uses HTML, CSS, JavaScript and Web Crypto. No server, account or API key is needed for local intake.

| Path | Purpose |
|---|---|
| [web/](web/) | Shared intake interface, schema, validation and local export logic |
| [extension/](extension/) | Manifest V3 side panel, action handler and compatibility checks |
| [docs/](docs/) | GitHub Pages website and downloadable bundles |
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
node tests/test_core.cjs
python tests/hosted.py
python tests/guard.py
python matrix.py
python tests/test_browser.py
python tests/release.py
```

The [browser workflow](https://github.com/jainishkumar/ImmiRelay/actions/workflows/check.yml) checks the packaged extension in an isolated Chromium profile. The recording uses the Morgan household example. The [Pages deployment history](https://github.com/jainishkumar/ImmiRelay/deployments) tracks publication from the main branch’s docs folder.

## Feedback and project information

- [Report a reproducible issue or request a feature](https://github.com/jainishkumar/ImmiRelay/issues/new/choose) using redacted examples only.
- Read the [contribution guide](CONTRIBUTING.md) and [change log](CHANGELOG.md).
- Maintained by [jainishkumar](https://github.com/jainishkumar). Independent of IRCC. No government endorsement.
- ImmiRelay is free to use. This repository currently has no separate open-source license.
