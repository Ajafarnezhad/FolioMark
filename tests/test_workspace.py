import sqlite3
import unittest
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

from foliomark.app import create_app
from foliomark.workspace import WorkspaceError, doctor, snapshot


class WorkspaceOperationsTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.source = self.root / 'source #.sqlite3'
        self.client = create_app(self.source, demo=True).test_client()

    def test_round_trip_preserves_evidence_and_activity(self):
        before = self.client.get('/exports/checkpoint.json').json
        activity = self.client.get('/exports/activity.json').json
        backup, restored = (self.root / name for name in ('backup.sqlite3', 'restored.sqlite3'))
        status = doctor(self.source)
        self.assertEqual(status['documents'], 5)
        self.assertEqual(snapshot(self.source, backup), status)
        self.assertEqual(snapshot(backup, restored), status)
        client = create_app(restored).test_client()
        self.assertEqual(client.get('/exports/checkpoint.json').json, before)
        self.assertEqual(client.get('/exports/activity.json').json, activity)

    def test_keeps_committed_wal_pages_in_standalone_backup(self):
        backup = self.root / 'backup.sqlite3'
        with closing(sqlite3.connect(self.source)) as db:
            db.execute('PRAGMA journal_mode=WAL').fetchone()
            db.execute('PRAGMA wal_autocheckpoint=0')
            db.execute("UPDATE documents SET title='Committed edit' WHERE id=1")
            db.commit()
            db.execute("UPDATE documents SET title='Uncommitted edit' WHERE id=1")
            snapshot(self.source, backup)
        self.assertFalse(Path(f'{backup}-wal').exists())
        self.assertEqual(create_app(backup).test_client().get('/api/documents/1').json['document']['title'], 'Committed edit')

    def test_never_replaces_an_existing_destination(self):
        target = self.root / 'backup.sqlite3'
        target.write_bytes(b'keep me')
        with self.assertRaises(FileExistsError):
            snapshot(self.source, target)
        self.assertEqual(target.read_bytes(), b'keep me')

    def test_failed_source_does_not_publish_partial_copy(self):
        source = self.root / 'not-foliomark.sqlite3'
        target = self.root / 'backup.sqlite3'
        sqlite3.connect(source).close()
        with self.assertRaises(WorkspaceError):
            snapshot(source, target)
        self.assertFalse(target.exists())
        self.assertEqual(list(self.root.glob('.foliomark-*')), [])
        missing = self.root / 'missing.sqlite3'
        with self.assertRaises(WorkspaceError):
            doctor(missing)
        self.assertFalse(missing.exists())

    def test_doctor_rejects_dangling_foreign_key(self):
        with closing(sqlite3.connect(self.source)) as db:
            db.execute("INSERT INTO events(action, doc_id, version, created) VALUES ('test', 9999, 1, 'test')")
            db.commit()
        with self.assertRaisesRegex(WorkspaceError, 'foreign-key'):
            doctor(self.source)


if __name__ == '__main__':
    unittest.main()
