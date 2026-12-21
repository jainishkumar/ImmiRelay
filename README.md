<picture>
<source media="(prefers-color-scheme: dark)" srcset="brand/ImmiRelay-Reverse.svg">
<img src="brand/ImmiRelay-Primary.svg" width="330" alt="ImmiRelay">
</picture>

[Open the free RCIC training site](https://jainishkumar.github.io/ImmiRelay/) · [Download the offline tool](https://jainishkumar.github.io/ImmiRelay/ImmiRelay.zip)

An independent, free intake and practice tool for Canadian immigration consultants. No subscription, login, server-side client database or affiliation with IRCC. Use fictional data only. No official filing, eligibility assessment or automated submission.

## Quick start

Open the sample on the website, or extract the ZIP and open ImmiRelay.html locally in Chrome. Select Load fictional demo, then Review & validate. Look for the missing July and August in Alex's timeline. Use the Practice portal to test six sample fields. Try changing the layout and introducing an unknown question.

The website uses a read-only fictional case. For editable intake, local case encryption or document exercises use the extracted offline version. Document ZIP downloads are unencrypted. Clear the clipboard and downloads separately. Do not use client data, government credentials or real identity documents.

## Portal Copilot

<img src="docs/portal-copilot.svg" alt="Portal Copilot toolbar icon" width="64">

Look for a mint R with a white forward arrow on navy in the Extensions menu. The Chrome listing reads **ImmiRelay | Portal Copilot**. Reload the unpacked extension after replacing its files.

The extension folder contains a developer build for practice. Review it first. In a dedicated Chrome test profile, go to chrome://extensions, enable Developer mode, select Load unpacked and choose extension. Pin the extension and click its icon. For the packaged build, [download Portal Copilot](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot.zip) and extract it first. Review [permissions and limitations](SECURITY.md). Use Demo or import an encrypted fictional case. Confirm the correct person before copying. Test only against practice fields. Remove the extension and disable Developer mode after testing.

## Build and verify

Run from the repository root with Python 3.12 and Node 22. Edit the shared web sources then run python build.py to regenerate docs and the extension assets. GitHub Pages uses main /docs. Set CHROME to a local Chromium executable. Python tests use Playwright and PyMuPDF.

    node tests/test_core.cjs
    python tests/hosted.py
    python matrix.py
    python tests/test_browser.py

Tests cover example scenarios, not the official completeness of all pathways. Do not include client details in issues or pull requests.
