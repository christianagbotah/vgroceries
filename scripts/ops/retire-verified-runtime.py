#!/usr/bin/env python3
"""Retire only byte-verified, unreferenced Variety Groceries runtime snapshots."""
import argparse, fcntl, glob, hashlib, json, os, pathlib, re, shutil, subprocess, tarfile, tempfile, time
P=pathlib.Path
if not __debug__:
 raise RuntimeError("Safety checks require non-optimized Python")
ROOT=OPS=LOCK=REPO=CAPACITY=None
HEALTH_URLS=REFERENCE_ROOTS=SYMLINK_ROOTS=()
READY_URL=None
def configure():
 global ROOT,OPS,LOCK,REPO,CAPACITY,HEALTH_URLS,REFERENCE_ROOTS,SYMLINK_ROOTS,READY_URL
 def abs_path(key):
  p=P(os.environ[key])
  if not p.is_absolute() or p.resolve()!=p:
   raise ValueError("Expected canonical absolute path: "+key)
  return p
 ROOT=abs_path("VG_RUNTIME_ROOT")
 OPS=P(__file__).resolve().parent
 LOCK=str(abs_path("VG_SHARED_LOCK"))
 CAPACITY=str(abs_path("VG_CAPACITY_CHECK"))
 REPO=os.environ["VG_RELEASE_REPO"]
 if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+",REPO):
  raise ValueError("Invalid repository")
 def values(key):
  v=json.loads(os.environ[key])
  if not isinstance(v,list) or not v or not all(isinstance(x,str) and x for x in v):
   raise ValueError("Expected nonempty array: "+key)
  return tuple(v)
 HEALTH_URLS=values("VG_HEALTH_URLS")
 READY_URL=os.environ["VG_READY_URL"]
 if READY_URL not in HEALTH_URLS or not all(x.startswith(("https://","http://127.0.0.1:")) for x in HEALTH_URLS):
  raise ValueError("Require readiness in explicit HTTPS/loopback health routes")
 REFERENCE_ROOTS=values("VG_REFERENCE_ROOTS")
 SYMLINK_ROOTS=values("VG_SYMLINK_ROOTS")
 if not all(P(x).is_absolute() and P(x).is_dir() for x in REFERENCE_ROOTS+SYMLINK_ROOTS):
  raise ValueError("Reference roots must be existing absolute directories")
 if not ROOT.is_dir() or ROOT==P("/") or not P(CAPACITY).is_file() or not P(LOCK).is_file():
  raise ValueError("Invalid runtime, capacity gate or shared lock")
def run(*a,**kw): return subprocess.check_output(a,text=True,timeout=kw.pop('timeout',60),**kw).strip()
def digest(f):
 h=hashlib.sha256()
 while b:=f.read(1024*1024): h.update(b)
 return h.hexdigest()
def marker(p):
 a=dict(l.split('=',1) for l in p.read_text().splitlines())
 assert set(a)=={'version','source_sha','archive_sha256'}
 assert re.fullmatch(r'v1\.0\.0-rc\.\d+',a['version']) and re.fullmatch('[a-f0-9]{40}',a['source_sha']) and re.fullmatch('[a-f0-9]{64}',a['archive_sha256'])
 return a
def same_markers(p):
 a=marker(p/'API_RELEASE'); assert a==marker(p/'STOREFRONT_RELEASE'); return a
def health():
 for u in HEALTH_URLS:
  code=run('curl','-fsS','--max-time','10','-o','/dev/null','-w','%{http_code}',u)
  assert code=='200',u
 assert json.loads(run('curl','-fsS','--max-time','10',READY_URL))['data']['database']=='up'
