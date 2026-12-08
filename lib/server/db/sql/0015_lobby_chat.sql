ALTER TABLE lobbies ADD COLUMN chat_messages jsonb NOT NULL DEFAULT '[]'::jsonb;
