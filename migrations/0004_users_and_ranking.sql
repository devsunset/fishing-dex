-- fishing-dex — 멀티유저(아이디+비밀번호) · 랭킹 확장 마이그레이션
-- 적용: wrangler d1 migrations apply fishing-dex-db --local (또는 --remote)
-- 기존 0001~0003 파일은 수정하지 않는다. 이 파일은 한 번만 적용되는 증분 마이그레이션이다.

PRAGMA foreign_keys = ON;

-- 1) 사용자 계정 (아이디 + 비밀번호 PBKDF2-SHA256)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,              -- 소문자 정규화, 영문/숫자/_, 3~20자
  display_name TEXT NOT NULL,                 -- 1~20자 (미입력 시 아이디)
  password_hash TEXT NOT NULL,                -- pbkdf2-sha256$<iterations>$<salt>$<hash> (base64url)
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  show_in_ranking INTEGER NOT NULL DEFAULT 1 CHECK (show_in_ranking IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_users_ranking ON users(show_in_ranking);

-- 2) 조과 → 사용자 귀속 (기존 행은 아래에서 legacy owner 계정으로 귀속)
ALTER TABLE catches ADD COLUMN user_id INTEGER;

CREATE INDEX IF NOT EXISTS idx_catches_user ON catches(user_id, caught_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_catches_user_species ON catches(user_id, species_id, length_cm DESC);

-- 3) 커스텀 어종 작성자 (기본 135종은 NULL = 공용, 커스텀 어종은 작성자 본인에게만 노출)
ALTER TABLE species ADD COLUMN created_by INTEGER;

CREATE INDEX IF NOT EXISTS idx_species_created_by ON species(created_by);

-- 4) 사진 업로더 (업로드·삭제는 본인만, 타인은 랭킹 공개 대표 사진만 조회)
ALTER TABLE catch_photos ADD COLUMN uploaded_by INTEGER;

CREATE INDEX IF NOT EXISTS idx_catch_photos_uploaded_by ON catch_photos(uploaded_by);

-- 5) 기존 데이터가 있을 때만 legacy 'owner' 계정을 만들고 유실 없이 귀속한다.
--    기존 조과가 0건이면 owner 계정 자체를 만들지 않는다 (로그인 불가 placeholder 해시).
INSERT INTO users (username, display_name, password_hash, role, show_in_ranking, created_at, updated_at)
SELECT 'owner', 'owner', 'legacy:disabled', 'admin', 0, datetime('now'), datetime('now')
WHERE EXISTS (SELECT 1 FROM catches WHERE user_id IS NULL)
  AND NOT EXISTS (SELECT 1 FROM users WHERE username = 'owner');

UPDATE catches
SET user_id = (SELECT id FROM users WHERE username = 'owner')
WHERE user_id IS NULL
  AND EXISTS (SELECT 1 FROM users WHERE username = 'owner');

UPDATE species
SET created_by = (SELECT id FROM users WHERE username = 'owner')
WHERE is_custom = 1 AND created_by IS NULL
  AND EXISTS (SELECT 1 FROM users WHERE username = 'owner');

UPDATE catch_photos
SET uploaded_by = (SELECT id FROM users WHERE username = 'owner')
WHERE uploaded_by IS NULL
  AND EXISTS (SELECT 1 FROM users WHERE username = 'owner');
