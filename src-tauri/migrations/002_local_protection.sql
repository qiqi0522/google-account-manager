-- The account key is wrapped for the current Windows user; no application master password is required.
ALTER TABLE vault_meta ADD COLUMN protected_key BLOB NOT NULL DEFAULT X'';
PRAGMA user_version = 2;
