ALTER TABLE archived_matches
  ADD COLUMN match_kind TEXT CHECK (match_kind IN ('public', 'lobby', 'bot_game', 'scenario')),
  ADD COLUMN end_reason TEXT CHECK (end_reason IN ('victoryPoints', 'Resignation', 'Disconnect Forfeit', 'AFK Forfeit'));

-- Registered by the web matchmaking creator. A directly created live match
-- can supply arbitrary setupData, so a marker there alone cannot make it rated.
CREATE TABLE public_matchmaking_matches (
  match_id TEXT PRIMARY KEY
);

-- A verified claim changes the account's primary key. Old live seats still
-- carry the guest ID, so resolve it here until those games finish.
CREATE TABLE rating_account_aliases (
  former_account_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX rating_account_aliases_account_idx ON rating_account_aliases (account_id);

CREATE TABLE rating_changes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  archived_match_id UUID NOT NULL,
  seat_id TEXT NOT NULL,
  account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL ON UPDATE CASCADE,
  rated_at TIMESTAMPTZ NOT NULL,
  last_rated_at_before TIMESTAMPTZ,
  rating_before DOUBLE PRECISION NOT NULL,
  rating_after DOUBLE PRECISION NOT NULL,
  deviation_before DOUBLE PRECISION NOT NULL,
  deviation_after DOUBLE PRECISION NOT NULL,
  volatility_before DOUBLE PRECISION NOT NULL,
  volatility_after DOUBLE PRECISION NOT NULL,
  rated_games_after INTEGER NOT NULL CHECK (rated_games_after > 0),
  last_rated_at TIMESTAMPTZ NOT NULL,
  UNIQUE (archived_match_id, seat_id),
  UNIQUE (archived_match_id, account_id),
  FOREIGN KEY (archived_match_id, seat_id)
    REFERENCES archived_match_players (archived_match_id, seat_id) ON DELETE CASCADE
);

CREATE INDEX rating_changes_account_sequence_idx ON rating_changes (account_id, id DESC);
CREATE INDEX rating_changes_account_rated_at_idx ON rating_changes (account_id, rated_at);
