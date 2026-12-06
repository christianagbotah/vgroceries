import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
spec=importlib.util.spec_from_file_location("retention",Path(__file__).with_name("retire-verified-runtime.py"))
r=importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)

class RetentionTests(unittest.TestCase):
 def test_candidates_exclude_active_rollback_and_stage(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for name in (".rc9-rollback",".rc10-rollback",".rc11-rollback",".rc12-rollback",".rc13-rollback",".rc10-retry-rollback",".rc12-stage",".rc4-candidate.xyz"):
    (root/name).mkdir()
   self.assertCountEqual([p.name for p in r.candidates(root,12,root/".rc12-rollback")],[".rc11-rollback",".rc10-rollback",".rc10-retry-rollback",".rc9-rollback"])
 def test_stage_candidates_exclude_recent_and_current(self):
  import os,time
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for n in (".rc9-stage.abc",".rc12-stage.abc",".rc8-stage.recent"):
    p=root/n;p.mkdir()
    if not n.endswith("recent"):os.utime(p,(time.time()-90000,time.time()-90000))
   self.assertEqual([p.name for p in r.stage_candidates(root,12)],[".rc9-stage.abc"])
 def test_nested_link_holds_external_dependency(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);old=root/".rc9-rollback";old.mkdir()
   (root/"active").mkdir();(root/"active"/"link").symlink_to(old)
   with patch.object(r,"ROOT",root),patch.object(r,"SYMLINK_ROOTS",()):
    self.assertEqual(r.nested_link_holds([old]),{old})
 def test_markers_must_match(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   m="version=v1.0.0-rc.16\nsource_sha="+"a"*40+"\narchive_sha256="+"b"*64+"\n"
   (root/"API_RELEASE").write_text(m)
   (root/"STOREFRONT_RELEASE").write_text(m)
   self.assertEqual(r.same_markers(root)["version"],"v1.0.0-rc.16")
   (root/"STOREFRONT_RELEASE").write_text(m.replace("rc.16","rc.15"))
   with self.assertRaises(AssertionError): r.same_markers(root)
 def test_invalid_markers_fail_closed(self):
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/"API_RELEASE"
   p.write_text("version=../../bad\nsource_sha="+"a"*40+"\narchive_sha256="+"b"*64+"\n")
   with self.assertRaises(AssertionError): r.marker(p)
 def test_migration_relation_preserves_additive_and_divergent_holds(self):
  with tempfile.TemporaryDirectory() as tmp:
   a,b=Path(tmp)/"active",Path(tmp)/"rollback"
   for p in (a,b):
    (p/"001").mkdir(parents=True)
    (p/"001/migration.sql").write_text("SELECT 1;")
    (p/"migration_lock.toml").write_text("provider = 'postgresql'")
   self.assertEqual(r.migration_relation(a,b),("identical",0,0))
   (a/"002").mkdir();(a/"002/migration.sql").write_text("SELECT 2;")
   self.assertEqual(r.migration_relation(a,b),("additive-descendant",1,0))
   (a/"001/migration.sql").write_text("SELECT 3;")
   self.assertEqual(r.migration_relation(a,b),("diverged",1,1))
   (a/"unexpected").symlink_to(b/"001/migration.sql")
   with self.assertRaises(ValueError):r.migration_relation(a,b)
 def test_skipped_release_does_not_authorize_retirement(self):
  a={'version':'v1.0.0-rc.49'}
  self.assertTrue(r.rollback_number_is_adjacent(a,{'version':'v1.0.0-rc.48'}))
  self.assertFalse(r.rollback_number_is_adjacent(a,{'version':'v1.0.0-rc.47'}))
  self.assertFalse(r.rollback_number_is_adjacent(a,a))
  self.assertFalse(r.rollback_number_is_adjacent(a,{'version':'v1.0.0-rc.50'}))
 def test_missing_config_fails_closed(self):
  with patch.dict("os.environ",{},clear=True):
   with self.assertRaises(KeyError): r.configure()
 def test_draft_release_requires_unique_exact_identity_and_uploaded_assets(self):
  import hashlib,json,subprocess
  marker={"version":"v1.0.0-rc.57","source_sha":"a"*40,"archive_sha256":hashlib.sha256(b"runtime.tar.gz").hexdigest()}
  def record():
   return {"tag_name":marker["version"],"target_commitish":marker["source_sha"],"draft":True,
           "assets":[{"name":name,"id":i+1,"state":"uploaded","size":len(name),"digest":"sha256:"+hashlib.sha256(name.encode()).hexdigest()} for i,name in enumerate(sorted(r.ASSET_NAMES))]}
  with patch.object(r,"REPO","owner/repo"):
   first=[{"tag_name":"other"} for _ in range(100)]
   with patch.object(r,"run",side_effect=[json.dumps(first),json.dumps([record()])]) as call:
    assets=r.trusted_release_assets(marker)
    self.assertEqual(set(assets),r.ASSET_NAMES)
    self.assertIn("page=2",call.call_args.args[-1])
   for bad in ([],[record(),record()], [{**record(),"target_commitish":"b"*40}], [{**record(),"assets":record()["assets"][:-1]}]):
    with patch.object(r,"run",return_value=json.dumps(bad)),self.assertRaises(r.ReleaseHold):
     r.trusted_release_assets(marker)
   with patch.object(r,"run",side_effect=subprocess.CalledProcessError(1,["gh"])),self.assertRaises(r.ReleaseHold):
    r.trusted_release_assets(marker)
   with patch.object(r,"run",return_value=json.dumps([record()])):
    assets=r.trusted_release_assets(marker)
   names={asset["id"]:name for name,asset in assets.items()}
   def download(args,**kwargs):
    self.assertEqual(args[4:6],["-H","Accept: application/octet-stream"])
    self.assertNotIn("token"," ".join(args))
    kwargs["stdout"].write(names[int(args[-1].split("/")[-1])].encode())
   with tempfile.TemporaryDirectory() as tmp,patch.object(r.subprocess,"run",side_effect=download):
    r.download_release_assets(assets,Path(tmp))
    self.assertEqual({p.name for p in Path(tmp).iterdir()},r.ASSET_NAMES)
   with tempfile.TemporaryDirectory() as tmp,patch.object(r.subprocess,"run",side_effect=lambda args,**kw:kw["stdout"].write(b"tampered")):
    with self.assertRaises(r.ReleaseHold): r.download_release_assets(assets,Path(tmp))
if __name__=="__main__": unittest.main()
