-- fishing-dex — 2026-12-29 0008: 쏠종개·쑤기미(바다 독어종) 추가 + 황어 교차 수역 설명·이명 보강 (총 212종: 바다 135 + 민물 77)
-- 0001~0007 은 건드리지 않는다. 이 파일은 여러 번 적용해도 같은 결과가 된다(멱등).
-- 새 기본 어종 id 는 1076~1077 (기존 기본 1075 다음, 사용자 커스텀 id 대역과 충돌하지 않음).
-- 바다 어종이 2종 늘어 기존 민물 sort_order(134~210) 는 136~212 로 2칸 밀고, 새 바다는 134~135 에 둔다 (전역 1~212).

-- 1) 바다 전용 독어종 2종이 아직 없을 때만 민물 sort_order 를 2칸 민다
UPDATE species SET sort_order = sort_order + 2
 WHERE water_type = 'fresh' AND is_custom = 0 AND sort_order >= 134
   AND NOT EXISTS (SELECT 1 FROM species WHERE slug IN ('ssol-jong-gae', 'ssugi-mi'));

-- 2) 쏠종개 (Plotosus lineatus) — 메기목 쏠종갯과의 바다 독어종. '씉종개·쓸종개' 오기·방언을 표준명으로 연결
INSERT OR IGNORE INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1076, 'ssol-jong-gae', '쏠종개', 'Striped eel catfish', 'sea', '메기·쏠종개류', '여름~가을 (7~9월)', '', NULL, NULL, NULL, '', '지렁이, 갯지렁이, 새우살', '【독 주의】 등지느러미와 가슴지느러미에 독가시가 있어 찔리면 극심한 통증이 오래갑니다. 몸 표면 점액에도 독 성분이 있으니 절대 맨손으로 만지지 마세요. 턱 밑 4쌍의 수염과 진한 갈색 몸에 연노란 세로줄무늬 2줄이 특징이며, 제주에서는 바다메기라고도 부릅니다.', 'catfish', '쓸종개,씉종개,바다메기', 134);

-- 3) 쑤기미 (Inimicus japonicus) — 등지느러미 독가시가 있는 바다 독어종
INSERT OR IGNORE INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1077, 'ssugi-mi', '쑤기미', 'Devil stinger', 'sea', '독어종·기타', '여름 (6~8월)', '', NULL, NULL, NULL, '', '생새우, 작은 지그, 갯지렁이', '【독 주의】 등지느러미 가시에 강한 독이 있어 찔리면 매우 아프니 맨손으로 만지지 마세요. 바위·진흙 바닥에 위장해 사는 흉내내기 명수로, 울퉁불퉁한 머리와 촉수 모양 돌기가 특징입니다. 남해와 제주 연안에서 만납니다.', 'rockfish', '쐬미,손치어', 135);

-- 4) 황어 — 바다와 강을 오가는 회유성 잉어과 어종임을 설명·이명에 보강 (민물 탭에만 등재 → 화면은 교차 검색 안내로 바다 탭에서도 연결)
UPDATE species SET description='바다(동해 백사장·방파제)와 강을 오가는 회유성 잉어과 어종. 산란기에 옆줄에 붉은빛 황색 띠가 나타나며, 동해 하천과 연안에서 만난다.', aliases='황어회,붉은띠,밀황어,황어사리,울진황어' WHERE slug='hwang-eo';
