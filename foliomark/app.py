import argparse
import csv
import io
import re
from pathlib import Path

from waitress import serve

from flask import Flask, abort, jsonify, render_template, request, send_from_directory, Response

from . import DEMO, LEVELS, SAMPLES, __version__
from .merkle import Tree
from .storage import LATEST, add, connect, initialize, log, now

NAV = {'overview':'Overview','library':'Document library','verify':'Verify a file','proofs':'Proof center','reviews':'Review queue','activity':'Activity log','reports':'Reports'}
DIGEST = re.compile(r'[a-f0-9]{64}', re.ASCII)
FILE_LIMIT = 25 * 1024 * 1024


def text(data, key, limit, minimum=1):
    value = data.get(key)
    if not isinstance(value, str) or not minimum <= len(value.strip()) <= limit or any(ord(c) < 32 for c in value):
        abort(400, f'{key.capitalize()} must be {minimum}–{limit} characters, without control characters.')
    return value.strip()


def integer(data, key, minimum, maximum):
    value = data.get(key)
    if type(value) is not int or not minimum <= value <= maximum:
        abort(400, f'Invalid {key}.')
    return value


def payload():
    if not request.is_json:
        abort(415, 'Send JSON.')
    origin = request.headers.get('Origin')
    if origin and origin != request.host_url.rstrip('/'):
        abort(403, 'Cross-origin writes are not allowed.')
    data = request.get_json()
    if not isinstance(data, dict):
        abort(400, 'Expected a JSON object.')
    return data


def fingerprint(data):
    value = data.get('digest')
    if not isinstance(value, str) or not DIGEST.fullmatch(value):
        abort(400, 'Invalid SHA-256 fingerprint.')
    return value


