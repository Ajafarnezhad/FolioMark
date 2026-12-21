# Contributing

Use a fictional sample or a disposable demo database to reproduce issues. Never commit local databases, exports containing real metadata, credentials, or private keys. Before contributing code, confirm the licensing status described in [docs/LICENSING.md](docs/LICENSING.md).

1. Create a branch for one change and follow the development setup in [README.md](README.md#develop-and-verify).
2. Cover behavior changes with a focused test. Run the Python suite; also run the browser and offline proof suites when you change routes, UI, export formats, or proof tooling.
3. In the pull request, explain user impact, provide test evidence, and include desktop/mobile screenshots when applicable.

For changes to serialization or trust decisions, document compatibility with existing exports and update the relevant trust-boundary guide. Do not silently repurpose a versioned format.
