-- fishing-dex — 국내 어종 75종 추가 + 기존 135종 보정 (총 210종: 바다 133 + 민물 77)
-- 법령 기준: 수산자원관리법 시행령 [별표 1] <개정 2026. 6. 23., 시행 2026. 7. 1.> · [별표 2] (금지체장)
-- 0001~0006 은 건드리지 않는다. 이 파일은 여러 번 적용해도 같은 결과가 된다(멱등).
-- 새 기본 어종 id 는 1001~1075 (기존·사용자 커스텀 id 136~999 와 충돌하지 않는 대역).
-- 화면 순서는 sort_order (바다 1~133, 민물 134~210) 로 고정한다.

-- 1) 기존 135종: 해부학적 체형 키 전면 교체 + 방언/이명(aliases) 보강 + 최신 법령 보정
UPDATE species SET aliases='참조기,백조기,보구치회', banned_period='7월 1일~7월 31일 (근해자망 유자망은 4월 22일~8월 10일 · 어획량 10% 미만 예외)', ban_start_mmdd='07-01', ban_end_mmdd='07-31', min_size_cm=15, min_size_note='전장 · 어획량 20% 미만 예외' WHERE slug='bo-gu-chi';
UPDATE species SET banned_period='7월 10일~8월 25일 (강원 연안자망은 6월 1일~7월 10일)', ban_start_mmdd='07-10', ban_end_mmdd='08-25' WHERE slug='bul-eun-dae-ge';
UPDATE species SET name_ko='문치가자미', name_en='Marbled flounder', aliases='도다리,봄도다리,참도다리,문치,문치가재미', description='봄 밤 갯가에서 잡히는 대표 가자미. 표준명은 문치가자미이고 도다리·봄도다리로도 불린다. 두 눈이 오른쪽에 있고 금어기(12월 1일~1월 31일)가 있다.', banned_period='12월 1일~다음 해 1월 31일', ban_start_mmdd='12-01', ban_end_mmdd='01-31', min_size_cm=20, min_size_note='전장' WHERE slug='dodari';
UPDATE species SET aliases='독가시치류,따돔' WHERE slug='dok-ga-si-chi';
UPDATE species SET aliases='민꽃게,돌게회' WHERE slug='dol-ge';
UPDATE species SET aliases='노랑가오리,간자미,가오리회' WHERE slug='ga-o-ri';
UPDATE species SET banned_period='7월 1일~7월 31일 (북위 33도 이북 해역 · 어획량 10% 미만 예외)', ban_start_mmdd='07-01', ban_end_mmdd='07-31', min_size_cm=18, min_size_note='항문장 · 어획량 20% 미만 예외' WHERE slug='galchi';
UPDATE species SET category='종개·미꾸리류' WHERE slug='gi-reum-jong-gae';
UPDATE species SET banned_period='5월 1일~5월 31일 (해양수산부장관 고시 기간 · 어획량 10% 미만 예외)', ban_start_mmdd='05-01', ban_end_mmdd='05-31', min_size_cm=21, min_size_note='전장 · 어획량 20% 미만 예외' WHERE slug='godeung-eo';
UPDATE species SET aliases='간홍어,홍어회,참홍어', banned_period='6월 1일~7월 15일', ban_start_mmdd='06-01', ban_end_mmdd='07-15', min_size_cm=42, min_size_note='체반폭' WHERE slug='hong-eo';
UPDATE species SET aliases='황어회,붉은띠' WHERE slug='hwang-eo';
UPDATE species SET banned_period='포획·채취 절대 금지 — 멸종위기 야생생물 II급', description='【보호종·포획 절대 금지】 남부 지방 맑은 계류에 사는 멸종위기 야생생물 II급 어류. 꺽지와 닮았지만 몸이 작고 비늘이 고운 민물 어종.' WHERE slug='kkeok-jeo-gi';
UPDATE species SET banned_period='5월 1일~7월 31일 (정치망·연안어업·구획어업은 6월 1일~7월 31일)', ban_start_mmdd='05-01', ban_end_mmdd='07-31', min_size_cm=18, min_size_note='전장' WHERE slug='mal-jwi-chi';
UPDATE species SET category='종개·미꾸리류' WHERE slug='mi-kku-ri';
UPDATE species SET category='종개·미꾸리류' WHERE slug='mikkuraji';
UPDATE species SET min_size_cm=33, min_size_note='전장' WHERE slug='min-eo';
UPDATE species SET banned_period='7월 21일~8월 20일', ban_start_mmdd='07-21', ban_end_mmdd='08-20' WHERE slug='ok-dom';
UPDATE species SET aliases='장대,양태회' WHERE slug='yang-tae';
UPDATE species SET banned_period='포획·채취 절대 금지 — 멸종위기 야생생물 II급 (천연기념물)', description='【보호종·포획 절대 금지】 맑고 찬 계류 상류에 사는 송어류. 멸종위기 야생생물 II급·천연기념물로 보호받는다.' WHERE slug='yeolmok-eo';
UPDATE species SET banned_period='10월 1일~11월 30일', ban_start_mmdd='10-01', ban_end_mmdd='11-30' WHERE slug='yeon-eo';