def refs(p):
 q=str(p)
 for f in glob.glob('/proc/[0-9]*/cwd')+glob.glob('/proc/[0-9]*/root')+glob.glob('/proc/[0-9]*/exe')+glob.glob('/proc/[0-9]*/fd/*'):
  try: s=os.readlink(f)
  except OSError: continue
  assert not (s==q or s.startswith(q+'/')), 'active process'
 for proc in P('/proc').glob('[0-9]*'):
  for name in ('cmdline','maps'):
   try:data=(proc/name).read_bytes()
   except OSError:continue
   assert q.encode() not in data,'active command or mapping reference'
 for f in ('/root/.pm2/dump.pm2','/home/lightworld/.pm2/dump.pm2','/etc/crontab','/var/spool/cron/root','/var/spool/cron/lightworld'):
  try:data=P(f).read_bytes()
  except FileNotFoundError:continue
  assert q.encode() not in data,'scheduler or PM2 reference'
 for root in REFERENCE_ROOTS:
  for dp,ds,fs in os.walk(root,followlinks=False):
   for n in fs:
    x=P(dp)/n
    try:
     if x.is_file() and x.stat().st_size<2*1024*1024:
      assert q.encode() not in x.read_bytes(),'configuration reference'
    except FileNotFoundError: pass
 for root in (*SYMLINK_ROOTS,str(ROOT)):
  for x in P(root).iterdir():
   if x.is_symlink():
    s=str(x.resolve()); assert not (s==q or s.startswith(q+'/')),'application symlink'
 for l in P('/proc/self/mountinfo').read_text().splitlines():
  mount=l.split()[4]; assert not (mount==q or mount.startswith(q+'/')),'mounted filesystem'
class ReleaseHold(RuntimeError):
 """Missing, ambiguous or unverified recovery authority; never retire."""
ASSET_NAMES={"runtime.tar.gz","SHA256SUMS","source-sha.txt","version.txt","format.txt"}
def trusted_release_assets(marker):
 # Drafts are visible by repository release listing to the authorized owner
 # service identity. A tag lookup alone cannot establish a draft's existence.
 matches=[]
 try:
  for page in range(1,21):
   rows=json.loads(run("gh","api","--method","GET",f"repos/{REPO}/releases?per_page=100&page={page}",stderr=subprocess.DEVNULL))
   if not isinstance(rows,list) or len(rows)>100 or not all(isinstance(row,dict) for row in rows):
    raise ReleaseHold("Invalid release listing")
   matches.extend(row for row in rows if row.get("tag_name")==marker["version"])
   if len(rows)<100: break
  else: raise ReleaseHold("Release inventory exceeds bounded review")
 except (OSError,subprocess.SubprocessError,ValueError):
  raise ReleaseHold("Authorized GitHub release metadata unavailable") from None
 if len(matches)!=1: raise ReleaseHold("Exact release not visible or ambiguous; verify service credential")
 release=matches[0]
 if release.get("target_commitish")!=marker["source_sha"]: raise ReleaseHold("Release source identity mismatch")
 assets=release.get("assets")
 if not isinstance(assets,list) or len(assets)!=len(ASSET_NAMES) or not all(isinstance(a,dict) for a in assets):
  raise ReleaseHold("Release asset inventory incomplete")
 by_name={}
 ids=set()
 for asset in assets:
  name=asset.get("name")
  if not isinstance(name,str) or name not in ASSET_NAMES or name in by_name: raise ReleaseHold("Unexpected or duplicate release asset")
  size=asset.get("size"); aid=asset.get("id"); checksum=asset.get("digest")
  if (type(aid) is not int or aid<=0 or aid in ids or type(size) is not int or
      not 0<size<=(2*1024**3 if name=="runtime.tar.gz" else 4096) or
      asset.get("state")!="uploaded" or not isinstance(checksum,str) or not re.fullmatch(r"sha256:[a-f0-9]{64}",checksum)):
   raise ReleaseHold("Invalid release asset authority")
  ids.add(aid);by_name[name]=asset
 if set(by_name)!=ASSET_NAMES or by_name["runtime.tar.gz"]["digest"]!="sha256:"+marker["archive_sha256"]:
  raise ReleaseHold("Release archive identity mismatch")
 return by_name

