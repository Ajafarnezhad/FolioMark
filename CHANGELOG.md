# Changelog

## 1.3.0

- Serve the local workspace with Waitress, bound to `127.0.0.1`.
- Add `foliomark-data doctor`, `backup`, and `restore`. Backups contain committed state, validate before publication, and never overwrite an existing destination.
- Add recovery tests, source/wheel build checks, GitHub issue forms, dependency updates, and a release checklist.
- Preserve existing database and export formats. The Python distribution is now `foliomark-workspace`; use a fresh virtual environment when upgrading, then point to the same database via `--db`.

## 1.2.0

- Add a responsive Proof Center, SHA-256 Merkle inclusion proofs, ML-DSA-65 checkpoint signatures, and an experimental offline proof of key control.

## 1.1.0

- Introduce baseline exports and optional offline ML-DSA-65 baseline signatures.
