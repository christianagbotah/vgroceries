import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch
spec=importlib.util.spec_from_file_location("offsite", Path(__file__).with_name("verify_offsite_backup.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class FakeRestic:
    def __init__(self, point, hashes, pin, existing=False, corrupt=False):
        self.point,self.hashes,self.pin,self.existing,self.corrupt=point,hashes,pin,existing,corrupt
        self.calls=[]
        self.snapshot="b"*64
    def run(self,*args):
        self.calls.append(args)
        if args[:2]==("cat","config"):return json.dumps({"id":self.pin}).encode()
        if args[0]=="snapshots":
            rows=[{"id":self.snapshot,"paths":[str(self.point)],"tags":[m.TAG,self.point.name,"sha256-"+self.hashes["database.dump"]]}] if self.existing else []
            return json.dumps(rows).encode()
        if args[0]=="backup":
            return (json.dumps({"message_type":"summary","snapshot_id":self.snapshot})+"\n").encode()
        if args[0]=="restore":
            dest=Path(args[args.index("--target")+1])/self.point.relative_to("/")
            dest.parent.mkdir(parents=True,exist_ok=True)
            shutil.copytree(self.point,dest)
            if self.corrupt:(dest/"database.dump").write_bytes(b"corrupt")
            return b""
        raise AssertionError(args)
class OffsiteTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name)
        self.uid=os.getuid();self.source=self.root/"points";self.source.mkdir(mode=0o700)
        self.point=self.source/"backup-20261130T000000Z";self.point.mkdir(mode=0o700)
        data=b"synthetic non-production recovery bytes"
        for n,v in {"database.dump":data,"SHA256SUMS":(hashlib.sha256(data).hexdigest()+"  database.dump\n").encode(),"restore-list.txt":b"synthetic list\n"}.items():
            p=self.point/n;p.write_bytes(v);p.chmod(0o600)
        self.password=self.root/"password";self.password.write_text("synthetic only");self.password.chmod(0o600)
        self.config=self.root/"config.json"
        self.cfg={"source":str(self.source),"repository":"sftp:independent-backup:/repo","repositoryId":"a"*64,"passwordFile":str(self.password),"independentDestinationApproved":True}
        self.write_config()
    def tearDown(self):self.tmp.cleanup()
    def write_config(self):
        self.config.write_text(json.dumps(self.cfg));self.config.chmod(0o600)
    def test_streaming_digest_handles_multiple_chunks(self):
        payload = b"synthetic-recovery-bytes" * 100000
        path = self.root / "hash-test"
        path.write_bytes(payload)
        self.assertEqual(m.digest(path), hashlib.sha256(payload).hexdigest())

    def test_verified_copy_and_restore(self):
        cfg=m.load_config(self.config,self.uid);p,h=m.newest(self.source,self.uid)
        fake=FakeRestic(p,h,cfg["repositoryId"])
        self.assertEqual(m.execute(cfg,p,h,self.uid,fake),fake.snapshot)
        self.assertEqual([x[0] for x in fake.calls],["cat","snapshots","backup","restore"])
        self.assertTrue(p.exists())
    def test_retry_reads_existing_snapshot_without_upload(self):
        p,h=m.newest(self.source,self.uid);fake=FakeRestic(p,h,self.cfg["repositoryId"],existing=True)
        m.execute(self.cfg,p,h,self.uid,fake);self.assertNotIn("backup",[x[0] for x in fake.calls])
    def test_wrong_repository_and_corrupt_restore_fail_closed(self):
        p,h=m.newest(self.source,self.uid);fake=FakeRestic(p,h,"c"*64)
        with self.assertRaises(m.Hold):m.execute(self.cfg,p,h,self.uid,fake)
        self.assertEqual(len(fake.calls),1)
        with self.assertRaises(m.Hold):m.execute(self.cfg,p,h,self.uid,FakeRestic(p,h,self.cfg["repositoryId"],corrupt=True))
    def test_reject_unapproved_local_or_unsafe_config(self):
        for k,v in [("independentDestinationApproved",False),("repository","sftp:localhost:/repo"),("repository","/tmp/local"),("repositoryId","bad")]:
            with self.subTest(k=k):
                prev=self.cfg[k];self.cfg[k]=v;self.write_config()
                with self.assertRaises(m.Hold):m.load_config(self.config,self.uid)
                self.cfg[k]=prev;self.write_config()
        self.config.chmod(0o644)
        with self.assertRaises(m.Hold):m.load_config(self.config,self.uid)
    def test_corruption_and_symlink_rejected_before_remote_access(self):
        p=self.point/"database.dump";p.write_bytes(b"wrong")
        with self.assertRaises(m.Hold):m.newest(self.source,self.uid)
        p.unlink();p.symlink_to(self.password)
        with self.assertRaises(m.Hold):m.newest(self.source,self.uid)
    def test_stale_backup_rejected(self):
        with self.assertRaises(m.Hold):m.newest(self.source,self.uid,now=(self.point/"database.dump").stat().st_mtime+7201)

if __name__=="__main__":unittest.main()
