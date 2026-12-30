CREATE TABLE personal_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    alias TEXT NOT NULL CHECK (length(alias) BETWEEN 1 AND 60),
    consent_version TEXT NOT NULL,
    accepted_at TEXT NOT NULL,
    revoked_at TEXT
) STRICT;

CREATE TABLE personal_entries (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id INTEGER NOT NULL REFERENCES personal_profile(id) ON DELETE CASCADE,
    activity_id TEXT NOT NULL,
    activity_version TEXT NOT NULL,
    consent_version TEXT NOT NULL,
    consent_accepted_at TEXT NOT NULL,
    context TEXT CHECK (context IN ('estudo', 'trabalho', 'cotidiano')),
    narrative TEXT NOT NULL CHECK (length(narrative) BETWEEN 1 AND 4096),
    recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;

ALTER TABLE digital_sources ADD COLUMN nonempty_lines INTEGER CHECK (nonempty_lines > 0);
