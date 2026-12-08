ALTER TABLE lobbies ADD COLUMN rule_preferences jsonb;
ALTER TABLE lobby_seats ADD COLUMN reconnect_until timestamptz;