-- 1-2) 기존 135종 체형 키 갱신 (구 10종 키 → 해부학적 세부 체형)
UPDATE species SET silhouette_key='flounder-left' WHERE slug='gwang-eo';
UPDATE species SET silhouette_key='rockfish' WHERE slug='u-reok';
UPDATE species SET silhouette_key='rockfish' WHERE slug='bol-lak';
UPDATE species SET silhouette_key='rockfish' WHERE slug='jwi-noraemi';
UPDATE species SET silhouette_key='rockfish' WHERE slug='noraemi';
UPDATE species SET silhouette_key='bass' WHERE slug='nong-eo';
UPDATE species SET silhouette_key='flounder-right' WHERE slug='dodari';
UPDATE species SET silhouette_key='sole' WHERE slug='seodae';
UPDATE species SET silhouette_key='bream' WHERE slug='cham-dom';
UPDATE species SET silhouette_key='bream' WHERE slug='gamseong-dom';
UPDATE species SET silhouette_key='bream' WHERE slug='dol-dom';
UPDATE species SET silhouette_key='bream' WHERE slug='beng-e-dom';
UPDATE species SET silhouette_key='bream' WHERE slug='jari-dom';
UPDATE species SET silhouette_key='mackerel' WHERE slug='godeung-eo';
UPDATE species SET silhouette_key='mackerel' WHERE slug='samchi';
UPDATE species SET silhouette_key='mackerel' WHERE slug='jeongaeng-i';
UPDATE species SET silhouette_key='mackerel' WHERE slug='bang-eo';
UPDATE species SET silhouette_key='mackerel' WHERE slug='busiri';
UPDATE species SET silhouette_key='herring' WHERE slug='myeolchi';
UPDATE species SET silhouette_key='needle' WHERE slug='kkanari';
UPDATE species SET silhouette_key='needle' WHERE slug='kkongchi';
UPDATE species SET silhouette_key='needle' WHERE slug='hak-kkongchi';
UPDATE species SET silhouette_key='herring' WHERE slug='sung-eo';
UPDATE species SET silhouette_key='minnow' WHERE slug='borimyeol';
UPDATE species SET silhouette_key='herring' WHERE slug='jeon-eo';
UPDATE species SET silhouette_key='herring' WHERE slug='cheong-eo';
UPDATE species SET silhouette_key='cod' WHERE slug='daegu';
UPDATE species SET silhouette_key='cod' WHERE slug='myeongtae';
UPDATE species SET silhouette_key='eel' WHERE slug='anago';
UPDATE species SET silhouette_key='eel' WHERE slug='gaetjang-eo';
UPDATE species SET silhouette_key='cuttlefish' WHERE slug='gab-ojingeo';
UPDATE species SET silhouette_key='squid' WHERE slug='ojingeo';
UPDATE species SET silhouette_key='squid' WHERE slug='hanchi';
UPDATE species SET silhouette_key='octopus' WHERE slug='jukkumi';
UPDATE species SET silhouette_key='octopus' WHERE slug='muneo';
UPDATE species SET silhouette_key='octopus' WHERE slug='nakji';
UPDATE species SET silhouette_key='crab' WHERE slug='daege';
UPDATE species SET silhouette_key='crab' WHERE slug='kkotge';
UPDATE species SET silhouette_key='cod' WHERE slug='dorumuk';
UPDATE species SET silhouette_key='herring' WHERE slug='yangmiri';
UPDATE species SET silhouette_key='bream' WHERE slug='hok-dom';
UPDATE species SET silhouette_key='bream' WHERE slug='gin-kkori-beng-e-dom';
UPDATE species SET silhouette_key='rockfish' WHERE slug='bulk-bari';
UPDATE species SET silhouette_key='rockfish' WHERE slug='neung-seong-eo';
UPDATE species SET silhouette_key='rockfish' WHERE slug='jaba-ri';
UPDATE species SET silhouette_key='mackerel' WHERE slug='jaet-bang-eo';
UPDATE species SET silhouette_key='mackerel' WHERE slug='jul-samchi';
UPDATE species SET silhouette_key='mackerel' WHERE slug='dong-gal-samchi';
UPDATE species SET silhouette_key='hairtail' WHERE slug='galchi';
UPDATE species SET silhouette_key='mackerel' WHERE slug='cham-da-rang-eo';
UPDATE species SET silhouette_key='mackerel' WHERE slug='ga-da-rang-eo';
UPDATE species SET silhouette_key='mackerel' WHERE slug='hwang-da-rang-eo';
UPDATE species SET silhouette_key='bream' WHERE slug='ok-dom';
UPDATE species SET silhouette_key='bass' WHERE slug='min-eo';
UPDATE species SET silhouette_key='bream' WHERE slug='jeom-seong-eo';
UPDATE species SET silhouette_key='bream' WHERE slug='hwang-dom';
UPDATE species SET silhouette_key='bream' WHERE slug='bulk-dom';
UPDATE species SET silhouette_key='bream' WHERE slug='yong-chi-nol-lae-gi';
UPDATE species SET silhouette_key='bream' WHERE slug='hwang-nol-lae-gi';
UPDATE species SET silhouette_key='bream' WHERE slug='dok-ga-si-chi';
UPDATE species SET silhouette_key='filefish' WHERE slug='jwi-chi';
UPDATE species SET silhouette_key='filefish' WHERE slug='mal-jwi-chi';
UPDATE species SET silhouette_key='filefish' WHERE slug='gaek-ju-ri';
UPDATE species SET silhouette_key='bream' WHERE slug='dal-go-gi';
UPDATE species SET silhouette_key='skate' WHERE slug='hong-eo';
UPDATE species SET silhouette_key='skate' WHERE slug='ga-o-ri';
UPDATE species SET silhouette_key='bass' WHERE slug='bo-gu-chi';
UPDATE species SET silhouette_key='bass' WHERE slug='baek-jo-gi';
UPDATE species SET silhouette_key='flathead' WHERE slug='yang-tae';
UPDATE species SET silhouette_key='rockfish' WHERE slug='sam-se-gi';
UPDATE species SET silhouette_key='mackerel' WHERE slug='im-yeon-su-eo';
UPDATE species SET silhouette_key='puffer' WHERE slug='ja-ju-bok';
UPDATE species SET silhouette_key='puffer' WHERE slug='jol-bok';
UPDATE species SET silhouette_key='puffer' WHERE slug='kka-chi-bok';
UPDATE species SET silhouette_key='rockfish' WHERE slug='seong-dae';
UPDATE species SET silhouette_key='snailfish' WHERE slug='kkom-chi';
UPDATE species SET silhouette_key='snailfish' WHERE slug='mul-me-gi';
UPDATE species SET silhouette_key='snailfish' WHERE slug='be-do-ra-chi';
UPDATE species SET silhouette_key='mackerel' WHERE slug='man-sae-gi';
UPDATE species SET silhouette_key='mackerel' WHERE slug='sil-jeon-gaeng-i';
UPDATE species SET silhouette_key='bream' WHERE slug='pa-rang-dom';
UPDATE species SET silhouette_key='rockfish' WHERE slug='ssol-bae-gam-peng';
UPDATE species SET silhouette_key='bream' WHERE slug='na-bi-go-gi';
UPDATE species SET silhouette_key='bream' WHERE slug='cheong-jul-dom';
UPDATE species SET silhouette_key='squid' WHERE slug='mu-nui-o-jing-eo';
UPDATE species SET silhouette_key='squid' WHERE slug='dae-po-al-o-jing-eo';
UPDATE species SET silhouette_key='octopus' WHERE slug='dol-mun-eo';
UPDATE species SET silhouette_key='crab' WHERE slug='bul-eun-dae-ge';
UPDATE species SET silhouette_key='crab' WHERE slug='dol-ge';
UPDATE species SET silhouette_key='mud-shrimp' WHERE slug='ssok';
UPDATE species SET silhouette_key='carp' WHERE slug='bungeo';
UPDATE species SET silhouette_key='carp' WHERE slug='ing-eo';
UPDATE species SET silhouette_key='carp' WHERE slug='hyang-eo';
UPDATE species SET silhouette_key='minnow' WHERE slug='nuchi';
UPDATE species SET silhouette_key='minnow' WHERE slug='pirami';
UPDATE species SET silhouette_key='minnow' WHERE slug='galgyeoni';
UPDATE species SET silhouette_key='minnow' WHERE slug='beodeulchi';
UPDATE species SET silhouette_key='trout' WHERE slug='eun-eo';
UPDATE species SET silhouette_key='trout' WHERE slug='sancheon-eo';
UPDATE species SET silhouette_key='trout' WHERE slug='mujigae-song-eo';
UPDATE species SET silhouette_key='trout' WHERE slug='yeolmok-eo';
UPDATE species SET silhouette_key='herring' WHERE slug='bing-eo';
UPDATE species SET silhouette_key='catfish' WHERE slug='megi';
UPDATE species SET silhouette_key='catfish' WHERE slug='dongjagae';
UPDATE species SET silhouette_key='loach' WHERE slug='mikkuraji';
UPDATE species SET silhouette_key='eel' WHERE slug='baemjang-eo';
UPDATE species SET silhouette_key='eel' WHERE slug='deureongheori';
UPDATE species SET silhouette_key='bass' WHERE slug='ssogari';
UPDATE species SET silhouette_key='bass' WHERE slug='kkeokji';
UPDATE species SET silhouette_key='bass' WHERE slug='gamulchi';
UPDATE species SET silhouette_key='bass' WHERE slug='baeseu';
UPDATE species SET silhouette_key='bream' WHERE slug='beurugil';
UPDATE species SET silhouette_key='minnow' WHERE slug='songsari';
UPDATE species SET silhouette_key='minnow' WHERE slug='gang-junchi';
UPDATE species SET silhouette_key='carp' WHERE slug='cho-eo';
UPDATE species SET silhouette_key='carp' WHERE slug='tteok-bung-eo';
UPDATE species SET silhouette_key='bass' WHERE slug='kkeu-ri';
UPDATE species SET silhouette_key='bass' WHERE slug='kkeok-jeo-gi';
UPDATE species SET silhouette_key='loach' WHERE slug='mi-kku-ri';
UPDATE species SET silhouette_key='minnow' WHERE slug='hwang-eo';
UPDATE species SET silhouette_key='minnow' WHERE slug='cham-ma-ja';
UPDATE species SET silhouette_key='minnow' WHERE slug='mo-rae-mu-ji';
UPDATE species SET silhouette_key='minnow' WHERE slug='swi-ri';
UPDATE species SET silhouette_key='trout' WHERE slug='yeon-eo';
UPDATE species SET silhouette_key='sturgeon' WHERE slug='cheol-gap-sang-eo';
UPDATE species SET silhouette_key='turtle' WHERE slug='ja-ra';
UPDATE species SET silhouette_key='goby' WHERE slug='dong-sa-ri';
UPDATE species SET silhouette_key='goby' WHERE slug='eol-luk-dong-sa-ri';
UPDATE species SET silhouette_key='goby' WHERE slug='mil-eo';
UPDATE species SET silhouette_key='minnow' WHERE slug='sal-chi';
UPDATE species SET silhouette_key='minnow' WHERE slug='chi-ri';
UPDATE species SET silhouette_key='carp' WHERE slug='baek-nyeon-eo';
UPDATE species SET silhouette_key='minnow' WHERE slug='cham-bung-eo';
UPDATE species SET silhouette_key='loach' WHERE slug='gi-reum-jong-gae';
UPDATE species SET silhouette_key='bream' WHERE slug='jul-nap-ja-ru';

