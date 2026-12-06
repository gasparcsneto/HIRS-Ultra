CREATE TABLE hmaa_drafts (
    start_id INTEGER PRIMARY KEY REFERENCES hmaa_events(id) ON DELETE CASCADE,
    guide_version TEXT NOT NULL,
    context TEXT NOT NULL CHECK (context IN ('estudo', 'trabalho', 'cotidiano')),
    answers_json TEXT NOT NULL CHECK (json_valid(answers_json) AND json_type(answers_json) = 'object'),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;

ALTER TABLE personal_entries ADD COLUMN protocol_guide_version TEXT
    CHECK (protocol_guide_version IS NULL OR length(protocol_guide_version) BETWEEN 1 AND 20);
