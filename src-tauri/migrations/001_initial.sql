-- Metadata: singleton vault header; salt and verifier contain no plaintext credentials.
CREATE TABLE vault_meta (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    salt BLOB NOT NULL,
    verifier BLOB NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);
-- Every account field is inside payload; only opaque IDs, keyed email hashes and UTC timestamps remain visible.
CREATE TABLE accounts (
    id TEXT PRIMARY KEY,
    email_hash BLOB NOT NULL,
    payload BLOB NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX uk_accounts_email_hash ON accounts(email_hash);
PRAGMA user_version = 1;
