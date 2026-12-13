"""Read-only target and namespace guard regression tests for db-protection."""
import importlib.util
import unittest
from pathlib import Path


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "db-protection.py"
SPEC = importlib.util.spec_from_file_location("db_protection", SCRIPT)
db_protection = importlib.util.module_from_spec(SPEC)
assert SPEC.loader is not None
SPEC.loader.exec_module(db_protection)


class DatabaseProtectionGuardTests(unittest.TestCase):
    def test_rejects_protected_main_database(self):
        with self.assertRaises(db_protection.ProtectionError):
            db_protection.check_database_name("campussync")

    def test_rejects_protected_persistent_qa_database(self):
        with self.assertRaises(db_protection.ProtectionError):
            db_protection.check_database_name("campussync_qa")

    def test_rejects_invalid_database_identifier(self):
        for value in ("CampusSync", "bad-name", "name;drop", "", "a" * 64):
            with self.subTest(value=value), self.assertRaises(db_protection.ProtectionError):
                db_protection.check_database_name(value)

    def test_accepts_run_owned_disposable_database_name(self):
        db_protection.check_database_name("campussync_test_0123456789ab")

    def test_restore_requires_restore_namespace(self):
        with self.assertRaises(db_protection.ProtectionError):
            db_protection.check_database_name("campussync_test_0123456789ab", restore=True)

    def test_restore_rejects_main_and_persistent_qa_targets(self):
        for value in ("campussync", "campussync_qa"):
            with self.subTest(value=value), self.assertRaises(db_protection.ProtectionError):
                db_protection.check_database_name(value, restore=True)

    def test_accepts_new_restore_database_name(self):
        db_protection.check_database_name("campussync_restore_20261212_ci01", restore=True)

    def test_backup_store_cannot_be_inside_source_tree(self):
        with self.assertRaises(db_protection.ProtectionError):
            db_protection.store_path(str(SCRIPT.parent.parent / "backups"))


if __name__ == "__main__":
    unittest.main()
