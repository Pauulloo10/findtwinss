CREATE TABLE preferences (
  user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('solo', 'duel')),
  difficulty text NOT NULL CHECK (difficulty IN ('facile', 'moyen', 'difficile')),
  sounds_enabled boolean NOT NULL
);
