-- Live game seats keep the guest ID captured when the player joined.
CREATE TABLE claimed_guest_accounts (
  guest_account_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE ON UPDATE CASCADE
);
