#!/usr/bin/env python3
"""Copy a completed recovery point to a pinned, encrypted independent Restic
repository and verify a byte-identical restore. No automatic init, forget,
prune, password changes or local recovery deletion. No network in preflight.
"""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import tempfile
import time

POINT = re.compile(r"backup-\d{8}T\d{6}Z")
HASH = re.compile(r"[0-9a-f]{64}")
REPOSITORY = re.compile(r"sftp:[A-Za-z0-9][A-Za-z0-9.-]{0,126}:/[A-Za-z0-9._/-]+")
NAMES = {"database.dump", "SHA256SUMS", "restore-list.txt"}
TAG = "variety-groceries-db"

class Hold(RuntimeError):
    pass

def private(path, uid, directory=False):
    path = Path(path)
    if not path.is_absolute() or path.resolve() != path:
        raise Hold("Absolute non-symlink path required")
    try:
        s = path.lstat()
    except OSError:
        raise Hold("Required private file or directory unavailable") from None
    if s.st_uid != uid or s.st_mode & 0o077 or (directory and not stat.S_ISDIR(s.st_mode)) or (not directory and (not stat.S_ISREG(s.st_mode) or s.st_nlink != 1)):
        raise Hold("Recovery path must be private, owned by the operator, and regular")
    return s

def digest(path):
    with path.open("rb") as stream:
        # Stream chunks on Python 3.9+; file_digest requires Python 3.11.
        result = hashlib.sha256()
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            result.update(chunk)
        return result.hexdigest()

def verify_point(point, uid):
    private(point, uid, True)
    if not POINT.fullmatch(point.name) or {p.name for p in point.iterdir()} != NAMES:
        raise Hold("Incomplete or unexpected recovery point layout")
    for name in NAMES:
        private(point / name, uid)
    manifest = (point / "SHA256SUMS").read_text(encoding="ascii").splitlines()
    if len(manifest) != 1 or not re.fullmatch(r"[0-9a-f]{64}  database\.dump", manifest[0]):
        raise Hold("Invalid recovery checksum manifest")
    hashes = {name: digest(point / name) for name in NAMES}
    if hashes["database.dump"] != manifest[0][:64] or not (point / "database.dump").stat().st_size or not (point / "restore-list.txt").stat().st_size:
        raise Hold("Recovery point checksum or contents invalid")
    return hashes

def newest(source, uid, now=None):
    private(source, uid, True)
    points = sorted((p for p in source.iterdir() if POINT.fullmatch(p.name)), reverse=True)
    if not points:
        raise Hold("No completed local recovery point")
    point = points[0]
    hashes = verify_point(point, uid)
    age = (time.time() if now is None else now) - (point / "database.dump").stat().st_mtime
    if not 0 <= age <= 7200:
        raise Hold("Local recovery point is not fresh")
    return point, hashes

def load_config(path, uid):
    private(path, uid)
    try:
        config = json.loads(path.read_text())
    except (OSError, ValueError):
        raise Hold("Invalid private offsite configuration") from None
    fields = {"source", "repository", "repositoryId", "passwordFile", "independentDestinationApproved"}
    if not isinstance(config, dict) or set(config) != fields or config.get("independentDestinationApproved") is not True:
        raise Hold("Independent destination approval and pinned repository configuration required")
    if any(not isinstance(config[k], str) for k in fields - {"independentDestinationApproved"}):
        raise Hold("Invalid configuration values")
    repo = config["repository"]
    if not REPOSITORY.fullmatch(repo) or ".." in repo.split("/") or repo.endswith("/") or not HASH.fullmatch(config["repositoryId"]):
        raise Hold("Only a pinned preinitialized SFTP repository is supported")
    host = repo.split(":")[1].lower()
    if host in {"localhost", "127.0.0.1", "0.0.0.0"} or host.startswith("127."):
        raise Hold("Local destinations are not independent backups")
    source, password = Path(config["source"]), Path(config["passwordFile"])
    private(source, uid, True)
    private(password, uid)
    if password.is_relative_to(source) or path.is_relative_to(source) or not password.stat().st_size:
        raise Hold("Credentials must be nonempty and outside recovery data")
    return config

