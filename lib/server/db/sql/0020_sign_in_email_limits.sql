-- Per-inbox resend limits shared by all web workers. No code or address is stored.
CREATE TABLE IF NOT EXISTS sign_in_email_limits (
  recipient_key TEXT PRIMARY KEY,
  last_request TIMESTAMPTZ NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  requests INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sign_in_email_limits_last_request_idx
  ON sign_in_email_limits (last_request);

-- One shared counter for sign-in requests sent through this installation.
CREATE TABLE IF NOT EXISTS sign_in_email_months (
  month_start DATE PRIMARY KEY,
  requests INTEGER NOT NULL
);
