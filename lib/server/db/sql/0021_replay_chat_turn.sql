-- Setup is turn zero. Earlier recordings have no reliable turn anchor.
ALTER TABLE archived_match_chat_messages
  ADD COLUMN IF NOT EXISTS replay_turn INTEGER CHECK (replay_turn >= 0);
