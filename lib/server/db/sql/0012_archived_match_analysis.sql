-- Post-game SettleGraph analysis for the replay's analysis board. Computed
-- after archiving, off the live game path, so a match is archived first and
-- analysed later; it can stay 'not-recorded' (analysis off, or still queued).
ALTER TABLE archived_match_replays
  ADD COLUMN IF NOT EXISTS analysis_json JSONB,
  ADD COLUMN IF NOT EXISTS analysis_status TEXT NOT NULL DEFAULT 'not-recorded',
  ADD COLUMN IF NOT EXISTS analysis_error_code TEXT;

ALTER TABLE archived_match_replays
  ADD CONSTRAINT archived_match_analysis_status_check CHECK (
    (analysis_status = 'not-recorded' AND analysis_json IS NULL AND analysis_error_code IS NULL)
    OR (analysis_status = 'unavailable' AND analysis_json IS NULL
        AND COALESCE(analysis_error_code IN ('no-positions', 'worker-error', 'worker-exit', 'worker-start', 'timeout', 'capacity'), FALSE))
    OR (analysis_status = 'ready' AND analysis_error_code IS NULL
        AND COALESCE(analysis_json->>'format' = 'settlehex-analysis', FALSE)
        AND COALESCE(jsonb_typeof(analysis_json->'positions') = 'array', FALSE))
  );