-- 2) 새 어종 INSERT (id 1001~1075, ON CONFLICT(id) DO UPDATE 로 재적용 안전)
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1001, 'yong-gajami', '용가자미', 'Korean flounder', 'sea', '가자미·넙치류', '겨울~봄 (12~4월)', '', NULL, NULL, 20, '전장', '갯지렁이, 청개비, 지그헤드', '포항·동해안에서 흔히 잡히는 가자미. 어구가자미·포항가자미·뱃가자미로도 불리며 금어기는 없다.', 'flounder-right', '어구가자미,포항가자미,아구다리,뱃가자미,가자미,용가재미', 91)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1002, 'gireum-gajami', '기름가자미', 'Steller''s flounder', 'sea', '가자미·넙치류', '겨울~봄 (12~4월)', '', NULL, NULL, 20, '전장', '갯지렁이, 오징어채', '몸이 얇고 기름기가 많아 이름 붙었다. 물가자미(방언)·미주구리로도 불린다.', 'flounder-right', '물가자미,미주구리,기름가재미', 92)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1003, 'mul-gajami', '물가자미', 'Shotted halibut', 'sea', '가자미·넙치류', '겨울~봄 (12~4월)', '', NULL, NULL, NULL, '', '갯지렁이, 새우살', '살이 희고 부드러운 대형 가자미. 살가자미·호시가자미라고도 한다.', 'flounder-right', '살가자미,호시가자미,물가재미', 93)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1004, 'cham-gajami', '참가자미', 'Yellowback flounder', 'sea', '가자미·넙치류', '겨울~봄 (11~4월)', '', NULL, NULL, 20, '전장', '갯지렁이, 청개비', '몸 가운데가 굵고 두 눈이 오른쪽에 모인 대표 가자미.', 'flounder-right', '참가재미,참가자미류', 94)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1005, 'dol-gajami', '돌가자미', 'Stone flounder', 'sea', '가자미·넙치류', '겨울~봄 (12~4월)', '', NULL, NULL, NULL, '', '갯지렁이, 조개살', '자갈·모래 바닥에 붙어 사는 가자미. 자갈색 몸에 짙은 반점이 있다.', 'flounder-right', '돌가재미,자갈가자미', 95)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1006, 'gangdodari', '강도다리', 'Starry flounder', 'sea', '가자미·넙치류', '가을~봄 (10~4월)', '', NULL, NULL, NULL, '', '갯지렁이, 새우, 지그', '두 눈이 왼쪽에 몰린 좌안형 가자미. 지느러미에 검은 줄무늬가 선명하다.', 'flounder-left', '강도다리류,별가자미', 96)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1007, 'norang-gajami', '노랑가자미', 'Yellowfin sole', 'sea', '가자미·넙치류', '여름~가을', '', NULL, NULL, NULL, '', '갯지렁이, 오징어', '등지느러미와 꼬리지느러미가 노란빛인 가자미. 동해에서 많이 잡힌다.', 'flounder-right', '노랑가재미', 97)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1008, 'beom-gajami', '범가자미', 'Spotted halibut', 'sea', '가자미·넙치류', '겨울~봄 (12~4월)', '', NULL, NULL, NULL, '', '갯지렁이, 새우살', '몸 옆에 범무늬 같은 짙은 반점이 있는 대형 가자미. 값이 비싼 고급 어종이다.', 'flounder-right', '범가재미,호랑가자미', 98)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1009, 'jul-gajami', '줄가자미', 'Roughscale flounder', 'sea', '가자미·넙치류', '겨울~봄', '', NULL, NULL, NULL, '', '갯지렁이, 청개비', '몸이 길고 비늘이 거친 가자미. 수심이 깊은 모래 바닥에 산다.', 'flounder-right', '줄가재미,모래가자미', 99)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1010, 'yong-seodae', '용서대', 'Robust tonguefish', 'sea', '가자미·넙치류', '여름~가을', '', NULL, NULL, NULL, '', '갯지렁이, 조개살', '혀처럼 길쭉한 서대류. 참서대·박대와 닮았지만 몸이 더 굵다.', 'sole', '긴서대,용서대회', 100)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1011, 'munjeol-mangduk', '문절망둑', 'Yellowfin goby', 'sea', '망둑어류', '봄~가을 (4~10월)', '', NULL, NULL, NULL, '', '갯지렁이, 생새우, 지그헤드', '갯가와 항구에서 가장 흔한 망둥어. 배지느러미가 합쳐진 빨판 모양이고 등지느러미가 두 개다.', 'goby', '망둥어,망둥이,문저리,꼬시래기,운저리,동태망둥어,문절망둥어', 101)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1012, 'pul-mangduk', '풀망둑', 'Speartail goby', 'sea', '망둑어류', '봄~가을', '', NULL, NULL, NULL, '', '갯지렁이, 작은 새우', '하구·기수역에 사는 망둑어. 꼬리지느러미 가운데가 길게 뾰족하다.', 'goby', '풀망둥어,풀망둑회', 102)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1013, 'geomjeong-mangduk', '검정망둑', 'Dusky tripletooth goby', 'sea', '망둑어류', '봄~가을', '', NULL, NULL, NULL, '', '갯지렁이, 작은 미끼', '몸이 검붉은 빛을 띠는 작은 망둑어. 민물과 바다가 만나는 곳에 흔하다.', 'goby', '검정망둥어,검은망둑', 103)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1014, 'jeom-mangduk', '점망둑', 'Spotted goby', 'sea', '망둑어류', '봄~가을', '', NULL, NULL, NULL, '', '갯지렁이, 지그헤드', '몸에 짙은 점이 줄지어 있는 망둑어. 모래·펄 바닥의 돌 밑에 숨는다.', 'goby', '점망둥어', 104)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1015, 'gae-bollak', '개볼락', 'Minor rockfish', 'sea', '우럭·볼락류', '겨울~봄 (12~4월)', '', NULL, NULL, NULL, '', '갯지렁이, 지그헤드', '몸이 작고 갈색빛이 도는 볼락류. 방파제 돌 틈에서 아징으로 만난다.', 'rockfish', '개볼락류,개볼락회', 105)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1016, 'bul-bollak', '불볼락', 'Thomson''s rockfish', 'sea', '우럭·볼락류', '겨울~봄 (12~4월)', '', NULL, NULL, NULL, '', '지그헤드, 갯지렁이', '몸이 붉고 지느러미가 검붉은 볼락류. 동해·동해안 아징에서 ‘열기’라 불린다.', 'rockfish', '열기,불볼락회', 106)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1017, 'hwangjeom-bollak', '황점볼락', 'Yellowspotted rockfish', 'sea', '우럭·볼락류', '봄~가을', '', NULL, NULL, NULL, '', '지그헤드, 생새우', '몸에 노란 반점이 박힌 볼락류. 수심이 조금 깊은 곳에 산다.', 'rockfish', '황점볼락회,노랑점볼락', 107)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1018, 'sseum-baeng-i', '쏨뱅이', 'Marbled rockfish', 'sea', '우럭·볼락류', '봄~가을 (3~11월)', '', NULL, NULL, NULL, '', '갯지렁이, 지그헤드, 생새우', '머리가 크고 몸에 얼룩무늬가 있는 연안 어종. 탕·매운탕으로 인기다.', 'rockfish', '쭘뱅이,쏨뱅이탕', 108)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1019, 'mi-geoji', '미거지', 'Okhotsk snailfish', 'sea', '꼼치·물메기류', '겨울~봄 (12~4월)', '', NULL, NULL, 40, '전장', '지렁이, 오징어채', '동해 심해에서 잡히는 대형 꼼치류. 40cm 이하는 금지체장이다.', 'snailfish', '미거지회,대형꼼치', 109)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1020, 'su-jo-gi', '수조기', 'Silver croaker', 'sea', '민어·조기류', '여름~가을', '', NULL, NULL, NULL, '', '갯지렁이, 새우살', '은백색 몸이 반짝이는 조기류. 참조기(보구치)보다 몸이 좀 더 길다.', 'bass', '수조기회,흰조기', 110)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1021, 'heuk-dom', '흑돔', 'Blackhead seabream', 'sea', '돔류', '봄~가을 (4~10월)', '', NULL, NULL, NULL, '', '생새우, 집게살, 밑밥 찌낚시', '몸 전체가 검은빛을 띠는 돔류. 남해 갯바위에서 감성돔과 함께 잡힌다.', 'bream', '검정돔,흑도미', 111)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1022, 'ga-sung-eo', '가숭어', 'Redlip mullet', 'sea', '숭어·보리멸류', '가을~봄', '', NULL, NULL, NULL, '', '떡밥, 갯지렁이', '입술이 붉은 숭어류. 숭어보다 강 하구·기수역에 가까이 산다.', 'herring', '개숭어,참숭어', 112)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1023, 'baen-daeng-i', '밴댕이', 'Japanese sardinella', 'sea', '전어·청어류', '여름 (5~8월)', '', NULL, NULL, NULL, '', '갯지렁이, 작은 지그', '회로 즐겨 먹는 작은 청어류. 서해·남해 연안에서 떼를 지어 다닌다.', 'herring', '밴댕이회,밴댕이젓', 113)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1024, 'jun-chi', '준치', 'Elongate ilisha', 'sea', '전어·청어류', '봄~여름 (4~7월)', '', NULL, NULL, NULL, '', '갯지렁이, 작은 새우', '몸이 길고 배가 칼날처럼 날카로운 청어류. 세꼬시 회로 유명하다.', 'herring', '준치회,진어', 114)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1025, 'ung-eo', '웅어', 'Japanese grenadier anchovy', 'sea', '멸치·꽁치류', '봄~여름 (3~6월)', '', NULL, NULL, NULL, '', '갯지렁이, 작은 새우', '봄철 하구로 올라오는 회유성 멸치류. 구이·회로 봄 별미다.', 'herring', '웅어회,봄웅어', 115)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1026, 'mang-sang-eo', '망상어', 'Surfperch', 'sea', '망상어류', '봄~가을', '', NULL, NULL, NULL, '', '갯지렁이, 생새우', '몸이 높고 은빛 세로줄이 있는 연안 어종. 갯바위 찌낚시로 흔히 잡힌다.', 'bream', '망상어회,배중고기', 116)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1027, 'mi-yeok-chi', '미역치', 'Japanese stonefish', 'sea', '양태·삼세기류', '여름~가을', '', NULL, NULL, NULL, '', '생새우, 작은 지그', '울퉁불퉁한 몸에 독가시가 있는 저서 어종. 잡으면 조심히 다뤄야 한다.', 'rockfish', '미역치회,돌쏨뱅이', 117)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1028, 'kkol-ttugi', '꼴뚜기', 'Baby squid', 'sea', '두족류', '사계절', '', NULL, NULL, NULL, '', '꼴뚜기 채낚기', '작은 오징어 새끼를 통틀어 이르는 말. 젓갈·회로 많이 먹는다.', 'squid', '꼴뚜기젓,꼴뚜기회', 118)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1029, 'huin-kkol-ttugi', '흰꼴뚜기', 'Japanese squid', 'sea', '두족류', '봄~가을', '', NULL, NULL, NULL, '', '꼴뚜기 채낚기', '몸이 희고 반투명한 작은 오징어. 연안 채낚기로 잡힌다.', 'squid', '흰꼴뚜기회,꼴뚜기', 119)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1030, 'cham-kkol-ttugi', '참꼴뚜기', 'Spear squid', 'sea', '두족류', '봄~가을', '', NULL, NULL, NULL, '', '꼴뚜기 채낚기, 에기', '몸이 붉은빛을 띠는 꼴뚜기류. 남해에서 회·젓갈로 즐긴다.', 'squid', '참꼴뚜기회,붉은꼴뚜기', 120)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1031, 'banwonni-kkol-ttugi', '반원니꼴뚜기', 'Bobtail squid', 'sea', '두족류', '사계절', '', NULL, NULL, NULL, '', '작은 에기, 꼴뚜기 채낚기', '몸이 작고 둥글며 반점이 있는 꼬마 오징어류. 밤 연안에 불빛으로 모인다.', 'squid', '반원니꼴뚜기회,꼬마오징어', 121)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1032, 'ki-jo-gae', '키조개', 'Pen shell', 'sea', '패류·갯것', '사계절', '7월 1일~8월 31일', '07-01', '08-31', 18, '각장 (부산·울산·강원·경북·경남산에 한정)', '조개살, 관자', '긴 삼각형 껍데기의 대형 조개. 커다란 관자가 쫄깃해 횟감·구이로 인기다.', 'shell', '키조개관자,관자', 122)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1033, 'ba-ji-rak', '바지락', 'Manila clam', 'sea', '패류·갯것', '사계절', '', NULL, NULL, NULL, '', '갯벌 호미', '갯벌 모래·펄에 사는 대표 조개. 칼국수·탕으로 즐겨 먹는다.', 'shell', '참바지락,바지락조개', 123)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1034, 'ga-ri-bi', '가리비', 'Yesso scallop', 'sea', '패류·갯것', '사계절', '3월 1일~6월 30일 (강원 특정 해역)', NULL, NULL, NULL, '', '수중 채취, 가리비 선별', '부채꼴 껍데기에 물결무늬가 있는 조개. 강원 동해안에서 많이 잡힌다.', 'shell', '참가리비,가리비조개', 124)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1035, 'jeon-bok', '전복', 'Abalone', 'sea', '패류·갯것', '사계절', '9월 1일~10월 31일 (제주는 10월 1일~12월 31일)', '09-01', '10-31', 7, '각장 (제주산은 10cm 이하)', '수중 채취, 전복 미끼', '귀 모양 껍데기에 진주빛 속살이 있는 고급 패류.', 'abalone', '참전복,전복회', 125)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1036, 'so-ra', '소라', 'Turban shell', 'sea', '패류·갯것', '사계절', '지역별: 제주 6월 1일~8월 31일, 울릉·독도 6월 1일~7월 31일 등', NULL, NULL, 5, '각고 (제주·울릉도·독도산은 7cm 이하)', '수중 채취, 소라 미끼', '나선형 뿔 껍데기의 패류. 숨이 트여 삶아 먹거나 무침으로 즐긴다.', 'conch', '참소라,뿔소라', 126)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1037, 'meong-ge', '멍게', 'Sea squirt', 'sea', '패류·갯것', '겨울~봄 (12~4월)', '', NULL, NULL, NULL, '', '양식 채취', '주황빛 껍데기의 미더덕류. 겨울철 별미로 멍게비빔밥·젓갈로 인기다.', 'sea-squirt', '멍게젓,참멍게', 127)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1038, 'hae-sam', '해삼', 'Sea cucumber', 'sea', '패류·갯것', '사계절', '7월 1일~7월 31일', '07-01', '07-31', NULL, '', '수중 채취', '몸에 돌기가 난 원통형 해양 생물. 회·볶음으로 즐기고 갯바위 낚시의 미끼로도 쓴다.', 'sea-cucumber', '참해삼,해삼회', 128)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1039, 'gae-bul', '개불', 'Spoon worm', 'sea', '패류·갯것', '겨울~봄 (12~4월)', '', NULL, NULL, NULL, '', '갯벌 채취', '몸이 붉고 매끈한 갯벌 생물. 겨울철 회로 즐기며 낚시 미끼로도 쓴다.', 'eel', '개불회,꼬리개불', 129)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1040, 'mi-deo-deok', '미더덕', 'Clubbed tunicate', 'sea', '패류·갯것', '겨울~봄 (12~4월)', '', NULL, NULL, NULL, '', '양식 채취', '주머니 모양 껍질의 미더덕류. 향이 강해 찌개·초무침으로 먹는다.', 'sea-squirt', '미더덕회,참미더덕', 130)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1041, 'dae-ha', '대하', 'Chinese white shrimp', 'sea', '새우류', '가을 (9~11월)', '5월 1일~6월 30일', '05-01', '06-30', NULL, '', '대하 낚시, 새우망', '몸집이 큰 참새우. 가을철 대하구이·소금구이의 주인공이다.', 'shrimp', '대하구이,중하,참새우', 131)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1042, 'jeot-sae-u', '젓새우', 'Akiami paste shrimp', 'sea', '새우류', '여름~가을', '', NULL, NULL, NULL, '', '새우망, 채낚기', '몸이 작고 투명한 새우. 말려서 새우젓·건새우로 만든다.', 'shrimp', '젓새우류,보리새우젓', 132)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1043, 'dak-sae-u', '닭새우', 'Japanese spiny lobster', 'sea', '새우류', '여름~가을', '', NULL, NULL, NULL, '', '통발, 낚시', '긴 더듬이와 가시가 있는 대형 새우류(바닷가재). 제주·남해 바위 틈에 산다.', 'shrimp', '닭새우구이,바닷가재', 133)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1044, 'cham-jonggae', '참종개', 'Korean spined loach', 'fresh', '종개·미꾸리류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '몸 옆에 줄무늬가 뚜렷한 한국 고유 종개. 맑은 자갈·모래 바닥에 산다.', 'loach', '참종개류,종개', 179)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1045, 'jul-jonggae', '줄종개', 'Four-lined loach', 'fresh', '종개·미꾸리류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '몸 옆에 네 줄의 굵은 세로줄이 있는 종개. 남부 지방 하천에 산다.', 'loach', '줄종개류,네줄종개', 180)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1046, 'jeomjul-jonggae', '점줄종개', 'Nalbant''s spined loach', 'fresh', '종개·미꾸리류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '몸 옆 점이 줄지어 있는 작은 종개. 맑은 모래 바닥을 좋아한다.', 'loach', '점줄종개류,점종개', 181)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1047, 'wang-jonggae', '왕종개', 'Long-body spined loach', 'fresh', '종개·미꾸리류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '종개류 가운데 몸집이 큰 편. 낙동강·섬진강계 자갈 바닥에 산다.', 'loach', '왕종개류,큰종개', 182)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1048, 'dongbang-jonggae', '동방종개', 'Yongdok spined loach', 'fresh', '종개·미꾸리류', '봄~가을', '환경부 관찰종 (멸종위기종 아님 · 보호 지켜 주세요)', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '경북 영덕 일대 맑은 물에만 사는 한국 고유 종개. 환경부 관찰종이다.', 'loach', '동방종개류,영덕종개', 183)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1049, 'nambang-jonggae', '남방종개', 'Southern spined loach', 'fresh', '종개·미꾸리류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '남부 지방 맑은 자갈 바닥에 사는 한국 고유 종개.', 'loach', '남방종개류,남부종개', 184)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1050, 'bukbang-jonggae', '북방종개', 'Northern spined loach', 'fresh', '종개·미꾸리류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '동해 북부 하천에 사는 한국 고유 종개. 물이 맑고 찬 곳을 좋아한다.', 'loach', '북방종개류,북부종개', 185)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1051, 'jonggae', '종개', 'Siberian loach', 'fresh', '종개·미꾸리류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '동북부 하천에 사는 종개류의 대표종. 몸 옆에 세로띠가 있다.', 'loach', '종개류,시베리아종개', 186)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1052, 'daeryuk-jonggae', '대륙종개', 'Manchurian loach', 'fresh', '종개·미꾸리류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '북한·만주 지역에 넓게 사는 종개류. 우리나라에서는 북부 하천에서 만난다.', 'loach', '대륙종개류,만주종개', 187)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1053, 'ssal-mikkuri', '쌀미꾸리', 'Eight-barbel loach', 'fresh', '종개·미꾸리류', '봄~가을', '환경부 관찰종 (멸종위기종 아님 · 보호 지켜 주세요)', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '입가에 수염이 여러 쌍 있고 몸이 연한 노란빛인 꼬마 미꾸리. 쌀종개·살종개·하늘고기·개미꾸리로도 불린다.', 'loach', '쌀종개,살종개,하늘고기,개미꾸리', 188)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1054, 'susu-mikkuri', '수수미꾸리', 'Multifasciate loach', 'fresh', '종개·미꾸리류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '몸에 여러 개의 가로띠가 있는 작은 미꾸리. 남부 지방 청정 계류에 산다.', 'loach', '수수종개,꼬마미꾸리', 189)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1055, 'miho-jonggae', '미호종개', 'Miho spined loach', 'fresh', '종개·미꾸리류', '봄~가을', '포획·채취 절대 금지 — 멸종위기 야생생물 I급 · 천연기념물 제454호', NULL, NULL, NULL, '', '— (보호종: 포획 금지)', '【보호종·포획 절대 금지】 미호천에만 사는 한국 고유 종개. 멸종위기 야생생물 I급이자 천연기념물 제454호로, 잡히면 즉시 방생해야 한다.', 'loach', '미호종개류,천연기념물 454호', 190)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1056, 'buan-jonggae', '부안종개', 'Buan spined loach', 'fresh', '종개·미꾸리류', '봄~가을', '포획·채취 절대 금지 — 멸종위기 야생생물 II급', NULL, NULL, NULL, '', '— (보호종: 포획 금지)', '【보호종·포획 절대 금지】 전북 부안 백천에만 사는 한국 고유 종개. 멸종위기 야생생물 II급이다.', 'loach', '부안종개류,백천종개', 191)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1057, 'beodeulgae', '버들개', 'Amur minnow', 'fresh', '피라미·버들치류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 루어', '동해 북부 계류에 사는 버들치류. 가을 산란기에 옆줄이 붉어진다.', 'minnow', '버들갱이,산버들개', 192)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1058, 'dol-gogi', '돌고기', 'Korean stone gudgeon', 'fresh', '모래무지·참마자류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '맑은 계류 바닥에 사는 모래무지류. 몸 옆에 짙은 세로줄이 있다.', 'minnow', '돌고기류,돌고기회', 193)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1059, 'ganeun-dol-gogi', '가는돌고기', 'Slender stone gudgeon', 'fresh', '모래무지·참마자류', '봄~가을', '포획·채취 절대 금지 — 멸종위기 야생생물 II급', NULL, NULL, NULL, '', '— (보호종: 포획 금지)', '【보호종·포획 절대 금지】 임진강·한강 상류에 사는 멸종위기 야생생물 II급 어류. 몸이 가늘고 길다.', 'minnow', '가는돌고기류,가는돌고기회', 194)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1060, 'eoreum-chi', '어름치', 'Korean doty barbel', 'fresh', '모래무지·참마자류', '봄~가을', '포획·채취 절대 금지 — 멸종위기 야생생물 II급 · 천연기념물 제259호', NULL, NULL, NULL, '', '— (보호종: 포획 금지)', '【보호종·포획 절대 금지】 한강·임진강 상류에 사는 천연기념물 제259호·멸종위기 야생생물 II급 어류.', 'minnow', '어름치류,천연기념물 259호', 195)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1061, 'gaksi-bung-eo', '각시붕어', 'Korean rose bitterling', 'fresh', '납자루류', '봄~여름', '', NULL, NULL, NULL, '', '작은 떡밥, 지렁이', '혼인기에 몸 옆에 청록색 띠가 선명한 납자루류. 조개에 알을 낳는다.', 'bream', '각시납자루,각시붕어류', 196)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1062, 'nap-ja-ru', '납자루', 'Deepbody bitterling', 'fresh', '납자루류', '봄~여름', '', NULL, NULL, NULL, '', '작은 떡밥, 지렁이', '몸이 높고 둥근 납자루류의 대표종. 조개가 많은 맑은 하천에 산다.', 'bream', '납자루류,참납자루', 197)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1063, 'wae-molgae', '왜몰개', 'Chinese bleak', 'fresh', '피라미·버들치류', '봄~여름', '', NULL, NULL, NULL, '', '작은 떡밥, 지렁이', '몸이 가늘고 산란기에 황금빛으로 물드는 작은 잉어과 어종. 농달치라고도 한다.', 'minnow', '농달치,왜몰개류', 198)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1064, 'molgae', '몰개', 'Korean gudgeon', 'fresh', '모래무지·참마자류', '봄~가을', '', NULL, NULL, NULL, '', '작은 떡밥, 지렁이', '하천 중·하류에 떼를 지어 사는 한국 고유종. 날피리·쌀고기로도 불린다.', 'minnow', '날피리,눈쟁이,쌀고기,보리피리', 199)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1065, 'ing-bung-eo', '잉붕어', 'White crucian carp', 'fresh', '붕어·잉어류', '봄~가을', '', NULL, NULL, NULL, '', '떡밥, 지렁이', '일본에서 들여온 대형 붕어류. 저수지에서 떡밥 낚시로 자란 개체가 잡힌다.', 'carp', '백붕어,일본붕어', 200)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1066, 'dol-maja', '돌마자', 'Yalu gudgeon', 'fresh', '모래무지·참마자류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '맑은 자갈 바닥에 사는 작은 모래무지류. 몸에 짙은 점이 흩어져 있다.', 'minnow', '돌마자류,돌마재', 201)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1067, 'kkochi-dongjagae', '꼬치동자개', 'Korean stumpy bullhead', 'fresh', '메기·동자개류', '봄~가을', '포획·채취 절대 금지 — 멸종위기 야생생물 I급 · 천연기념물 제455호', NULL, NULL, NULL, '', '— (보호종: 포획 금지)', '【보호종·포획 절대 금지】 낙동강 남강 수역에만 사는 천연기념물 제455호·멸종위기 야생생물 I급 동자개. 몸이 짧고 굵다.', 'catfish', '꼬치동자개류,천연기념물 455호', 202)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1068, 'nundongjagae', '눈동자개', 'Korean bullhead', 'fresh', '메기·동자개류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '눈이 크고 몸에 점무늬가 있는 동자개류. 강 중·하류에 흔하다.', 'catfish', '눈동자개류,큰눈동자개', 203)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1069, 'jagasari', '자가사리', 'Korean torrent catfish', 'fresh', '메기·동자개류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 지그', '돌 밑에 숨어 사는 작은 메기류. 몸이 납작하고 입수염이 짧다.', 'catfish', '자가사리류,참자가사리', 204)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1070, 'tunggari', '퉁가리', 'Anderson''s torrent catfish', 'fresh', '메기·동자개류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 지그', '맑은 계류 돌 밑에 사는 작은 메기류. 가슴지느러미 가시가 단단하다.', 'catfish', '퉁가리류,참퉁가리', 205)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1071, 'miyugi', '미유기', 'Slender catfish', 'fresh', '메기·동자개류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 생미끼', '산메기라고도 불리는 계류성 메기. 몸이 길고 등지느러미가 작다.', 'catfish', '산메기,미유기류', 206)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1072, 'hwang-bok', '황복', 'Obscure puffer', 'fresh', '복어류', '봄~가을 (3~10월)', '', NULL, NULL, NULL, '', '지렁이, 새우살', '하구로 올라오는 민물 복어. 황복탕·복국으로 유명하며 독이 있어 손질에 주의한다.', 'puffer', '황복탕,강복', 207)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1073, 'brown-song-eo', '브라운송어', 'Brown trout', 'fresh', '송어·은어류', '가을~봄', '', NULL, NULL, NULL, '', '스푼, 플라이, 지렁이', '유럽산 송어를 방류한 어종. 갈색 몸에 붉은 점이 있고 파마크가 있다.', 'trout', '브라운트라우트,갈색송어', 208)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1074, 'kkukjeogu', '꾹저구', 'Far Eastern goby', 'fresh', '망둑·밀어류', '봄~가을', '', NULL, NULL, NULL, '', '지렁이, 작은 떡밥', '하천 하류와 기수역에 사는 망둑어류. 머리가 둥글고 몸이 옆으로 납작하다.', 'goby', '꾹저구류,왜꾹저구', 209)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;
INSERT INTO species (id, slug, name_ko, name_en, water_type, category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order) VALUES (1075, 'cham-ge', '참게', 'Chinese mitten crab', 'fresh', '게류', '가을 (9~11월)', '', NULL, NULL, NULL, '', '통발, 지렁이', '집게발에 털이 빽빽한 민물 게. 가을철 서해 하구로 내려온다.', 'crab', '참게류,민물게,뿔참게', 210)
  ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name_ko=excluded.name_ko, name_en=excluded.name_en, water_type=excluded.water_type, category=excluded.category, season_text=excluded.season_text, banned_period=excluded.banned_period, ban_start_mmdd=excluded.ban_start_mmdd, ban_end_mmdd=excluded.ban_end_mmdd, min_size_cm=excluded.min_size_cm, min_size_note=excluded.min_size_note, typical_bait=excluded.typical_bait, description=excluded.description, silhouette_key=excluded.silhouette_key, aliases=excluded.aliases, sort_order=excluded.sort_order;

