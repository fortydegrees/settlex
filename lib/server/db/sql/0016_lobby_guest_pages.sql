ALTER TABLE lobby_seats ADD COLUMN page_presence jsonb NOT NULL DEFAULT '{}'::jsonb;
