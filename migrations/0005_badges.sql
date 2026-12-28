-- fishing-dex — 업적 뱃지(user_badges) 테이블
-- 적용: wrangler d1 migrations apply fishing-dex-db --local (또는 --remote)
-- 기존 0001~0004 파일은 수정하지 않는다. 이 파일은 한 번만 적용되는 증분 마이그레이션이다.
--
-- 뱃지는 별도 관리자 부여 없이 catches·species 기록에서 자동 계산하며,
-- 조건을 처음 달성한 시각을 user_badges 에 1회만 기록한다(INSERT OR IGNORE).
-- 한 번 획득한 뱃지는 영구 보존된다(기록을 지워도 획득 이력은 유지, 진행률은 현재 기록 기준).

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS user_badges (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_key TEXT NOT NULL,
  earned_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, badge_key)
);

CREATE INDEX IF NOT EXISTS idx_user_badges_user ON user_badges(user_id, earned_at);
CREATE INDEX IF NOT EXISTS idx_user_badges_key ON user_badges(badge_key);