-- 3) sort_order 재정렬: 바다 1~133, 민물 134~210 (기존 행 = sort_order, 새 행 = 위 sort_order)
UPDATE species SET sort_order=1 WHERE id=1 AND slug='gwang-eo';
UPDATE species SET sort_order=2 WHERE id=2 AND slug='u-reok';
UPDATE species SET sort_order=3 WHERE id=3 AND slug='bol-lak';
UPDATE species SET sort_order=4 WHERE id=4 AND slug='jwi-noraemi';
UPDATE species SET sort_order=5 WHERE id=5 AND slug='noraemi';
UPDATE species SET sort_order=6 WHERE id=6 AND slug='nong-eo';
UPDATE species SET sort_order=7 WHERE id=7 AND slug='dodari';
UPDATE species SET sort_order=8 WHERE id=8 AND slug='seodae';
UPDATE species SET sort_order=9 WHERE id=9 AND slug='cham-dom';
UPDATE species SET sort_order=10 WHERE id=10 AND slug='gamseong-dom';
UPDATE species SET sort_order=11 WHERE id=11 AND slug='dol-dom';
UPDATE species SET sort_order=12 WHERE id=12 AND slug='beng-e-dom';
UPDATE species SET sort_order=13 WHERE id=13 AND slug='jari-dom';
UPDATE species SET sort_order=14 WHERE id=14 AND slug='godeung-eo';
UPDATE species SET sort_order=15 WHERE id=15 AND slug='samchi';
UPDATE species SET sort_order=16 WHERE id=16 AND slug='jeongaeng-i';
UPDATE species SET sort_order=17 WHERE id=17 AND slug='bang-eo';
UPDATE species SET sort_order=18 WHERE id=18 AND slug='busiri';
UPDATE species SET sort_order=19 WHERE id=19 AND slug='myeolchi';
UPDATE species SET sort_order=20 WHERE id=20 AND slug='kkanari';
UPDATE species SET sort_order=21 WHERE id=21 AND slug='kkongchi';
UPDATE species SET sort_order=22 WHERE id=22 AND slug='hak-kkongchi';
UPDATE species SET sort_order=23 WHERE id=23 AND slug='sung-eo';
UPDATE species SET sort_order=24 WHERE id=24 AND slug='borimyeol';
UPDATE species SET sort_order=25 WHERE id=25 AND slug='jeon-eo';
UPDATE species SET sort_order=26 WHERE id=26 AND slug='cheong-eo';
UPDATE species SET sort_order=27 WHERE id=27 AND slug='daegu';
UPDATE species SET sort_order=28 WHERE id=28 AND slug='myeongtae';
UPDATE species SET sort_order=29 WHERE id=29 AND slug='anago';
UPDATE species SET sort_order=30 WHERE id=30 AND slug='gaetjang-eo';
UPDATE species SET sort_order=31 WHERE id=31 AND slug='gab-ojingeo';
UPDATE species SET sort_order=32 WHERE id=32 AND slug='ojingeo';
UPDATE species SET sort_order=33 WHERE id=33 AND slug='hanchi';
UPDATE species SET sort_order=34 WHERE id=34 AND slug='jukkumi';
UPDATE species SET sort_order=35 WHERE id=35 AND slug='muneo';
UPDATE species SET sort_order=36 WHERE id=36 AND slug='nakji';
UPDATE species SET sort_order=37 WHERE id=37 AND slug='daege';
UPDATE species SET sort_order=38 WHERE id=38 AND slug='kkotge';
UPDATE species SET sort_order=39 WHERE id=39 AND slug='dorumuk';
UPDATE species SET sort_order=40 WHERE id=40 AND slug='yangmiri';
UPDATE species SET sort_order=41 WHERE id=66 AND slug='hok-dom';
UPDATE species SET sort_order=42 WHERE id=67 AND slug='gin-kkori-beng-e-dom';
UPDATE species SET sort_order=43 WHERE id=68 AND slug='bulk-bari';
UPDATE species SET sort_order=44 WHERE id=69 AND slug='neung-seong-eo';
UPDATE species SET sort_order=45 WHERE id=70 AND slug='jaba-ri';
UPDATE species SET sort_order=46 WHERE id=71 AND slug='jaet-bang-eo';
UPDATE species SET sort_order=47 WHERE id=72 AND slug='jul-samchi';
UPDATE species SET sort_order=48 WHERE id=73 AND slug='dong-gal-samchi';
UPDATE species SET sort_order=49 WHERE id=74 AND slug='galchi';
UPDATE species SET sort_order=50 WHERE id=75 AND slug='cham-da-rang-eo';
UPDATE species SET sort_order=51 WHERE id=76 AND slug='ga-da-rang-eo';
UPDATE species SET sort_order=52 WHERE id=77 AND slug='hwang-da-rang-eo';
UPDATE species SET sort_order=53 WHERE id=78 AND slug='ok-dom';
UPDATE species SET sort_order=54 WHERE id=79 AND slug='min-eo';
UPDATE species SET sort_order=55 WHERE id=80 AND slug='jeom-seong-eo';
UPDATE species SET sort_order=56 WHERE id=81 AND slug='hwang-dom';
UPDATE species SET sort_order=57 WHERE id=82 AND slug='bulk-dom';
UPDATE species SET sort_order=58 WHERE id=83 AND slug='yong-chi-nol-lae-gi';
UPDATE species SET sort_order=59 WHERE id=84 AND slug='hwang-nol-lae-gi';
UPDATE species SET sort_order=60 WHERE id=85 AND slug='dok-ga-si-chi';
UPDATE species SET sort_order=61 WHERE id=86 AND slug='jwi-chi';
UPDATE species SET sort_order=62 WHERE id=87 AND slug='mal-jwi-chi';
UPDATE species SET sort_order=63 WHERE id=88 AND slug='gaek-ju-ri';
UPDATE species SET sort_order=64 WHERE id=89 AND slug='dal-go-gi';
UPDATE species SET sort_order=65 WHERE id=90 AND slug='hong-eo';
UPDATE species SET sort_order=66 WHERE id=91 AND slug='ga-o-ri';
UPDATE species SET sort_order=67 WHERE id=92 AND slug='bo-gu-chi';
UPDATE species SET sort_order=68 WHERE id=93 AND slug='baek-jo-gi';
UPDATE species SET sort_order=69 WHERE id=94 AND slug='yang-tae';
UPDATE species SET sort_order=70 WHERE id=95 AND slug='sam-se-gi';
UPDATE species SET sort_order=71 WHERE id=96 AND slug='im-yeon-su-eo';
UPDATE species SET sort_order=72 WHERE id=97 AND slug='ja-ju-bok';
UPDATE species SET sort_order=73 WHERE id=98 AND slug='jol-bok';
UPDATE species SET sort_order=74 WHERE id=99 AND slug='kka-chi-bok';
UPDATE species SET sort_order=75 WHERE id=100 AND slug='seong-dae';
UPDATE species SET sort_order=76 WHERE id=101 AND slug='kkom-chi';
UPDATE species SET sort_order=77 WHERE id=102 AND slug='mul-me-gi';
UPDATE species SET sort_order=78 WHERE id=103 AND slug='be-do-ra-chi';
UPDATE species SET sort_order=79 WHERE id=104 AND slug='man-sae-gi';
UPDATE species SET sort_order=80 WHERE id=105 AND slug='sil-jeon-gaeng-i';
UPDATE species SET sort_order=81 WHERE id=106 AND slug='pa-rang-dom';
UPDATE species SET sort_order=82 WHERE id=107 AND slug='ssol-bae-gam-peng';
UPDATE species SET sort_order=83 WHERE id=108 AND slug='na-bi-go-gi';
UPDATE species SET sort_order=84 WHERE id=109 AND slug='cheong-jul-dom';
UPDATE species SET sort_order=85 WHERE id=110 AND slug='mu-nui-o-jing-eo';
UPDATE species SET sort_order=86 WHERE id=111 AND slug='dae-po-al-o-jing-eo';
UPDATE species SET sort_order=87 WHERE id=112 AND slug='dol-mun-eo';
UPDATE species SET sort_order=88 WHERE id=113 AND slug='bul-eun-dae-ge';
UPDATE species SET sort_order=89 WHERE id=114 AND slug='dol-ge';
UPDATE species SET sort_order=90 WHERE id=115 AND slug='ssok';
UPDATE species SET sort_order=134 WHERE id=41 AND slug='bungeo';
UPDATE species SET sort_order=135 WHERE id=42 AND slug='ing-eo';
UPDATE species SET sort_order=136 WHERE id=43 AND slug='hyang-eo';
UPDATE species SET sort_order=137 WHERE id=44 AND slug='nuchi';
UPDATE species SET sort_order=138 WHERE id=45 AND slug='pirami';
UPDATE species SET sort_order=139 WHERE id=46 AND slug='galgyeoni';
UPDATE species SET sort_order=140 WHERE id=47 AND slug='beodeulchi';
UPDATE species SET sort_order=141 WHERE id=48 AND slug='eun-eo';
UPDATE species SET sort_order=142 WHERE id=49 AND slug='sancheon-eo';
UPDATE species SET sort_order=143 WHERE id=50 AND slug='mujigae-song-eo';
UPDATE species SET sort_order=144 WHERE id=51 AND slug='yeolmok-eo';
UPDATE species SET sort_order=145 WHERE id=52 AND slug='bing-eo';
UPDATE species SET sort_order=146 WHERE id=53 AND slug='megi';
UPDATE species SET sort_order=147 WHERE id=54 AND slug='dongjagae';
UPDATE species SET sort_order=148 WHERE id=55 AND slug='mikkuraji';
UPDATE species SET sort_order=149 WHERE id=56 AND slug='baemjang-eo';
UPDATE species SET sort_order=150 WHERE id=57 AND slug='deureongheori';
UPDATE species SET sort_order=151 WHERE id=58 AND slug='ssogari';
UPDATE species SET sort_order=152 WHERE id=59 AND slug='kkeokji';
UPDATE species SET sort_order=153 WHERE id=60 AND slug='gamulchi';
UPDATE species SET sort_order=154 WHERE id=61 AND slug='baeseu';
UPDATE species SET sort_order=155 WHERE id=62 AND slug='beurugil';
UPDATE species SET sort_order=156 WHERE id=63 AND slug='songsari';
UPDATE species SET sort_order=157 WHERE id=64 AND slug='gang-junchi';
UPDATE species SET sort_order=158 WHERE id=65 AND slug='cho-eo';
UPDATE species SET sort_order=159 WHERE id=116 AND slug='tteok-bung-eo';
UPDATE species SET sort_order=160 WHERE id=117 AND slug='kkeu-ri';
UPDATE species SET sort_order=161 WHERE id=118 AND slug='kkeok-jeo-gi';
UPDATE species SET sort_order=162 WHERE id=119 AND slug='mi-kku-ri';
UPDATE species SET sort_order=163 WHERE id=120 AND slug='hwang-eo';
UPDATE species SET sort_order=164 WHERE id=121 AND slug='cham-ma-ja';
UPDATE species SET sort_order=165 WHERE id=122 AND slug='mo-rae-mu-ji';
UPDATE species SET sort_order=166 WHERE id=123 AND slug='swi-ri';
UPDATE species SET sort_order=167 WHERE id=124 AND slug='yeon-eo';
UPDATE species SET sort_order=168 WHERE id=125 AND slug='cheol-gap-sang-eo';
UPDATE species SET sort_order=169 WHERE id=126 AND slug='ja-ra';
UPDATE species SET sort_order=170 WHERE id=127 AND slug='dong-sa-ri';
UPDATE species SET sort_order=171 WHERE id=128 AND slug='eol-luk-dong-sa-ri';
UPDATE species SET sort_order=172 WHERE id=129 AND slug='mil-eo';
UPDATE species SET sort_order=173 WHERE id=130 AND slug='sal-chi';
UPDATE species SET sort_order=174 WHERE id=131 AND slug='chi-ri';
UPDATE species SET sort_order=175 WHERE id=132 AND slug='baek-nyeon-eo';
UPDATE species SET sort_order=176 WHERE id=133 AND slug='cham-bung-eo';
UPDATE species SET sort_order=177 WHERE id=134 AND slug='gi-reum-jong-gae';
UPDATE species SET sort_order=178 WHERE id=135 AND slug='jul-nap-ja-ru';
UPDATE species SET sort_order=91 WHERE id=1001 AND slug='yong-gajami';
UPDATE species SET sort_order=92 WHERE id=1002 AND slug='gireum-gajami';
UPDATE species SET sort_order=93 WHERE id=1003 AND slug='mul-gajami';
UPDATE species SET sort_order=94 WHERE id=1004 AND slug='cham-gajami';
UPDATE species SET sort_order=95 WHERE id=1005 AND slug='dol-gajami';
UPDATE species SET sort_order=96 WHERE id=1006 AND slug='gangdodari';
UPDATE species SET sort_order=97 WHERE id=1007 AND slug='norang-gajami';
UPDATE species SET sort_order=98 WHERE id=1008 AND slug='beom-gajami';
UPDATE species SET sort_order=99 WHERE id=1009 AND slug='jul-gajami';
UPDATE species SET sort_order=100 WHERE id=1010 AND slug='yong-seodae';
UPDATE species SET sort_order=101 WHERE id=1011 AND slug='munjeol-mangduk';
UPDATE species SET sort_order=102 WHERE id=1012 AND slug='pul-mangduk';
UPDATE species SET sort_order=103 WHERE id=1013 AND slug='geomjeong-mangduk';
UPDATE species SET sort_order=104 WHERE id=1014 AND slug='jeom-mangduk';
UPDATE species SET sort_order=105 WHERE id=1015 AND slug='gae-bollak';
UPDATE species SET sort_order=106 WHERE id=1016 AND slug='bul-bollak';
UPDATE species SET sort_order=107 WHERE id=1017 AND slug='hwangjeom-bollak';
UPDATE species SET sort_order=108 WHERE id=1018 AND slug='sseum-baeng-i';
UPDATE species SET sort_order=109 WHERE id=1019 AND slug='mi-geoji';
UPDATE species SET sort_order=110 WHERE id=1020 AND slug='su-jo-gi';
UPDATE species SET sort_order=111 WHERE id=1021 AND slug='heuk-dom';
UPDATE species SET sort_order=112 WHERE id=1022 AND slug='ga-sung-eo';
UPDATE species SET sort_order=113 WHERE id=1023 AND slug='baen-daeng-i';
UPDATE species SET sort_order=114 WHERE id=1024 AND slug='jun-chi';
UPDATE species SET sort_order=115 WHERE id=1025 AND slug='ung-eo';
UPDATE species SET sort_order=116 WHERE id=1026 AND slug='mang-sang-eo';
UPDATE species SET sort_order=117 WHERE id=1027 AND slug='mi-yeok-chi';
UPDATE species SET sort_order=118 WHERE id=1028 AND slug='kkol-ttugi';
UPDATE species SET sort_order=119 WHERE id=1029 AND slug='huin-kkol-ttugi';
UPDATE species SET sort_order=120 WHERE id=1030 AND slug='cham-kkol-ttugi';
UPDATE species SET sort_order=121 WHERE id=1031 AND slug='banwonni-kkol-ttugi';
UPDATE species SET sort_order=122 WHERE id=1032 AND slug='ki-jo-gae';
UPDATE species SET sort_order=123 WHERE id=1033 AND slug='ba-ji-rak';
UPDATE species SET sort_order=124 WHERE id=1034 AND slug='ga-ri-bi';
UPDATE species SET sort_order=125 WHERE id=1035 AND slug='jeon-bok';
UPDATE species SET sort_order=126 WHERE id=1036 AND slug='so-ra';
UPDATE species SET sort_order=127 WHERE id=1037 AND slug='meong-ge';
UPDATE species SET sort_order=128 WHERE id=1038 AND slug='hae-sam';
UPDATE species SET sort_order=129 WHERE id=1039 AND slug='gae-bul';
UPDATE species SET sort_order=130 WHERE id=1040 AND slug='mi-deo-deok';
UPDATE species SET sort_order=131 WHERE id=1041 AND slug='dae-ha';
UPDATE species SET sort_order=132 WHERE id=1042 AND slug='jeot-sae-u';
UPDATE species SET sort_order=133 WHERE id=1043 AND slug='dak-sae-u';
UPDATE species SET sort_order=179 WHERE id=1044 AND slug='cham-jonggae';
UPDATE species SET sort_order=180 WHERE id=1045 AND slug='jul-jonggae';
UPDATE species SET sort_order=181 WHERE id=1046 AND slug='jeomjul-jonggae';
UPDATE species SET sort_order=182 WHERE id=1047 AND slug='wang-jonggae';
UPDATE species SET sort_order=183 WHERE id=1048 AND slug='dongbang-jonggae';
UPDATE species SET sort_order=184 WHERE id=1049 AND slug='nambang-jonggae';
UPDATE species SET sort_order=185 WHERE id=1050 AND slug='bukbang-jonggae';
UPDATE species SET sort_order=186 WHERE id=1051 AND slug='jonggae';
UPDATE species SET sort_order=187 WHERE id=1052 AND slug='daeryuk-jonggae';
UPDATE species SET sort_order=188 WHERE id=1053 AND slug='ssal-mikkuri';
UPDATE species SET sort_order=189 WHERE id=1054 AND slug='susu-mikkuri';
UPDATE species SET sort_order=190 WHERE id=1055 AND slug='miho-jonggae';
UPDATE species SET sort_order=191 WHERE id=1056 AND slug='buan-jonggae';
UPDATE species SET sort_order=192 WHERE id=1057 AND slug='beodeulgae';
UPDATE species SET sort_order=193 WHERE id=1058 AND slug='dol-gogi';
UPDATE species SET sort_order=194 WHERE id=1059 AND slug='ganeun-dol-gogi';
UPDATE species SET sort_order=195 WHERE id=1060 AND slug='eoreum-chi';
UPDATE species SET sort_order=196 WHERE id=1061 AND slug='gaksi-bung-eo';
UPDATE species SET sort_order=197 WHERE id=1062 AND slug='nap-ja-ru';
UPDATE species SET sort_order=198 WHERE id=1063 AND slug='wae-molgae';
UPDATE species SET sort_order=199 WHERE id=1064 AND slug='molgae';
UPDATE species SET sort_order=200 WHERE id=1065 AND slug='ing-bung-eo';
UPDATE species SET sort_order=201 WHERE id=1066 AND slug='dol-maja';
UPDATE species SET sort_order=202 WHERE id=1067 AND slug='kkochi-dongjagae';
UPDATE species SET sort_order=203 WHERE id=1068 AND slug='nundongjagae';
UPDATE species SET sort_order=204 WHERE id=1069 AND slug='jagasari';
UPDATE species SET sort_order=205 WHERE id=1070 AND slug='tunggari';
UPDATE species SET sort_order=206 WHERE id=1071 AND slug='miyugi';
UPDATE species SET sort_order=207 WHERE id=1072 AND slug='hwang-bok';
UPDATE species SET sort_order=208 WHERE id=1073 AND slug='brown-song-eo';
UPDATE species SET sort_order=209 WHERE id=1074 AND slug='kkukjeogu';
UPDATE species SET sort_order=210 WHERE id=1075 AND slug='cham-ge';

