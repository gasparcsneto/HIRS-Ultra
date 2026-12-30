ALTER TABLE research_sessions ADD COLUMN consent_version TEXT;
ALTER TABLE research_sessions ADD COLUMN consent_accepted_at TEXT
    CHECK ((consent_version IS NULL) = (consent_accepted_at IS NULL));
