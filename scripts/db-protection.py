#!/usr/bin/env python3
"""Guarded PostgreSQL logical backup, isolated restore, and retention helper.

Credentials are read only through libpq's PGPASSFILE. This tool does not run
against a database unless an operator explicitly supplies every target field.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path
from typing import Any

MARKER = ".campussync-backup-store"
MARKER_TEXT = "CampusSync encrypted backup namespace v1\n"
DB_NAME = re.compile(r"^[a-z][a-z0-9_]{0,62}$")
BACKUP_ID = re.compile(r"^[0-9]{8}T[0-9]{6}Z(?:_[a-z0-9_-]{1,32})?$")
STORAGE_KEY = re.compile(r"^[a-f0-9-]{36}\.(?:jpg|png|webp)$", re.I)
MIGRATION_STATE = re.compile(r"^[0-9]+\|[A-Za-z0-9_-]+$")
PROTECTED_DATABASES = {"campussync", "campussync_qa"}


class ProtectionError(Exception):
    pass


def log(message: str) -> None:
    print(message, flush=True)


def require_tool(name: str) -> str:
    path = shutil.which(name)
    if not path:
        raise ProtectionError(f"Required executable is unavailable: {name}")
    return path


def run(args: list[str], *, env: dict[str, str], stdout: Any = subprocess.PIPE,
        stdin: Any = None) -> subprocess.CompletedProcess[str]:
    try:
        result = subprocess.run(args, env=env, stdin=stdin, stdout=stdout,
                                stderr=subprocess.PIPE, text=True, check=False)
    except OSError as error:
        raise ProtectionError(f"Could not execute {Path(args[0]).name}") from error
    if result.returncode:
        raise ProtectionError(f"{Path(args[0]).name} failed with exit code {result.returncode}; details withheld")
    return result


def libpq_env(*, database: str, user: str | None = None) -> dict[str, str]:
    required = ("PGHOST", "PGPORT", "PGUSER", "PGPASSFILE")
    missing = [key for key in required if not os.environ.get(key)]
    if missing:
        raise ProtectionError("Missing explicit libpq settings: " + ", ".join(missing))
    passfile = Path(os.environ["PGPASSFILE"]).expanduser()
    if not passfile.is_absolute() or not passfile.is_file() or passfile.is_symlink():
        raise ProtectionError("PGPASSFILE must name an existing absolute regular file")
    if os.name != "nt" and stat.S_IMODE(passfile.stat().st_mode) & 0o077:
        raise ProtectionError("PGPASSFILE permissions must exclude group and other access")
    env = {key: value for key, value in os.environ.items()
           if key in {"PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "LANG", "LC_ALL", "PGSSLMODE", "PGSSLROOTCERT"}}
    env.update({"PGHOST": os.environ["PGHOST"], "PGPORT": os.environ["PGPORT"],
                "PGUSER": user or os.environ["PGUSER"], "PGDATABASE": database,
                "PGPASSFILE": str(passfile)})
    return env


def safe_tool_env() -> dict[str, str]:
    return {key: value for key, value in os.environ.items()
            if key in {"PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "LANG", "LC_ALL", "OPENSSL_CONF"}}


def check_database_name(name: str, *, restore: bool = False) -> None:
    if not DB_NAME.fullmatch(name) or name in PROTECTED_DATABASES:
        raise ProtectionError("Database name is invalid or protected")
    if restore and not name.startswith("campussync_restore_"):
        raise ProtectionError("Restore target must be a new campussync_restore_* database")


def store_path(raw: str) -> Path:
    candidate = Path(raw).expanduser()
    if not candidate.is_absolute():
        raise ProtectionError("Backup root must be an explicit absolute path")
    if candidate.is_symlink():
        raise ProtectionError("Backup root cannot be a symlink")
    path = candidate.resolve(strict=False)
    path = path.resolve(strict=False)
    repo = Path(__file__).resolve().parent.parent
    if path == Path(path.anchor) or path == repo or repo in path.parents:
        raise ProtectionError("Backup root cannot be a filesystem root or inside the source repository")
    return path


def ensure_store(path: Path) -> None:
    marker = path / MARKER
    if path.is_symlink() or not path.is_dir() or marker.is_symlink() or not marker.is_file():
        raise ProtectionError("Backup root is not an initialized dedicated backup namespace")
    if marker.read_text(encoding="utf-8") != MARKER_TEXT:
        raise ProtectionError("Backup namespace marker is invalid")


def initialize_store(raw: str) -> None:
    path = store_path(raw)
    if path.exists() and (path.is_symlink() or not path.is_dir() or any(path.iterdir())):
        raise ProtectionError("Initialization requires a new or empty, non-symlink directory")
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    (path / MARKER).write_text(MARKER_TEXT, encoding="utf-8")
    if os.name != "nt":
        os.chmod(path, 0o700)
        os.chmod(path / MARKER, 0o600)
    log("Dedicated backup namespace initialized; no database was accessed.")


def psql_scalar(env: dict[str, str], sql: str) -> str:
    result = run([require_tool("psql"), "-X", "-A", "-t", "-q", "-v", "ON_ERROR_STOP=1", "-c", sql], env=env)
    return result.stdout.strip()


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def file_size(path: Path) -> int:
    return path.stat().st_size


def check_storage_files(root: Path) -> list[Path]:
    if root.is_symlink() or not root.is_dir():
        raise ProtectionError("Attachment root must be an existing non-symlink directory")
    files = sorted(root.iterdir())
    for file in files:
        if file.is_symlink() or not file.is_file() or not STORAGE_KEY.fullmatch(file.name):
            raise ProtectionError("Attachment storage contains an unexpected path or file type")
    return files


def verify_attachment_consistency(env: dict[str, str], root: Path) -> set[str]:
    """Fail closed unless DB metadata and the private attachment directory agree."""
    result = run([require_tool("psql"), "-X", "-A", "-t", "-q",
                  "-v", "ON_ERROR_STOP=1", "-c",
                  'SELECT "storageKey" FROM public."SupportAttachment" ORDER BY "storageKey"'],
                 env=env)
    keys = result.stdout.splitlines()
    if any(not STORAGE_KEY.fullmatch(key) for key in keys) or len(keys) != len(set(keys)):
        raise ProtectionError("Support attachment metadata contains an invalid or duplicate storage key")
    files = {path.name for path in check_storage_files(root)}
    if set(keys) != files:
        raise ProtectionError("Support attachment database metadata and private files do not match")
    return set(keys)


def create_attachment_tar(source: Path, output: Path) -> tuple[int, list[dict[str, str]]]:
    files = check_storage_files(source)
    checksums = [{"file": file.name, "sha256": sha256(file)} for file in files]
    checksum_file = output.with_suffix(".checksums.json")
    checksum_file.write_text(json.dumps(checksums, separators=(",", ":")), encoding="utf-8")
    with tarfile.open(output, "w:gz") as archive:
        for file in files:
            info = archive.gettarinfo(str(file), arcname=file.name)
            info.uid = info.gid = 0
            info.uname = info.gname = ""
            info.mode = 0o600
            with file.open("rb") as stream:
                archive.addfile(info, stream)
        info = archive.gettarinfo(str(checksum_file), arcname="SHA256SUMS.json")
        info.uid = info.gid = 0
        info.uname = info.gname = ""
        info.mode = 0o600
        with checksum_file.open("rb") as stream:
            archive.addfile(info, stream)
    checksum_file.unlink()
    with tarfile.open(output, "r:gz") as archive:
        for item in archive.getmembers():
            if not item.isfile() or item.name != "SHA256SUMS.json" and not STORAGE_KEY.fullmatch(item.name):
                raise ProtectionError("Attachment archive validation failed")
    return len(files), checksums


def command_init(args: argparse.Namespace) -> None:
    initialize_store(args.root)


def command_backup(args: argparse.Namespace) -> None:
    environment = args.environment
    if environment not in {"disposable-qa", "synthetic-staging", "production"}:
        raise ProtectionError("Environment must be explicitly disposable-qa, synthetic-staging, or production")
    check_database_name(args.expected_database)
    if environment == "disposable-qa" and not args.expected_database.startswith("campussync_test_"):
        raise ProtectionError("Disposable QA backup target must use this runner's campussync_test_<run-id> identity")
    if environment == "synthetic-staging" and not (args.expected_database == "campussync_staging" or args.expected_database.startswith("campussync_staging_")):
        raise ProtectionError("Synthetic staging target must use the dedicated campussync_staging database identity")
    if os.environ.get("PGDATABASE") and os.environ["PGDATABASE"] != args.expected_database:
        raise ProtectionError("Ambient PGDATABASE conflicts with the explicit backup target")
    if environment != "production" and args.expected_database in PROTECTED_DATABASES:
        raise ProtectionError("Protected database target rejected")
    if environment == "production":
        if not args.confirm_production:
            raise ProtectionError("Production backup requires --confirm-production and exact interactive target confirmation")
        if input("Type PRODUCTION BACKUP followed by the exact database name: ").strip() != f"PRODUCTION BACKUP {args.expected_database}":
            raise ProtectionError("Production backup confirmation did not match")
    if not args.attachments_quiesced:
        raise ProtectionError("Coordinated backup requires explicit confirmation that application writes are quiesced")
    if environment == "production" and (os.environ.get("PGSSLMODE") != "verify-full" or not os.environ.get("PGSSLROOTCERT")):
        raise ProtectionError("Production backups require PGSSLMODE=verify-full and PGSSLROOTCERT")
    recipient = args.age_recipient.strip()
    if not recipient.startswith(("age1", "age-plugin-")):
        raise ProtectionError("A reviewed age public recipient is required")

    root = store_path(args.backup_root)
    ensure_store(root)
    attachments = Path(args.attachment_dir).expanduser()
    if not attachments.is_absolute() or attachments.is_symlink():
        raise ProtectionError("Attachment directory must be an explicit absolute path")
    attachments = attachments.resolve(strict=True)
    check_storage_files(attachments)
    pg_dump, pg_restore, age = (require_tool(x) for x in ("pg_dump", "pg_restore", "age"))
    openssl = require_tool("openssl")
    signing_key = checked_key_file(args.signing_key, "Backup signing key", private=True)
    env = libpq_env(database=args.expected_database)
    identity = psql_scalar(env, "SELECT current_database() || '|' || current_setting('server_version_num')")
    try:
        actual_database, version_num = identity.split("|", 1)
        server_major = int(version_num) // 10000
    except (ValueError, TypeError) as error:
        raise ProtectionError("Could not verify database identity/version") from error
    if actual_database != args.expected_database:
        raise ProtectionError("Connected database identity does not match the explicit target")
    attachment_keys = verify_attachment_consistency(env, attachments)
    attachment_count = len(attachment_keys)
    client_version = run([pg_dump, "--version"], env=env).stdout
    match = re.search(r"\b(\d+)\.", client_version)
    if not match or int(match.group(1)) != server_major:
        raise ProtectionError("pg_dump major version must match the PostgreSQL server major version")
    migration_state = psql_scalar(env, "SELECT CASE WHEN to_regclass('public._prisma_migrations') IS NULL THEN 'MISSING' ELSE (SELECT count(*)::text || '|' || COALESCE(max(migration_name), 'none') FROM public._prisma_migrations) END")
    if not MIGRATION_STATE.fullmatch(migration_state):
        raise ProtectionError("Prisma migration state is missing or unreadable; refusing an unverifiable backup")

    started = dt.datetime.now(dt.timezone.utc)
    backup_id = started.strftime("%Y%m%dT%H%M%SZ") + ("_" + args.label if args.label else "")
    if not BACKUP_ID.fullmatch(backup_id):
        raise ProtectionError("Backup label must contain only lowercase letters, digits, underscore or hyphen (max 32)")
    if any((root / f"{backup_id}{suffix}").exists() for suffix in (".manifest.json", ".database.dump.age")):
        raise ProtectionError("Backup identifier already exists")
    temp = Path(tempfile.mkdtemp(prefix=f".incomplete-{backup_id}-", dir=root))
    if os.name != "nt":
        os.chmod(temp, 0o700)
    try:
        plain_db = temp / "database.dump"
        encrypted_db = temp / f"{backup_id}.database.dump.age"
        run([pg_dump, "--format=custom", "--blobs", "--no-owner", "--no-acl", "--file", str(plain_db), "--dbname", args.expected_database], env=env, stdout=subprocess.DEVNULL)
        if not plain_db.is_file() or file_size(plain_db) < 100:
            raise ProtectionError("Database archive is empty or incomplete")
        toc = run([pg_restore, "--list", str(plain_db)], env=env).stdout
        if len(re.findall(r"^\d+;\s+\d+\s+", toc, re.M)) < 1:
            raise ProtectionError("Database archive has no valid table-of-contents entries")
        run([age, "--recipient", recipient, "--output", str(encrypted_db), str(plain_db)], env=env, stdout=subprocess.DEVNULL)
        if not encrypted_db.is_file() or file_size(encrypted_db) < 50:
            raise ProtectionError("Encrypted database archive is empty")
        plain_db.unlink()

        attachment_tar = temp / "attachments.tar.gz"
        attachment_id = f"{backup_id}.support-attachments.tar.gz.age"
        attachment_enc = temp / attachment_id
        archived_attachment_count, archived_checksums = create_attachment_tar(attachments, attachment_tar)
        if archived_attachment_count != attachment_count or {item["file"] for item in archived_checksums} != attachment_keys:
            raise ProtectionError("Support attachment inventory changed during backup; keep writers quiesced and retry")
        run(["age", "--recipient", recipient, "--output", str(attachment_enc), str(attachment_tar)], env=env, stdout=subprocess.DEVNULL)
        attachment_tar.unlink()
        db_checksum, attachment_checksum = sha256(encrypted_db), sha256(attachment_enc)
        completed = dt.datetime.now(dt.timezone.utc)
        manifest = {
            "formatVersion": 1,
            "backupId": backup_id,
            "backupClass": args.backup_class,
            "sourceEnvironment": environment,
            "sourceDatabase": args.expected_database,
            "postgresMajor": server_major,
            "createdAtUtc": started.isoformat().replace("+00:00", "Z"),
            "completedAtUtc": completed.isoformat().replace("+00:00", "Z"),
            "archiveFormat": "pg_dump custom, --no-owner --no-acl",
            "databaseArchive": encrypted_db.name,
            "databaseArchiveBytes": file_size(encrypted_db),
            "databaseArchiveSha256": db_checksum,
            "encryption": {"encrypted": True, "algorithm": "age", "recipient": recipient},
            "schemaMigrationState": migration_state,
            "attachmentBackupReference": attachment_enc.name,
            "attachmentArchiveBytes": file_size(attachment_enc),
            "attachmentArchiveSha256": attachment_checksum,
            "attachmentFileCount": attachment_count,
            "attachmentConsistency": "operator-confirmed-writes-quiesced",
        }
        staged = [(encrypted_db, root / encrypted_db.name), (attachment_enc, root / attachment_enc.name)]
        for source, target in staged:
            source.replace(target)
        manifest_temp = temp / f"{backup_id}.manifest.json"
        manifest_temp.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        if os.name != "nt":
            os.chmod(manifest_temp, 0o600)
        signature_temp = temp / f"{backup_id}.manifest.sig"
        run([openssl, "dgst", "-sha256", "-sign", str(signing_key), "-out", str(signature_temp), str(manifest_temp)], env=env, stdout=subprocess.DEVNULL)
        signature_temp.replace(root / signature_temp.name)
        manifest_temp.replace(root / f"{backup_id}.manifest.json")
        log(f"Backup complete: {backup_id}; db_bytes={manifest['databaseArchiveBytes']}; attachment_files={attachment_count}; encrypted=yes")
    finally:
        shutil.rmtree(temp, ignore_errors=True)


def safe_manifest(root: Path, backup_id: str) -> tuple[dict[str, Any], Path]:
    if not BACKUP_ID.fullmatch(backup_id):
        raise ProtectionError("Invalid backup identifier")
    manifest_path = root / f"{backup_id}.manifest.json"
    if manifest_path.is_symlink() or not manifest_path.is_file():
        raise ProtectionError("Backup manifest does not exist as a regular file")
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    if (not isinstance(data, dict) or not isinstance(data.get("encryption"), dict) or
            data.get("formatVersion") != 1 or data.get("backupId") != backup_id or
            data["encryption"].get("encrypted") is not True):
        raise ProtectionError("Backup manifest identity or encryption status is invalid")
    for key in ("databaseArchive", "attachmentBackupReference"):
        name = data.get(key)
        if not isinstance(name, str) or Path(name).name != name or name.startswith("."):
            raise ProtectionError("Manifest contains an unsafe archive path")
    return data, manifest_path


def checked_key_file(raw: str, description: str, *, private: bool) -> Path:
    key = Path(raw).expanduser()
    if not key.is_absolute() or key.is_symlink() or not key.is_file():
        raise ProtectionError(f"{description} must be an existing absolute regular file")
    if private and os.name != "nt" and stat.S_IMODE(key.stat().st_mode) & 0o077:
        raise ProtectionError(f"{description} permissions must exclude group and other access")
    return key


def verify_signature(path: Path, signature: Path, public_key: Path, env: dict[str, str]) -> None:
    if signature.is_symlink() or not signature.is_file():
        raise ProtectionError("Signed backup metadata signature is missing")
    run([require_tool("openssl"), "dgst", "-sha256", "-verify", str(public_key),
         "-signature", str(signature), str(path)], env=env)


def validate_checksum(path: Path, expected: str) -> None:
    if path.is_symlink() or not path.is_file() or not re.fullmatch(r"[0-9a-f]{64}", str(expected)) or sha256(path) != expected:
        raise ProtectionError("Archive is absent or its SHA-256 checksum does not match")


def extract_attachments(archive_path: Path, destination: Path, env: dict[str, str], identity: Path) -> int:
    temp = Path(tempfile.mkdtemp(prefix="campussync-restore-attachments-"))
    try:
        plain = temp / "attachments.tar.gz"
        run([require_tool("age"), "--decrypt", "--identity", str(identity), "--output", str(plain), str(archive_path)], env=env, stdout=subprocess.DEVNULL)
        with tarfile.open(plain, "r:gz") as archive:
            members = archive.getmembers()
            names: set[str] = set()
            files: dict[str, tarfile.TarInfo] = {}
            sums_member: tarfile.TarInfo | None = None
            for member in members:
                if not member.isfile() or member.name in names or (member.name != "SHA256SUMS.json" and not STORAGE_KEY.fullmatch(member.name)):
                    raise ProtectionError("Attachment archive contains unsafe members")
                names.add(member.name)
                if member.name == "SHA256SUMS.json":
                    sums_member = member
                else:
                    files[member.name] = member
            if sums_member is None:
                raise ProtectionError("Attachment archive has no checksum inventory")
            sums_stream = archive.extractfile(sums_member)
            if sums_stream is None:
                raise ProtectionError("Attachment checksum inventory is unreadable")
            checksums = json.loads(sums_stream.read().decode("utf-8"))
            expected = {item["file"]: item["sha256"] for item in checksums}
            if expected.keys() != files.keys():
                raise ProtectionError("Attachment archive inventory does not match its checksum inventory")
            for name, member in files.items():
                stream = archive.extractfile(member)
                if stream is None:
                    raise ProtectionError("Attachment archive member is unreadable")
                target = temp / name
                digest = hashlib.sha256()
                with target.open("xb") as out:
                    for block in iter(lambda: stream.read(1024 * 1024), b""):
                        digest.update(block)
                        out.write(block)
                if digest.hexdigest() != expected[name]:
                    raise ProtectionError("An attachment content checksum is invalid")
        repo = Path(__file__).resolve().parent.parent
        resolved_parent = destination.parent.resolve(strict=True)
        if (destination.exists() or destination.is_symlink() or
                not destination.name.startswith("campussync_restore_attachments_") or
                not destination.parent.is_dir() or resolved_parent == Path(destination.anchor) or
                resolved_parent == repo or repo in resolved_parent.parents):
            raise ProtectionError("Attachment restore target must not already exist")
        destination.mkdir(mode=0o700, parents=True)
        for name in files:
            path = destination / name
            (temp / name).replace(path)
            if os.name != "nt":
                os.chmod(path, 0o600)
        return len(files)
    finally:
        shutil.rmtree(temp, ignore_errors=True)


def command_restore(args: argparse.Namespace) -> None:
    root = store_path(args.backup_root)
    ensure_store(root)
    verify_key = checked_key_file(args.verify_key, "Manifest verification key", private=False)
    manifest, manifest_path = safe_manifest(root, args.backup_id)
    verify_signature(manifest_path, root / f"{args.backup_id}.manifest.sig", verify_key, safe_tool_env())
    if manifest.get("sourceEnvironment") == "production":
        raise ProtectionError("Production-source archives cannot be restored into disposable recovery targets")
    check_database_name(args.target_database, restore=True)
    if not DB_NAME.fullmatch(args.target_owner) or not DB_NAME.fullmatch(args.admin_user):
        raise ProtectionError("Restore owner and administrative role must be simple PostgreSQL identifiers")
    if args.target_environment != "disposable-recovery":
        raise ProtectionError("Restore is restricted to a disposable-recovery target")
    source = manifest["databaseArchive"]
    attachment_name = manifest["attachmentBackupReference"]
    db_archive, attachment_archive = root / source, root / attachment_name
    validate_checksum(db_archive, manifest["databaseArchiveSha256"])
    validate_checksum(attachment_archive, manifest["attachmentArchiveSha256"])
    identity = checked_key_file(args.age_identity, "Age identity", private=True)
    signing_key = checked_key_file(args.signing_key, "Restore receipt signing key", private=True)
    pg_restore, age, createdb = (require_tool(x) for x in ("pg_restore", "age", "createdb"))
    env = libpq_env(database="postgres", user=args.admin_user)
    target_identity = psql_scalar(env, "SELECT current_database() || '|' || current_setting('server_version_num')")
    try:
        actual_db, version_num = target_identity.split("|", 1)
        target_major = int(version_num) // 10000
    except ValueError as error:
        raise ProtectionError("Could not verify restore server identity/version") from error
    if actual_db != "postgres" or target_major != int(manifest["postgresMajor"]):
        raise ProtectionError("Restore target server identity or major version is incompatible")
    exists = psql_scalar(env, "SELECT count(*) FROM pg_database WHERE datname = " + "'" + args.target_database + "'")
    if exists != "0":
        raise ProtectionError("Restore target database already exists; no overwrite is allowed")
    log(f"About to create new disposable database {args.target_database!r} from backup {args.backup_id}.")
    if input(f"Type the exact target database name to continue: ").strip() != args.target_database:
        raise ProtectionError("Restore confirmation did not match; no database was created")
    temp = Path(tempfile.mkdtemp(prefix="campussync-db-restore-"))
    if os.name != "nt":
        os.chmod(temp, 0o700)
    target_created = False
    try:
        plain_db = temp / "database.dump"
        run([age, "--decrypt", "--identity", str(identity), "--output", str(plain_db), str(db_archive)], env=env, stdout=subprocess.DEVNULL)
        toc = run([pg_restore, "--list", str(plain_db)], env=env).stdout
        if len(re.findall(r"^\d+;\s+\d+\s+", toc, re.M)) < 1:
            raise ProtectionError("Decrypted database archive failed TOC validation")
        attachment_target = Path(args.attachment_target).expanduser()
        if not attachment_target.is_absolute() or attachment_target.exists() or attachment_target.is_symlink():
            raise ProtectionError("A new absolute attachment restore directory is required")
        if not attachment_target.name.startswith("campussync_restore_attachments_") or not attachment_target.parent.is_dir():
            raise ProtectionError("Attachment restore directory must use the isolated recovery name under an existing parent")
        repo = Path(__file__).resolve().parent.parent
        resolved_parent = attachment_target.parent.resolve(strict=True)
        if resolved_parent == Path(attachment_target.anchor) or resolved_parent == repo or repo in resolved_parent.parents:
            raise ProtectionError("Attachment restore directory must be outside the source repository")
        run([createdb, "--maintenance-db=postgres", "--owner", args.target_owner, args.target_database], env=env, stdout=subprocess.DEVNULL)
        target_created = True
        restore_env = dict(env)
        restore_env["PGDATABASE"] = args.target_database
        restore_env["PGUSER"] = args.target_owner
        run([pg_restore, "--exit-on-error", "--no-owner", "--no-acl", "--dbname", args.target_database, str(plain_db)], env=restore_env, stdout=subprocess.DEVNULL)
        count = extract_attachments(attachment_archive, attachment_target, env, identity)
        restored_env = dict(env)
        restored_env["PGDATABASE"] = args.target_database
        restored_env["PGUSER"] = args.target_owner
        if verify_attachment_consistency(restored_env, attachment_target) != {path.name for path in attachment_target.iterdir()}:
            raise ProtectionError("Restored support attachment metadata and files do not match")
        receipt = {"formatVersion": 1, "backupId": args.backup_id,
                   "verifiedAtUtc": dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z"),
                   "verification": "pg_restore-exit-0-and-attachment-checksums-valid",
                   "businessReconciled": False}
        receipt_temp = temp / f"{args.backup_id}.restore-verified.json"
        receipt_temp.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
        receipt_signature = temp / f"{args.backup_id}.restore-verified.sig"
        run([require_tool("openssl"), "dgst", "-sha256", "-sign", str(signing_key),
             "-out", str(receipt_signature), str(receipt_temp)], env=env, stdout=subprocess.DEVNULL)
        receipt_signature.replace(root / receipt_signature.name)
        receipt_temp.replace(root / receipt_temp.name)
        log(f"Restore completed into {args.target_database}; attachment_files={count}. Target remains isolated and inactive.")
    except Exception:
        if target_created:
            log(f"Restore did not fully complete. Preserve evidence; isolated target {args.target_database} was intentionally not dropped.")
        raise
    finally:
        shutil.rmtree(temp, ignore_errors=True)


def command_attest_reconciled(args: argparse.Namespace) -> None:
    root = store_path(args.backup_root)
    ensure_store(root)
    verify_key = checked_key_file(args.verify_key, "Manifest verification key", private=False)
    signing_key = checked_key_file(args.signing_key, "Reconciliation attestation signing key", private=True)
    if not re.fullmatch(r"[A-Za-z0-9._-]{1,64}", args.operator_id):
        raise ProtectionError("Operator ID must be a short non-secret audit identifier")
    manifest, manifest_path = safe_manifest(root, args.backup_id)
    verify_signature(manifest_path, root / f"{args.backup_id}.manifest.sig", verify_key, safe_tool_env())
    if manifest.get("sourceEnvironment") == "production":
        raise ProtectionError("Production-source sets cannot be attested by the disposable recovery workflow")
    receipt_path = root / f"{args.backup_id}.restore-verified.json"
    receipt_signature = root / f"{args.backup_id}.restore-verified.sig"
    verify_signature(receipt_path, receipt_signature, verify_key, safe_tool_env())
    receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
    if (not isinstance(receipt, dict) or receipt.get("formatVersion") != 1 or
            receipt.get("backupId") != args.backup_id or
            receipt.get("verification") != "pg_restore-exit-0-and-attachment-checksums-valid"):
        raise ProtectionError("A successful database and attachment restore receipt is required first")
    phrase = f"BUSINESS RECONCILIATION PASSED {args.backup_id}"
    if input("Type " + phrase + " after completing POST_RECOVERY_RECONCILIATION.md: ").strip() != phrase:
        raise ProtectionError("Business reconciliation was not attested")
    receipt["businessReconciled"] = True
    receipt["businessReconciliationAttestedAtUtc"] = dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z")
    receipt["attestedBy"] = args.operator_id
    temp_dir = Path(tempfile.mkdtemp(prefix="campussync-reconcile-attestation-", dir=root))
    try:
        receipt_temp = temp_dir / receipt_path.name
        receipt_temp.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
        signature_temp = temp_dir / receipt_signature.name
        run([require_tool("openssl"), "dgst", "-sha256", "-sign", str(signing_key),
             "-out", str(signature_temp), str(receipt_temp)], env=safe_tool_env())
        signature_temp.replace(receipt_signature)
        receipt_temp.replace(receipt_path)
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)
    log(f"Reconciliation attestation recorded for {args.backup_id}; no service was activated.")


def load_valid_backups(root: Path, verify_key: Path) -> list[tuple[dict[str, Any], dt.datetime]]:
    valid = []
    for manifest_path in sorted(root.glob("*.manifest.json")):
        if manifest_path.is_symlink() or not manifest_path.is_file():
            continue
        backup_id = manifest_path.name.removesuffix(".manifest.json")
        try:
            manifest, _ = safe_manifest(root, backup_id)
            verify_signature(manifest_path, root / f"{backup_id}.manifest.sig", verify_key, safe_tool_env())
            validate_checksum(root / manifest["databaseArchive"], manifest["databaseArchiveSha256"])
            validate_checksum(root / manifest["attachmentBackupReference"], manifest["attachmentArchiveSha256"])
            created = dt.datetime.fromisoformat(manifest["createdAtUtc"].replace("Z", "+00:00"))
            if created.tzinfo is None:
                continue
            receipt_path = root / f"{backup_id}.restore-verified.json"
            receipt_sig = root / f"{backup_id}.restore-verified.sig"
            if receipt_path.is_file() and receipt_sig.is_file() and not receipt_path.is_symlink():
                verify_signature(receipt_path, receipt_sig, verify_key, safe_tool_env())
                receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
                if (receipt.get("formatVersion") == 1 and receipt.get("backupId") == backup_id
                        and receipt.get("businessReconciled") is True):
                    manifest["reconciliationAttestedAtUtc"] = receipt["businessReconciliationAttestedAtUtc"]
            valid.append((manifest, created.astimezone(dt.timezone.utc)))
        except (ProtectionError, ValueError, KeyError, TypeError, json.JSONDecodeError):
            continue
    return valid


def command_retention(args: argparse.Namespace) -> None:
    root = store_path(args.backup_root)
    ensure_store(root)
    verify_key = checked_key_file(args.verify_key, "Manifest verification key", private=False)
    backups = load_valid_backups(root, verify_key)
    if not backups:
        raise ProtectionError("No checksum-valid backup sets found; retention will not delete anything")
    backups.sort(key=lambda item: item[1], reverse=True)
    keep: set[str] = set()
    reconciled = [manifest for manifest, _ in backups if manifest.get("reconciliationAttestedAtUtc")]
    if not reconciled:
        log("Retention is fail-closed: no business-reconciled recovery point is attested, so no backup sets are eligible for deletion.")
        return
    latest_reconciled = max(reconciled, key=lambda item: item["reconciliationAttestedAtUtc"])["backupId"]
    now = dt.datetime.now(dt.timezone.utc)
    daily_dates: set[dt.date] = set()
    weekly: set[tuple[int, int]] = set()
    monthly: set[tuple[int, int]] = set()
    for manifest, created in backups:
        backup_id = manifest["backupId"]
        klass = manifest.get("backupClass")
        age_days = (now - created).days
        if klass == "pre-migration" or backup_id in {backups[0][0]["backupId"], latest_reconciled}:
            keep.add(backup_id)
        elif age_days < 7 and created.date() not in daily_dates:
            daily_dates.add(created.date())
            keep.add(backup_id)
        elif 7 <= age_days < 35 and created.isocalendar()[:2] not in weekly:
            weekly.add(created.isocalendar()[:2])
            keep.add(backup_id)
        elif 35 <= age_days < 365 and (created.year, created.month) not in monthly:
            monthly.add((created.year, created.month))
            keep.add(backup_id)
        elif age_days >= 365:
            pass
    delete = [manifest for manifest, _ in backups if manifest["backupId"] not in keep and manifest.get("backupClass") == "regular"]
    log(f"Retention preview: valid_sets={len(backups)} keep={len(keep)} eligible_for_removal={len(delete)} mode={'APPLY' if args.apply else 'DRY-RUN'}")
    for manifest in delete:
        log(f"would remove backup set {manifest['backupId']}")
    if not args.apply or not delete:
        return
    if input("Type DELETE EXPIRED CAMPUSSYNC BACKUPS to remove only the listed regular backup sets: ").strip() != "DELETE EXPIRED CAMPUSSYNC BACKUPS":
        raise ProtectionError("Retention deletion confirmation did not match")
    if len(load_valid_backups(root, verify_key)) == 0:
        raise ProtectionError("Backup validity changed; refusing cleanup")
    for manifest in delete:
        backup_id = manifest["backupId"]
        for name in (manifest["databaseArchive"], manifest["attachmentBackupReference"],
                     f"{backup_id}.manifest.json", f"{backup_id}.manifest.sig",
                     f"{backup_id}.restore-verified.json", f"{backup_id}.restore-verified.sig"):
            file = root / name
            if not file.exists():
                continue
            if file.parent != root or file.is_symlink() or not file.is_file():
                raise ProtectionError("Retention target failed namespace/path checks; stopping")
            file.unlink()
    log(f"Removed {len(delete)} expired regular backup sets; newest usable set and pre-migration sets are preserved.")


def parser() -> argparse.ArgumentParser:
    root = argparse.ArgumentParser(description=__doc__)
    commands = root.add_subparsers(dest="command", required=True)
    init = commands.add_parser("init-store", help="mark a new empty dedicated backup directory")
    init.add_argument("--root", required=True)
    init.set_defaults(func=command_init)

    backup = commands.add_parser("backup", help="create encrypted PostgreSQL and support-file backup set")
    backup.add_argument("--environment", required=True, choices=["disposable-qa", "synthetic-staging", "production"])
    backup.add_argument("--expected-database", required=True)
    backup.add_argument("--backup-root", required=True)
    backup.add_argument("--age-recipient", required=True)
    backup.add_argument("--signing-key", required=True, help="absolute private key used to sign the manifest")
    backup.add_argument("--attachment-dir", required=True)
    backup.add_argument("--attachments-quiesced", action="store_true")
    backup.add_argument("--backup-class", choices=["regular", "pre-migration"], default="regular")
    backup.add_argument("--label", default="")
    backup.add_argument("--confirm-production", action="store_true")
    backup.set_defaults(func=command_backup)

    restore = commands.add_parser("restore", help="restore only to a new disposable recovery DB")
    restore.add_argument("--backup-root", required=True)
    restore.add_argument("--backup-id", required=True)
    restore.add_argument("--target-environment", required=True)
    restore.add_argument("--target-database", required=True)
    restore.add_argument("--target-owner", required=True)
    restore.add_argument("--attachment-target", required=True)
    restore.add_argument("--age-identity", required=True)
    restore.add_argument("--verify-key", required=True, help="absolute public key used to authenticate the manifest")
    restore.add_argument("--signing-key", required=True, help="absolute private key used to sign restore evidence")
    restore.add_argument("--admin-user", required=True)
    restore.set_defaults(func=command_restore)

    attest = commands.add_parser("attest-reconciled", help="record signed manual business-invariant reconciliation")
    attest.add_argument("--backup-root", required=True)
    attest.add_argument("--backup-id", required=True)
    attest.add_argument("--verify-key", required=True)
    attest.add_argument("--signing-key", required=True)
    attest.add_argument("--operator-id", required=True)
    attest.set_defaults(func=command_attest_reconciled)

    retention = commands.add_parser("retention", help="preview or explicitly remove expired backup sets")
    retention.add_argument("--backup-root", required=True)
    retention.add_argument("--verify-key", required=True)
    retention.add_argument("--apply", action="store_true")
    retention.set_defaults(func=command_retention)
    return root


if __name__ == "__main__":
    try:
        parsed = parser().parse_args()
        parsed.func(parsed)
    except (ProtectionError, OSError, KeyError, TypeError, json.JSONDecodeError, tarfile.TarError) as error:
        print(f"db-protection: {error}", file=sys.stderr)
        sys.exit(2)
