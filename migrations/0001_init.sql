-- fishing-dex — 낚시도감 초기 스키마 (Cloudflare D1 / SQLite)
-- 적용: wrangler d1 migrations apply fishing-dex-db --local (또는 --remote)

PRAGMA foreign_keys = ON;

-- 어종 마스터 (바다 40종 + 민물 25종 = 65종, 0002_seed_species.sql 에서 시드)
CREATE TABLE IF NOT EXISTS species (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_ko TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  water_type TEXT NOT NULL CHECK (water_type IN ('sea', 'fresh')),
  category TEXT NOT NULL DEFAULT '',
  season_text TEXT NOT NULL DEFAULT '',
  -- 금어기 요약(사람이 읽는 문장). 공식 기준이 불확실하면 빈 문자열.
  banned_period TEXT NOT NULL DEFAULT '',
  -- 자동 금어기 경고용 MM-DD 구간(해를 넘기는 구간 예: 12-01 ~ 01-31 지원). 고시 등으로 가변적이면 NULL.
  ban_start_mmdd TEXT,
  ban_end_mmdd TEXT,
  -- 금지체장(이하 포획·채취 금지). 없거나 불확실하면 NULL.
  min_size_cm REAL,
  -- 체장 기준(전장/두흉갑장/외투장/항문장) 및 예외 메모
  min_size_note TEXT NOT NULL DEFAULT '',
  typical_bait TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  -- SVG 실루엣 분류 키: bream | flat | fusiform | rockfish | elongate | small | cephalopod | crab | catfish
  silhouette_key TEXT NOT NULL DEFAULT 'fusiform',
  -- 검색 보조 별칭(쉼표 구분)
  aliases TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_species_water ON species(water_type, sort_order);
CREATE INDEX IF NOT EXISTS idx_species_category ON species(water_type, category);

-- 조과 기록
CREATE TABLE IF NOT EXISTS catches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  species_id INTEGER NOT NULL REFERENCES species(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  -- 'YYYY-MM-DD' 또는 'YYYY-MM-DDTHH:MM' (현지 시각, 초 단위 선택)
  caught_at TEXT NOT NULL,
  length_cm REAL,
  weight_kg REAL,
  bait TEXT NOT NULL DEFAULT '',
  spot_name TEXT NOT NULL DEFAULT '',
  lat REAL,
  lng REAL,
  disposition TEXT NOT NULL DEFAULT 'kept' CHECK (disposition IN ('kept', 'released')),
  memo TEXT NOT NULL DEFAULT '',
  photo_key TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_catches_species ON catches(species_id, caught_at DESC);
CREATE INDEX IF NOT EXISTS idx_catches_caught_at ON catches(caught_at DESC, id DESC);

-- 사진 저장소 (R2 미설정 시 D1 BLOB 폴백 / R2 설정 시 storage='r2' 메타데이터만)
CREATE TABLE IF NOT EXISTS catch_photos (
  key TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  storage TEXT NOT NULL DEFAULT 'd1' CHECK (storage IN ('d1', 'r2')),
  data BLOB,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 로그인 시도 기록(간단 브루트포스 완화용)
CREATE TABLE IF NOT EXISTS login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  success INTEGER NOT NULL DEFAULT 0,
  attempted_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON login_attempts(ip, attempted_at);
