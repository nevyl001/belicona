CREATE TABLE IF NOT EXISTS stored_files (
  path text PRIMARY KEY,
  mime text NOT NULL,
  bytes bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS preview_mailbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE stored_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE preview_mailbox ENABLE ROW LEVEL SECURITY;