def create_app(db_path, demo=False):
    app = Flask(__name__)
    app.config.update(MAX_CONTENT_LENGTH=16*1024, TRUSTED_HOSTS=['localhost','127.0.0.1','[::1]'])
    path = Path(db_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    initialize(path, demo)

    @app.after_request
    def response_headers(response):
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['Referrer-Policy'] = 'no-referrer'
        response.headers['Cache-Control'] = 'no-store'
        response.headers['Content-Security-Policy'] = "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
        return response

    @app.errorhandler(400)
    @app.errorhandler(403)
    @app.errorhandler(404)
    @app.errorhandler(409)
    @app.errorhandler(413)
    @app.errorhandler(415)
    def errors(error):
        return jsonify(error=error.description), error.code

    @app.get('/')
    @app.get('/<page>')
    def dashboard(page='overview'):
        if page not in NAV:
            abort(404)
        with connect(path) as db:
            rows = db.execute(LATEST+' ORDER BY d.id DESC').fetchall()
            activity = db.execute('SELECT e.*,d.title FROM events e JOIN documents d ON d.id=e.doc_id ORDER BY e.id DESC LIMIT 80').fetchall()
            versions = db.execute('SELECT COUNT(*) FROM versions').fetchone()[0]
        counts = {level:sum(r['level']==level for r in rows) for level in LEVELS}
        reviewed = sum(bool(r['reviewed']) for r in rows)
        return render_template('app.html', page=page, nav=NAV, rows=rows, activity=activity, counts=counts,
                               reviewed=reviewed, pending=len(rows)-reviewed, versions=versions, demo=demo, release=__version__)

    @app.get('/api/health')
    def health():
        return jsonify(status='ok', mode='demo' if demo else 'workspace')

    @app.post('/api/documents')
    def register():
        data = payload()
        digest = fingerprint(data)
        filename = text(data,'filename',180)
        if '/' in filename or '\\' in filename:
            abort(400, 'Send a filename, not a path.')
        size = integer(data,'size',1,FILE_LIMIT)
        with connect(path) as db:
            db.execute('BEGIN IMMEDIATE')
            if data.get('doc_id') is not None:
                doc_id = integer(data,'doc_id',1,2147483647)
                if not db.execute('SELECT id FROM documents WHERE id=?',(doc_id,)).fetchone():
                    abort(404,'Document not found.')
                if db.execute('SELECT 1 FROM versions WHERE doc_id=? AND digest=?',(doc_id,digest)).fetchone():
                    abort(409,'These bytes are already registered on this document.')
                doc_id, version = add(db,None,None,None,filename,size,digest,doc_id)
            else:
                level = data.get('level')
                if level not in LEVELS:
                    abort(400,'Choose a classification.')
                doc_id, version = add(db,text(data,'title',100),text(data,'owner',60),level,filename,size,digest)
        return jsonify(id=doc_id, version=version), 201

    @app.get('/api/documents/<int:doc_id>')
    def detail(doc_id):
        with connect(path) as db:
            doc = db.execute('SELECT * FROM documents WHERE id=?',(doc_id,)).fetchone()
            if not doc:
                abort(404,'Document not found.')
            versions = db.execute('SELECT number,filename,bytes,digest,created,reviewed,note FROM versions WHERE doc_id=? ORDER BY number DESC',(doc_id,)).fetchall()
        return jsonify(document=dict(doc), versions=[dict(r) for r in versions])

    @app.post('/api/documents/<int:doc_id>/review')
    def review(doc_id):
        data = payload()
        number = integer(data,'version',1,2147483647)
        note = text(data,'note',300)
        with connect(path) as db:
            db.execute('BEGIN IMMEDIATE')
            v = db.execute('SELECT id,number,reviewed FROM versions WHERE doc_id=? ORDER BY number DESC LIMIT 1',(doc_id,)).fetchone()
            if not v:
                abort(404,'Document not found.')
            if v['number'] != number or v['reviewed']:
                abort(409,'This version is no longer awaiting review. Refresh and try again.')
            db.execute('UPDATE versions SET reviewed=?,note=? WHERE id=?',(now(),note,v['id']))
            log(db,'Review completed',doc_id,number)
        return jsonify(status='reviewed')

    def version_tree():
        with connect(path) as db:
            return Tree(db.execute('SELECT doc_id,number,bytes,digest FROM versions ORDER BY id').fetchall())

    def download_json(body, name):
        result = jsonify(body)
        result.headers['Content-Disposition'] = f'attachment; filename={name}'
        return result

    @app.get('/exports/checkpoint.json')
    def checkpoint_export():
        return download_json(version_tree().checkpoint(), 'foliomark-checkpoint.json')

    @app.get('/exports/inclusion/<int:doc_id>/<int:number>.json')
    def inclusion_export(doc_id, number):
        proof = version_tree().proof(doc_id, number)
        if proof is None:
            abort(404, 'Version not found.')
        return download_json(proof, f'foliomark-inclusion-{doc_id}-v{number}.json')

    @app.get('/exports/baseline/<int:doc_id>/<int:number>.json')
    def baseline_export(doc_id, number):
        with connect(path) as db:
            v = db.execute('SELECT filename, bytes, digest, created FROM versions WHERE doc_id=? AND number=?', (doc_id, number)).fetchone()
        if not v:
            abort(404, 'Version not found.')
        result = jsonify(format='foliomark.baseline.v1', document_id=doc_id, version=number,
                         hash_algorithm='SHA-256', sha256=v['digest'], filename=v['filename'],
                         bytes=v['bytes'], registered_utc=v['created'])
        result.headers['Content-Disposition'] = f'attachment; filename=foliomark-baseline-{doc_id}-v{number}.json'
        return result

    @app.get('/exports/inventory.csv')
    def inventory():
        with connect(path) as db:
            rows = db.execute(LATEST+' ORDER BY d.id').fetchall()
        stream = io.StringIO()
        writer = csv.writer(stream)
        writer.writerow(('id','title','owner','classification','version','file_name','bytes','sha256','registered_utc','reviewed_utc'))
        for r in rows:
            writer.writerow([("'"+x if isinstance(x,str) and x.lstrip().startswith(('=','+','-','@')) else x) for x in tuple(r)[:-1]])
        return Response('\ufeff'+stream.getvalue(), mimetype='text/csv', headers={'Content-Disposition':'attachment; filename=foliomark-inventory.csv'})

    @app.get('/exports/activity.json')
    def event_export():
        with connect(path) as db:
            events = db.execute('SELECT e.*,d.title FROM events e JOIN documents d ON d.id=e.doc_id ORDER BY e.id').fetchall()
        result = jsonify(format='foliomark.activity.v1', events=[dict(r) for r in events])
        result.headers['Content-Disposition'] = 'attachment; filename=foliomark-activity.json'
        return result

    @app.get('/samples/<name>')
    def sample(name):
        if name not in {r[3] for r in DEMO}:
            abort(404)
        return send_from_directory(SAMPLES,name,as_attachment=True)

    return app


def main():
    parser = argparse.ArgumentParser(description='FolioMark local document workspace')
    parser.add_argument('--version', action='version', version=f'FolioMark {__version__}')
    parser.add_argument('--demo',action='store_true',help='Seed fictional documents in a separate demo database')
    parser.add_argument('--db',type=Path,help='Override the default SQLite database')
    parser.add_argument('--port',type=int,default=8080)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error('--port must be between 1 and 65535')
    default = Path.home()/'.foliomark'/('demo.sqlite3' if args.demo else 'workspace.sqlite3')
    serve(create_app(args.db or default, args.demo), host='127.0.0.1', port=args.port,
          threads=4, max_request_body_size=16 * 1024)


if __name__ == '__main__':
    main()