class Restic:
    def __init__(self, cfg):
        self.env = {"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "HOME": "/root", "LANG": "C.UTF-8",
                    "RESTIC_REPOSITORY": cfg["repository"], "RESTIC_PASSWORD_FILE": cfg["passwordFile"]}
    def run(self, *args):
        # Host key verification is mandatory; no interaction, raw output or secrets in logs.
        cmd = ["/usr/bin/restic", "--no-cache", "--retry-lock", "20s",
               "-o", "sftp.args=-o BatchMode=yes -o StrictHostKeyChecking=yes",
               "--limit-upload", "1024", *args]
        try:
            result = subprocess.run(cmd, env=self.env, stdin=subprocess.DEVNULL,
                                    stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=900, check=False)
        except (OSError, subprocess.TimeoutExpired):
            raise Hold("Encrypted remote backup command unavailable or timed out") from None
        if result.returncode:
            raise Hold("Encrypted remote backup command failed; no recovery point retired")
        return result.stdout

def parse_json(raw):
    try:
        return json.loads(raw)
    except (ValueError, UnicodeError):
        raise Hold("Remote evidence is not valid JSON") from None

def restore_verified(client, snapshot, point, hashes, uid):
    if not HASH.fullmatch(snapshot):
        raise Hold("Invalid remote snapshot identity")
    with tempfile.TemporaryDirectory(prefix="vg-offsite-restore-") as folder:
        dest = Path(folder)
        client.run("restore", snapshot, "--target", str(dest), "--verify")
        restored = dest / point.relative_to("/")
        if verify_point(restored, uid) != hashes:
            raise Hold("Restored bytes do not match local recovery point")
        # No database is touched. The existing database restore rehearsal is separate.
    return snapshot

def execute(cfg, point, hashes, uid, client):
    identity = parse_json(client.run("cat", "config"))
    if not isinstance(identity, dict) or identity.get("id") != cfg["repositoryId"]:
        raise Hold("Remote repository identity does not match owner-approved pin")
    tags = [TAG, point.name, "sha256-" + hashes["database.dump"]]
    matching = parse_json(client.run("snapshots", "--json", "--host", TAG, "--tag", ",".join(tags)))
    if not isinstance(matching, list):
        raise Hold("Invalid remote snapshot listing")
    for item in matching:
        if not isinstance(item, dict) or item.get("paths") != [str(point)] or not set(tags).issubset(item.get("tags") or []) or not isinstance(item.get("id"), str):
            raise Hold("Unexpected snapshot identity or scope")
    if matching:
        # Retry a previous upload without writing a second snapshot.
        if len(matching) != 1:
            raise Hold("Duplicate remote recovery identity requires review")
        snapshot = matching[0]["id"]
    else:
        args = ["backup", "--json", "--host", TAG]
        for tag in tags:
            args.extend(["--tag", tag])
        args.extend(["--", str(point)])
        raw = client.run(*args)
        summaries = [item for item in (parse_json(line) for line in raw.splitlines()) if isinstance(item, dict) and item.get("message_type") == "summary"]
        if len(summaries) != 1 or not isinstance(summaries[0].get("snapshot_id"), str):
            raise Hold("Remote upload did not provide one snapshot identity")
        snapshot = summaries[0]["snapshot_id"]
    if verify_point(point, uid) != hashes:
        raise Hold("Local recovery point changed during operation")
    return restore_verified(client, snapshot, point, hashes, uid)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--execute", action="store_true", help="Use the explicitly approved pinned remote repository")
    args = parser.parse_args()
    if os.geteuid() != 0:
        raise SystemExit("HOLD: recovery operator must be root")
    try:
        cfg = load_config(args.config, 0)
        source = Path(cfg["source"])
        if not args.execute:
            newest(source, 0)
            print("OFFSITE_PREFLIGHT_PASS; NO_NETWORK_OR_REMOTE_WRITE")
            return
        # Lock local executions without changing the existing local recovery service.
        lock_path = source.parent / ".variety-offsite.lock"
        fd = os.open(lock_path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        try:
            private(lock_path, 0)
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            point, hashes = newest(source, 0)
            execute(cfg, point, hashes, 0, Restic(cfg))
            print("OFFSITE_ENCRYPTED_SNAPSHOT_RESTORE_CHECKSUM_VERIFIED")
        finally:
            os.close(fd)
    except (Hold, OSError, ValueError) as exc:
        # Only controlled Hold messages are printed. Filesystem/provider details stay private.
        raise SystemExit("HOLD: " + (str(exc) if isinstance(exc, Hold) else "local recovery operation failed")) from None

if __name__ == "__main__":
    main()
