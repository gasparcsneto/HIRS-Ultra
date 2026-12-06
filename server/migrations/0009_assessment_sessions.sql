CREATE TABLE hmaa_sessions (
    profile_id INTEGER NOT NULL REFERENCES hmaa_plan(profile_id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK (revision > 1),
    opened_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    PRIMARY KEY (profile_id, revision)
) STRICT;
