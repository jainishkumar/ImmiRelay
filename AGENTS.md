# ImmiRelay release maintenance

When the owner asks for a Portal Copilot release, keep the website and GitHub downloads in sync in the same change. Follow [RELEASING.md](RELEASING.md). Update the kit, PDF, guide pages, release notes, version labels, stable download URLs and checksums together. Run the publication and browser checks and verify the deployed files. Report any remaining gaps.

Edit the public views under `website/`. Use the shared header, footer, brand sources, download links and release record for all pages. Run `python build.py` and verify the layout and interactive controls using `tests/hosted.py`. Preserve previously released ZIP and PDF bytes on presentation-only changes.

Use synthetic examples in tests and documentation. Keep live compatibility and independent security assessment claims limited to verified evidence.
