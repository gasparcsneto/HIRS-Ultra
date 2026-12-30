CREATE TABLE consent_events (
    id INTEGER PRIMARY KEY,
    protocol_version TEXT NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('aceito', 'revogado')),
    occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE runs (
    id TEXT PRIMARY KEY NOT NULL,
    consent_event_id INTEGER NOT NULL REFERENCES consent_events(id),
    protocol_version TEXT NOT NULL,
    fixture_id TEXT NOT NULL,
    fixture_version TEXT NOT NULL,
    scoring_version TEXT NOT NULL,
    recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    context TEXT NOT NULL CHECK (context = 'demonstracao_sintetica'),
    answers_json TEXT NOT NULL CHECK (json_valid(answers_json)),
    exact_count INTEGER NOT NULL CHECK (exact_count >= 0),
    item_count INTEGER NOT NULL CHECK (item_count > 0 AND exact_count <= item_count),
    source TEXT NOT NULL,
    uncertainty TEXT NOT NULL
) STRICT;
