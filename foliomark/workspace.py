"""Offline SQLite health checks and consistent, non-overwriting snapshots."""
import argparse
import json
import os
import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path


class WorkspaceError(ValueError):
    """Raised when a file is not a healthy FolioMark workspace."""


def _readonly(path):
    if not path.is_file():
        raise WorkspaceError('Source must be an existing SQLite file.')
    return sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True, timeout=8)


def _inspect(db):
    if db.execute('PRAGMA quick_check').fetchall() != [('ok',)]:
        raise WorkspaceError('SQLite quick_check did not pass.')
    if db.execute('PRAGMA foreign_key_check').fetchone() is not None:
        raise WorkspaceError('SQLite foreign-key validation did not pass.')
    tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    required = ('documents', 'versions', 'events')
    if not set(required).issubset(tables):
        raise WorkspaceError('Missing required FolioMark tables.')
    return {'status': 'ok', **{name: db.execute(f'SELECT count(*) FROM {name}').fetchone()[0] for name in required}}


def doctor(path):
    """Check an existing workspace without creating or changing it."""
    with closing(_readonly(Path(path))) as db:
        db.execute('BEGIN')
        return _inspect(db)


def snapshot(source, destination):
    """Copy committed state with SQLite backup, publishing only after validation."""
    source, target = Path(source), Path(destination)
    if os.path.lexists(target):
        raise FileExistsError('Destination already exists; choose a new file.')
    if not target.parent.is_dir():
        raise WorkspaceError('Destination parent directory must already exist.')
    with closing(_readonly(source)) as original:
        fd, name = tempfile.mkstemp(prefix='.foliomark-', suffix='.sqlite3', dir=target.parent)
        os.close(fd)
        temp = Path(name)
        try:
            with closing(sqlite3.connect(temp)) as copy:
                original.backup(copy)
                copy.execute('PRAGMA journal_mode=DELETE').fetchone()
                result = _inspect(copy)
            with temp.open('rb+') as handle:
                os.fsync(handle.fileno())
            # A hard link in the same directory publishes atomically and never overwrites.
            os.link(temp, target)
            return result
        finally:
            for suffix in ('', '-wal', '-shm', '-journal'):
                Path(f'{temp}{suffix}').unlink(missing_ok=True)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    check = commands.add_parser('doctor', help='Check a workspace without writing to it')
    check.add_argument('source', type=Path)
    for command, help_text in (
        ('backup', 'Back up a running or stopped workspace to a new path'),
        ('restore', 'Restore a backup to a new workspace path'),
    ):
        action = commands.add_parser(command, help=help_text)
        action.add_argument('source', type=Path)
        action.add_argument('destination', type=Path)
    args = parser.parse_args(argv)
    try:
        result = doctor(args.source) if args.command == 'doctor' else snapshot(args.source, args.destination)
    except (OSError, sqlite3.Error, WorkspaceError) as error:
        parser.exit(1, f'foliomark-data: {error}\n')
    print(json.dumps(result, sort_keys=True))


if __name__ == '__main__':
    main()
