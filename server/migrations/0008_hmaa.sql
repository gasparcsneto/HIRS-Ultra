CREATE TABLE hmaa_plan (
    profile_id INTEGER PRIMARY KEY REFERENCES personal_profile(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK (revision >= 1),
    status TEXT NOT NULL CHECK (status IN ('ativo', 'pausado', 'interrompido')),
    settings_json TEXT NOT NULL CHECK (json_valid(settings_json)),
    objective_revision INTEGER NOT NULL CHECK (objective_revision BETWEEN 1 AND revision),
    consent_version TEXT NOT NULL,
    consent_accepted_at TEXT NOT NULL
) STRICT;

CREATE TABLE hmaa_events (
    id INTEGER PRIMARY KEY,
    profile_id INTEGER NOT NULL REFERENCES personal_profile(id) ON DELETE CASCADE,
    event TEXT NOT NULL CHECK (event IN ('configurada', 'pausada', 'retomada', 'interrompida',
        'iniciada', 'concluida', 'recusada', 'atividade_interrompida')),
    revision INTEGER NOT NULL CHECK (revision >= 1),
    scope_id TEXT,
    scope_revision INTEGER,
    activity_id TEXT,
    activity_edition TEXT,
    purpose TEXT NOT NULL,
    objective_revision INTEGER NOT NULL CHECK (objective_revision BETWEEN 1 AND revision),
    consent_version TEXT NOT NULL,
    consent_accepted_at TEXT NOT NULL,
    evidence_id TEXT REFERENCES evidence_links(id) ON DELETE SET NULL,
    minutes INTEGER NOT NULL DEFAULT 0 CHECK (minutes >= 0),
    effort INTEGER NOT NULL DEFAULT 0 CHECK (effort >= 0),
    happened_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    CHECK ((scope_id IS NULL) = (activity_id IS NULL)),
    CHECK ((activity_id IS NULL) = (activity_edition IS NULL))
) STRICT;
