"""RFC 9162 Merkle Tree Hash framing for FolioMark version snapshots."""
import hashlib
import json


def _sha(value):
    return hashlib.sha256(value).digest()


def _leaf(row):
    body = json.dumps(['foliomark.version.v1', row['doc_id'], row['number'], row['bytes'], row['digest']], separators=(',', ':')).encode('ascii')
    return _sha(b'\x00' + body)


class Tree:
    def __init__(self, records):
        self.records = records
        self._leaves = [_leaf(row) for row in records]
        self._cache = {}

    @staticmethod
    def split(count):
        return 1 << ((count - 1).bit_length() - 1)

    def _root(self, start, count):
        if count == 0:
            return _sha(b'')
        if count == 1:
            return self._leaves[start]
        key = (start, count)
        if key not in self._cache:
            n = self.split(count)
            self._cache[key] = _sha(b'\x01' + self._root(start, n) + self._root(start+n, count-n))
        return self._cache[key]

    def checkpoint(self):
        return {'format': 'foliomark.checkpoint.v1', 'hash_algorithm': 'SHA-256',
                'tree_size': len(self.records), 'root': self._root(0, len(self.records)).hex()}

    def _path(self, start, count, index):
        if count == 1:
            return []
        n = self.split(count)
        if index < n:
            return self._path(start, n, index) + [self._root(start+n, count-n).hex()]
        return self._path(start+n, count-n, index-n) + [self._root(start, n).hex()]

    def proof(self, doc_id, version):
        for index, row in enumerate(self.records):
            if (row['doc_id'], row['number']) == (doc_id, version):
                return {'format': 'foliomark.inclusion.v1', 'leaf_index': index,
                        'record': {'document_id': doc_id, 'version': version, 'bytes': row['bytes'], 'sha256': row['digest']},
                        'checkpoint': self.checkpoint(), 'path': self._path(0, len(self.records), index)}
        return None
