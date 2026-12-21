import hashlib
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone

from . import DEMO, SAMPLES

SCHEMA = '''
CREATE TABLE IF NOT EXISTS documents (
 id INTEGER PRIMARY KEY, title TEXT NOT NULL, owner TEXT NOT NULL,
 level TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS versions (
 id INTEGER PRIMARY KEY, doc_id INTEGER NOT NULL REFERENCES documents(id),
 number INTEGER NOT NULL, filename TEXT NOT NULL, bytes INTEGER NOT NULL,
 digest TEXT NOT NULL, created TEXT NOT NULL, reviewed TEXT, note TEXT,
 UNIQUE(doc_id, number), UNIQUE(doc_id, digest));
CREATE TABLE IF NOT EXISTS events (
 id INTEGER PRIMARY KEY, action TEXT NOT NULL, doc_id INTEGER NOT NULL REFERENCES documents(id),
 version INTEGER NOT NULL, created TEXT NOT NULL);
'''

def now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')

@contextmanager
def connect(path):
    db = sqlite3.connect(path, timeout=8)
    try:
        db.row_factory = sqlite3.Row
        db.execute('PRAGMA foreign_keys = ON')
        yield db
        db.commit()
    except BaseException:
        db.rollback()
        raise
    finally:
        db.close()

def log(db, action, doc_id, version):
    db.execute('INSERT INTO events(action,doc_id,version,created) VALUES(?,?,?,?)', (action, doc_id, version, now()))

def add(db, title, owner, level, filename, size, digest, doc_id=None):
    if doc_id is None:
        doc_id = db.execute('INSERT INTO documents(title,owner,level,created) VALUES(?,?,?,?)', (title, owner, level, now())).lastrowid
    version = db.execute('SELECT COALESCE(MAX(number),0)+1 FROM versions WHERE doc_id=?',(doc_id,)).fetchone()[0]
    db.execute('INSERT INTO versions(doc_id,number,filename,bytes,digest,created) VALUES(?,?,?,?,?,?)', (doc_id, version, filename, size, digest, now()))
    log(db, 'Registered' if version == 1 else 'Version added', doc_id, version)
    return doc_id, version

def initialize(path, seed):
    with connect(path) as db:
        db.executescript(SCHEMA)
        if seed:
            db.execute('BEGIN IMMEDIATE')
            if db.execute('SELECT COUNT(*) FROM documents').fetchone()[0]:
                return
            for title, owner, level, filename, reviewed in DEMO:
                data = (SAMPLES / filename).read_bytes()
                doc_id, _ = add(db, title, owner, level, filename, len(data), hashlib.sha256(data).hexdigest())
                if reviewed:
                    db.execute('UPDATE versions SET reviewed=?, note=? WHERE doc_id=?', (now(), 'Synthetic pilot sample reviewed.', doc_id))
                    log(db, 'Review completed', doc_id, 1)

LATEST = '''SELECT d.id,d.title,d.owner,d.level,v.number,v.filename,v.bytes,v.digest,v.created,v.reviewed,v.note
 FROM documents d JOIN versions v ON v.id=(SELECT id FROM versions WHERE doc_id=d.id ORDER BY number DESC LIMIT 1)'''
