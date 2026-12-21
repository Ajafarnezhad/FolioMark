# Operations and recovery

Run FolioMark on a trusted single-user device. `foliomark --demo` uses fictional data and a separate database by default. For a regular workspace, make scheduled copies to a restricted directory on the local machine or an encrypted external volume; scheduling and encryption are outside FolioMark.

| Command | Result |
| --- | --- |
| `foliomark-data doctor SOURCE` | Read-only SQLite structure and foreign-key checks; prints JSON counts. |
| `foliomark-data backup SOURCE DESTINATION` | Makes a consistent snapshot of committed state, even if the app is running. |
| `foliomark-data restore BACKUP NEW_WORKSPACE` | Verifies a backup and materializes a new workspace without touching the original. |

If the entry point is not on PATH, use `python -m foliomark.workspace` from the installed environment. The destination directory must already exist and support hard links (such as NTFS, APFS, or ext4); the tool does not fall back to a non-atomic copy. If a Drive is incompatible, create the snapshot on a supported filesystem first and copy the completed file separately. The snapshot keeps the document/version IDs, review notes, activity, and Merkle checkpoint. It does not contain original files or keys from another directory. It is not an encrypted or self-authenticating bundle.

## Recovery drill

Restore to a fresh path, start `foliomark --db PATH --port 8081`, and check a known document and its versions. Compare the restored checkpoint against the trusted checkpoint for that same backup. Stop both processes before making any manual file swaps. Keep the original database until recovery is validated. If the database is busy, reduce concurrent activity and retry rather than manually copying the SQLite file.

## Upgrade from 1.2

Back up the database first. Install into a fresh virtual environment to avoid the historical package sharing the same `foliomark` command name. Start the new version with `--db` pointed to the previous workspace or to the restored backup for a rehearsal. Export formats are unchanged.