def download_release_assets(assets,tmp):
 for name in sorted(ASSET_NAMES):
  asset=assets[name]
  path=tmp/name
  try:
   with path.open("xb") as output:
    subprocess.run(["gh","api","--method","GET","-H","Accept: application/octet-stream",
                    f"repos/{REPO}/releases/assets/{asset['id']}"],stdout=output,stderr=subprocess.DEVNULL,check=True,timeout=150)
   with path.open("rb") as stream:
    if path.stat().st_size!=asset["size"] or "sha256:"+digest(stream)!=asset["digest"]:
     raise ReleaseHold("Downloaded release asset identity mismatch")
  except (OSError,subprocess.SubprocessError):
   raise ReleaseHold("Authorized GitHub release asset unavailable") from None

def compare(p,a,tmp):
 assets=trusted_release_assets(a)
 size=sum(asset['size'] for asset in assets.values())
 subprocess.run([CAPACITY,'artifact',str((size+1048575)//1048576)],check=True,stdout=subprocess.DEVNULL,timeout=30)
 download_release_assets(assets,tmp)
 subprocess.run(['python3',str(OPS/'verify-github-runtime.py'),str(tmp),'--sha',a['source_sha'],'--version',a['version'],'--archive-sha256',a['archive_sha256']],check=True,timeout=90)
 compare_tree(p,a,tmp/"runtime.tar.gz",{"API_RELEASE","STOREFRONT_RELEASE"})

def stage_candidates(root,n):
 return sorted(p for p in root.glob(".rc*-stage.*") if re.fullmatch(r"\.rc\d+-stage\.[A-Za-z0-9_]+",p.name) and int(p.name.split("-")[0][3:])<n and time.time()-p.lstat().st_mtime>=86400)

def stage_marker(p):
 a={"version":(p/"version.txt").read_text().strip(),"source_sha":(p/"source-sha.txt").read_text().strip()}
 entries=[l.split()[0] for l in (p/"SHA256SUMS").read_text().splitlines() if re.fullmatch(r"[a-f0-9]{64} [ *]runtime\.tar\.gz",l)]
 assert len(entries)==1 and re.fullmatch(r"v1\.0\.0-rc\.\d+",a["version"]) and re.fullmatch("[a-f0-9]{40}",a["source_sha"])
 a["archive_sha256"]=entries[0]
 return a

def verify_stage(p,a):
 assets=trusted_release_assets(a)
 for name,asset in assets.items():
  path=p/name
  assert path.is_file() and not path.is_symlink() and path.stat().st_size==asset["size"]
  with path.open("rb") as stream: assert "sha256:"+digest(stream)==asset["digest"]
 subprocess.run(["python3",str(OPS/"verify-github-runtime.py"),str(p),"--sha",a["source_sha"],"--version",a["version"],"--archive-sha256",a["archive_sha256"]],check=True,timeout=90)
 allowed={"runtime.tar.gz","SHA256SUMS","source-sha.txt","version.txt","format.txt"}
 if (p/"schema-engine").exists():
  engine=P(os.environ["VG_SCHEMA_ENGINE"])
  assert engine.is_absolute() and engine.resolve()==engine and engine.is_file()
  assert (p/"schema-engine").is_file() and not (p/"schema-engine").is_symlink()
  with engine.open("rb") as e,(p/"schema-engine").open("rb") as c:assert digest(e)==digest(c),"unverified engine"
  allowed.add("schema-engine")
 compare_tree(p,a,p/"runtime.tar.gz",allowed)

def compare_tree(p,a,archive,allowed):
 seen=set(); mismatches=[]
 with tarfile.open(archive,'r|gz') as t:
  for m in t:
   n=m.name.rstrip('/'); seen.add(n); x=p/n
   if m.isdir():
    if not x.is_dir() or x.is_symlink(): mismatches.append(n)
   elif m.issym():
    if not x.is_symlink() or os.readlink(x)!=m.linkname: mismatches.append(n)
   elif m.isfile():
    if not x.is_file() or x.is_symlink() or x.stat().st_size!=m.size: mismatches.append(n)
    else:
     with x.open('rb') as f:
      if digest(f)!=digest(t.extractfile(m)): mismatches.append(n)
 # No unrecognized local-only content. Explicitly recognized Next runtime cache
 # is disposable, but do not treat arbitrary files or upload paths as generated.
 extras=[]
 for dp,ds,fs in os.walk(p,followlinks=False):
  for n in ds+fs:
   x=P(dp)/n; r=str(x.relative_to(p))
   if r in seen or r in allowed: continue
   if r in ('api/API_RELEASE','storefront/STOREFRONT_RELEASE') and x.is_file() and not x.is_symlink() and marker(x)==a: continue
   if r=='storefront/.next/cache' or r.startswith('storefront/.next/cache/'):
    if not x.is_symlink() and (x.is_dir() or x.is_file()): continue
   extras.append(r)
 print('COMPARE',p.name,'mismatches',len(mismatches),'extras',len(extras),flush=True)
 if mismatches or extras:
  print('HOLD_NAMES',json.dumps((mismatches+extras)[:12]),flush=True)
  raise ValueError('local files differ from verified archive')
def migration_manifest(root):
 # Ignore neither modified migrations nor unrecognized content. The rollback
 # must remain independently recoverable; additive history alone is not proof
 # that old application code works against the newer live schema.
 if not root.is_dir() or root.is_symlink() or root.resolve()!=root:
  raise ValueError("unsafe migration root")
 result={}
 for current,dirs,files in os.walk(root,followlinks=False):
  for name in dirs+files:
   p=P(current)/name
   if p.is_symlink() or not (p.is_dir() or p.is_file()):
    raise ValueError("unsafe migration entry")
  for name in files:
   p=P(current)/name
   with p.open("rb") as stream:
    result[str(p.relative_to(root))]=digest(stream)
 if not result or not any(name.endswith("/migration.sql") for name in result):
  raise ValueError("migration manifest empty")
 return result
def migration_relation(active,rollback):
 a,b=migration_manifest(active),migration_manifest(rollback)
 changed=sum(a.get(k)!=v for k,v in b.items())
 added=len(set(a)-set(b))
 if changed: return ("diverged",added,changed)
 if added: return ("additive-descendant",added,0)
 return ("identical",0,0)
def candidates(root,n,keep):
 return sorted((p for p in root.glob(".rc*-rollback") if re.fullmatch(r"\.rc\d+(?:-retry)?-rollback",p.name) and p!=keep and int(p.name[3:].split("-")[0])<n),key=lambda p:int(p.name[3:].split("-")[0]),reverse=True)
def rollback_number_is_adjacent(active,rollback):
 # A skipped release is legitimate for deployment, but not covered by the
 # existing automatic retirement policy. Preserve the hold until reviewed.
 return int(rollback['version'].split('.')[-1])==int(active['version'].split('.')[-1])-1
def nested_link_holds(candidates):
 # Run once under the same lock as deployment/retirement, including held
 # runtime trees and other project-named workspaces. Never follow links.
 blocked=set()
 targets={str(p):p for p in candidates}
 def inspect(link):
  try:target=str(link.resolve())
  except (OSError,RuntimeError):return
  source=str(link)
  for q,p in targets.items():
   if (target==q or target.startswith(q+"/")) and not (source==q or source.startswith(q+"/")):
    blocked.add(p)
 def failed(error):raise RuntimeError("incomplete project symlink inventory")
 roots={ROOT}
 for base in SYMLINK_ROOTS:
  for p in P(base).iterdir():
   if p.is_symlink():inspect(p)
   elif p.is_dir() and ("varietygrocer" in p.name.lower() or p.name.lower().startswith(("vgroceries","vg-"))):roots.add(p)
 for root in roots:
  for dp,ds,fs in os.walk(root,followlinks=False,onerror=failed):
   ds[:]=[n for n in ds if n not in (".git","data","backups","uploads","product-media")]
   for n in ds+fs:
    p=P(dp)/n
    if p.is_symlink():inspect(p)
 return blocked

def main():
 configure()
 ap=argparse.ArgumentParser(); ap.add_argument('--apply',action='store_true'); ap.add_argument('--limit',type=int,default=2); args=ap.parse_args()
 assert 1<=args.limit<=9
 with open(LOCK,'a') as lock:
  try: fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
  except BlockingIOError:
   print('HOLD: shared deployment lock busy',flush=True); raise SystemExit(75)
  active=same_markers(ROOT); n=int(active['version'].split('.')[-1])
  keep=ROOT/('.rc%d-rollback'%n); rollback=same_markers(keep)
  if not rollback_number_is_adjacent(active,rollback):
   print('HOLD: non-adjacent retained rollback; independent compatibility and retention review required',active['version'],rollback['version'],flush=True)
   raise SystemExit(75)
  assert (keep/'api/apps/api/dist/src/main.js').is_file() and (keep/'storefront/server.js').is_file()
  relation,added,changed=migration_relation(ROOT/'api/apps/api/prisma/migrations',keep/'api/apps/api/prisma/migrations')
  if relation!='identical':
   print('HOLD: rollback schema compatibility not independently proven',relation,'added_files',added,'changed_or_missing_files',changed,flush=True)
   # Retain every candidate. An additive migration can still change runtime
   # behaviour; never infer compatibility or delete from a checksum subset.
   raise SystemExit(75)
  try: trusted_release_assets(active)
  except ReleaseHold as error:
   print("HOLD:",str(error),flush=True);raise SystemExit(75) from None
  health()
  print('ACTIVE',active['version'],'KEEP',keep.name,rollback['version'],flush=True)
  pending=stage_candidates(ROOT,n)+candidates(ROOT,n,keep)
  blocked=nested_link_holds(pending) if pending else set()
  if pending:
   try:
    with tempfile.TemporaryDirectory(prefix="vg-retention-rollback-") as tmp: compare(keep,rollback,P(tmp))
   except ReleaseHold as error:
    print("HOLD: rollback recovery",str(error),flush=True);raise SystemExit(75) from None
  retired=0
  for p in pending:
   if retired>=args.limit:break
   try:
    assert p.is_dir() and not p.is_symlink() and p.resolve()==p
    assert p not in blocked,"nested project symlink reference"
    is_stage='-stage.' in p.name
    a=stage_marker(p) if is_stage else same_markers(p)
    assert int(a['version'].split('.')[-1])<n-1
    refs(p)
    if is_stage:verify_stage(p,a)
    else:
     with tempfile.TemporaryDirectory(prefix='vg-retention-') as tmp: compare(p,a,P(tmp))
    assert same_markers(ROOT)==active and same_markers(keep)==rollback
    refs(p); health()
    size=int(run('du','-sx','-B1',str(p)).split()[0]); before=shutil.disk_usage('/').free
    if not args.apply: print('ELIGIBLE',p,size,flush=True); retired+=1; continue
    shutil.rmtree(p); assert not p.exists()
    after=shutil.disk_usage('/').free
    print('REMOVED',str(p),'allocated_bytes',size,'filesystem_free_delta',after-before,'version',a['version'],'source',a['source_sha'],flush=True)
    retired+=1
    health(); print('HEALTH_OK',p.name,flush=True)
   except Exception as e:
    print('HOLD',p.name,type(e).__name__,str(e)[:180],flush=True)
    # Do not proceed if the service has become unhealthy.
    health()
if __name__=='__main__': main()

