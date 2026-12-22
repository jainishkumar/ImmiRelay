# Publish Portal Copilot

Keep the RCIC kit, PDF, website and GitHub downloads on the same approved version. The intake has a separate version. Preserve the stable URLs for old bookmarks.

- [Current RCIC kit](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot.zip)
- [Current PDF field guide](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot-Field-Guide.pdf)
- [Illustrated setup](https://jainishkumar.github.io/ImmiRelay/install.html)
- [Public checksums](https://jainishkumar.github.io/ImmiRelay/SHA256SUMS.txt)

## Website changes

Use the templates in `website/` and the single header and footer in `website/render.py`. Run `python build.py` from the repository root. The two interactive views receive the same navigation after the offline downloads have been packaged. Check that design-only releases keep the published ZIP and PDF digests unchanged. Run `python tests/publication.py` and `python tests/hosted.py` to check the generated pages, all download targets, responsive layout and logo dimensions.

## Prepare the release

1. Start from current main. Read `release/current.json` for the kit and intake versions. Change the extension version in that record, the Chrome manifest, display strings, diagnostics and installed tests. For changes to the client intake, update its version in the record and in `web/app.js`. The build uses the intake sources for shared files.
2. Update the illustrated guide and save it as `docs/Portal-Copilot-Field-Guide.pdf`. Check the version, all links and the checklist. Record its SHA-256 in the release record. Refresh the screenshots with locally generated examples only.
3. Update the homepage, install guide, practice page source, case review, privacy notice, README, ENTRY-CHECK, SECURITY, change log, intake instructions and the two files under `release/`. Update supported fields, limits and the status of live verification accurately. Preserve historical test dates. Do not include client data or account captures.
4. Install the isolated build dependencies listed in README. Run `python build.py --verification ../operator.zip` to make an extension-only ZIP for testing. Compare the file list and manifest permissions against the prior version. Test in a disposable profile using the offline suites. After verifying the artifact, record its SHA-256 in the release record and `release/TEST-RESULTS.txt`.
5. Run `python build.py` to produce matching versioned and stable ZIPs, the standalone PDF, offline practice page, intake downloads and checksums. Files inside the full kit are explicitly enumerated. Keep the current PDF and its in-kit copy identical. Retain existing pinned links when publishing subsequent versions.
6. Run `python tests/publication.py`, `python tests/hosted.py`, `python tests/verify_bridge.py` and the remaining tests listed in README. Include generated files in the same release commit. CI checks the public package, install, matching and approval flow on intercepted pages. The tests cannot confirm saved live government values or independent security assessment.
7. Publish that commit to GitHub and the Pages source together. Verify the public homepage, installation page, direct ZIP and guide after deployment. Compare each downloaded file with the checksums and confirm the extension version after extraction. Document any remaining deployment or verification gap.

Rollback by publishing a reviewed prior release set together. Unpacked Chrome installations require a manual switch to the desired folder. Do not replace individual kit files in a user’s installed directory.

## Confirm the live downloads

[Verify published ImmiRelay files](https://github.com/jainishkumar/ImmiRelay/actions/workflows/public-downloads.yml) runs when public files change on main. It reads the public homepage, five other pages, wordmarks, ZIPs, guides and checksum file, then compares them with the checked-out commit. It never installs or runs the downloads. An outstanding difference is reported by filename. Inspect the Pages deployment and run the check again after any cache delay.

## Client deployment

Keep the versioned invitation page for each released intake under docs and inside the matching kit. In the next release update the pinned template path in web/workspace.js and the tests. Keep prior invitation pages available for existing signed links unless retired for security reasons. Never add invitations, returns, drafts, master keys, recovery codes or profiles to Git. Run the browser invitation suite, the key and household checks, the installed extension test and the published download check on each release.
