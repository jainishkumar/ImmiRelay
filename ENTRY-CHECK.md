# Portal Copilot 0.10.0 · supervised entry

An ImmiRelay tool developed by Flownex for PNP, Express Entry and TRV preparation. Version 0.10.0 is a public supervised entry preview. [Download the ZIP](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot-v0.10.0.zip) or the [five-page field guide](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot-v0.10.0-Field-Guide.pdf). Live field placement, persistence, portal authorization and independent security assessment are unconfirmed.

## PR application · one supervised run

1. In Chrome, select **Open PR case**. Open a new portal window for your own role if needed. This uses the same Chrome profile. Sign in and open the intended **unsubmitted English Non-Express Entry PNP** application yourself. Activate Copilot on that tab.
2. Open one attachment-free encrypted **.immirelay** case or reuse the open case. Client returns first need **Decrypt & review** in ImmiRelay.html. For cases with attachments, use an answers-only export. Resolve missing details with the applicant. Save corrections as a separate encrypted copy.
3. Confirm authority, household, program and draft. **Review portal** follows recognized same-draft links and compares without writing. **Fill & follow** can enter several blanks across pages, check them again and follow recognized links or Next buttons. Allow **Save and continue** separately if appropriate. The portal can retain changes even when that option is off.
4. Use **Pause run** at any time. After handling an exception, stay in the same tab and resume. Expand the four forms for checked and unchecked answers. The downloadable report excludes answers. Reopen the draft yourself to confirm saved values.

This preview uses deterministic field and navigation rules. Coverage includes selected profile, identity, contact and education fields and explicitly numbered relatives, histories and trips. It needs recognizable roles, people, controls and paths with a stable draft identifier. It cannot infer new screens, add missing rows, resolve conflicts, create an application, invite clients, sign, pay, upload or submit. Some pages will need manual handling. A checked field is no guarantee of a complete form. The single-section assistant and Express Entry and TRV worksheets retain their own approval rules.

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

## Install and open the PNP filing assistant

1. Extract the package into a permanent folder. In Chrome, disable older copies in `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select **Portal-Copilot**, the folder containing `manifest.json`. Check **Entry check** and **0.10.0**. Unpacked folders require manual updates.
2. Open the offline **ImmiRelay.html**. Under **Client invitations**, create or unlock the workspace and import the encrypted intake with **Decrypt & review**. Resolve issues. Save a full backup. Click **Prepare Portal Copilot file** and keep its generated password separate. For older manual cases use **Share answers**. See the [complete workflow](README.md#send-a-client-invitation).
3. Use an approved environment and an authorized draft. Never place invented data in a real record. Do not open a real case solely for experimentation. A change could be saved immediately. Obtain the applicable privacy, organizational and portal approvals first.
4. On the intended tab, click the extension icon or use Ctrl+Shift+Y on Windows or Command+Shift+Y on Mac if assigned. Choose **Open case** in the panel. Open the encrypted shared file. Pick the right person and form. Use IMM 0008 for the principal applicant profile.
5. **Check active form** reads the supported layout. Review the account role, draft, person, date of birth, numbered rows, labels and proposed values. In a household, choose the person shown in the portal again. The extension cannot establish ownership of a blank draft.
6. If entry is authorized, start with one verified blank field. Clear **Select all eligible fields**, choose one verified field and check the authorization box. Choose **Fill selected fields** within 45 seconds. Skipping the rest of a numbered row may leave that row manual. Use an identity field for a single-field check. Any change to selections clears approval.
7. Inspect the form after each attempt. Stop on an unexpected change, failed check or missing result. Check the actual portal before any retry. The single-section assistant does not add rows, click Save, move forward, sign, pay, invite, upload or submit. There is no automatic rollback.
8. **Download report** is optional. Open the JSON locally and check it before sharing. Clear both sessions. Manage downloads, clipboard history and backups separately.

## Scope

| Surface | Scope of the entry check |
| --- | --- |
| Principal applicant profile | Identity, correspondence language, separate mailing fields and residential-same question. Check again after Country enables Province/State. A different residential address stays manual. |
| IMM 0008 | Recognized principal applicant surname, given names and birth date only. |
| IMM 5669 | Supported, explicitly numbered rows for education, personal history, addresses, memberships, government roles and military history. Background questions stay manual. |
| IMM 5406 | Supported numbered parents, children and siblings for the selected person. |
| IMM 5562 | Supported numbered trip dates, combined destination and combined purpose details. Split fields stay manual. |

**Limits** · Only recognized controls in a matching English layout count. The exact label, control type, form and selected person matter. A populated or ambiguous row, missing end date marked Present, unsupported split, duplicate number or blocked control needs manual review. No row is inferred from display order. Entries are capped at 100 selected fields per scan.

**Reading results** · Matched shows selected blanks before entry and verified values afterward. Skipped covers recognized fields left out or unattempted. Failed covers attempted values that did not read back correctly. If the connection is interrupted, treat all selected fields as unconfirmed. Read-back checks visible controls after a brief delay. It cannot establish that IRCC accepted or saved an answer.

## Reproduction

Run `python build.py --verification ../entry-check.zip` from this checkout. This exports the extension-only payload for comparison. A normal build produces the public kit with this same payload and the offline resources. Run the Node tests and `python tests/verify_bridge.py` with Playwright and CHROME pointing to a separate Chromium test executable. Use `python tests/entry_matrix.py` for the extended isolated field checks. The workflow runs the installed extension in a disposable virtual display on a GitHub-hosted runner. Test fixtures are local. Source and checks do not constitute an independent assessment.
