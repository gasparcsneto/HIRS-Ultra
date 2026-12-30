CREATE TABLE professional_results (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id INTEGER NOT NULL REFERENCES personal_profile(id) ON DELETE CASCADE,
    instrument TEXT NOT NULL CHECK (length(instrument) BETWEEN 1 AND 110),
    edition TEXT NOT NULL CHECK (length(edition) BETWEEN 1 AND 60),
    measure TEXT NOT NULL CHECK (length(measure) BETWEEN 1 AND 110),
    reported_value REAL NOT NULL,
    unit TEXT NOT NULL CHECK (length(unit) BETWEEN 1 AND 40),
    assessed_on TEXT NOT NULL,
    professional_reference TEXT NOT NULL CHECK (length(professional_reference) BETWEEN 1 AND 100),
    document_sha256 TEXT CHECK (document_sha256 IS NULL OR length(document_sha256) = 64),
    profile_consent_version TEXT NOT NULL,
    profile_accepted_at TEXT NOT NULL,
    import_consent_version TEXT NOT NULL,
    imported_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;

ALTER TABLE digital_sources ADD COLUMN punctuation_marks INTEGER CHECK (
    punctuation_marks IS NULL OR (punctuation_marks >= 0 AND punctuation_marks <= characters
    AND revoked_at IS NULL AND missing_reason IS NULL AND characters IS NOT NULL)
);
