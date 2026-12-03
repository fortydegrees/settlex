-- Profile pages and game history.

-- A player's finished games: every history page starts from their seats.
CREATE INDEX IF NOT EXISTS archived_match_players_account_match_idx
  ON archived_match_players (account_id, archived_match_id)
  WHERE account_id IS NOT NULL;

-- /u/<name> finds the account by name, whatever the URL's casing.
CREATE INDEX IF NOT EXISTS accounts_current_username_lower_idx
  ON accounts (LOWER(current_username));

-- A name the player used before redirects to their current one.
CREATE INDEX IF NOT EXISTS username_history_username_lower_idx
  ON username_history (LOWER(username));
