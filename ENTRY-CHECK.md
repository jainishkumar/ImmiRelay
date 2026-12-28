# Portal Copilot 0.11.1 · supervised entry

An ImmiRelay tool developed by Flownex for PNP, Express Entry and TRV preparation. Version 0.11.1 is a public supervised entry preview. [Download the ZIP](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot-v0.11.1.zip) or the [five-page field guide](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot-v0.11.1-Field-Guide.pdf). Live field placement, persistence, portal authorization and independent security assessment are unconfirmed.

## Practice all four forms without signing in

1. Extract the ZIP and open **ImmiRelay.html** in desktop Chrome. Keep the IRCC portal closed. Select **Open example** for a fictional case or **Open case** to unlock an approved, previously saved PNP intake on your own device. For an encrypted client return, use **Client invitations → Decrypt & review**.
2. Select **Test all 4 forms** above the case. Confirm the people, choose the simulated applicant or representative view, then select **Run all 4 forms**. No second import, extension installation or permissions are needed.
3. The tool builds a temporary practice draft, follows links, fills supported blanks, adds numbered records and reopens the pages. Review **Forms visited**, **Answers entered** and **Rechecked on return**. Select each form to inspect answers by household member. Check **Needs review** and **Blank or ongoing** separately.
4. **Back to intake** returns to the local workspace. **Download counts** omits answers and names. **Clear case** clears the in-memory intake and practice run. Save any edits first.

Practice uses the Portal Copilot controller and field recognition with a simulated tab, temporary controls and local navigation. The screens are examples. They cannot establish eligibility, complete coverage, IRCC data persistence or compatibility. Signing in does not create an official application. Never duplicate a submitted case for testing.

## Local PR agent for Non-Express Entry PNP

1. Open the kit in Chrome and choose **Open PR case**. Sign in to the official portal using your own role. Open the intended unsubmitted English PNP draft. Click the extension icon on that tab for temporary access.
2. Open one encrypted **.immirelay** case without attachments. For an encrypted client return, use **Decrypt & review** in ImmiRelay.html first. Export answers only if your case includes documents. Check the household and address any outstanding questions.
3. Confirm the person, program, draft and authorization. Choose **Review portal** for read-only comparison or **Run PR agent** for assisted entry. It can follow multiple form links, handle separate adult sections, add supported numbered rows and recheck accessible pages. Save and continue requires a separate opt-in. Assume any edit can autosave immediately.
4. If a caption is unfamiliar, compare the proposed intake question with the portal. Approve the mapping only if it is equivalent. Use **Pause run** at any time. Resolve unsupported questions yourself. Stay on the same draft to resume. Export any corrected intake before closing.
5. Check the four-form review and ask, for example, “What is left for my spouse on IMM 5669?” The local case assistant can list unchecked fields, intake problems and document prompts. Check the actual draft separately before relying on it.

The bundled English classifier uses weighted word similarity against labelled examples and abstains when it lacks a strong match. The optional Chrome on-device model can rank a shortlist on compatible devices. Model suggestions cannot click, create answers or direct navigation. Reopening a form checks the visible controls again. It cannot establish server persistence, legal eligibility or application completeness. Live portal compatibility and independent review are unverified. No account creation, client invitations from the extension, signatures, fees, uploads or submission.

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

1. Extract the package into a permanent folder. In Chrome, disable older copies in `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select **Portal-Copilot**, the folder containing `manifest.json`. Check **Entry check** and **0.11.1**. Unpacked folders require manual updates.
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
