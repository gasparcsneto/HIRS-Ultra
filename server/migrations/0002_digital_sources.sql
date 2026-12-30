CREATE TABLE digital_sources (
    id TEXT PRIMARY KEY NOT NULL,
    channel TEXT NOT NULL CHECK (channel IN ('arquivo_txt', 'texto_colado')),
    context TEXT CHECK (context IN ('estudo', 'trabalho', 'cotidiano')),
    consent_version TEXT NOT NULL,
    extractor_version TEXT NOT NULL,
    recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    revoked_at TEXT,
    missing_reason TEXT CHECK (missing_reason IN ('indisponivel')),
    characters INTEGER,
    words INTEGER,
    distinct_words INTEGER,
    CHECK (context IS NULL OR revoked_at IS NULL),
    CHECK (
        (revoked_at IS NOT NULL AND missing_reason IS NULL AND characters IS NULL AND words IS NULL AND distinct_words IS NULL)
        OR (revoked_at IS NULL AND missing_reason IS NOT NULL AND characters IS NULL AND words IS NULL AND distinct_words IS NULL)
        OR (revoked_at IS NULL AND missing_reason IS NULL AND characters IS NOT NULL AND characters > 0
            AND words IS NOT NULL AND words >= 0 AND distinct_words IS NOT NULL AND distinct_words BETWEEN 0 AND words)
    )
) STRICT;
