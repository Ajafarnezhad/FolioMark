# Architecture and data boundaries

```mermaid
flowchart LR
    A[Local file picker] --> B[Web Crypto SHA-256]
    B --> C{Register or compare?}
    C -->|Register: metadata only| D[Flask JSON API]
    D --> E[(SQLite: documents, versions, events)]
    E -->|Stored fingerprint| F[Browser comparison]
    C -->|Compare: computed fingerprint| F
    F --> G[Match or mismatch and unsigned receipt]
    E --> H[HTML library, review queue, and exports]
```

## API

- `GET /api/health`: readiness and mode.
- `POST /api/documents`: JSON `title`, `owner`, `level`, `filename`, `size`, `digest`; send `doc_id` to add a version to an existing record instead of creating one.
- `GET /api/documents/{id}`: metadata and immutable-through-UI version fingerprint history.
- `POST /api/documents/{id}/review`: JSON `version` and `note`; only the latest unreviewed version can move to reviewed. Duplicate/stale writes return `409`.
- `GET /exports/baseline/{id}/{version}.json`: export one registered version for optional offline ML-DSA-65 signing. The server neither holds keys nor signs receipts. See [post-quantum signing](POST-QUANTUM.md).
- `GET /exports/inventory.csv` and `GET /exports/activity.json`: local file downloads. Verification output is generated in the browser, not sent to the API or recorded in the activity log.

## Trust and storage

The browser computes a standard SHA-256 fingerprint of the raw bytes. At no point does the server accept upload bodies. Metadata such as title, filename, classification, team, digest and review note is stored in ordinary SQLite, with no additional at-rest encryption. The baseline metadata is not authenticated; anyone with local access to the UI/API/database can influence it. Matches are meaningful only relative to independently trusted baseline bytes. The activity log is written by the application, not cryptographically secured, and is not a compliance audit trail. Receipts contain metadata and are unsigned and timestamped with the browser clock.

The process binds to loopback; only local hostnames are accepted; there are no external APIs, analytics, fonts, or CDNs. Do not use a reverse proxy or tunnel to expose the pilot. The UI intentionally does not include record deletion, policy automation, network deployment, or identity management. For a pilot reset, stop the process and move the correctly identified database to a protected backup location. Retain backups and exports only as long as the pilot agreement permits.
