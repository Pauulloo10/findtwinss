CREATE TABLE solo_results (
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id uuid NOT NULL,
  difficulty text NOT NULL CHECK (difficulty IN ('facile', 'moyen', 'difficile')),
  score numeric(6, 1) NOT NULL CHECK (score > 0),
  duration_ms integer NOT NULL CHECK (duration_ms >= 0),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (user_id, game_id)
);

CREATE INDEX solo_results_ranking_idx ON solo_results
  (difficulty, score DESC, duration_ms, recorded_at, game_id, user_id);
