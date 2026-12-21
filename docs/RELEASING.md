# Releasing FolioMark

## Before publishing

1. Use a private repository until the [licensing gate](LICENSING.md) is resolved. Check that no working database, secrets, private keys, real sample files, or private screenshots are staged.
2. Create a GitHub repository, enable branch protection/rulesets for `main`, make CI required, and enable private vulnerability reporting where available.
3. Set a concise description: `Local-first document versioning and verification. Files stay on your device.` Suggested topics: `local-first`, `document-versioning`, `file-integrity`, `merkle-tree`, `sqlite`, `flask`, `post-quantum-cryptography`.
4. Review the README and screenshots on GitHub once the first push completes. Do not add claims of certification or production auditing.

## Cut a release

1. Update `foliomark/__init__.py`, the npm version/lockfile, and `CHANGELOG.md`. Run all checks in [README.md](../README.md#develop-and-verify).
2. Confirm the GitHub Actions jobs are green and inspect the Python package artifacts. Install the wheel in a clean environment and open the demo.
3. Tag the tested commit (for example `git tag -a v1.3.0 -m "FolioMark 1.3.0"`), push the tag, then create a GitHub Release with the tested assets and changelog. Do not upload to a package registry until the licensing gate is cleared and the namespace is verified.
