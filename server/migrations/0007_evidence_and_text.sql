CREATE VIEW hiie_sources AS
SELECT 'dpe' AS method, id, context, recorded_at AS observed_at, 'contagem_textual' AS evidence
  FROM digital_sources WHERE revoked_at IS NULL AND missing_reason IS NULL
UNION ALL
SELECT 'caderno', id, context, recorded_at, activity_id FROM personal_entries
UNION ALL
SELECT 'avaliacao_externa', id, NULL, assessed_on, 'resultado_com_proveniencia_declarada' FROM professional_results
UNION ALL
SELECT 'sessao', id, NULL, closed_at, kind FROM research_sessions WHERE status='encerrada';

CREATE TABLE evidence_links (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id INTEGER NOT NULL REFERENCES personal_profile(id) ON DELETE CASCADE,
    node_id TEXT NOT NULL,
    node_version INTEGER NOT NULL CHECK (node_version > 0),
    method TEXT NOT NULL CHECK (method IN ('dpe', 'caderno', 'avaliacao_externa', 'sessao')),
    source_id TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('relacionada', 'contraria', 'inconclusiva')),
    linked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    consent_version TEXT NOT NULL,
    consent_accepted_at TEXT NOT NULL,
    UNIQUE(node_id, node_version, method, source_id)
) STRICT;

CREATE TRIGGER evidence_delete_dpe AFTER DELETE ON digital_sources
BEGIN
    DELETE FROM evidence_links WHERE method='dpe' AND source_id=OLD.id;
END;
CREATE TRIGGER evidence_revoke_dpe AFTER UPDATE OF revoked_at ON digital_sources WHEN NEW.revoked_at IS NOT NULL
BEGIN
    DELETE FROM evidence_links WHERE method='dpe' AND source_id=OLD.id;
END;
CREATE TRIGGER evidence_delete_entry AFTER DELETE ON personal_entries
BEGIN
    DELETE FROM evidence_links WHERE method='caderno' AND source_id=OLD.id;
END;
CREATE TRIGGER evidence_delete_assessment AFTER DELETE ON professional_results
BEGIN
    DELETE FROM evidence_links WHERE method='avaliacao_externa' AND source_id=OLD.id;
END;
CREATE TRIGGER evidence_delete_session AFTER DELETE ON research_sessions
BEGIN
    DELETE FROM evidence_links WHERE method='sessao' AND source_id=OLD.id;
END;

ALTER TABLE digital_sources ADD COLUMN mattr20 REAL CHECK (
    mattr20 IS NULL OR (mattr20 > 0 AND mattr20 <= 1 AND words >= 20
    AND revoked_at IS NULL AND missing_reason IS NULL AND words IS NOT NULL)
);
