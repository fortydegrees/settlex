-- Custom game lobbies. A lobby is a waiting room the website owns: its host,
-- settings, seats, colours and ready flags can all change while people wait.
-- The boardgame.io match is only created when the host starts the game.
CREATE TABLE IF NOT EXISTS lobbies (
  id TEXT PRIMARY KEY,
  visibility TEXT NOT NULL CHECK (visibility IN ('private', 'public')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'started', 'closed')),
  closed_reason TEXT,
  -- ON UPDATE CASCADE: claiming a guest account renames accounts.id.
  host_account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE ON UPDATE CASCADE,
  seat_count INTEGER NOT NULL CHECK (seat_count BETWEEN 2 AND 4),
  settings_json JSONB NOT NULL,
  game_match_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  -- Start's lease while it creates the game outside the row lock: who holds it
  -- and since when. A lapsed lease frees the lobby again.
  starting_at TIMESTAMPTZ,
  start_token TEXT
);

CREATE INDEX IF NOT EXISTS lobbies_public_listing_idx
  ON lobbies (status, created_at DESC)
  WHERE visibility = 'public';

-- Abandoned lobbies are closed in bulk, and hosts are capped per account.
CREATE INDEX IF NOT EXISTS lobbies_open_idx
  ON lobbies (created_at)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS lobbies_host_idx
  ON lobbies (host_account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS lobby_seats (
  lobby_id TEXT NOT NULL REFERENCES lobbies(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE ON UPDATE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  color TEXT,
  ready BOOLEAN NOT NULL DEFAULT FALSE,
  -- Filled in at Start: the seat in the game match and its credentials, handed
  -- only to this account when it enters the game.
  game_player_id TEXT,
  game_credentials TEXT,
  PRIMARY KEY (lobby_id, account_id)
);

CREATE INDEX IF NOT EXISTS lobby_seats_account_idx ON lobby_seats (account_id);
