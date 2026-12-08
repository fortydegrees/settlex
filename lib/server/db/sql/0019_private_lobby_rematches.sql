ALTER TABLE lobby_seats ADD COLUMN awaiting_return boolean NOT NULL DEFAULT false;
CREATE INDEX lobbies_match_idx ON lobbies (game_match_id) WHERE game_match_id IS NOT NULL;
