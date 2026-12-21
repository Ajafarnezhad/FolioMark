# Security policy

FolioMark is supported as a **localhost-only, single-user** workspace. The latest tagged release is the supported version once this repository goes public. Do not forward its port, run it on an untrusted multi-user machine, or use the experimental proof-of-key-control tool with production credentials.

## Report a concern

If the GitHub repository offers **Security → Report a vulnerability**, use that private form. Otherwise ask for a private reporting channel without posting technical details. Include the affected version, platform, observable impact, and non-sensitive diagnostics. Do not post real documents, exports, databases, credentials, or private keys.

## Data and trust boundaries

Original file bytes are hashed locally in the browser. Titles, filenames, classifications, review notes, and fingerprints are stored in SQLite and may be sensitive. Backups and exports are not encrypted by FolioMark. Checkpoints and baselines need independent trust; a valid proof or signature does not establish the author’s real-world identity, legal approval, or completeness of a log. The proof-of-key-control module is experimental and not independently audited.
