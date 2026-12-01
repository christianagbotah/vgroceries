import importlib.util
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch
spec=importlib.util.spec_from_file_location("cache_policy",Path(__file__).with_name("prune-reviewed-source-caches.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class CacheGuardTests(unittest.TestCase):
 def test_exact_remote_ref_no_network(self):
  with patch.object(m,"cmd",side_effect=AssertionError("unexpected request")):
   self.assertTrue(m.verified_remote("a"*40,{"a"*40}))
 def test_ancestor_not_diverged(self):
  for state,behind,expected in [("ahead",0,True),("identical",0,True),("diverged",1,False),("behind",1,False)]:
   import json
   with patch.object(m,"cmd",return_value=json.dumps({"status":state,"behind_by":behind})):
    self.assertEqual(m.verified_remote("a"*40,set()),expected)
 def test_missing_remote_is_hold(self):
  with patch.object(m,"cmd",side_effect=subprocess.CalledProcessError(1,["gh"])):
   self.assertFalse(m.verified_remote("a"*40,set()))
 def test_prune_checks_both_streams(self):
  for out,err,want in [("","",True),("stale","",False),("","stale",False)]:
   with patch.object(m.subprocess,"run",return_value=subprocess.CompletedProcess([],0,out,err)):
    self.assertEqual(m.no_stale_metadata("/private/git"),want)
 def test_path_boundary(self):
  self.assertTrue(m.inside("/project/cache/a","/project/cache"))
  self.assertFalse(m.inside("/project/cache-other","/project/cache"))
if __name__=="__main__":unittest.main()
