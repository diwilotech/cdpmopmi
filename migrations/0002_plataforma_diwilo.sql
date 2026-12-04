ALTER TABLE businesses ADD COLUMN paid_until TEXT;
ALTER TABLE users ADD COLUMN invite_hash TEXT;
CREATE INDEX idx_users_invite ON users(invite_hash);
