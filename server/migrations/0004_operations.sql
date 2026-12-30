CREATE TABLE digital_sources_next (
    id TEXT PRIMARY KEY NOT NULL,
    channel TEXT NOT NULL CHECK (channel IN ('arquivo_txt', 'arquivo_json', 'arquivo_csv', 'texto_colado')),
    context TEXT CHECK (context IN ('estudo', 'trabalho', 'cotidiano')),
    consent_version TEXT NOT NULL,
    extractor_version TEXT NOT NULL,
    recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    revoked_at TEXT,
    missing_reason TEXT CHECK (missing_reason IN ('indisponivel')),
    characters INTEGER,
    words INTEGER,
    distinct_words INTEGER,
    nonempty_lines INTEGER CHECK (nonempty_lines > 0),
    document_units INTEGER CHECK (document_units > 0),
    theme TEXT CHECK (theme IN ('aprendizagem', 'projeto', 'rotina', 'comunicacao')),
    CHECK (context IS NULL OR revoked_at IS NULL),
    CHECK (theme IS NULL OR revoked_at IS NULL),
    CHECK ((revoked_at IS NULL AND missing_reason IS NULL) OR
           (nonempty_lines IS NULL AND document_units IS NULL)),
    CHECK (
        (revoked_at IS NOT NULL AND missing_reason IS NULL AND characters IS NULL AND words IS NULL AND distinct_words IS NULL)
        OR (revoked_at IS NULL AND missing_reason IS NOT NULL AND characters IS NULL AND words IS NULL AND distinct_words IS NULL)
        OR (revoked_at IS NULL AND missing_reason IS NULL AND characters IS NOT NULL AND characters > 0
            AND words IS NOT NULL AND words >= 0 AND distinct_words IS NOT NULL AND distinct_words BETWEEN 0 AND words)
    )
) STRICT;

INSERT INTO digital_sources_next (id, channel, context, consent_version, extractor_version,
    recorded_at, revoked_at, missing_reason, characters, words, distinct_words, nonempty_lines)
SELECT id, channel, context, consent_version, extractor_version, recorded_at, revoked_at,
    missing_reason, characters, words, distinct_words, nonempty_lines
FROM digital_sources ORDER BY rowid;

DROP TABLE digital_sources;
ALTER TABLE digital_sources_next RENAME TO digital_sources;

CREATE TABLE research_sessions (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id INTEGER NOT NULL REFERENCES personal_profile(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('autorreflexao', 'observacao', 'experimento', 'avaliacao', 'hipotese')),
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    planned_for TEXT CHECK (date(planned_for) IS planned_for),
    status TEXT NOT NULL CHECK (status IN ('planejada', 'encerrada', 'aguarda_autorizacao')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    closed_at TEXT,
    CHECK ((kind = 'avaliacao') = (status = 'aguarda_autorizacao')),
    CHECK ((status = 'encerrada') = (closed_at IS NOT NULL))
) STRICT;
