-- Backgammon for Peace — Database Schema
-- Deploy to Supabase via: Dashboard → SQL Editor → paste and run

-- ═══════════════════════════════════════════════════════════════════
-- TABLES
-- ═══════════════════════════════════════════════════════════════════

-- Players waiting for a match
CREATE TABLE IF NOT EXISTS lobby (
  user_id   UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  country   TEXT NOT NULL,       -- ISO 3166-1 alpha-2
  name      TEXT NOT NULL CHECK (length(name) <= 20),
  joined_at TIMESTAMPTZ DEFAULT NOW()
);

-- One row per game (metadata)
CREATE TABLE IF NOT EXISTS games (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player0_id UUID REFERENCES auth.users(id),  -- moves low→high (points 1→24)
  player1_id UUID REFERENCES auth.users(id),  -- moves high→low (points 24→1)
  country0   TEXT,
  country1   TEXT,
  name0      TEXT,
  name1      TEXT,
  status     TEXT DEFAULT 'active' CHECK (status IN ('active','abandoned','complete')),
  winner     INT  CHECK (winner IN (0,1)),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  ended_at   TIMESTAMPTZ
);

-- Frequently-updated game state (separate table avoids locking metadata)
CREATE TABLE IF NOT EXISTS game_state (
  game_id    UUID PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  board      INT[]  NOT NULL,   -- 24 elements; +N = N player0 checkers, -N = N player1 checkers
  bar        INT[2] NOT NULL DEFAULT '{0,0}',
  borne_off  INT[2] NOT NULL DEFAULT '{0,0}',
  turn       INT    NOT NULL CHECK (turn IN (0,1)),
  phase      TEXT   NOT NULL CHECK (phase IN ('rolling','moving','bearing','ended')),
  dice       INT[],             -- NULL before first roll; [d1,d2] after
  moves_left INT[],             -- remaining moves for the turn
  last_move_at TIMESTAMPTZ DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE lobby      ENABLE ROW LEVEL SECURITY;
ALTER TABLE games      ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_state ENABLE ROW LEVEL SECURITY;

-- Lobby: each user can only see/modify their own row
CREATE POLICY "lobby_own_row" ON lobby
  FOR ALL USING (auth.uid() = user_id);

-- Games: only participants can read
CREATE POLICY "games_participants_read" ON games
  FOR SELECT USING (
    auth.uid() = player0_id OR auth.uid() = player1_id
  );

-- Games: participants can update status/winner/ended_at
CREATE POLICY "games_participants_update" ON games
  FOR UPDATE USING (
    auth.uid() = player0_id OR auth.uid() = player1_id
  );

-- Game state: participants can read
CREATE POLICY "game_state_read" ON game_state
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM games g
      WHERE g.id = game_id
        AND (g.player0_id = auth.uid() OR g.player1_id = auth.uid())
    )
  );

-- Game state: only the active player can write on their turn
CREATE POLICY "game_state_active_player_write" ON game_state
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM games g
      WHERE g.id = game_id
        AND g.status = 'active'
        AND (
          (turn = 0 AND g.player0_id = auth.uid()) OR
          (turn = 1 AND g.player1_id = auth.uid())
        )
    )
  );

-- ═══════════════════════════════════════════════════════════════════
-- MATCHMAKING RPC — Different country constraint
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION claim_lobby_match(
  p_user_id UUID,
  p_country  TEXT,
  p_name     TEXT
) RETURNS TABLE (
  game_id     UUID,
  player_role INT,
  opp_country TEXT,
  opp_name    TEXT
) LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  opp     RECORD;
  new_game UUID;
BEGIN
  -- Try to atomically claim an opponent from a DIFFERENT country
  SELECT l.user_id, l.country, l.name INTO opp
  FROM lobby l
  WHERE l.user_id != p_user_id
    AND l.country != p_country
  ORDER BY l.joined_at
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN
    -- Insert self into lobby (or refresh timestamp if already there)
    INSERT INTO lobby (user_id, country, name)
    VALUES (p_user_id, p_country, p_name)
    ON CONFLICT (user_id) DO UPDATE SET joined_at = NOW();
    RETURN; -- empty result
  END IF;

  -- Create game
  INSERT INTO games (player0_id, player1_id, country0, country1, name0, name1)
  VALUES (p_user_id, opp.user_id, p_country, opp.country, p_name, opp.name)
  RETURNING id INTO new_game;

  -- Insert standard opening position
  -- board[0]=point1 ... board[23]=point24
  -- Positive = player0 (moves low→high), Negative = player1 (moves high→low)
  INSERT INTO game_state (game_id, board, turn, phase)
  VALUES (
    new_game,
    '{-2,0,0,0,0,5,0,3,0,0,0,-5,5,0,0,0,-3,0,-5,0,0,0,0,2}',
    0,
    'rolling'
  );

  -- Remove both players from lobby
  DELETE FROM lobby WHERE user_id IN (p_user_id, opp.user_id);

  RETURN QUERY SELECT new_game, 0, opp.country, opp.name;
END;
$$;

-- ═══════════════════════════════════════════════════════════════════
-- MATCHMAKING RPC — Any country (fallback after 60s)
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION claim_lobby_match_any(
  p_user_id UUID,
  p_country  TEXT,
  p_name     TEXT
) RETURNS TABLE (
  game_id     UUID,
  player_role INT,
  opp_country TEXT,
  opp_name    TEXT
) LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  opp     RECORD;
  new_game UUID;
BEGIN
  SELECT l.user_id, l.country, l.name INTO opp
  FROM lobby l
  WHERE l.user_id != p_user_id
  ORDER BY l.joined_at
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN
    INSERT INTO lobby (user_id, country, name)
    VALUES (p_user_id, p_country, p_name)
    ON CONFLICT (user_id) DO UPDATE SET joined_at = NOW();
    RETURN;
  END IF;

  INSERT INTO games (player0_id, player1_id, country0, country1, name0, name1)
  VALUES (p_user_id, opp.user_id, p_country, opp.country, p_name, opp.name)
  RETURNING id INTO new_game;

  INSERT INTO game_state (game_id, board, turn, phase)
  VALUES (
    new_game,
    '{-2,0,0,0,0,5,0,3,0,0,0,-5,5,0,0,0,-3,0,-5,0,0,0,0,2}',
    0,
    'rolling'
  );

  DELETE FROM lobby WHERE user_id IN (p_user_id, opp.user_id);

  RETURN QUERY SELECT new_game, 0, opp.country, opp.name;
END;
$$;

-- ═══════════════════════════════════════════════════════════════════
-- REALTIME: Enable for tables that need live sync
-- ═══════════════════════════════════════════════════════════════════

-- Run in Supabase Dashboard → Database → Replication → enable for:
--   game_state (UPDATE events)
--   games (INSERT, UPDATE events)

-- Or via SQL (Supabase-specific):
-- ALTER PUBLICATION supabase_realtime ADD TABLE game_state;
-- ALTER PUBLICATION supabase_realtime ADD TABLE games;
