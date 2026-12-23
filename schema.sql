-- Table for Peace — Database Schema (Neon / plain Postgres 14+)
-- Deploy: Neon Console → SQL Editor → paste and run
--     or: psql "$DATABASE_URL" -f schema.sql
--
-- The browser never talks to the database directly. All access goes through
-- the Vercel functions in /api, which authenticate players with a signed
-- anonymous token and enforce the access rules (who may read/write what).

-- ═══════════════════════════════════════════════════════════════════
-- TABLES
-- ═══════════════════════════════════════════════════════════════════

-- Players waiting for a match.
-- A waiting client re-calls claim_lobby_match every ~1.5s, which refreshes
-- seen_at; rows that stop refreshing are ignored and eventually purged.
CREATE TABLE IF NOT EXISTS lobby (
  user_id      UUID PRIMARY KEY,
  country      TEXT NOT NULL,       -- ISO 3166-1 alpha-2
  name         TEXT NOT NULL CHECK (length(name) <= 20),
  joined_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  seen_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  matched_game UUID                 -- set when another player claimed us
);

-- One row per game (metadata)
CREATE TABLE IF NOT EXISTS games (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player0_id UUID NOT NULL,  -- moves low→high (points 1→24)
  player1_id UUID NOT NULL,  -- moves high→low (points 24→1)
  country0   TEXT,
  country1   TEXT,
  name0      TEXT,
  name1      TEXT,
  status     TEXT DEFAULT 'active' CHECK (status IN ('active','abandoned','complete')),
  winner     INT  CHECK (winner IN (0,1)),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  ended_at   TIMESTAMPTZ,
  -- Presence: last time each player polled this game
  seen0      TIMESTAMPTZ,
  seen1      TIMESTAMPTZ,
  -- Peace reactions (latest emoji chosen by each player)
  reaction0  TEXT CHECK (length(reaction0) <= 16),
  reaction1  TEXT CHECK (length(reaction1) <= 16)
);

CREATE INDEX IF NOT EXISTS games_player0_idx ON games (player0_id);
CREATE INDEX IF NOT EXISTS games_player1_idx ON games (player1_id);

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
  last_move_at TIMESTAMPTZ DEFAULT NOW(),
  version    INT    NOT NULL DEFAULT 0  -- bumped on every write; clients poll for changes
);

-- ═══════════════════════════════════════════════════════════════════
-- MATCHMAKING
--
-- Called repeatedly by a waiting player. Each call either:
--   1. returns the game someone else already matched us into (role 1),
--   2. claims the oldest live waiting opponent and creates a game (role 0), or
--   3. upserts us into the lobby and returns no rows (keep waiting).
-- ═══════════════════════════════════════════════════════════════════

DROP FUNCTION IF EXISTS claim_lobby_match(UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS claim_lobby_match_any(UUID, TEXT, TEXT);

CREATE OR REPLACE FUNCTION claim_lobby_match(
  p_user_id     UUID,
  p_country     TEXT,
  p_name        TEXT,
  p_any_country BOOLEAN
) RETURNS TABLE (
  game_id     UUID,
  player_role INT,
  opp_country TEXT,
  opp_name    TEXT
) LANGUAGE plpgsql AS $$
DECLARE
  v_matched UUID;
  opp       RECORD;
  new_game  UUID;
BEGIN
  -- Housekeeping: drop lobby rows whose owner stopped polling
  DELETE FROM lobby l WHERE l.seen_at < NOW() - INTERVAL '2 minutes';

  -- Lock our own row first, so nobody can match us while we claim someone else
  -- (other claimers use SKIP LOCKED and will pass over us).
  SELECT l.matched_game INTO v_matched
  FROM lobby l
  WHERE l.user_id = p_user_id
  FOR UPDATE;

  -- 1. Someone already matched us
  IF v_matched IS NOT NULL THEN
    DELETE FROM lobby l WHERE l.user_id = p_user_id;
    RETURN QUERY
      SELECT g.id, 1, g.country0, g.name0 FROM games g WHERE g.id = v_matched;
    RETURN;
  END IF;

  -- 2. Try to claim the oldest live opponent
  SELECT l.user_id, l.country, l.name INTO opp
  FROM lobby l
  WHERE l.user_id <> p_user_id
    AND l.matched_game IS NULL
    AND l.seen_at > NOW() - INTERVAL '10 seconds'
    AND (p_any_country OR l.country <> p_country)
  ORDER BY l.joined_at
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  -- 3. Nobody available: (re)join the lobby and wait
  IF NOT FOUND THEN
    INSERT INTO lobby (user_id, country, name)
    VALUES (p_user_id, p_country, p_name)
    ON CONFLICT (user_id) DO UPDATE
      SET seen_at = NOW(), country = EXCLUDED.country, name = EXCLUDED.name;
    RETURN;
  END IF;

  INSERT INTO games (player0_id, player1_id, country0, country1, name0, name1)
  VALUES (p_user_id, opp.user_id, p_country, opp.country, p_name, opp.name)
  RETURNING id INTO new_game;

  -- Standard opening position
  -- board[0]=point1 ... board[23]=point24
  -- Positive = player0 (moves low→high), Negative = player1 (moves high→low)
  INSERT INTO game_state (game_id, board, turn, phase)
  VALUES (
    new_game,
    '{-2,0,0,0,0,5,0,3,0,0,0,-5,5,0,0,0,-3,0,-5,0,0,0,0,2}',
    0,
    'rolling'
  );

  -- Tell the opponent (they pick it up on their next poll); remove ourselves
  UPDATE lobby l SET matched_game = new_game WHERE l.user_id = opp.user_id;
  DELETE FROM lobby l WHERE l.user_id = p_user_id;

  RETURN QUERY SELECT new_game, 0, opp.country, opp.name;
END;
$$;
