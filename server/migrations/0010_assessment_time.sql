ALTER TABLE hmaa_events ADD COLUMN actual_minutes INTEGER CHECK (
    actual_minutes IS NULL OR (event = 'iniciada' AND actual_minutes BETWEEN 0 AND 1440)
);
