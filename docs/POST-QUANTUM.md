# Post-quantum baseline signing

FolioMark 1.2 uses the native Node.js implementation of ML-DSA-65 (NIST FIPS 204) to sign an exported version baseline. The normal dashboard still works without Node.js; use an up-to-date official Node.js 24 LTS (at least 24.7) for the offline CLI. No npm packages are needed for these commands. For Merkle proofs, signed checkpoints and zero-knowledge key control, see the [Proof Center guide](PROOF-CENTER.fa.md).

1. In **Verify a file**, choose a registered document and version. Click **Download baseline for signing**. For the demo, choose *Partner agreement*, version 1, and download `partner-agreement.txt` from the same panel.
2. Move the baseline to a trusted signing machine. Confirm that the export and the reference file represent the version you intend to endorse before signing. For demo purposes only, you can use the same machine.
3. From the extracted project folder (adjust filenames/paths), run:

```text
node scripts/pq.mjs keygen pq-keys
node scripts/pq.mjs sign pq-keys/private.pem foliomark-baseline-1-v1.json signed-baseline.json
node scripts/pq.mjs verify pq-keys/public.pem signed-baseline.json partner-agreement.txt
```

`keygen` requires a new directory. `sign` will not overwrite an existing output. Distribute only the signed baseline and the public key. Recipients must obtain the public key through a trusted channel or compare its SHA-256 fingerprint (`node scripts/pq.mjs fingerprint PUBLIC.pem`) against one received independently. Do not treat a public key sent alongside an untrusted document as proof of identity. The generated private PEM is **not encrypted**; use a protected offline directory with appropriate user permissions (including Windows ACLs), and do not upload or commit it. Demo keys must not be reused for real work.

When a document is supplied, `verify` checks the signature against the trusted key and independently compares the document's SHA-256 and size with the signed baseline. Without a document, it checks only the signature. Errors, including a file mismatch, produce a nonzero exit status. The signed envelope contains the original baseline bytes encoded as Base64, not encrypted: filename, record ID, version, size, hash and the registry timestamp remain visible. The verifier checks the signature over the ASCII format tag `foliomark.signed-baseline.v1`, one NUL byte, then the exact decoded payload, using pure ML-DSA-65 via Node.js. `key_id` is SHA-256 of the public key's DER SubjectPublicKeyInfo. The timestamp comes from the local registry, not a trusted timestamp service.

**What the signature means:** The holder of the private key signed this baseline export. The signature does not attest to the author, an authenticated review, the accuracy of the original browser-reported registration, or the state of the rest of the database. It neither encrypts the file nor signs the browser's comparison receipt. Use trusted source files and verify them independently against the baseline. This is a pilot integration, not a claim of module validation or whole-system post-quantum security.
