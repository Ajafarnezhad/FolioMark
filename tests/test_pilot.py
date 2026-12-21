from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib
import unittest

from foliomark.app import create_app
from foliomark import SAMPLES


class PilotTests(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / 'pilot.sqlite3'
        self.client = create_app(self.path).test_client()
        self.doc = dict(title='=Synthetic contract',owner='Legal',level='Internal',filename='test.txt',size=4,digest=hashlib.sha256(b'test').hexdigest())

    def test_navigation_and_headers(self):
        for page in ('','library','verify','reviews','activity','reports'):
            response = self.client.get('/'+page)
            self.assertEqual(response.status_code,200)
            self.assertIn('frame-ancestors', response.headers['Content-Security-Policy'])
        self.assertEqual(self.client.get('/api/health').json['mode'],'workspace')
        self.assertEqual(self.client.get('/',headers={'Host':'example.net'}).status_code,400)

    def test_register_review_version_and_persistence(self):
        response = self.client.post('/api/documents',json=self.doc)
        self.assertEqual(response.status_code,201)
        self.assertEqual(response.json,{'id':1,'version':1})
        self.assertEqual(self.client.post('/api/documents/1/review',json={'version':1,'note':'Approved locally.'}).status_code,200)
        self.assertEqual(self.client.post('/api/documents/1/review',json={'version':1,'note':'Second attempt.'}).status_code,409)
        self.assertEqual(self.client.post('/api/documents',json=dict(self.doc,doc_id=1)).status_code,409)
        changed = dict(self.doc,doc_id=1,digest=hashlib.sha256(b'next').hexdigest())
        self.assertEqual(self.client.post('/api/documents',json=changed).json['version'],2)
        self.assertEqual(self.client.post('/api/documents/1/review',json={'version':1,'note':'Stale review.'}).status_code,409)
        records = create_app(self.path).test_client().get('/api/documents/1').json['versions']
        self.assertEqual([v['number'] for v in records],[2,1])
        self.assertIsNone(records[0]['reviewed'])
        self.assertIn('Approved locally.',records[1]['note'])

    def test_payload_validation(self):
        for wrong in ({'title':' '},{'digest':'bad'},{'level':'Unknown'},{'size':True},{'size':0},{'filename':'other/file'},{'filename':'a\\b'}):
            self.assertEqual(self.client.post('/api/documents',json=dict(self.doc,**wrong)).status_code,400)
        self.assertEqual(self.client.post('/api/documents',json=dict(self.doc,doc_id=22)).status_code,404)
        self.assertEqual(self.client.post('/api/documents',json=self.doc,headers={'Origin':'http://other.example'}).status_code,403)
        self.assertEqual(self.client.post('/api/documents',data='raw').status_code,415)
        self.assertEqual(self.client.post('/api/documents',json={'tooBig':'x'*17000}).status_code,413)

    def test_baseline_export(self):
        self.client.post('/api/documents', json=self.doc)
        response = self.client.get('/exports/baseline/1/1.json')
        self.assertEqual(response.status_code, 200)
        self.assertIn('foliomark-baseline-1-v1.json', response.headers['Content-Disposition'])
        self.assertEqual(response.json['sha256'], self.doc['digest'])
        self.assertEqual(response.json['bytes'], self.doc['size'])
        self.assertEqual(response.json['format'], 'foliomark.baseline.v1')
        self.assertEqual(self.client.get('/exports/baseline/1/2.json').status_code, 404)

    def test_exports(self):
        self.client.post('/api/documents',json=self.doc)
        csv = self.client.get('/exports/inventory.csv')
        self.assertIn('attachment',csv.headers['Content-Disposition'])
        self.assertIn("'=Synthetic contract",csv.get_data(as_text=True))
        activity = self.client.get('/exports/activity.json').json
        self.assertEqual(activity['events'][0]['action'],'Registered')
        self.assertNotIn('digest',activity['events'][0])

    def test_demo_seed_and_actual_bytes(self):
        demo = create_app(self.path,demo=True).test_client()
        data = demo.get('/samples/partner-agreement.txt')
        self.addCleanup(data.close)
        self.assertEqual(data.data,(SAMPLES/'partner-agreement.txt').read_bytes())
        self.assertEqual(demo.get('/api/documents/1').json['versions'][0]['digest'],hashlib.sha256(data.data).hexdigest())
        self.assertEqual(create_app(self.path,demo=True).test_client().get('/api/documents/6').status_code,404)


if __name__ == '__main__':
    unittest.main()
