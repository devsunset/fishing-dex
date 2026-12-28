-- fishing-dex — 레이드(프라이빗 낚시 내기방) v1 테이블
-- 적용: wrangler d1 migrations apply fishing-dex-db --local (또는 --remote)
-- 기존 0001~0005 파일은 수정하지 않는다. 이 파일은 한 번만 적용되는 증분 마이그레이션이다.
--
-- · raids        : 방 정보 (6자리 초대 코드 UNIQUE · 승부 기준 · 기간 · 종료 상태)
-- · raid_members : 방 참가자 (방장 host / 멤버 member)
-- · raid_catches : 방에 연결된 조과 — 조과 삭제 시 ON DELETE CASCADE 로 즉시 제거·재계산

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS raids (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  spot_name TEXT NOT NULL DEFAULT '',
  water_type TEXT NOT NULL DEFAULT 'all' CHECK (water_type IN ('all', 'sea', 'fresh')),
  metric TEXT NOT NULL DEFAULT 'species' CHECK (metric IN ('species', 'bigfish', 'count')),
  -- 현지 시각(KST) 'YYYY-MM-DDTHH:MM'
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  host_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ended_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_raids_code ON raids(code);
CREATE INDEX IF NOT EXISTS idx_raids_host ON raids(host_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS raid_members (
  raid_id INTEGER NOT NULL REFERENCES raids(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('host', 'member')),
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (raid_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_raid_members_user ON raid_members(user_id, joined_at);

CREATE TABLE IF NOT EXISTS raid_catches (
  raid_id INTEGER NOT NULL REFERENCES raids(id) ON DELETE CASCADE,
  catch_id INTEGER NOT NULL REFERENCES catches(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  added_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (raid_id, catch_id)
);

CREATE INDEX IF NOT EXISTS idx_raid_catches_raid ON raid_catches(raid_id, user_id, added_at DESC);
CREATE INDEX IF NOT EXISTS idx_raid_catches_user ON raid_catches(user_id, raid_id);
