# FolioMark

**Know which document version you’re working with — without uploading the file.**

FolioMark is a single-user workspace for registering document fingerprints, verifying exact file versions, and recording human reviews. Files are hashed in your browser; SQLite stores the fingerprints and workflow metadata on your device. The demo uses fictional data. No account, API key, or frontend build is required.

[Quick start](#quick-start) · [Proof Center](#proof-center) · [Back up your workspace](#back-up-your-workspace) · [Architecture](docs/ARCHITECTURE.md) · [راهنمای فارسی](docs/README.fa.md)

![FolioMark workspace overview](docs/screenshots/01-overview.png)

## Quick start

Requires **Python 3.10+**. Open a terminal in the repository root.

**macOS / Linux**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install .
.venv/bin/foliomark --demo
```

**Windows PowerShell**

```powershell
py -3 -m venv .venv
.venv\Scripts\python.exe -m pip install .
.venv\Scripts\foliomark.exe --demo
```

Open <http://127.0.0.1:8080>. The server listens only on IPv4 loopback. Use `--port 8081` if the port is busy. Remove `--demo` to open your own workspace. The default paths are `~/.foliomark/demo.sqlite3` and `~/.foliomark/workspace.sqlite3`; use `--db PATH` to choose a different file. Keep demo and real data in distinct databases.

### Try a complete workflow

1. Open **Verify a file** and download the fictional partner agreement from the sidebar.
2. Select **Partner agreement → Version 1** and compare the sample. Modify a copy and compare again to see a mismatch.
3. Open **Document library → Partner agreement → Register next version** to register the changed copy.
4. Add a review in **Review queue**, then check **Activity log** or download an inventory from **Reports**.

## Proof Center

- **Merkle inclusion:** Export a SHA‑256 proof for any registered version. Verify it in the browser against an independently trusted checkpoint. It does not establish that a history is complete or current.
- **Post-quantum signatures:** Sign a baseline or checkpoint offline with ML‑DSA‑65. This requires Node.js 24.7+ and a trusted public key. Signatures neither encrypt files nor authenticate unsigned comparison receipts.
- **Experimental zero-knowledge proof:** A separate offline CLI demonstrates classical Schnorr/Ristretto255 proof of key possession in response to a verifier challenge. It does not prove file possession or private membership and is not audited for production use.

See the [Proof Center guide](docs/PROOF-CENTER.fa.md) and [offline signing guide](docs/POST-QUANTUM.md).

[![FolioMark Proof Center](docs/screenshots/07-proof-center.png)](docs/screenshots/07-proof-center.png)

## Back up your workspace

With the virtual environment active (or using its `foliomark-data` executable directly):

```text
foliomark-data doctor workspace.sqlite3
foliomark-data backup workspace.sqlite3 backup.sqlite3
foliomark-data restore backup.sqlite3 recovered.sqlite3
foliomark --db recovered.sqlite3
```

Substitute the actual workspace path. Backup uses SQLite’s online backup API, validates the copy, and never overwrites a destination. Restore creates a **new** workspace. Backups contain sensitive metadata, not source documents or private signing keys. See [operations and recovery](docs/OPERATIONS.md).

## Deployment boundary

FolioMark is intended for a trusted, single-user machine. It has no logins, RBAC, remote hosting support, or tamper-proof audit trail. A review records a local decision, not a verified identity. The server receives browser-reported fingerprints; it cannot independently certify bytes it never sees. Do not expose the local service to a public network. See [SECURITY.md](SECURITY.md).

## Develop and verify

```sh
python -m pip install -e .
python -m unittest discover -s tests -v
npm ci
npx playwright install chromium
```

In a second terminal, start a throwaway workspace: `foliomark --demo --db ./browser-check.sqlite3 --port 4574`. Then run `npm test` and `node --test scripts/pq.test.mjs scripts/proofs.test.mjs`. Browser tests write records; do not point them at real data. Run `npm run screenshots` to refresh the documented views.

```text
foliomark/   Flask routes, SQLite, Merkle snapshots, UI and synthetic samples
scripts/     Offline proof tools and Chromium checks
tests/       API and workspace recovery tests
docs/        Trust boundaries, operations, screenshots and Persian guides
.github/     CI, package artifacts, dependency updates and issue forms
```

[Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Release checklist](docs/RELEASING.md) · [راهنمای انتشار در گیت‌هاب](docs/GITHUB.fa.md) · [Licensing status](docs/LICENSING.md)
