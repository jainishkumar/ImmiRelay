# Contributing to ImmiRelay

Start with a public issue describing a reproducible problem or a specific training need. Use only invented examples. Never attach client documents, screenshots of official accounts, government identifiers, credentials, encrypted case files or passwords. Follow [SECURITY.md](SECURITY.md) for sensitive findings.

1. Use a focused branch and keep unrelated edits out of the pull request.
2. Edit public presentation in `website/` and shared application code in `web/`. The build overwrites the matching files in `extension/`.
3. Run `python build.py` and the [test commands](README.md#development). Include regenerated bundles for distribution changes. Follow [RELEASING.md](RELEASING.md) and run `python tests/publication.py` before publishing.
4. Verify the website, extracted intake and side panel using example cases. Describe expected behavior, actual results, browsers tested and any limits.
5. Explain any new permissions, network access or changes to storage, files, data retention or the case format. Avoid silent migrations and unreviewed government-site actions.

The maintainer reviews changes before merging. Keep website and README claims consistent with tested behavior.
