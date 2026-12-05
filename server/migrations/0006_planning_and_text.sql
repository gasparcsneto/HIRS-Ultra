ALTER TABLE research_sessions ADD COLUMN stopped TEXT CHECK (
    stopped IS NULL OR (stopped IN ('recusada', 'interrompida') AND status IN ('planejada', 'aguarda_autorizacao'))
);

ALTER TABLE digital_sources ADD COLUMN paragraph_blocks INTEGER CHECK (
    paragraph_blocks IS NULL OR (paragraph_blocks >= 1 AND paragraph_blocks <= nonempty_lines
    AND revoked_at IS NULL AND missing_reason IS NULL AND nonempty_lines IS NOT NULL)
);
