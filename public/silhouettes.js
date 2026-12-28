// 어종 컬러 일러스트 — 해부학적 체형 36종 × 어종별 팔레트 233종
// 2026-12-29 전면 개편: 기존 10개 체형(돌려 쓰기)을 폐기하고 국내 어종의 실제 체형(해부학적 실루엣)으로 교체.
//   좌안 넙치·우안 가자미·서대·망둑어·종개/미꾸리·장어·양태·볼락·돔·고등어류(꼬리자루 지느러미)·갈치·복어·쥐치·
//   학공치/꽁치·청어/전어·오징어·갑오징어·문어·게·새우·조개·전복·소라·멍게·해삼·잉어/붕어·쏘가리/배스·메기/동자개·
//   송어(기름지느러미)·피라미/갈겨니·대구/명태·꼼치/물메기·홍어/가오리·자라·철갑상어
// viewBox 0 0 240 120 · 어종은 왼쪽을 바라본다.
// 사용: renderSilhouette(silhouette_key, slug)  (slug 를 주면 어종별 색·무늬가 적용된다)

let UID = 0;
const LINE = '#1B242B';

function P(back, body, belly, fin, finEdge, pattern = 'none', pat = '', accent = '#C58B2A', extra = {}) {
  return { back, body, belly, fin, finEdge, pattern, pat: pat || finEdge, accent, ...extra };
}

const PALETTES = {
  // ── 바다 (1~40) ──
  'gwang-eo': P('#6E6A3F', '#8E8752', '#E4DDC0', '#7D7646', '#5A5530', 'spots', '#4A4424', '#C58B2A', { patSize: 3.8, patOpacity: 0.8 }),
  'u-reok': P('#2E3238', '#4A4E52', '#C6C8C4', '#3A3E44', '#B8842E', 'mottle', '#1E2226', '#D9A441', { patOpacity: 0.6 }),  // 우럭(조피볼락): 어두운 암갈색 + 까만 빗살무늬
  'bol-lak': P('#5A3B3B', '#8A5A50', '#E8D8CB', '#7A4B44', '#3B2626', 'bars', '#3A2222', '#E0A060', { patOpacity: 0.45 }),
  'jwi-noraemi': P('#5A5A34', '#8C8A50', '#E9E2C6', '#6F6E3D', '#4A4826', 'spots', '#E1C46A', '#D9A441', { patSize: 3, patOpacity: 0.8 }),
  'noraemi': P('#6B5A3A', '#9A8858', '#EDE4CC', '#7C6B44', '#4D3F25', 'spots', '#3F3320', '#C58B2A', { patSize: 2.8, patOpacity: 0.75, patRows: true }),
  'nong-eo': P('#4A5560', '#7C8B96', '#E4E9EC', '#5E6B76', '#2F3942', 'none', '', '#C58B2A'),
  'dodari': P('#7A6A4A', '#A08E68', '#EDE6D2', '#C8A24A', '#5B4C2F', 'mottle', '#5C4C2E', '#D9B23F', { patOpacity: 0.55 }),  // 문치가자미: 갈색 마블 + 노란 지느러미 띠
  'seodae': P('#8A7A5C', '#B3A17E', '#F0EADB', '#9A8868', '#6A5A40', 'none', '', '#C58B2A'),
  'cham-dom': P('#C0433E', '#E0685A', '#F7DCD2', '#D2544A', '#8E2A28', 'spots', '#5B8FD9', '#C58B2A', { patSize: 2.6, patOpacity: 0.85 }),
  'gamseong-dom': P('#3F4A54', '#7E8B95', '#E9EDF0', '#4E5A65', '#262E36', 'bars', '#2E3840', '#C58B2A', { patOpacity: 0.22 }),
  'dol-dom': P('#2E3A3E', '#5E6E70', '#E3E6E0', '#3A474A', '#1E282B', 'stripes', '#1B2427', '#D9B23F', { patOpacity: 0.9, patStep: 22, patWidth: 9 }),  // 돌돔: 흑백 굵은 세로줄
  'beng-e-dom': P('#2F4A3A', '#5A7A5A', '#DFE6D0', '#3E5C46', '#1E3326', 'none', '', '#C58B2A'),
  'jari-dom': P('#3E6A7C', '#7FA6B4', '#EAF0EC', '#5A8696', '#2C4E5C', 'none', '', '#E0A441'),
  'godeung-eo': P('#1F4E6E', '#4A86A8', '#E8EEF2', '#2C5C7A', '#16374D', 'tiger', '#123247', '#D9C46A', { patOpacity: 0.8 }),
  'samchi': P('#2B5876', '#6F9DB4', '#EEF2F2', '#3A6A84', '#1C3B52', 'bars', '#1C3B52', '#D9C46A', { patOpacity: 0.5 }),
  'jeongaeng-i': P('#3A6A7E', '#8FB0BC', '#F0F3F0', '#5A8494', '#2B4E5C', 'lateral', '#E3B23C', '#E3B23C', { patOpacity: 0.85 }),
  'bang-eo': P('#1F5A5E', '#4A8A86', '#E7EFEA', '#2E6C6A', '#123C3E', 'lateral', '#E8C23F', '#E8C23F', { patOpacity: 0.9 }),
  'busiri': P('#235F7C', '#5A94AE', '#EAF0F2', '#33708C', '#153E52', 'lateral', '#E8C23F', '#E8C23F', { patOpacity: 0.9 }),
  'myeolchi': P('#3A6A8A', '#8FB6CC', '#F1F4F5', '#6A96AE', '#2E5470', 'lateral', '#DCE6EA', '#DCE6EA', { patOpacity: 0.9 }),
  'kkanari': P('#8A7E5C', '#C2B48C', '#F3EEE0', '#A6966E', '#6E603C', 'none', '', '#E3C46A'),
  'kkongchi': P('#264E68', '#5C8AA6', '#E9EEF1', '#3A6480', '#16344A', 'lateral', '#DCE6EA', '#DCE6EA', { patOpacity: 0.85 }),
  'hak-kkongchi': P('#3A6E8A', '#8BB4C8', '#F0F5F4', '#6292A8', '#2C5468', 'lateral', '#DCE6EA', '#DCE6EA', { patOpacity: 0.85 }),
  'sung-eo': P('#4A5A62', '#8A9AA0', '#EDEFEA', '#5E6E74', '#2E3A40', 'bars', '#3A464C', '#C58B2A', { patOpacity: 0.25 }),
  'borimyeol': P('#9A8A66', '#C8BA94', '#F4EFE2', '#B0A078', '#766846', 'spots', '#8A7A52', '#D9B23F', { patSize: 2.6, patOpacity: 0.5 }),
  'jeon-eo': P('#3E6A7E', '#93B6C2', '#F2F4F2', '#5E8898', '#2E5262', 'spots', '#2A3A44', '#C58B2A', { patSize: 4.2, patOpacity: 0.8, patCount: 5 }),
  'cheong-eo': P('#2E5E6A', '#6E9AA4', '#EEF2F0', '#3E707C', '#1C4048', 'none', '', '#DCE6EA'),
  'daegu': P('#5A5A3E', '#8A8862', '#EDEADA', '#6E6C48', '#42402A', 'mottle', '#4A482C', '#D9C46A', { patOpacity: 0.55 }),
  'myeongtae': P('#5A6456', '#97A08A', '#EEF0E6', '#6E7864', '#3E4838', 'mottle', '#4A5442', '#C58B2A', { patOpacity: 0.45 }),
  'anago': P('#5A4634', '#8A6E52', '#E9E0CE', '#6E563E', '#3E2E20', 'spots', '#F2E8CE', '#F0E6CC', { patSize: 2.6, patOpacity: 0.9, patRows: true }),
  'gaetjang-eo': P('#5A5444', '#8E866E', '#E8E2CE', '#6E6852', '#3E3A2A', 'spots', '#4A4432', '#C58B2A', { patSize: 2.6, patOpacity: 0.6 }),
  'gab-ojingeo': P('#8A6234', '#C89450', '#F2DDB6', '#B07C3C', '#5E421E', 'bars', '#5E421E', '#E8C23F', { patOpacity: 0.5 }),
  'ojingeo': P('#C8646A', '#E88E8A', '#F8E4DC', '#D8746E', '#8A3A3E', 'spots', '#A8444A', '#F3C6A8', { patSize: 2.4, patOpacity: 0.5 }),
  'hanchi': P('#D08A86', '#F0B8B0', '#FDF0EA', '#E0A29A', '#A05A5A', 'none', '', '#FFFFFF'),
  'jukkumi': P('#B04A42', '#D86A5A', '#F3C8B8', '#C2564A', '#7A2E28', 'rings', '#F2D3B0', '#F0C8A0', { patSize: 3.6, patOpacity: 0.9 }),  // 주꾸미: 황금 고리무늬
  'muneo': P('#7A3A3A', '#A8544A', '#E0B49E', '#8E443E', '#542422', 'mottle', '#6E302E', '#E8C2A8', { patOpacity: 0.5 }),
  'nakji': P('#8A4A3C', '#B86850', '#E8C4AC', '#9C5444', '#5E2C24', 'spots', '#7A3A30', '#E8C2A8', { patSize: 2.2, patOpacity: 0.6 }),
  'daege': P('#B8503C', '#DC6E52', '#F4D2BE', '#C25C44', '#7E2E22', 'spots', '#9E3A2A', '#F0C8A8', { patSize: 2.2, patOpacity: 0.6 }),
  'kkotge': P('#3E5E58', '#5E8A78', '#E6E8D8', '#C8643E', '#7A3A22', 'mottle', '#2E4A44', '#F0C8A8', { patOpacity: 0.5 }),
  'dorumuk': P('#7A6A5A', '#A89680', '#F0E8D8', '#8A7A66', '#564A3C', 'bars', '#5A4E40', '#C58B2A', { patOpacity: 0.35 }),
  'yangmiri': P('#6E7A5E', '#A8B08E', '#EEF0E2', '#8A9474', '#4E5840', 'none', '', '#C58B2A'),

  // ── 바다 확장 (66~115) ──
  'hok-dom': P('#3A3F46', '#6E6A6A', '#E8D8C8', '#4A4E55', '#262A30', 'band', '#E8DCC8', '#D9784A', { patOpacity: 0.7, patWidth: 9 }),
  'gin-kkori-beng-e-dom': P('#2E3E3C', '#566E68', '#E4E6DA', '#3E524E', '#1E2A28', 'none', '', '#C58B2A'),
  'bulk-bari': P('#B83A34', '#E06852', '#F6D8C8', '#C24A40', '#7E2420', 'spots', '#A82E2A', '#E8C23F', { patSize: 2.6, patOpacity: 0.7 }),
  'neung-seong-eo': P('#4A3E32', '#8A7458', '#E9DEC8', '#5E5040', '#2E2418', 'bars', '#2E2418', '#D9B23F', { patOpacity: 0.75 }),
  'jaba-ri': P('#3A3A36', '#6E6A5E', '#E4DFD0', '#4A4A42', '#22221E', 'spots', '#C9BFA8', '#D9B23F', { patSize: 2.6, patOpacity: 0.6 }),
  'jaet-bang-eo': P('#5A6248', '#9AA08A', '#F0EFE6', '#6E765A', '#3A4030', 'lateral', '#E8C23F', '#E8C23F', { patOpacity: 0.9 }),
  'jul-samchi': P('#25506E', '#6E9CB6', '#EEF2F2', '#3A6A84', '#173A50', 'spots', '#173A50', '#D9C46A', { patSize: 2.4, patOpacity: 0.7, patRows: true }),
  'dong-gal-samchi': P('#2B5876', '#7FA8BE', '#F0F3F2', '#3E6E88', '#1A3B52', 'spots', '#1A3B52', '#D9C46A', { patSize: 3, patOpacity: 0.75 }),
  'galchi': P('#5E7A8E', '#B8C8D2', '#F6F7F6', '#9AB0BC', '#4A6272', 'lateral', '#E8F0F4', '#DCE6EA', { patOpacity: 0.85 }),
  'cham-da-rang-eo': P('#16324E', '#3E6284', '#E8EEF2', '#2A4A68', '#0E2238', 'none', '', '#E8C23F'),
  'ga-da-rang-eo': P('#1E4468', '#5A84A6', '#EEF2F4', '#2E5678', '#102A44', 'lateral', '#C9D8E4', '#DCE6EA', { patOpacity: 0.7 }),
  'hwang-da-rang-eo': P('#173A5C', '#4A76A0', '#EEF2F4', '#D9A441', '#1A3E62', 'lateral', '#E8C23F', '#E8C23F', { patOpacity: 0.9 }),
  'ok-dom': P('#C0504A', '#E68072', '#F9E2D6', '#D96A5A', '#8A2E28', 'spots', '#E8C23F', '#E8C23F', { patSize: 2.4, patOpacity: 0.8 }),
  'min-eo': P('#8A6A3A', '#C29A54', '#F4E4BE', '#A47E42', '#5E4622', 'none', '', '#E8C23F'),
  'jeom-seong-eo': P('#5E6E5E', '#96A694', '#EFF0E2', '#768874', '#3C4A3A', 'spots', '#2E3A32', '#E8C23F', { patSize: 3.6, patOpacity: 0.75 }),
  'hwang-dom': P('#B08A30', '#D9BC66', '#F8F0D4', '#C2A244', '#6E561C', 'none', '', '#E8C23F'),
  'bulk-dom': P('#C25A56', '#E68A80', '#F9E2DA', '#D2706A', '#8A3A36', 'none', '', '#E8C23F'),
  'yong-chi-nol-lae-gi': P('#2E5E58', '#4E9284', '#E4EFE4', '#3A786E', '#1C3E3A', 'bars', '#C8944A', '#E8A44A', { patOpacity: 0.4 }),
  'hwang-nol-lae-gi': P('#B86A54', '#E09A7A', '#F8E8D8', '#CC8064', '#7A3E30', 'lateral', '#E8C23F', '#E8C23F', { patOpacity: 0.75 }),
  'dok-ga-si-chi': P('#6A6A44', '#9A9A68', '#E9E8CE', '#C8A63E', '#4A4A2C', 'spots', '#D9C888', '#E8C23F', { patSize: 2, patOpacity: 0.7 }),
  'jwi-chi': P('#5E5C44', '#8E8A66', '#E8E2CA', '#6E6A4E', '#38361F', 'mottle', '#4A4630', '#C58B2A', { patOpacity: 0.55 }),
  'mal-jwi-chi': P('#3E4A54', '#6A7884', '#E2E6E8', '#52606C', '#242E36', 'mottle', '#2E3A44', '#C58B2A', { patOpacity: 0.55 }),
  'gaek-ju-ri': P('#6E6652', '#A09678', '#EDE6D2', '#847A5E', '#403A2A', 'spots', '#4A4432', '#C58B2A', { patSize: 2.6, patOpacity: 0.6 }),
  'dal-go-gi': P('#8A7A44', '#C0AC6A', '#F4ECD0', '#A08E54', '#5A4C22', 'spots', '#3A3A2A', '#E8C23F', { patSize: 4.5, patOpacity: 0.85, patCount: 3 }),
  'hong-eo': P('#5A4E3E', '#8A7A64', '#E9E0CE', '#6E604C', '#3A3024', 'spots', '#E0D2B8', '#C58B2A', { patSize: 3, patOpacity: 0.8 }),
  'ga-o-ri': P('#7A6A4C', '#A8966E', '#EFE8D4', '#8E7C58', '#4E4028', 'spots', '#5E5034', '#C58B2A', { patSize: 2.6, patOpacity: 0.6 }),
  'bo-gu-chi': P('#B09040', '#D9BE72', '#F8F0D8', '#C2A456', '#6E5A22', 'none', '', '#E8C23F'),
  'baek-jo-gi': P('#A89A6E', '#D9CEA8', '#F8F4E4', '#C2B68C', '#6A6040', 'none', '', '#E8C23F'),
  'yang-tae': P('#6A5E46', '#9C8C6E', '#EDE6D4', '#7E7058', '#3E3626', 'mottle', '#4E4432', '#C58B2A', { patOpacity: 0.55 }),
  'sam-se-gi': P('#5A4038', '#8A5E4E', '#E8D4C4', '#6E4A3E', '#34221C', 'mottle', '#3E2822', '#C58B2A', { patOpacity: 0.55 }),
  'im-yeon-su-eo': P('#3E5A56', '#6E8E84', '#EEF0E6', '#4E6E66', '#1E3430', 'bars', '#1E3430', '#C58B2A', { patOpacity: 0.7 }),
  'ja-ju-bok': P('#4A4E3A', '#7E8262', '#F2EFE0', '#5E6248', '#2A2E1E', 'spots', '#F2EFE0', '#E8C23F', { patSize: 2.8, patOpacity: 0.85 }),
  'jol-bok': P('#6A6444', '#9C946E', '#F4F0DC', '#807A58', '#3E3A22', 'spots', '#3A3620', '#E8C23F', { patSize: 2, patOpacity: 0.6 }),
  'kka-chi-bok': P('#2E4A52', '#5A7A7E', '#F2EFE0', '#E0B23E', '#1C3036', 'spots', '#1C3036', '#E8C23F', { patSize: 2.2, patOpacity: 0.5 }),
  'seong-dae': P('#B84A3E', '#E0705C', '#F8DCC8', '#C85E4A', '#7A2A22', 'spots', '#F2E0C8', '#E8C23F', { patSize: 2, patOpacity: 0.5 }),
  'kkom-chi': P('#4A5660', '#7A8A94', '#E2E8EA', '#5E6E78', '#2A343C', 'mottle', '#3A4650', '#C58B2A', { patOpacity: 0.55 }),
  'mul-me-gi': P('#3E3A3C', '#666064', '#DAD6D0', '#514C50', '#262226', 'mottle', '#2E2A2E', '#C58B2A', { patOpacity: 0.55 }),
  'be-do-ra-chi': P('#5A5A42', '#8E8C68', '#EAE6D0', '#6E6C50', '#383624', 'mottle', '#4A4832', '#C58B2A', { patOpacity: 0.55 }),
  'man-sae-gi': P('#2E8A6A', '#8AC84A', '#F2E66A', '#2E6EA4', '#174A3A', 'spots', '#2E6EA4', '#E8C23F', { patSize: 3, patOpacity: 0.7 }),
  'sil-jeon-gaeng-i': P('#2E6A76', '#7AA6AC', '#F0F3F0', '#4E8A92', '#1E4A54', 'lateral', '#E3B23C', '#E3B23C', { patOpacity: 0.85 }),
  'pa-rang-dom': P('#1E68B8', '#3E9AE0', '#EAF4FA', '#2E84CC', '#124A88', 'none', '', '#E8C23F'),
  'ssol-bae-gam-peng': P('#B83A34', '#E06A54', '#F8DCC8', '#D2544A', '#7E2420', 'bars', '#F6E6D8', '#E8C23F', { patOpacity: 0.7 }),
  'na-bi-go-gi': P('#D9A41E', '#F2C83A', '#FAF0C8', '#E8B62E', '#7A5610', 'bars', '#2E2A22', '#E8C23F', { patOpacity: 0.7 }),
  'cheong-jul-dom': P('#5A5A62', '#9A96A0', '#EEE8E4', '#6E6A74', '#2E2C34', 'bars', '#1E1C24', '#E8C23F', { patOpacity: 0.8 }),
  'mu-nui-o-jing-eo': P('#C8A67A', '#EAD8B6', '#FAF2E2', '#D8BE94', '#7A5E3A', 'spots', '#7A5E3A', '#E8C23F', { patSize: 2.6, patOpacity: 0.65 }),
  'dae-po-al-o-jing-eo': P('#B84E46', '#E07A6A', '#F8DECA', '#CC6656', '#7A2E28', 'spots', '#9A3A34', '#E8C23F', { patSize: 2.4, patOpacity: 0.5 }),
  'dol-mun-eo': P('#8A4438', '#BA6450', '#E8C4AC', '#9C5444', '#5A261E', 'mottle', '#7A3A30', '#E8C2A8', { patOpacity: 0.5 }),
  'bul-eun-dae-ge': P('#C0442E', '#E86A48', '#F8D6C0', '#D2563A', '#82281A', 'spots', '#9E3220', '#F0C8A8', { patSize: 2.2, patOpacity: 0.55 }),
  'dol-ge': P('#3E4E3E', '#66785A', '#E4E6D2', '#7A5E3E', '#2A3628', 'mottle', '#2E3E30', '#E8C2A8', { patOpacity: 0.55 }),
  'ssok': P('#8E8262', '#BEB08A', '#F2ECDC', '#A89A74', '#665A3C', 'none', '', '#E8C2A8'),  // 쏙(갯가재류): 황갈·회갈색 마디 몸 + 집게발 + 부채 꼬리

  // ── 민물 (41~65) ──
  'bungeo': P('#7A6234', '#B8944C', '#F0DFB8', '#9A7A3C', '#5A421E', 'scales', '#6E5628', '#E8C23F', { patOpacity: 0.45 }),
  'ing-eo': P('#6E5E30', '#B09548', '#F2E2B8', '#9A7C3A', '#5A441C', 'scales', '#5E4C22', '#E8C23F', { patOpacity: 0.5 }),
  'hyang-eo': P('#4E4A38', '#7E7A5A', '#E4DFC8', '#66624A', '#34321F', 'scales', '#3E3A28', '#C58B2A', { patOpacity: 0.45 }),
  'nuchi': P('#6A6A44', '#9A9A6E', '#EDEBD6', '#7C7C56', '#4A4A2C', 'mottle', '#5A5A38', '#D9C46A', { patOpacity: 0.5 }),
  'pirami': P('#4E7A62', '#8FB49C', '#EFF2EA', '#6A947E', '#315848', 'lateral', '#5B8FD9', '#5B8FD9', { patOpacity: 0.85 }),
  'galgyeoni': P('#5A6A44', '#94A078', '#EEF0E2', '#74825C', '#3E4A2E', 'spots', '#2E3A22', '#D9C46A', { patSize: 2.4, patOpacity: 0.75 }),
  'beodeulchi': P('#5A6648', '#9AA67E', '#EFF0E4', '#78845E', '#404A32', 'band', '#3E4830', '#C58B2A', { patOpacity: 0.7 }),
  'eun-eo': P('#6A7A4A', '#A8B278', '#F0F0DC', '#8A945E', '#4E5832', 'lateral', '#E8C23F', '#E8C23F', { patOpacity: 0.85 }),
  'sancheon-eo': P('#4E6A52', '#9AB0A0', '#F2F0E6', '#6A8470', '#34503A', 'parr', '#D8606A', '#D8606A', { patOpacity: 0.8 }),
  'mujigae-song-eo': P('#5A7A6A', '#A8C0B4', '#F4F2E8', '#78988A', '#3E5A4E', 'rainbow', '#E06A7A', '#E06A7A', { patOpacity: 0.75 }),
  'yeolmok-eo': P('#4A5A4A', '#8A9A84', '#F0EFE2', '#6A7A68', '#344034', 'spots', '#C85A44', '#D8604A', { patSize: 2.8, patOpacity: 0.8 }),
  'bing-eo': P('#7A8A84', '#C4D2CE', '#F6F8F6', '#9AAEAA', '#5A6C68', 'none', '', '#DCE6EA'),
  'megi': P('#3E4A32', '#5E6A46', '#D9D4B6', '#4A5438', '#283020', 'mottle', '#2E3824', '#C58B2A', { patOpacity: 0.5 }),
  'dongjagae': P('#6A5A34', '#A08A4E', '#EDE0BC', '#84703C', '#4E4020', 'spots', '#4A3C1E', '#E8C23F', { patSize: 2.6, patOpacity: 0.6 }),
  'mikkuraji': P('#4E4A30', '#7A7248', '#D9D0A8', '#625C3A', '#343020', 'mottle', '#38341E', '#C58B2A', { patOpacity: 0.6 }),
  'baemjang-eo': P('#2E3A2C', '#4E5A40', '#D9CE9E', '#3C4834', '#1E281C', 'none', '', '#C58B2A'),
  'deureongheori': P('#4A3E2C', '#7A6444', '#D9C8A0', '#5E4E36', '#2E2416', 'mottle', '#3A3020', '#C58B2A', { patOpacity: 0.5 }),
  'ssogari': P('#6E5A2C', '#B09448', '#F0E4C0', '#8A7034', '#4E3C16', 'bars', '#3A2C14', '#C58B2A', { patOpacity: 0.8 }),
  'kkeokji': P('#5A5A36', '#8E8A52', '#E8E2C2', '#6E6C42', '#3A3A20', 'bars', '#3A3820', '#C58B2A', { patOpacity: 0.65 }),
  'gamulchi': P('#33402E', '#5A6646', '#D9D6B4', '#414E38', '#1E281C', 'mottle', '#232E20', '#C58B2A', { patOpacity: 0.65, noBarbels: true }),
  'baeseu': P('#4A6A3A', '#7A9A56', '#EAF0D8', '#5A7A42', '#2E4A24', 'band', '#2E3E22', '#2E3E22', { patOpacity: 0.8, patWidth: 6 }),
  'beurugil': P('#3E5E6A', '#6E94A0', '#F0D8A8', '#4E747E', '#284650', 'bars', '#264650', '#D8603E', { patOpacity: 0.4 }),
  'songsari': P('#7A8264', '#B4BC94', '#F2F2E2', '#949C78', '#586044', 'none', '', '#C58B2A'),
  'gang-junchi': P('#4A6A7A', '#9EB4BE', '#F2F4F0', '#6E8E9A', '#36525E', 'lateral', '#E8C23F', '#E8C23F', { patOpacity: 0.85 }),
  'cho-eo': P('#5A6A4A', '#8E9E78', '#EDEFE0', '#748464', '#3C4A32', 'scales', '#3E4A32', '#C58B2A', { patOpacity: 0.35 }),

  // ── 민물 확장 (116~135) ──
  'tteok-bung-eo': P('#7A6234', '#BC9850', '#F2E2BC', '#9E7E40', '#5C4420', 'scales', '#6E5628', '#E8C23F', { patOpacity: 0.45 }),
  'kkeu-ri': P('#4E6258', '#8EA492', '#EEF0E6', '#6A806E', '#324438', 'lateral', '#E8C23F', '#E8C23F', { patOpacity: 0.75 }),
  'kkeok-jeo-gi': P('#5A5A36', '#908A56', '#E9E2C4', '#6E6C44', '#383820', 'bars', '#3A3820', '#C58B2A', { patOpacity: 0.6 }),
  'mi-kku-ri': P('#4E4A32', '#7A724A', '#DAD2AC', '#625C3C', '#343020', 'spots', '#3A361E', '#C58B2A', { patSize: 2, patOpacity: 0.6 }),
  'hwang-eo': P('#5A6E5A', '#9CB09C', '#F0F2E6', '#768E78', '#3A4E3C', 'band', '#D9C46A', '#E8C23F', { patOpacity: 0.75 }),
  'cham-ma-ja': P('#5E6244', '#92966C', '#EDEBCF', '#787C54', '#3E4228', 'spots', '#4A4E30', '#C58B2A', { patSize: 2.2, patOpacity: 0.55 }),
  'mo-rae-mu-ji': P('#7A7450', '#AEA87E', '#F0EEDC', '#928C64', '#4E4A2E', 'spots', '#5A5636', '#C58B2A', { patSize: 2.4, patOpacity: 0.5 }),
  'swi-ri': P('#2E6A9A', '#7AB4C8', '#F2F4EC', '#C8643E', '#1E4A6E', 'lateral', '#E8A44A', '#E8A44A', { patOpacity: 0.85 }),
  'yeon-eo': P('#3E5A6E', '#8AA4B4', '#F2F0EC', '#5E7A8C', '#263E50', 'band', '#D8A0A0', '#D8606A', { patOpacity: 0.6 }),
  'cheol-gap-sang-eo': P('#4E5A4E', '#8A9484', '#E8E8DC', '#6E7868', '#344034', 'spots', '#D9D6C4', '#C58B2A', { patSize: 2.4, patOpacity: 0.7, patRows: true }),
  'ja-ra': P('#4A5A3E', '#6E7E56', '#E4DEC0', '#546446', '#2A3622', 'spots', '#2E3A24', '#C58B2A', { patSize: 2.4, patOpacity: 0.6 }),
  'dong-sa-ri': P('#4E523A', '#7E8258', '#E6E2C6', '#626846', '#2E3220', 'mottle', '#2E3220', '#C58B2A', { patOpacity: 0.6 }),
  'eol-luk-dong-sa-ri': P('#4E4434', '#7E7054', '#E6DEC8', '#625844', '#2E281C', 'mottle', '#30281A', '#C58B2A', { patOpacity: 0.65 }),
  'mil-eo': P('#4E4E44', '#7E7E6C', '#E4E2D4', '#626254', '#2E2E26', 'spots', '#34342A', '#C58B2A', { patSize: 2, patOpacity: 0.6 }),
  'sal-chi': P('#5E7A7E', '#A8BEC0', '#F4F6F2', '#7E9A9C', '#3A5458', 'lateral', '#DCE6EA', '#DCE6EA', { patOpacity: 0.85 }),
  'chi-ri': P('#5A6E86', '#A6B8CA', '#F4F5F4', '#7A8EA4', '#364A60', 'lateral', '#DCE6EA', '#DCE6EA', { patOpacity: 0.85 }),
  'baek-nyeon-eo': P('#5A6A72', '#A4B2B8', '#F4F5F4', '#7E8E96', '#384850', 'scales', '#3E4C54', '#C58B2A', { patOpacity: 0.3 }),
  'cham-bung-eo': P('#5E6A54', '#9AA68C', '#F0F2E6', '#7A886E', '#3C4A36', 'band', '#3E4A38', '#C58B2A', { patOpacity: 0.5 }),
  'gi-reum-jong-gae': P('#5A523C', '#8E8566', '#E9E2CA', '#6E664E', '#36301E', 'spots', '#3A3220', '#C58B2A', { patSize: 2, patOpacity: 0.7 }),
  'jul-nap-ja-ru': P('#5A7A8A', '#A6C0CC', '#F2F5F2', '#7E9EAA', '#36545E', 'band', '#3E7AB8', '#3E7AB8', { patOpacity: 0.7 }),

  // ══════════ 2026-12-29 추가 — 국내 어종 75종 (총 210종) ══════════
  // ── 새 바다 어종 (43) ──
  'yong-gajami': P('#6E5F45', '#9A8866', '#EDE6D4', '#8A7858', '#544730', 'spots', '#5A4C32', '#C58B2A', { patSize: 3.2, patOpacity: 0.55 }),
  'gireum-gajami': P('#6A5A48', '#93826C', '#EBE3D2', '#7E6E58', '#4E4132', 'none', '', '#C58B2A'),
  'mul-gajami': P('#7A6846', '#A89468', '#F0E8D2', '#93805A', '#56472C', 'spots', '#5A4A2E', '#C58B2A', { patSize: 4, patOpacity: 0.5 }),
  'cham-gajami': P('#7C6A44', '#AC966A', '#F0E7CE', '#947E54', '#58461F', 'spots', '#5E4C26', '#C58B2A', { patSize: 3.4, patOpacity: 0.55 }),
  'dol-gajami': P('#5E5544', '#8C8268', '#E8E2CE', '#7A7058', '#40382A', 'mottle', '#3E362A', '#C58B2A', { patOpacity: 0.6 }),
  'gangdodari': P('#5A5A48', '#8E8C70', '#EAE6D0', '#C8923A', '#3E3E2E', 'bars', '#2E2E22', '#D9A441', { patOpacity: 0.7, patWidth: 5, patStep: 16 }),
  'norang-gajami': P('#84724A', '#B6A072', '#F2EAD2', '#D9B04A', '#5E4E28', 'spots', '#5E4E2C', '#E8C23F', { patSize: 3, patOpacity: 0.5 }),
  'beom-gajami': P('#4E4A3E', '#7A7462', '#E6E0CE', '#6A6452', '#2E2A20', 'spots', '#26231C', '#D9A441', { patSize: 6, patOpacity: 0.75, patCount: 7 }),
  'jul-gajami': P('#76664A', '#A49068', '#EEE6D0', '#8C7A56', '#50422C', 'lateral', '#5A4C32', '#C58B2A', { patOpacity: 0.45 }),
  'yong-seodae': P('#8A7A58', '#B6A47E', '#F2ECDA', '#9C8A68', '#65563C', 'none', '', '#C58B2A'),
  'munjeol-mangduk': P('#6E6244', '#96885E', '#E9E2C6', '#7E7048', '#4A3F26', 'speckle', '#4A3F26', '#D9A441', { patSize: 2.4, patOpacity: 0.7 }),
  'pul-mangduk': P('#5E6248', '#8A8E68', '#E6E4CC', '#767A56', '#3E422A', 'spots', '#3C4028', '#C58B2A', { patSize: 2.2, patOpacity: 0.6 }),
  'geomjeong-mangduk': P('#3E3A36', '#5E584E', '#CFC8B8', '#4E483E', '#26221E', 'speckle', '#221E1A', '#C58B2A', { patSize: 2, patOpacity: 0.55 }),
  'jeom-mangduk': P('#6A5E48', '#928468', '#E8E2CE', '#7A6E52', '#463C28', 'spots', '#3E3524', '#C58B2A', { patSize: 2.6, patOpacity: 0.7, patRows: true }),
  'gae-bollak': P('#4A3E34', '#6E5C48', '#DFD2C0', '#5E4E3C', '#2C231A', 'mottle', '#2E241A', '#D9A441', { patOpacity: 0.5 }),
  'bul-bollak': P('#7A3A34', '#B2503E', '#EDD2C0', '#8A4438', '#4A1E18', 'mottle', '#5E2620', '#E8A44A', { patOpacity: 0.45 }),
  'hwangjeom-bollak': P('#6A4A38', '#9E7A50', '#EDDFC8', '#7E5E42', '#3E2A1A', 'spots', '#E8C24A', '#E8C24A', { patSize: 3, patOpacity: 0.85 }),
  'sseum-baeng-i': P('#5A3E30', '#8E5E44', '#E6D0B8', '#6E4A36', '#33201A', 'mottle', '#3E2820', '#D9A441', { patOpacity: 0.6 }),
  'mi-geoji': P('#5A4A44', '#86706A', '#E0D4CA', '#6A5650', '#2E2420', 'mottle', '#3A2E2A', '#C58B2A', { patOpacity: 0.5 }),
  'su-jo-gi': P('#7A8A92', '#B6C4C8', '#F4F6F4', '#8E9EA6', '#4E5E66', 'none', '', '#E8C23F'),
  'heuk-dom': P('#24282C', '#40464A', '#C8CCCC', '#32383C', '#14181A', 'mottle', '#1B1F22', '#C58B2A', { patOpacity: 0.45 }),
  'ga-sung-eo': P('#4E6068', '#8298A2', '#EEF2F2', '#5E727C', '#34444C', 'lateral', '#DCE6EA', '#DCE6EA', { patOpacity: 0.6 }),
  'baen-daeng-i': P('#2E6A78', '#6CA2B0', '#F2F5F4', '#4E8492', '#1E4A56', 'lateral', '#E3EFF2', '#DCE6EA', { patOpacity: 0.7 }),
  'jun-chi': P('#6E8E9A', '#B4CCD2', '#F6F8F6', '#86A4AE', '#4A6A76', 'none', '', '#DCE6EA'),
  'ung-eo': P('#5E7A8A', '#A6BCC6', '#F4F6F4', '#7A94A0', '#3E5A66', 'lateral', '#DCE6EA', '#DCE6EA', { patOpacity: 0.7 }),
  'mang-sang-eo': P('#6A6E78', '#9EA2AC', '#F0F0EE', '#7E828C', '#3E424C', 'bars', '#D8DCE4', '#C58B2A', { patOpacity: 0.55, patWidth: 4, patStep: 14 }),
  'mi-yeok-chi': P('#6A4438', '#9A6450', '#E8CCB8', '#7E5242', '#3E221A', 'mottle', '#3A2018', '#D9A441', { patOpacity: 0.65 }),
  'kkol-ttugi': P('#B0685A', '#D89080', '#F6DCCE', '#C87C6C', '#7A3E32', 'none', '', '#F3C6A8'),
  'huin-kkol-ttugi': P('#D6A8A0', '#F0CEC4', '#FDF2EC', '#E2B8AC', '#9A6A60', 'none', '', '#FFFFFF'),
  'cham-kkol-ttugi': P('#A84E46', '#D07868', '#F4D2C2', '#BC6454', '#6E2A24', 'none', '', '#F3C6A8'),
  'banwonni-kkol-ttugi': P('#9A6058', '#C88E80', '#F2D8C8', '#B07A6C', '#5E362E', 'spots', '#5A2E28', '#F3C6A8', { patSize: 2.4, patOpacity: 0.7 }),
  'ki-jo-gae': P('#3E3630', '#6A5A4A', '#D8CCB8', '#54483A', '#221A14', 'bars', '#2E241C', '#C58B2A', { patOpacity: 0.45, patWidth: 5, patStep: 20 }),
  'ba-ji-rak': P('#6A5F4E', '#9A8C72', '#EFE8D8', '#7E725C', '#443A2C', 'bars', '#5A4E3C', '#C58B2A', { patOpacity: 0.3 }),
  'ga-ri-bi': P('#B86A4A', '#DE9670', '#F8E0C8', '#CC8260', '#7A3E28', 'bars', '#E8C8A8', '#E8C23F', { patOpacity: 0.55, patWidth: 5, patStep: 14 }),
  'jeon-bok': P('#4E4238', '#7A6650', '#E8D8C4', '#6A5642', '#2E241C', 'none', '', '#E8C23F'),
  'so-ra': P('#6E5A44', '#9A7E5C', '#EADCC4', '#86705A', '#3E2E20', 'spots', '#5A4832', '#E8C23F', { patSize: 2.2, patOpacity: 0.5 }),
  'meong-ge': P('#B8482E', '#E06A44', '#F4BEA0', '#C85A3A', '#7A2A18', 'mottle', '#8E3A22', '#F0C8A8', { patOpacity: 0.4 }),
  'hae-sam': P('#3A3026', '#5E4E3E', '#B8A48E', '#4A3E30', '#221A12', 'speckle', '#2E241A', '#C58B2A', { patSize: 2.2, patOpacity: 0.5 }),
  'gae-bul': P('#B86A66', '#DE928C', '#F6DCD6', '#CC7E78', '#7A3E3A', 'none', '', '#F0C8A8'),
  'mi-deo-deok': P('#7A5A44', '#A67E60', '#EAD2BC', '#8E6A50', '#4A3222', 'mottle', '#5A3E2C', '#C58B2A', { patOpacity: 0.45 }),
  'dae-ha': P('#B85A46', '#E0825E', '#F6D2BC', '#CC6E4E', '#7A3220', 'none', '', '#F0C8A8'),
  'jeot-sae-u': P('#C8867A', '#E8B0A4', '#FAE4DC', '#D89A8E', '#8A4E44', 'none', '', '#FFFFFF'),
  'dak-sae-u': P('#9A4A3A', '#C8684C', '#F0C8AC', '#B0563A', '#5E2A1A', 'bars', '#6E3222', '#F0C8A8', { patOpacity: 0.35 }),
  // ── 새 민물 어종 (32) ──
  'cham-jonggae': P('#5A523C', '#8E8566', '#E9E2CA', '#6E664E', '#36301E', 'bars', '#3A3220', '#C58B2A', { patOpacity: 0.55, patWidth: 5, patStep: 16 }),
  'jul-jonggae': P('#5E5640', '#92896A', '#EAE4CC', '#726A52', '#3A3422', 'lateral', '#3A3220', '#C58B2A', { patOpacity: 0.6 }),
  'jeomjul-jonggae': P('#6A6048', '#9C9070', '#ECE6D2', '#7E7458', '#403A26', 'spots', '#3A3220', '#C58B2A', { patSize: 2.2, patOpacity: 0.75, patRows: true }),
  'wang-jonggae': P('#544C38', '#867C5E', '#E6DFC6', '#69604A', '#322C1A', 'mottle', '#36301E', '#C58B2A', { patOpacity: 0.55 }),
  'dongbang-jonggae': P('#5A5A44', '#8E8C6A', '#E9E6CC', '#6E6C50', '#363624', 'spots', '#3A3A24', '#C58B2A', { patSize: 2, patOpacity: 0.65 }),
  'nambang-jonggae': P('#58503A', '#8A8060', '#E7E0C8', '#6C6450', '#342E1C', 'bars', '#36301E', '#C58B2A', { patOpacity: 0.5, patWidth: 4, patStep: 15 }),
  'bukbang-jonggae': P('#5C5440', '#908666', '#E8E2CC', '#716852', '#383220', 'spots', '#3A3220', '#C58B2A', { patSize: 2, patOpacity: 0.7 }),
  'jonggae': P('#62583E', '#968A68', '#EBE4CC', '#7A7056', '#3C3420', 'bars', '#3A3220', '#C58B2A', { patOpacity: 0.55, patWidth: 5, patStep: 17 }),
  'daeryuk-jonggae': P('#5A5444', '#8C8468', '#E8E2CE', '#6E6852', '#3A3422', 'lateral', '#36301E', '#C58B2A', { patOpacity: 0.45 }),
  'ssal-mikkuri': P('#8A7A54', '#B6A676', '#F2EAD2', '#9E8E64', '#5A4C2C', 'spots', '#5E5030', '#C58B2A', { patSize: 1.9, patOpacity: 0.65, barbels: 4 }),
  'susu-mikkuri': P('#5A523E', '#8C8464', '#E9E2CA', '#6E664E', '#36301E', 'bars', '#3A3220', '#C58B2A', { patOpacity: 0.6, patWidth: 4, patStep: 13 }),
  'miho-jonggae': P('#6A6046', '#9A8E6C', '#ECE6D0', '#7E7458', '#403A26', 'spots', '#3A3220', '#C58B2A', { patSize: 2, patOpacity: 0.65 }),
  'buan-jonggae': P('#625A40', '#948A68', '#EAE4CC', '#786E54', '#3C3620', 'bars', '#38301C', '#C58B2A', { patOpacity: 0.55, patWidth: 4, patStep: 15 }),
  'beodeulgae': P('#4E6A5A', '#84A48E', '#EEF2EA', '#668472', '#304E40', 'lateral', '#D87A6A', '#D87A6A', { patOpacity: 0.6 }),
  'dol-gogi': P('#6A6A48', '#9A9A70', '#EDEAD4', '#7E7E58', '#44442A', 'bars', '#4A4A2E', '#C58B2A', { patOpacity: 0.55, patWidth: 5, patStep: 16 }),
  'ganeun-dol-gogi': P('#66664A', '#969672', '#ECECD6', '#7A7A5C', '#42422C', 'lateral', '#3A3A24', '#4E9A5A', { patOpacity: 0.5 }),
  'eoreum-chi': P('#5A6044', '#8C9066', '#EAE8CE', '#707452', '#363A22', 'spots', '#3C3E26', '#C58B2A', { patSize: 4.6, patOpacity: 0.65, patCount: 7 }),
  'gaksi-bung-eo': P('#4E6A7A', '#84A4B4', '#F0EEE4', '#668898', '#304C5C', 'band', '#3E8AB8', '#E88AA8', { patOpacity: 0.7, patWidth: 5 }),
  'nap-ja-ru': P('#5A7A8A', '#9CBACA', '#F2F5F2', '#7A9CAA', '#36545E', 'lateral', '#3E7AB8', '#3E7AB8', { patOpacity: 0.65 }),
  'wae-molgae': P('#6A8262', '#A2B494', '#F0F2E6', '#849878', '#46583E', 'lateral', '#D9C46A', '#E8C23F', { patOpacity: 0.7 }),
  'molgae': P('#6E7A6A', '#A6B09A', '#F1F2E8', '#88927E', '#4A5444', 'lateral', '#5E6E5A', '#D9C46A', { patOpacity: 0.5 }),
  'ing-bung-eo': P('#5E6A5A', '#96A08E', '#EFF0E4', '#7C8674', '#3E483A', 'scales', '#3E4A3A', '#C58B2A', { patOpacity: 0.4 }),
  'dol-maja': P('#6A6450', '#9C9478', '#EEEAD8', '#807860', '#443E2C', 'spots', '#3A3424', '#C58B2A', { patSize: 2.4, patOpacity: 0.65 }),
  'kkochi-dongjagae': P('#5A5234', '#8A8050', '#E9E0BE', '#6E6640', '#363016', 'spots', '#3A321A', '#C58B2A', { patSize: 2.6, patOpacity: 0.6 }),
  'nundongjagae': P('#4A4E36', '#767C54', '#DEDCC0', '#5C6244', '#2A2E1A', 'spots', '#2E321C', '#C58B2A', { patSize: 2.4, patOpacity: 0.6 }),
  'jagasari': P('#5E4E34', '#8E7A50', '#E8DEC2', '#726040', '#38301C', 'mottle', '#3A301E', '#C58B2A', { patOpacity: 0.55 }),
  'tunggari': P('#544A34', '#84764E', '#E4DAC0', '#6A5E40', '#342C18', 'mottle', '#362E1A', '#C58B2A', { patOpacity: 0.55 }),
  'miyugi': P('#3E4A3A', '#5E6E52', '#D8D8BC', '#4A583E', '#242E1E', 'mottle', '#2A3422', '#C58B2A', { patOpacity: 0.45 }),
  'hwang-bok': P('#5A5A3E', '#8E8E5E', '#F4EFCE', '#72704A', '#3A3A22', 'spots', '#F2EFE0', '#E8C23F', { patSize: 3, patOpacity: 0.75 }),
  'brown-song-eo': P('#6A5A3E', '#9A8660', '#F0E8CC', '#7E6E4E', '#42361E', 'spots', '#C85A44', '#E8A44A', { patSize: 2.6, patOpacity: 0.75 }),
  'kkukjeogu': P('#5E5A46', '#8C8868', '#E8E4CE', '#74705A', '#3A3626', 'speckle', '#34301E', '#C58B2A', { patSize: 2.2, patOpacity: 0.65 }),
  'cham-ge': P('#4A5240', '#6E7858', '#E2DEC0', '#586246', '#2A3222', 'spots', '#2E3A24', '#C58B2A', { patSize: 2.2, patOpacity: 0.5 }),

  // ── 2026-12-29 0008 추가 (바다 독어종) ──
  'ssol-jong-gae': P('#2E261E', '#4A3C2C', '#E6DCC2', '#3A2E22', '#1E1812', 'twin-lateral', '#E8C23F', '#E8C23F', { patOpacity: 0.95, patWidth: 3.8, patGap: 10 }),  // 쏠종개: 진한 갈색 바탕에 연노란 세로줄무늬 2줄
  'ssugi-mi': P('#5A3A30', '#8E5A48', '#E9CBB8', '#6E4234', '#3A2018', 'mottle', '#3E2A20', '#D9A441', { patOpacity: 0.6 }),  // 쑤기미: 적갈색 얼룩 위장

  // ── 2026-12-29 0009 추가 (낚시카페·유료터·생활·선상·갯바위 대표 어종 21종) ──
  'hwangjul-kkamjeong-i': P('#6E7A5A', '#B8BA8E', '#F4F0D8', '#8A8A5E', '#4E5236', 'lateral', '#E8C23F', '#E8C23F', { patOpacity: 0.85, patWidth: 4.6 }),  // 황줄깜정이: 은회색 바탕에 노란 가로줄
  'dok-dom': P('#5A5048', '#8E8072', '#EDE6D6', '#6E6254', '#3A322A', 'spots', '#3A3028', '#C58B2A', { patSize: 2.4, patOpacity: 0.45 }),  // 독돔: 회갈색 잔점
  'a-gwi': P('#6A5A3E', '#9A8660', '#EDE4CC', '#7E6C4A', '#3E321E', 'mottle', '#4A3A24', '#C58B2A', { patOpacity: 0.6 }),  // 아귀: 모래 바닥 위장 얼룩
  'nol-lae-gi': P('#4A5E4A', '#7E9270', '#EEF0DE', '#5E7256', '#2A3A2A', 'lateral', '#C8844A', '#E0A441', { patOpacity: 0.55 }),  // 놀래기: 초록빛 몸 + 옆줄
  'eoreng-nollae-gi': P('#3E3A50', '#6A627C', '#E6DEE4', '#4E4864', '#221E30', 'bars', '#B8C27A', '#E8C23F', { patOpacity: 0.5 }),  // 어렝놀래기: 수컷 흑자색 + 황록 물결
  'jeong-eo-ri': P('#2E5A7A', '#6E9AB4', '#F0F4F4', '#3E6E8A', '#1C405A', 'spots', '#1C3A52', '#DCE6EA', { patSize: 2.2, patOpacity: 0.5 }),  // 정어리: 푸른 등 + 옆구리 검은 점
  'bok-seom': P('#3E5A42', '#7A9474', '#F4F2E4', '#55704E', '#243824', 'spots', '#F0EEDC', '#E8C23F', { patSize: 2.4, patOpacity: 0.8 }),  // 복섬: 녹갈색 등 + 흰 점
  'geom-bok': P('#3A3238', '#6A5A60', '#F4F0EA', '#4E4048', '#221C22', 'spots', '#221A22', '#E8C23F', { patSize: 2.4, patOpacity: 0.6 }),  // 검복: 짙은 자갈색 + 검은 점
  'dot-dom': P('#2E2C2A', '#4A423A', '#C8C0B2', '#3A342E', '#1A1614', 'none', '', '#C8A24A'),  // 돗돔: 성어 검은 갈색
  'gom-chi': P('#5A4A2E', '#8E7A4A', '#E8E0C2', '#6E5C38', '#2E2412', 'tiger', '#2E2412', '#D9B23F', { patOpacity: 0.6 }),  // 곰치: 황갈색 + 흑갈색 벌레 무늬
  'moktak-suguri': P('#4A5A68', '#788896', '#E8ECEE', '#5A6A78', '#26323C', 'spots', '#EEF2F4', '#C58B2A', { patSize: 2.6, patOpacity: 0.8 }),  // 목탁수구리: 청회색 + 흰 반점
  'gaet-gajae': P('#5A5A4A', '#8E8A70', '#EDE8D6', '#6E6A56', '#2E2C20', 'none', '', '#C58B2A'),  // 갯가재: 회갈색 갑각
  'kkot-sae-u': P('#C87A6E', '#E8A892', '#FBEDE4', '#D88E80', '#8E4A40', 'spots', '#A8524A', '#FFFFFF', { patSize: 2, patOpacity: 0.5 }),  // 꽃새우: 연분홍
  'bori-sae-u': P('#6E7A6A', '#A8B49C', '#F2F2E8', '#8A947E', '#3E4A3A', 'none', '', '#FFFFFF'),  // 보리새우: 청회록 반투명
  'jang-chi': P('#7A6A62', '#A8948A', '#F0E8E0', '#8E7A70', '#4A3E38', 'none', '', '#C58B2A'),  // 장치: 연한 회갈색 물컹한 몸
  'goedo-rachi': P('#8A7A3A', '#C2A84E', '#F2E8BE', '#A08A42', '#4E421C', 'mottle', '#5E4E22', '#E8C23F', { patOpacity: 0.55 }),  // 괴도라치: 노란 바탕 + 갈색 구름무늬
  'hyang-bung-eo': P('#6E5A32', '#B08C48', '#F0DFB8', '#92743A', '#4E3A1C', 'scales', '#6E5628', '#E8C23F', { patOpacity: 0.45 }),  // 향붕어: 붕어빛 비늘
  'yeok-dom': P('#3E4A48', '#76847E', '#EEF0EA', '#52605A', '#222C2A', 'bars', '#2A3432', '#C88A6A', { patOpacity: 0.3 }),  // 역돔(틸라피아): 청회색 몸 + 옅은 세로띠
  'chan-nel-dongjagae': P('#3A444E', '#66727E', '#E6E9EA', '#4A5662', '#1E262E', 'spots', '#1E2630', '#C58B2A', { patSize: 2.4, patOpacity: 0.45 }),  // 찬넬동자개: 흑청색 몸 + 어린 개체 점무늬
  'daedueo': P('#3E4A4A', '#74807A', '#E8ECE4', '#56625C', '#262E2C', 'mottle', '#2A3432', '#C58B2A', { patOpacity: 0.45 }),  // 대두어: 회청색 얼룩
  'bidan-ing-eo': P('#D86A3A', '#F0A868', '#FBF0E0', '#E88A4A', '#8A3E1E', 'spots', '#F8F4EC', '#E8C23F', { patSize: 4, patOpacity: 0.8 }),  // 비단잉어: 붉은·흰 무늬
};

/* ───────────────────────── 체형별 기본 팔레트 (알 수 없는 slug) ───────────────────────── */

const FALLBACK_BY_KEY = {
  'flounder-left': P('#6E6A3F', '#8E8752', '#E4DDC0', '#7D7646', '#5A5530', 'spots', '#4A4424', '#C58B2A', { patSize: 3.4, patOpacity: 0.7 }),
  'flounder-right': P('#7A6A4A', '#A08E68', '#EDE6D2', '#C8A24A', '#5B4C2F', 'mottle', '#5C4C2E', '#D9B23F', { patOpacity: 0.55 }),
  sole: P('#8A7A5C', '#B3A17E', '#F0EADB', '#9A8868', '#6A5A40', 'none', '', '#C58B2A'),
  goby: P('#6E6244', '#96885E', '#E9E2C6', '#7E7048', '#4A3F26', 'speckle', '#4A3F26', '#D9A441', { patSize: 2.4, patOpacity: 0.7 }),
  loach: P('#5A523C', '#8E8566', '#E9E2CA', '#6E664E', '#36301E', 'spots', '#3A3220', '#C58B2A', { patSize: 2, patOpacity: 0.7 }),
  eel: P('#3A4436', '#5E6A50', '#D8D0A8', '#4A5640', '#242E20', 'none', '', '#C58B2A'),
  flathead: P('#6A5E46', '#9C8C6E', '#EDE6D4', '#7E7058', '#3E3626', 'mottle', '#4E4432', '#C58B2A', { patOpacity: 0.55 }),
  rockfish: P('#44525A', '#6A7A84', '#DDE2E2', '#566670', '#2A363C', 'mottle', '#2B343B', '#D9A441', { patOpacity: 0.55 }),
  bream: P('#B05A4A', '#D98A72', '#F7E2D6', '#C46A56', '#7E3A2C', 'none', '', '#C58B2A'),
  mackerel: P('#33586E', '#6E96AC', '#EAF0F2', '#4A7288', '#204056', 'bars', '#1C3B52', '#D9C46A', { patOpacity: 0.5 }),
  hairtail: P('#5E7A8E', '#B8C8D2', '#F6F7F6', '#9AB0BC', '#4A6272', 'none', '', '#DCE6EA'),
  puffer: P('#4A4E3A', '#7E8262', '#F2EFE0', '#5E6248', '#2A2E1E', 'spots', '#3A3620', '#E8C23F', { patSize: 2.6, patOpacity: 0.7 }),
  filefish: P('#5E5C44', '#8E8A66', '#E8E2CA', '#6E6A4E', '#38361F', 'mottle', '#4A4630', '#C58B2A', { patOpacity: 0.55 }),
  needle: P('#3A6E8A', '#8BB4C8', '#F0F5F4', '#6292A8', '#2C5468', 'lateral', '#DCE6EA', '#DCE6EA', { patOpacity: 0.8 }),
  herring: P('#3E6A7E', '#93B6C2', '#F2F4F2', '#5E8898', '#2E5262', 'spots', '#2A3A44', '#C58B2A', { patSize: 3, patOpacity: 0.6 }),
  squid: P('#C8646A', '#E88E8A', '#F8E4DC', '#D8746E', '#8A3A3E', 'none', '', '#F3C6A8'),
  cuttlefish: P('#8A6234', '#C89450', '#F2DDB6', '#B07C3C', '#5E421E', 'bars', '#5E421E', '#E8C23F', { patOpacity: 0.5 }),
  octopus: P('#9A4A3E', '#C46A58', '#EAC6B2', '#A85A48', '#622C22', 'none', '', '#E8C2A8'),
  crab: P('#B8523C', '#DC7054', '#F4D2BE', '#C25E46', '#7E2E22', 'spots', '#9E3A2A', '#F0C8A8', { patSize: 2.2, patOpacity: 0.5 }),
  shrimp: P('#C0604A', '#E08A6A', '#F6D8C4', '#D2765A', '#7E3524', 'none', '', '#F0C8A8'),
  shell: P('#7A6A52', '#A8987A', '#EFE8D8', '#8E7E62', '#4E4232', 'none', '', '#E8C23F'),
  abalone: P('#4E4A3E', '#7A7462', '#E8D6C4', '#6A6452', '#2E2A20', 'none', '', '#E8C23F'),
  conch: P('#8A6A44', '#B8905E', '#EFDCC0', '#9E7C50', '#4E3A22', 'none', '', '#E8C23F'),
  'sea-squirt': P('#B84A36', '#E0704E', '#F6C8B0', '#C85E42', '#7A2A1C', 'mottle', '#8E3A28', '#F0C8A8', { patOpacity: 0.35 }),
  'sea-cucumber': P('#3A3026', '#5E4E3E', '#B8A48E', '#4A3E30', '#221A12', 'spots', '#2E241A', '#C58B2A', { patSize: 2.2, patOpacity: 0.5 }),
  carp: P('#6E5E30', '#B09548', '#F2E2B8', '#9A7C3A', '#5A441C', 'scales', '#5E4C22', '#E8C23F', { patOpacity: 0.5 }),
  bass: P('#4A6A3A', '#7A9A56', '#EAF0D8', '#5A7A42', '#2E4A24', 'bars', '#2E3E22', '#2E3E22', { patOpacity: 0.6 }),
  catfish: P('#3E4A32', '#5E6A46', '#D9D4B6', '#4A5438', '#283020', 'mottle', '#2E3824', '#C58B2A', { patOpacity: 0.5 }),
  trout: P('#4E6A52', '#9AB0A0', '#F2F0E6', '#6A8470', '#34503A', 'parr', '#D8606A', '#D8606A', { patOpacity: 0.8 }),
  minnow: P('#4E7A62', '#8FB49C', '#EFF2EA', '#6A947E', '#315848', 'lateral', '#5B8FD9', '#5B8FD9', { patOpacity: 0.85 }),
  cod: P('#5A5A3E', '#8A8862', '#EDEADA', '#6E6C48', '#42402A', 'mottle', '#4A482C', '#D9C46A', { patOpacity: 0.55 }),
  snailfish: P('#4A5660', '#7A8A94', '#E2E8EA', '#5E6E78', '#2A343C', 'mottle', '#3A4650', '#C58B2A', { patOpacity: 0.55 }),
  'mud-shrimp': P('#9A8E6C', '#C4B690', '#F3EEE0', '#B0A27C', '#6E603E', 'none', '', '#E8C2A8'),
  skate: P('#7A6A4C', '#A8966E', '#EFE8D4', '#8E7C58', '#4E4028', 'spots', '#5E5034', '#C58B2A', { patSize: 2.6, patOpacity: 0.6 }),
  turtle: P('#4A5A3E', '#6E7E56', '#E4DEC0', '#546446', '#2A3622', 'spots', '#2E3A24', '#C58B2A', { patSize: 2.4, patOpacity: 0.6 }),
  sturgeon: P('#4E5A4E', '#8A9484', '#E8E8DC', '#6E7868', '#344034', 'spots', '#D9D6C4', '#C58B2A', { patSize: 2.4, patOpacity: 0.7 }),
};

/* ───────────────────────── 패턴·공통 파츠 ───────────────────────── */

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function eye(cx, cy, r) {
  return `<circle cx="${cx}" cy="${cy}" r="${(r + 1.7).toFixed(1)}" fill="#FFFFFF" stroke="${LINE}" stroke-width="1.1" stroke-opacity=".5"/>`
    + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#11181E"/>`
    + `<circle cx="${(cx - r * 0.34).toFixed(1)}" cy="${(cy - r * 0.38).toFixed(1)}" r="${(r * 0.32).toFixed(1)}" fill="#FFFFFF" opacity=".92"/>`;
}

function gradDef(uid, p) {
  return `<linearGradient id="fg-${uid}" x1="0" y1="0" x2="0" y2="1">`
    + `<stop offset="0" stop-color="${p.back}"/>`
    + `<stop offset=".5" stop-color="${p.body}"/>`
    + `<stop offset="1" stop-color="${p.belly}"/>`
    + '</linearGradient>';
}

// 몸통 클립 + 무늬 + 하이라이트를 한 번에 그리는 공통 래퍼
function bodyWithPattern(p, uid, body, geo, seed, hi = 'M40 46 C84 36 136 40 182 52') {
  return `<defs>${gradDef(uid, p)}<clipPath id="fc-${uid}"><path d="${body}"/></clipPath></defs>
    <path d="${body}" fill="url(#fg-${uid})" stroke="${LINE}" stroke-width="1.8" stroke-opacity=".5" stroke-linejoin="round"/>
    <g clip-path="url(#fc-${uid})">
      ${patternLayer(p, geo, seed)}
      <path d="${hi}" fill="none" stroke="#FFFFFF" stroke-width="4.4" stroke-linecap="round" opacity=".15"/>
      <path d="M${geo.x0 + 6} ${geo.mid + 3} C ${(geo.x0 + geo.x1) / 2} ${geo.mid - 3}, ${(geo.x0 + geo.x1) / 2 + 10} ${geo.mid - 1}, ${geo.x1 - 6} ${geo.mid + 4}" fill="none" stroke="${p.accent}" stroke-width="1.4" opacity=".5"/>
    </g>`;
}

function patternLayer(p, geo, seed) {
  const type = p.pattern || 'none';
  if (type === 'none') return '';
  const pat = p.pat || p.finEdge || '#222';
  const op = p.patOpacity ?? 0.55;
  const { x0, x1, top, bot, mid } = geo;
  const w = x1 - x0;
  const h = bot - top;
  const rnd = rng(hashStr(seed));

  if (type === 'tiger') {
    const paths = [];
    for (let x = x0 + 2; x < x1 - 4; x += 15) {
      paths.push(`<path d="M${x} ${top - 10} c 9 12 0 21 7 31 c 5 8 -2 14 3 22"/>`);
    }
    return `<g fill="none" stroke="${pat}" stroke-width="${p.patWidth || 4.6}" stroke-linecap="round" opacity="${op}">${paths.join('')}</g>`;
  }
  if (type === 'bars') {
    const bars = [];
    const step = p.patStep || 18;
    const bw = p.patWidth || 7;
    for (let x = x0 + step * 0.6; x < x1 - 2; x += step) {
      bars.push(`<rect x="${x.toFixed(1)}" y="${top - 14}" width="${bw}" height="${h + 34}" rx="${(bw / 2).toFixed(1)}" transform="rotate(7 ${x.toFixed(1)} ${mid})"/>`);
    }
    return `<g fill="${pat}" opacity="${op}">${bars.join('')}</g>`;
  }
  if (type === 'stripes') {
    // 돌돔류의 굵고 진한 흑백 세로 줄무늬
    const bars = [];
    const step = p.patStep || 22;
    const bw = p.patWidth || 9;
    for (let x = x0 + step * 0.4; x < x1 - 2; x += step) {
      bars.push(`<rect x="${x.toFixed(1)}" y="${top - 16}" width="${bw}" height="${h + 40}" rx="1.2"/>`);
    }
    return `<g fill="${pat}" opacity="${op}">${bars.join('')}</g>`;
  }
  if (type === 'spots') {
    const dots = [];
    const r = p.patSize || 3;
    if (p.patRows) {
      for (let row = 0; row < 2; row += 1) {
        const y = mid + (row === 0 ? -h * 0.17 : h * 0.17);
        for (let x = x0 + 8 + row * 7; x < x1 - 4; x += 15) {
          dots.push(`<circle cx="${(x + (rnd() - 0.5) * 4).toFixed(1)}" cy="${(y + (rnd() - 0.5) * 4).toFixed(1)}" r="${(r * (0.8 + rnd() * 0.4)).toFixed(1)}"/>`);
        }
      }
    } else {
      const count = p.patCount || Math.max(8, Math.round(w / 10));
      for (let i = 0; i < count; i += 1) {
        const yy = top + 4 + rnd() * (h - 8);
        const cx = x0 + w * 0.08 + rnd() * w * 0.84;
        dots.push(`<circle cx="${cx.toFixed(1)}" cy="${yy.toFixed(1)}" r="${(r * (0.65 + rnd() * 0.6)).toFixed(1)}"/>`);
      }
    }
    return `<g fill="${pat}" opacity="${op}">${dots.join('')}</g>`;
  }
  if (type === 'speckle') {
    // 망둑어·종개류의 촘촘한 잔점
    const dots = [];
    const r = p.patSize || 2.2;
    const count = Math.max(14, Math.round(w / 5));
    for (let i = 0; i < count; i += 1) {
      const yy = top + 3 + rnd() * (h - 6);
      const cx = x0 + w * 0.05 + rnd() * w * 0.9;
      dots.push(`<circle cx="${cx.toFixed(1)}" cy="${yy.toFixed(1)}" r="${(r * (0.5 + rnd() * 0.7)).toFixed(1)}"/>`);
    }
    return `<g fill="${pat}" opacity="${op}">${dots.join('')}</g>`;
  }
  if (type === 'rings') {
    // 주꾸미·문어류의 둥근 고리무늬
    const rings = [];
    const r = p.patSize || 3.4;
    const count = Math.max(5, Math.round(w / 14));
    for (let i = 0; i < count; i += 1) {
      const cx = x0 + w * 0.12 + rnd() * w * 0.76;
      const cy = top + 4 + rnd() * Math.max(4, h - 8);
      rings.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r * (0.7 + rnd() * 0.5)).toFixed(1)}" fill="none" stroke="${pat}" stroke-width="1.5"/>`);
    }
    return `<g opacity="${op}">${rings.join('')}</g>`;
  }
  if (type === 'band') {
    return `<path d="M${x0 - 6} ${mid + 1} C ${(x0 + w * 0.3).toFixed(1)} ${mid - 7}, ${(x1 - w * 0.34).toFixed(1)} ${mid - 6}, ${x1 + 4} ${mid + 3}" fill="none" stroke="${pat}" stroke-width="${p.patWidth || 7}" stroke-linecap="round" opacity="${op}"/>`;
  }
  if (type === 'lateral') {
    return `<path d="M${x0 - 8} ${mid} C ${(x0 + w * 0.28).toFixed(1)} ${mid - 6}, ${(x1 - w * 0.36).toFixed(1)} ${mid - 5}, ${x1 + 4} ${mid + 3}" fill="none" stroke="${pat}" stroke-width="${p.patWidth || 4.4}" stroke-linecap="round" opacity="${op}"/>`
      + `<path d="M${x0 - 4} ${mid - 3.5} C ${(x0 + w * 0.28).toFixed(1)} ${mid - 9}, ${(x1 - w * 0.36).toFixed(1)} ${mid - 8}, ${x1 + 2} ${mid}" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity=".4"/>`;
  }
  if (type === 'twin-lateral') {
    // 쏠종개류: 옆구리를 따라 나란히 달리는 가로줄무늬 2줄
    const dy = p.patGap || Math.max(6, Math.min(11, h * 0.2));
    return `<g fill="none" stroke="${pat}" stroke-width="${p.patWidth || 3.6}" stroke-linecap="round" opacity="${op}">`
      + `<path d="M${x0 - 6} ${mid - dy} C ${(x0 + w * 0.28).toFixed(1)} ${mid - dy - 5}, ${(x1 - w * 0.36).toFixed(1)} ${mid - dy - 4}, ${x1 + 4} ${mid - dy + 3}"/>`
      + `<path d="M${x0 - 6} ${mid + dy} C ${(x0 + w * 0.28).toFixed(1)} ${mid + dy - 5}, ${(x1 - w * 0.36).toFixed(1)} ${mid + dy - 4}, ${x1 + 4} ${mid + dy + 3}"/>`
      + `</g>`;
  }
  if (type === 'mottle') {
    const blobs = [];
    for (let i = 0; i < 8; i += 1) {
      const cx = x0 + w * 0.08 + rnd() * w * 0.84;
      const cy = mid + (rnd() - 0.5) * h * 0.62;
      const rx = 7 + rnd() * 9;
      const ry = 3.4 + rnd() * 3.4;
      const rot = (rnd() - 0.5) * 28;
      blobs.push(`<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${rot.toFixed(0)} ${cx.toFixed(1)} ${cy.toFixed(1)})"/>`);
    }
    return `<g fill="${pat}" opacity="${op}">${blobs.join('')}</g>`;
  }
  if (type === 'scales') {
    const arcs = [];
    let rowIdx = 0;
    for (let y = top + 3; y < bot; y += 9, rowIdx += 1) {
      for (let x = x0 + (rowIdx % 2 ? 0 : 6); x < x1 + 2; x += 12) {
        arcs.push(`<path d="M${x} ${y} q 6 5 12 0"/>`);
      }
    }
    return `<g fill="none" stroke="${pat}" stroke-width="1.3" opacity="${op}">${arcs.join('')}</g>`;
  }
  if (type === 'parr') {
    const marks = [];
    for (let x = x0 + 10; x < x1 - 4; x += 20) {
      marks.push(`<ellipse cx="${x}" cy="${mid}" rx="4.2" ry="${Math.min(9, h * 0.24).toFixed(1)}"/>`);
    }
    return `<g fill="${pat}" opacity="${op}">${marks.join('')}</g>`;
  }
  if (type === 'rainbow') {
    let out = `<path d="M${x0 - 8} ${mid - 1} C ${(x0 + w * 0.3).toFixed(1)} ${mid - 8}, ${(x1 - w * 0.36).toFixed(1)} ${mid - 7}, ${x1 + 4} ${mid + 2}" fill="none" stroke="${pat}" stroke-width="6.4" stroke-linecap="round" opacity="${op}"/>`;
    const dots = [];
    for (let i = 0; i < 10; i += 1) {
      const cx = x0 + w * 0.08 + rnd() * w * 0.84;
      const cy = top + 2 + rnd() * (h * 0.5);
      dots.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(1.2 + rnd() * 1.2).toFixed(1)}"/>`);
    }
    out += `<g fill="#2A2A2A" opacity=".7">${dots.join('')}</g>`;
    return out;
  }
  return '';
}

/* ───────────────────────── 체형 35종 (해부학적) ───────────────────────── */

/* 1. 좌안 넙치형 — 광어(넙치)·강도다리: 길쭉한 타원, 큰 입, 두 눈이 왼쪽(위쪽)으로 */
function drawFlounderLeft(p, uid, seed) {
  const body = 'M12 64 C16 46 38 30 76 26 C120 22 160 32 192 48 L202 52 L202 72 L192 76 C160 92 120 102 76 98 C38 94 16 82 12 64 Z';
  const tail = 'M202 52 C212 44 222 36 232 30 C228 48 228 78 232 96 C222 90 212 82 202 72 Z';
  return `
    <path d="M26 48 C50 30 104 22 160 32 C184 36 196 44 204 50" fill="none" stroke="${p.fin}" stroke-width="9" stroke-linecap="round" opacity=".92"/>
    <path d="M26 80 C50 98 104 106 160 96 C184 92 196 84 204 78" fill="none" stroke="${p.fin}" stroke-width="9" stroke-linecap="round" opacity=".92"/>
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="2" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 56, x1: 184, top: 36, mid: 62, bot: 88 }, seed, 'M44 46 C88 34 140 38 186 52')}
    <path d="M58 42 C64 52 64 74 58 84" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>
    <ellipse cx="84" cy="66" rx="17" ry="12" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" opacity=".96"/>
    <path d="M72 62 L92 58 M74 68 L94 66 M78 74 L92 73" stroke="${p.finEdge}" stroke-width="1.3" opacity=".6" stroke-linecap="round"/>
    <path d="M12 65 C26 64 40 65 52 69" fill="none" stroke="${LINE}" stroke-width="2.2" opacity=".7" stroke-linecap="round"/>
    ${eye(40, 53, 3.7)}${eye(52, 48, 3.1)}`;
}

/* 2. 우안 가자미형 — 문치가자미·용가자미(어구가자미)·참가자미·기름가자미·물가자미·돌가자미: 마름모꼴 납작체, 작은 입, 가장자리 지느러미 띠 */
function drawFlounderRight(p, uid, seed) {
  const body = 'M14 63 C22 46 46 30 84 28 C122 26 158 38 188 52 L200 58 L200 68 L188 74 C158 88 122 102 84 100 C46 98 22 80 14 63 Z';
  const tail = 'M200 58 C210 50 220 44 232 40 C226 54 226 74 232 88 C220 84 210 78 200 68 Z';
  return `
    <path d="M20 56 C44 34 98 22 152 30 C176 34 194 44 204 54" fill="none" stroke="${p.fin}" stroke-width="8" stroke-linecap="round"/>
    <path d="M20 72 C44 92 98 104 152 96 C176 92 194 82 204 74" fill="none" stroke="${p.fin}" stroke-width="8" stroke-linecap="round"/>
    <path d="M36 50 L34 42 M54 40 L53 31 M74 34 L74 25 M96 30 L97 21 M118 30 L120 21 M140 33 L143 24 M160 39 L164 30 M178 46 L183 38" stroke="${p.finEdge}" stroke-width="1.5" opacity=".75" stroke-linecap="round"/>
    <path d="M36 78 L34 86 M54 88 L53 97 M74 94 L74 103 M96 98 L97 107 M118 98 L120 107 M140 95 L143 104 M160 89 L164 98 M178 82 L183 90" stroke="${p.finEdge}" stroke-width="1.5" opacity=".75" stroke-linecap="round"/>
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="2" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 54, x1: 186, top: 38, mid: 63, bot: 88 }, seed, 'M44 48 C88 36 140 40 184 54')}
    <path d="M56 44 C62 54 62 72 56 82" fill="none" stroke="${LINE}" stroke-width="1.7" opacity=".5" stroke-linecap="round"/>
    <path d="M74 68 C84 76 98 78 108 72 C98 68 86 64 74 68 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M14 64 C20 67 26 68 32 66" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    ${eye(34, 54, 3.4)}${eye(46, 48, 2.8)}`;
}

/* 3. 서대형 — 서대·용서대: 혀처럼 길쭉한 평체 + 가장자리 지느러미 연속 띠 */
function drawSole(p, uid, seed) {
  const body = 'M8 63 C28 50 68 44 116 44 C164 44 204 52 224 58 L238 62 L238 64 L224 68 C204 74 164 82 116 82 C68 82 28 76 8 63 Z';
  return `
    <path d="M22 52 C60 40 130 38 214 54" fill="none" stroke="${p.fin}" stroke-width="7" stroke-linecap="round"/>
    <path d="M22 74 C60 86 130 88 214 72" fill="none" stroke="${p.fin}" stroke-width="7" stroke-linecap="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 44, x1: 206, top: 54, mid: 63, bot: 74 }, seed, 'M30 58 C80 50 150 52 216 60')}
    <path d="M40 58 C44 62 44 68 40 72" fill="none" stroke="${LINE}" stroke-width="1.5" opacity=".45" stroke-linecap="round"/>
    <path d="M8 64 C14 66 18 66 22 65" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".7" stroke-linecap="round"/>
    ${eye(22, 58, 2.7)}${eye(30, 56, 2.1)}`;
}

/* 4. 망둑어형 — 문절망둑(망둥어)·풀망둑·검정망둑·점망둑·꾹저구·밀어·동사리: 낮고 긴 저서성 몸, 등지느러미 2개 분리, 큰 둥근 가슴지느러미, 머리 위쪽 눈, 둥근 꼬리 */
function drawGoby(p, uid, seed) {
  const body = 'M16 68 C22 54 42 46 64 46 C92 46 116 54 142 60 L176 64 L178 70 L142 76 C116 84 90 90 64 88 C42 86 24 80 16 68 Z';
  const tail = 'M176 64 C188 54 204 48 220 52 C214 62 214 78 220 88 C204 86 188 80 176 72 Z';
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M62 47 C68 33 84 31 94 45 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M106 50 C120 36 144 38 160 56 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M118 84 C124 92 138 92 146 82 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 60, x1: 176, top: 50, mid: 66, bot: 84 }, seed, 'M40 48 C82 44 130 52 174 62')}
    <ellipse cx="58" cy="76" rx="17" ry="12" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" opacity=".96"/>
    <path d="M46 72 L68 70 M46 78 L70 77 M50 84 L68 83" stroke="${p.finEdge}" stroke-width="1.2" opacity=".55" stroke-linecap="round"/>
    <path d="M44 50 C50 60 50 74 44 84" fill="none" stroke="${LINE}" stroke-width="1.6" opacity=".45" stroke-linecap="round"/>
    <path d="M17 69 C24 72 30 72 36 70" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    ${eye(36, 52, 3.2)}${eye(47, 49, 2.7)}`;
}

/* 5. 종개·미꾸리형 — 참종개·기름종개·줄종개·점줄종개·왕종개·쌀미꾸리·미꾸리·미꾸라지: 가늘고 긴 원통형, 입가 수염 3~4쌍, 둥근 꼬리지느러미 */
function drawLoach(p, uid, seed) {
  const body = 'M20 62 C26 50 44 44 62 44 C98 44 138 50 176 56 L206 60 L208 66 L176 72 C138 80 98 84 62 82 C44 80 28 74 20 62 Z';
  const tail = 'M206 60 C216 52 226 50 236 54 C230 61 230 67 236 76 C226 76 216 72 206 66 Z';
  const nb = p.barbels ?? 3;
  let barbels = '';
  if (nb >= 2) barbels += `<path d="M18 68 C12 74 10 80 12 86" fill="none" stroke="${p.finEdge}" stroke-width="2.1" stroke-linecap="round" opacity=".85"/>`;
  if (nb >= 3) barbels += `<path d="M22 70 C22 80 26 86 32 90" fill="none" stroke="${p.finEdge}" stroke-width="2.1" stroke-linecap="round" opacity=".85"/>`;
  if (nb >= 4) barbels += `<path d="M24 62 C18 54 16 46 18 40" fill="none" stroke="${p.finEdge}" stroke-width="2" stroke-linecap="round" opacity=".85"/>`;
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M92 46 C98 36 114 36 122 48 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M150 74 C156 82 168 82 174 72 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 56, x1: 178, top: 52, mid: 64, bot: 78 }, seed, 'M36 50 C80 46 130 52 174 60')}
    <path d="M44 48 C50 58 50 70 44 80" fill="none" stroke="${LINE}" stroke-width="1.5" opacity=".45" stroke-linecap="round"/>
    <path d="M20 63 C26 66 32 66 38 65" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".7" stroke-linecap="round"/>
    ${barbels}
    ${eye(38, 55, 2.8)}`;
}

/* 6. 장어형 — 뱀장어·붕장어·갯장어·먹장어·드렁허리·개불: 뱀처럼 긴 몸 + 등·꼬리·뒷지느러미 연속 띠 */
function drawEel(p, uid, seed) {
  const body = 'M12 84 C24 60 48 46 76 48 C104 50 126 66 154 62 C180 58 204 42 230 22 L232 30 C208 48 184 70 156 78 C126 88 100 82 78 74 C54 68 34 76 22 98 C16 96 12 90 12 84 Z';
  return `
    <path d="M34 52 C76 40 112 54 152 54 C180 52 206 38 232 20" fill="none" stroke="${p.fin}" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M70 78 C100 92 128 88 156 80 C184 72 208 50 230 30" fill="none" stroke="${p.fin}" stroke-width="5" stroke-linecap="round" opacity=".92"/>
    ${bodyWithPattern(p, uid, body, { x0: 40, x1: 200, top: 50, mid: 64, bot: 78 }, seed, 'M24 76 C44 56 92 54 150 66 C182 70 208 50 226 32')}
    <path d="M40 70 C48 70 54 74 54 82 C48 78 42 76 36 78 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M12 85 C17 89 22 90 28 88" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    ${eye(26, 74, 2.6)}`;
}

/* 7. 양태형 — 양태(장대): 넓적하게 납작한 머리 + 가늘어지는 몸 + 가시 등지느러미 */
function drawFlathead(p, uid, seed) {
  const body = 'M8 66 C14 50 36 38 66 36 C94 34 108 46 136 52 C160 58 186 58 212 48 L214 54 C196 64 170 74 142 76 C114 78 94 84 68 86 C38 88 16 82 8 66 Z';
  const tail = 'M212 48 C222 42 232 38 238 38 C232 48 232 64 238 74 C230 72 220 64 214 54 Z';
  const spines = ['M70 38 L74 22', 'M82 37 L88 20', 'M95 40 L102 24', 'M108 44 L115 30', 'M121 48 L128 35', 'M134 51 L141 40'];
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    ${spines.map((d) => `<path d="${d}" fill="none" stroke="${p.fin}" stroke-width="5" stroke-linecap="round"/>`).join('')}
    ${spines.map((d) => `<path d="${d}" fill="none" stroke="${p.finEdge}" stroke-width="1.7" stroke-linecap="round"/>`).join('')}
    ${bodyWithPattern(p, uid, body, { x0: 34, x1: 190, top: 48, mid: 64, bot: 80 }, seed, 'M20 56 C50 40 96 44 186 56')}
    <path d="M30 52 C38 62 38 72 32 82" fill="none" stroke="${LINE}" stroke-width="1.6" opacity=".45" stroke-linecap="round"/>
    <ellipse cx="44" cy="76" rx="17" ry="8" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" opacity=".95"/>
    <path d="M9 67 C16 69 24 70 32 69" fill="none" stroke="${LINE}" stroke-width="2.2" opacity=".7" stroke-linecap="round"/>
    ${eye(28, 52, 3.1)}${eye(40, 49, 2.5)}`;
}

/* 8. 볼락·우럭형 — 우럭·볼락·개볼락·불볼락·쏨뱅이·다금바리·능성어: 굵고 탄탄한 체형, 가시 많은 등지느러미, 큰 입·큰 눈 */
function drawRockfish(p, uid, seed) {
  const body = 'M14 62 C16 48 30 34 54 27 C78 20 104 18 128 24 C152 30 172 44 188 54 L196 55 L196 69 L188 70 C174 82 156 92 132 95 C106 98 80 96 58 88 C38 82 22 74 14 62 Z';
  const tail = 'M196 55 C206 46 216 38 228 30 C222 48 222 76 228 94 C216 86 206 78 196 69 Z';
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M56 27 L62 12 L72 25 L78 8 L88 23 L96 6 L106 21 L116 10 L126 22 L134 18 L140 29 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M140 29 C150 26 158 30 164 40 C154 36 146 34 138 34 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M108 97 L112 109 L122 101 L130 111 L138 99 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M78 92 C80 102 90 104 95 96 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 62, x1: 170, top: 32, mid: 62, bot: 88 }, seed, 'M46 30 C80 22 122 22 160 40')}
    <path d="M52 40 C62 52 62 72 54 84" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>
    <path d="M46 64 C52 70 52 78 48 84" fill="none" stroke="${LINE}" stroke-width="1.3" opacity=".4" stroke-linecap="round"/>
    <path d="M15 64 C22 67 30 68 37 66" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    <path d="M78 64 C88 74 100 76 108 68 C100 62 90 58 78 64 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${eye(36, 54, 3.9)}`;
}

/* 9. 돔형 — 감성돔·참돔·돌돔(흑백 줄무늬)·벵에돔·황돔·흑돔: 높고 둥근 체고, 이등분 꼬리지느러미 */
function drawBream(p, uid, seed) {
  const body = 'M22 62 C24 42 46 28 80 24 C112 20 146 32 172 50 L180 54 L180 70 L172 74 C146 92 112 100 80 96 C46 92 24 82 22 62 Z';
  const tail = 'M180 54 C190 45 202 35 216 27 C210 46 210 78 216 97 C202 89 190 79 180 70 Z';
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M196 34 L198 62 M196 90 L198 62" stroke="${p.finEdge}" stroke-width="1.1" opacity=".4" fill="none"/>
    <path d="M52 29 L58 12 L68 24 L75 8 L85 22 L93 6 L103 20 L111 10 L119 22 L127 16 L134 32 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M108 98 L112 110 L122 102 L130 112 L138 100 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M90 95 C92 104 100 107 106 99 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 62, x1: 168, top: 33, mid: 61, bot: 90 }, seed, 'M52 34 C86 28 126 32 166 48')}
    <path d="M54 39 C62 52 62 72 54 85" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>
    <path d="M23 63 C28 66 32 67 36 66" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    <path d="M82 62 C90 70 102 72 110 65 C102 62 92 58 82 62 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${eye(40, 55, 3.4)}`;
}

/* 10. 고등어·방어·삼치형 — 유선형 방추체, 꼬리자루 작은 지느러미(finlets), 초승달 꼬리, 등 쪽 줄무늬 */
function drawMackerel(p, uid, seed) {
  const body = 'M14 62 C26 46 50 32 86 28 C120 24 152 34 178 50 L186 54 L186 70 L178 74 C152 90 120 98 86 94 C50 90 26 78 14 62 Z';
  const tail = 'M186 54 C196 43 212 30 228 22 C218 44 218 80 228 102 C212 94 196 81 186 70 Z';
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M72 30 C82 17 104 15 122 28 C106 26 88 27 72 30 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M110 94 C116 100 126 100 132 92 C126 90 118 90 110 94 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4"/>
    <path d="M134 32 l7 -5 M147 35 l7 -5 M158 39 l7 -5 M167 44 l6 -4" stroke="${p.finEdge}" stroke-width="1.9" stroke-linecap="round" opacity=".85"/>
    <path d="M134 91 l7 4 M147 88 l7 4 M158 84 l7 4 M167 79 l6 4" stroke="${p.finEdge}" stroke-width="1.9" stroke-linecap="round" opacity=".85"/>
    ${bodyWithPattern(p, uid, body, { x0: 58, x1: 174, top: 35, mid: 62, bot: 88 }, seed, 'M52 42 C86 30 130 34 170 48')}
    <path d="M52 42 C58 54 58 72 52 82" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>
    <path d="M15 63 C20 66 26 67 31 65" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    <path d="M78 61 C86 68 98 70 106 64 C98 61 88 58 78 61 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${eye(40, 54, 3.4)}`;
}

/* 11. 갈치형 — 갈치: 은백색 리본형 긴 몸, 실처럼 가늘어지는 꼬리, 붉은/노란 등지느러미 */
function drawHairtail(p, uid, seed) {
  const body = 'M10 66 C30 54 62 46 100 46 C146 46 196 54 236 62 L236 64 C196 70 146 80 100 80 C62 80 30 74 10 66 Z';
  return `
    <path d="M26 54 C70 42 140 44 226 61" fill="none" stroke="${p.fin}" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M30 78 C74 86 140 74 220 68" fill="none" stroke="${p.fin}" stroke-width="4" stroke-linecap="round" opacity=".9"/>
    <path d="M224 62 C230 58 236 54 240 50" fill="none" stroke="${p.finEdge}" stroke-width="1.6" stroke-linecap="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 34, x1: 200, top: 52, mid: 63, bot: 74 }, seed, 'M16 62 C60 50 140 52 224 62')}
    <path d="M34 54 C38 60 38 68 34 74" fill="none" stroke="${LINE}" stroke-width="1.4" opacity=".45" stroke-linecap="round"/>
    <path d="M11 67 C18 70 26 70 34 68" fill="none" stroke="${LINE}" stroke-width="2.2" opacity=".7" stroke-linecap="round"/>
    <path d="M40 66 L76 64 L110 66" fill="none" stroke="${LINE}" stroke-width="1" opacity=".35" stroke-linecap="round"/>
    ${eye(26, 58, 3.2)}`;
}

/* 12. 복어형 — 자주복·졸복·까치복·황복: 둥글고 통통한 배 + 작은 지느러미 + 작은 꼬리 + 반점 */
function drawPuffer(p, uid, seed) {
  const body = 'M26 62 C26 38 48 22 84 22 C122 22 148 36 168 52 C172 56 176 59 180 60 L180 66 C176 67 172 69 168 72 C148 88 122 102 84 102 C48 102 26 86 26 62 Z';
  const tail = 'M180 60 C190 54 202 50 214 52 C208 58 208 68 214 76 C202 76 190 72 180 66 Z';
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M100 23 C106 12 122 12 130 24 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M104 100 C112 108 128 108 136 98 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 44, x1: 168, top: 30, mid: 62, bot: 94 }, seed, 'M42 40 C70 26 116 28 158 50')}
    <ellipse cx="62" cy="66" rx="12" ry="10" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" opacity=".95"/>
    <path d="M27 62 C32 66 38 67 44 65" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    <path d="M40 62 L48 62" stroke="${LINE}" stroke-width="2.4" opacity=".7" stroke-linecap="round"/>
    ${eye(50, 50, 4.2)}`;
}

/* 13. 쥐치형 — 쥐치·말쥐치·객주리: 다이아몬드 납작체 + 앞쪽 뿔(등가시) + 작은 주둥이 */
function drawFilefish(p, uid, seed) {
  const body = 'M20 64 C24 48 44 34 70 30 C100 26 140 40 170 54 L182 60 L182 68 L170 74 C140 88 100 98 70 92 C44 88 24 78 20 64 Z';
  const tail = 'M182 60 C194 52 208 46 224 46 C216 54 216 72 224 82 C208 82 194 76 182 68 Z';
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M64 30 L60 12" fill="none" stroke="${p.finEdge}" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M64 30 L60 12" fill="none" stroke="${p.fin}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M120 84 C128 94 142 92 148 82 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M116 38 C130 32 144 36 154 46 C140 42 128 42 116 44 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 46, x1: 174, top: 34, mid: 62, bot: 88 }, seed, 'M36 50 C80 34 130 42 172 58')}
    <path d="M38 50 C44 62 44 72 38 82" fill="none" stroke="${LINE}" stroke-width="1.5" opacity=".45" stroke-linecap="round"/>
    <path d="M21 64 L32 68" fill="none" stroke="${LINE}" stroke-width="2.2" opacity=".75" stroke-linecap="round"/>
    <ellipse cx="58" cy="72" rx="12" ry="9" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3" opacity=".95"/>
    ${eye(42, 54, 3.2)}`;
}

/* 14. 학공치·꽁치형 — 학공치·꽁치·까나리: 길쭉한 몸 + 아래턱이 길게 튀어나온 주둥이(학공치) */
function drawNeedle(p, uid, seed) {
  const body = 'M26 62 C42 54 66 50 98 50 C138 50 178 55 214 60 L214 65 C178 70 138 75 98 75 C66 75 42 71 26 64 Z';
  const tail = 'M214 60 C224 54 232 50 238 52 C232 58 232 68 238 76 C230 76 222 70 214 65 Z';
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M104 51 C112 42 126 42 132 52 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M120 75 C126 82 136 82 140 74 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M30 66 L2 74 L28 71 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 44, x1: 176, top: 53, mid: 62, bot: 72 }, seed, 'M34 57 C74 50 130 53 178 59')}
    <path d="M30 58 C34 62 34 68 30 72" fill="none" stroke="${LINE}" stroke-width="1.3" opacity=".45" stroke-linecap="round"/>
    <path d="M28 63 C36 65 44 65 50 63" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".7" stroke-linecap="round"/>
    ${eye(40, 58, 2.7)}`;
}

/* 15. 전어·청어·정어리형 — 전어·청어·밴댕이·준치·숭어·가숭어·양미리: 은빛 방추형 + 등지느러미 하나 + 짙은 반점 열 */
function drawHerring(p, uid, seed) {
  const body = 'M20 62 C30 50 56 42 96 42 C134 42 164 48 186 56 L192 58 L192 66 L186 68 C164 76 134 82 96 82 C56 82 30 74 20 62 Z';
  const tail = 'M192 58 C202 50 214 42 228 36 C220 50 220 74 228 88 C214 82 202 74 192 66 Z';
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M100 43 C108 34 124 34 132 44 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M112 81 C118 87 130 87 136 80 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 50, x1: 176, top: 46, mid: 62, bot: 76 }, seed, 'M36 54 C78 42 130 46 180 58')}
    <path d="M46 50 C50 58 50 68 46 76" fill="none" stroke="${LINE}" stroke-width="1.5" opacity=".45" stroke-linecap="round"/>
    <path d="M21 63 C27 66 33 66 38 65" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".7" stroke-linecap="round"/>
    ${eye(38, 56, 3.2)}`;
}

/* 16. 오징어·한치·꼴뚜기형 — 길쭉한 외투막 + 삼각형 지느러미 + 다리 10개 */
function drawSquid(p, uid, seed) {
  const body = 'M124 46 C140 42 168 42 192 46 L214 54 L226 60 L226 64 L214 74 L192 78 C168 82 140 82 124 76 C120 70 120 52 124 46 Z';
  const arms = [
    'M124 50 C100 42 76 36 46 28', 'M124 55 C98 50 68 50 24 52',
    'M124 60 C98 61 68 65 20 72', 'M124 65 C100 71 74 82 42 98',
    'M125 47 C108 36 88 22 64 12', 'M125 72 C108 84 88 98 64 108',
    'M122 45 C98 32 64 20 24 16', 'M122 75 C98 88 66 102 26 106',
  ];
  const suckers = [[114, 48], [104, 44], [92, 40], [116, 56], [104, 54], [90, 53], [114, 66], [102, 67], [88, 69], [118, 76], [106, 82], [94, 88]];
  return `
    ${arms.map((d) => `<path d="${d}" fill="none" stroke="${p.finEdge}" stroke-width="6.2" stroke-linecap="round" opacity=".35"/>`).join('')}
    ${arms.map((d) => `<path d="${d}" fill="none" stroke="${p.body}" stroke-width="3.8" stroke-linecap="round"/>`).join('')}
    ${suckers.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="1.5" fill="${p.belly}" opacity=".95"/>`).join('')}
    ${bodyWithPattern(p, uid, body, { x0: 132, x1: 214, top: 48, mid: 61, bot: 76 }, seed, 'M134 50 C160 46 192 48 216 56')}
    <path d="M124 50 C132 48 132 74 124 72" fill="none" stroke="${LINE}" stroke-width="1.4" opacity=".45"/>
    ${eye(126, 61, 3.2)}`;
}

/* 17. 갑오징어형 — 갑오징어: 넓고 납작한 타원 몸 + 둘레 물결 지느러미 + 줄무늬 */
function drawCuttlefish(p, uid, seed) {
  const mantle = 'M92 62 C92 38 120 22 152 22 C184 22 206 40 208 62 C206 84 184 102 152 102 C120 102 92 82 92 62 Z';
  const arms = [
    'M62 54 C44 46 26 40 10 38', 'M60 58 C40 54 22 54 4 58',
    'M60 64 C40 66 22 70 8 78', 'M62 70 C46 76 30 86 18 96',
    'M64 48 C50 38 36 28 22 20', 'M64 76 C50 88 40 98 30 106',
  ];
  return `
    <path d="M96 62 C96 34 126 16 152 16 C188 16 212 38 214 62" fill="none" stroke="${p.fin}" stroke-width="7" stroke-linecap="round"/>
    <path d="M96 62 C96 90 126 108 152 108 C188 108 212 86 214 62" fill="none" stroke="${p.fin}" stroke-width="7" stroke-linecap="round"/>
    ${arms.map((d) => `<path d="${d}" fill="none" stroke="${p.finEdge}" stroke-width="5.6" stroke-linecap="round" opacity=".35"/>`).join('')}
    ${arms.map((d) => `<path d="${d}" fill="none" stroke="${p.body}" stroke-width="3.6" stroke-linecap="round"/>`).join('')}
    <path d="M62 62 C66 48 82 42 96 46 L96 78 C82 82 66 76 62 62 Z" fill="${p.body}" stroke="${LINE}" stroke-width="1.8" stroke-opacity=".5" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, mantle, { x0: 108, x1: 196, top: 28, mid: 62, bot: 96 }, seed, 'M106 44 C130 28 170 28 200 48')}
    ${eye(80, 60, 3.6)}`;
}

/* 18. 문어·주꾸미·낙지형 — 둥근 머리 + 굽이치는 다리 8개 (주꾸미는 황금 고리무늬) */
function drawOctopus(p, uid, seed) {
  const body = 'M140 60 C136 40 144 20 162 16 C180 12 196 26 196 44 C196 60 184 72 168 74 C158 75 148 70 140 60 Z';
  const arms = [
    'M140 66 C122 76 104 78 88 68 C76 60 62 64 54 78 C50 86 52 96 60 102',
    'M144 72 C128 90 108 98 88 96 C74 95 64 100 60 110',
    'M154 76 C144 94 130 108 110 112 C100 114 94 116 90 114',
    'M164 76 C162 94 152 106 138 112',
    'M170 72 C184 84 188 100 182 112',
    'M176 64 C192 68 206 80 208 98',
    'M170 56 C182 46 198 44 210 52',
    'M142 62 C124 54 106 48 90 54',
  ];
  const suckers = [[118, 75], [104, 74], [92, 69], [78, 68], [68, 76], [120, 88], [104, 94], [88, 96], [140, 96], [126, 104], [110, 110], [160, 96], [152, 106], [184, 92], [186, 104], [194, 78], [202, 88], [190, 54], [200, 48], [122, 58], [106, 52]];
  return `
    ${arms.map((d) => `<path d="${d}" fill="none" stroke="${p.finEdge}" stroke-width="8.6" stroke-linecap="round" opacity=".35"/>`).join('')}
    ${arms.map((d) => `<path d="${d}" fill="none" stroke="${p.body}" stroke-width="6" stroke-linecap="round"/>`).join('')}
    ${suckers.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="1.7" fill="${p.belly}" opacity=".95"/>`).join('')}
    ${bodyWithPattern(p, uid, body, { x0: 146, x1: 192, top: 24, mid: 46, bot: 68 }, seed, 'M148 32 C156 24 174 22 188 30')}
    <path d="M146 32 C154 26 168 24 180 28" fill="none" stroke="${LINE}" stroke-width="1.2" opacity=".35" stroke-linecap="round"/>
    <circle cx="156" cy="46" r="5" fill="#FFFFFF" stroke="${LINE}" stroke-width="1.1" stroke-opacity=".5"/><circle cx="156" cy="46" r="2.6" fill="#11181E"/>
    <circle cx="176" cy="48" r="5" fill="#FFFFFF" stroke="${LINE}" stroke-width="1.1" stroke-opacity=".5"/><circle cx="176" cy="48" r="2.6" fill="#11181E"/>`;
}

/* 19. 게형 — 대게·꽃게·돌게(민꽃게)·참게: 옆으로 넓은 등딱지 + 큰 집게발 2개 + 다리 4쌍 */
function drawCrab(p, uid, seed) {
  const body = 'M66 66 C66 46 92 34 120 34 C148 34 174 46 174 66 C174 82 152 92 120 92 C88 92 66 82 66 66 Z';
  const legsL = ['M72 74 L48 78 L34 92', 'M74 82 L54 90 L44 104', 'M86 88 L70 98 L64 110', 'M100 92 L92 102 L90 112'];
  const legsR = ['M168 74 L192 78 L206 92', 'M166 82 L186 90 L196 104', 'M154 88 L170 98 L176 110', 'M140 92 L148 102 L150 112'];
  const legStroke = (list, w, col, extra = '') => list.map((d) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`).join('');
  return `
    ${legStroke(legsL, 5, p.finEdge, 'opacity=".45"')}${legStroke(legsR, 5, p.finEdge, 'opacity=".45"')}
    ${legStroke(legsL, 3.2, p.fin)}${legStroke(legsR, 3.2, p.fin)}
    <path d="M68 56 C58 48 48 40 40 30" fill="none" stroke="${p.finEdge}" stroke-width="5.4" stroke-linecap="round" opacity=".5"/>
    <path d="M68 56 C58 48 48 40 40 30" fill="none" stroke="${p.fin}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M40 28 C32 16 18 14 8 22 C17 23 24 27 29 34 C22 34 15 32 10 28 C13 40 26 46 38 42 C44 40 46 32 40 28 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M172 56 C182 48 192 40 200 30" fill="none" stroke="${p.finEdge}" stroke-width="5.4" stroke-linecap="round" opacity=".5"/>
    <path d="M172 56 C182 48 192 40 200 30" fill="none" stroke="${p.fin}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M200 28 C208 16 222 14 232 22 C223 23 216 27 211 34 C218 34 225 32 230 28 C227 40 214 46 202 42 C196 40 194 32 200 28 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 74, x1: 168, top: 42, mid: 66, bot: 88 }, seed, 'M80 48 C100 36 140 36 162 50')}
    <path d="M84 66 C92 56 104 52 120 52 C136 52 148 56 156 66" fill="none" stroke="${LINE}" stroke-width="1.3" opacity=".4" stroke-linecap="round"/>
    <path d="M102 78 C110 84 130 84 138 78" fill="none" stroke="${LINE}" stroke-width="1.3" opacity=".4" stroke-linecap="round"/>
    <path d="M104 36 C102 30 100 26 98 22" fill="none" stroke="${p.finEdge}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M136 36 C138 30 140 26 142 22" fill="none" stroke="${p.finEdge}" stroke-width="1.6" stroke-linecap="round"/>
    ${eye(98, 21, 2.8)}${eye(142, 21, 2.8)}`;
}

/* 20. 새우형 — 대하·젓새우·닭새우·쏙: 굽은 마디 몸 + 긴 더듬이 + 부채 꼬리 */
function drawShrimp(p, uid, seed) {
  const bodyD = 'M58 96 C32 82 28 52 54 36 C80 20 120 24 148 44 C160 52 170 58 178 62';
  return `
    <path d="M58 96 C32 82 28 52 54 36 C80 20 120 24 148 44 C160 52 170 58 178 62" fill="none" stroke="${p.finEdge}" stroke-width="16" stroke-linecap="round" opacity=".35"/>
    <path d="${bodyD}" fill="none" stroke="${p.body}" stroke-width="12.5" stroke-linecap="round"/>
    <path d="M48 88 C36 74 34 54 50 42 C68 28 96 26 120 34" fill="none" stroke="${p.belly}" stroke-width="4" stroke-linecap="round" opacity=".75"/>
    <path d="M42 76 L50 82 M36 62 L46 68 M42 48 L52 54 M54 36 L62 44 M70 28 L76 38 M88 24 L92 36 M106 26 L108 38 M124 32 L124 44" stroke="${p.finEdge}" stroke-width="1.6" opacity=".65" stroke-linecap="round"/>
    <path d="M172 52 C186 42 204 38 218 42 C206 52 196 60 186 64 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M172 62 C188 62 206 66 218 76 C204 74 188 72 176 70 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M54 92 C44 98 34 100 26 98" fill="none" stroke="${p.fin}" stroke-width="3" stroke-linecap="round"/>
    <path d="M50 88 C44 78 44 66 52 58" fill="none" stroke="${p.fin}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M44 94 L34 108 M50 98 L44 112 M58 100 L56 114" stroke="${p.finEdge}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M56 96 C34 86 16 92 8 104 C22 100 36 102 48 108" fill="none" stroke="${p.finEdge}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M56 94 C36 70 20 54 4 46" fill="none" stroke="${p.finEdge}" stroke-width="2" stroke-linecap="round" opacity=".85"/>
    <path d="M54 92 C30 78 12 74 2 74" fill="none" stroke="${p.finEdge}" stroke-width="1.8" stroke-linecap="round" opacity=".75"/>
    <path d="M40 96 L30 110 L26 96 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <circle cx="46" cy="84" r="4.4" fill="#FFFFFF" stroke="${LINE}" stroke-width="1.1" stroke-opacity=".5"/><circle cx="46" cy="84" r="2.3" fill="#11181E"/>`;
}

/* 21. 조개·가리비형 — 바지락·키조개·가리비: 두 쪽 껍데기 부채꼴 + 방사 늑골 */
function drawShell(p, uid, seed) {
  const body = 'M120 30 C160 30 194 54 200 88 C176 100 144 94 120 74 C96 94 64 100 40 88 C46 54 80 30 120 30 Z';
  const ribs = ['M120 32 L120 96', 'M120 32 L84 84', 'M120 32 L66 70', 'M120 32 L54 52', 'M120 32 L156 84', 'M120 32 L174 70', 'M120 32 L186 52'];
  return `
    ${bodyWithPattern(p, uid, body, { x0: 56, x1: 186, top: 40, mid: 68, bot: 90 }, seed, 'M62 56 C88 40 150 40 186 58')}
    <g fill="none" stroke="${p.finEdge}" stroke-width="1.4" opacity=".55">${ribs.map((d) => `<path d="${d}"/>`).join('')}</g>
    <path d="M112 96 C114 102 126 102 128 96 L120 104 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4"/>
    <path d="M40 88 C64 100 96 94 120 74 C144 94 176 100 200 88" fill="none" stroke="${p.finEdge}" stroke-width="1.8" opacity=".7"/>`;
}

/* 22. 전복형 — 전복: 귀 모양 껍데기 + 껍데기 구멍 줄 + 발(속살) */
function drawAbalone(p, uid, seed) {
  const shell = 'M24 66 C24 42 58 26 104 26 C152 26 194 40 214 58 C198 82 156 96 106 96 C58 96 24 86 24 66 Z';
  const holes = [[168, 46], [184, 54], [194, 64], [188, 74], [174, 82]];
  return `
    <ellipse cx="88" cy="88" rx="52" ry="14" fill="${p.belly}" stroke="${p.finEdge}" stroke-width="1.5" opacity=".95"/>
    ${bodyWithPattern(p, uid, shell, { x0: 44, x1: 190, top: 34, mid: 60, bot: 88 }, seed, 'M40 52 C80 34 140 34 196 54')}
    ${holes.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="3.2" fill="${p.belly}" stroke="${p.finEdge}" stroke-width="1.3"/>`).join('')}
    <path d="M44 66 C58 54 82 48 108 50 C92 58 70 64 52 76 Z" fill="#FFFFFF" opacity=".16"/>
    <path d="M34 70 C50 84 80 90 108 88" fill="none" stroke="${p.finEdge}" stroke-width="1.6" opacity=".45"/>`;
}

/* 23. 소라형 — 소라: 나선형 원뿔 껍데기 + 입구 */
function drawConch(p, uid, seed) {
  const shell = 'M30 86 C32 58 66 30 114 22 C156 16 196 32 208 58 C198 78 166 92 124 94 C90 96 52 94 30 86 Z';
  const spirals = ['M74 74 C80 56 104 44 132 44', 'M100 78 C104 62 122 52 146 52', 'M126 80 C130 68 144 60 162 60', 'M150 80 C154 72 164 66 176 66'];
  return `
    ${bodyWithPattern(p, uid, shell, { x0: 54, x1: 190, top: 34, mid: 62, bot: 86 }, seed, 'M44 62 C84 34 150 28 196 46')}
    <g fill="none" stroke="${p.finEdge}" stroke-width="1.6" opacity=".6">${spirals.map((d) => `<path d="${d}"/>`).join('')}</g>
    <path d="M36 84 C50 70 74 64 96 70 C96 82 86 92 70 94 C56 94 42 90 36 84 Z" fill="${p.belly}" stroke="${p.finEdge}" stroke-width="1.6"/>
    <path d="M198 56 C204 58 210 60 214 62" fill="none" stroke="${p.finEdge}" stroke-width="1.6" stroke-linecap="round"/>`;
}

/* 24. 멍게·미더덕형 — 멍게·미더덕: 둥근 주머니 몸 + 두 개의 물통 구멍(사이펀) + 울퉁불퉁 껍질 */
function drawSeaSquirt(p, uid, seed) {
  const body = 'M66 98 C54 80 58 48 84 32 C86 20 100 20 102 30 C110 26 120 30 118 42 C140 54 150 80 138 98 C116 106 88 106 66 98 Z';
  return `
    <path d="M84 32 C80 20 92 12 102 20 C104 26 100 30 98 32 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M118 42 C124 32 136 30 140 38 C138 46 128 48 120 46 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 72, x1: 136, top: 42, mid: 68, bot: 94 }, seed, 'M74 54 C90 40 116 40 134 58')}
    <g fill="none" stroke="${p.finEdge}" stroke-width="1.3" opacity=".45">
      <path d="M80 56 q10 -8 18 0 M104 54 q10 -8 18 0 M74 74 q12 -8 22 0 M100 72 q12 -8 22 0 M82 90 q12 -8 22 0"/>
    </g>
    <path d="M70 98 C90 106 116 106 136 98" fill="none" stroke="${p.finEdge}" stroke-width="1.5" opacity=".5"/>`;
}

/* 25. 해삼형 — 해삼: 굵은 오이 모양 + 등 돌기 + 입 주변 촉수 */
function drawSeaCucumber(p, uid, seed) {
  const body = 'M16 68 C26 46 62 34 110 34 C162 34 206 46 224 62 C206 82 162 94 110 94 C62 94 26 86 16 68 Z';
  const bumps = [[50, 40], [78, 34], [108, 32], [138, 33], [168, 38], [196, 48], [52, 92], [80, 97], [110, 98], [140, 97], [170, 92], [198, 82]];
  return `
    ${bodyWithPattern(p, uid, body, { x0: 44, x1: 204, top: 42, mid: 66, bot: 88 }, seed, 'M34 58 C80 40 150 40 214 60')}
    ${bumps.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="3.4" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.2"/>`).join('')}
    <path d="M16 68 C8 64 4 56 6 48 M16 68 C6 68 0 66 -4 60 M16 70 C8 76 4 82 6 88 M18 70 C22 78 22 84 20 90" fill="none" stroke="${p.finEdge}" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>
    <path d="M40 68 C80 62 150 62 208 64" fill="none" stroke="${p.accent}" stroke-width="1.3" opacity=".4"/>`;
}

/* 26. 잉어·붕어형 — 잉어·붕어·향어·잉붕어·떡붕어·백련어: 높은 등 + 둥근 비늘 격자 + 수염(잉어)/없음(붕어) */
function drawCarp(p, uid, seed) {
  const body = 'M22 62 C24 42 44 26 78 22 C112 18 144 30 170 48 L180 53 L180 71 L170 76 C144 94 112 102 78 100 C44 98 24 84 22 62 Z';
  const tail = 'M180 53 C192 44 206 34 220 28 C212 46 212 78 220 96 C206 90 192 80 180 71 Z';
  const barbels = p.noBarbels ? '' : `
    <path d="M20 68 C12 74 10 82 12 90" fill="none" stroke="${p.finEdge}" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>
    <path d="M24 72 C20 82 22 90 26 96" fill="none" stroke="${p.finEdge}" stroke-width="2" stroke-linecap="round" opacity=".85"/>`;
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M54 26 C68 10 96 8 120 24 C100 20 76 21 54 26 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M98 98 C104 106 114 106 120 98 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <ellipse cx="66" cy="70" rx="16" ry="12" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" opacity=".95"/>
    ${bodyWithPattern(p, uid, body, { x0: 60, x1: 168, top: 32, mid: 61, bot: 91 }, seed, 'M46 34 C84 24 130 30 168 48')}
    <path d="M52 38 C60 52 60 72 52 86" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>
    <path d="M23 63 C28 66 32 67 36 66" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    ${barbels}
    ${eye(40, 54, 3.5)}`;
}

/* 27. 쏘가리·배스형 — 쏘가리·배스·꺽지·농어·가물치: 큰 입 + 두꺼운 체고 + 가시 등지느러미 */
function drawBass(p, uid, seed) {
  const body = 'M12 62 C18 46 40 32 72 28 C106 24 146 32 176 48 L190 54 L190 70 L176 76 C146 92 106 100 72 96 C40 92 18 78 12 62 Z';
  const tail = 'M190 54 C200 46 212 38 226 32 C218 50 218 74 226 92 C212 86 200 78 190 70 Z';
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M54 30 L62 12 L70 27 L78 10 L86 25 L94 8 L102 24 L110 10 L118 25 L126 16 L132 31 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M120 96 C126 104 138 104 144 94 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 58, x1: 172, top: 34, mid: 62, bot: 88 }, seed, 'M44 38 C82 26 130 30 172 48')}
    <path d="M50 40 C60 52 60 72 52 84" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>
    <path d="M13 63 C26 60 42 62 56 70" fill="none" stroke="${LINE}" stroke-width="2.2" opacity=".75" stroke-linecap="round"/>
    <path d="M76 64 C86 74 98 76 106 68 C98 62 88 58 76 64 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${eye(38, 53, 3.6)}`;
}

/* 28. 메기·동자개형 — 메기·동자개·자가사리·퉁가리·미유기·꼬치동자개: 납작한 큰 머리 + 긴 입수염 + 매끈한 무비늘 몸 */
function drawCatfish(p, uid, seed) {
  const body = 'M12 64 C18 46 38 34 64 33 C90 32 114 42 140 48 C164 54 188 52 206 42 C220 34 232 46 228 60 C232 74 220 88 206 80 C188 70 164 68 140 74 C114 80 90 95 64 94 C38 93 18 82 12 64 Z';
  const barbels = `
    <path d="M16 70 C26 82 32 98 28 110" fill="none" stroke="${p.finEdge}" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>
    <path d="M18 60 C10 48 8 34 12 22" fill="none" stroke="${p.finEdge}" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>
    <path d="M28 78 C38 92 42 104 40 112" fill="none" stroke="${p.finEdge}" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>
    <path d="M14 76 C8 86 6 98 10 106" fill="none" stroke="${p.finEdge}" stroke-width="2" stroke-linecap="round" opacity=".8"/>`;
  return `
    <path d="M96 38 C102 30 114 30 120 40 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M164 50 C176 42 190 42 198 48 C188 50 176 54 166 58 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M110 82 C134 84 158 76 180 66" fill="none" stroke="${p.fin}" stroke-width="5.5" stroke-linecap="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 48, x1: 200, top: 42, mid: 64, bot: 84 }, seed, 'M40 44 C80 34 140 42 196 46')}
    <path d="M40 44 C48 56 48 72 42 84" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>
    <path d="M12 66 C20 68 28 68 34 66" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    <path d="M78 64 C86 72 98 74 106 67 C98 62 88 59 78 64 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3" stroke-linejoin="round"/>
    ${barbels}
    ${eye(34, 54, 3.2)}`;
}

/* 29. 송어·산천어·열목어형 — 송어·산천어·무지개송어·열목어·연어·브라운송어: 유선형 + 기름지느러미 + 파마크/무지개 측선 */
function drawTrout(p, uid, seed) {
  const body = 'M18 62 C30 48 54 36 88 32 C122 28 152 36 176 50 L186 54 L186 70 L176 74 C152 88 122 96 88 92 C54 88 30 76 18 62 Z';
  const tail = 'M186 54 C196 44 210 36 224 32 C218 48 218 78 224 94 C210 88 196 80 186 70 Z';
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M76 34 C84 20 102 18 116 30 C102 28 88 29 76 34 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M140 34 C148 26 160 26 168 36 C158 34 148 34 140 34 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M112 92 C118 99 128 99 134 91 C128 89 120 89 112 92 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3"/>
    ${bodyWithPattern(p, uid, body, { x0: 58, x1: 174, top: 38, mid: 62, bot: 86 }, seed, 'M46 44 C84 34 130 38 172 50')}
    <path d="M56 44 C62 54 62 72 56 80" fill="none" stroke="${LINE}" stroke-width="1.6" opacity=".45" stroke-linecap="round"/>
    <path d="M19 63 C24 66 30 67 35 65" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    <path d="M80 62 C88 70 100 72 108 65 C100 62 90 58 80 62 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${eye(40, 54, 3.4)}`;
}

/* 30. 피라미·갈겨니·쉬리형 — 피라미·갈겨니·버들치·쉬리·살치·치리·몰개·돌마자: 날렵한 작은 계류어 + 밝은 옆줄/혼인색 */
function drawMinnow(p, uid, seed) {
  const body = 'M24 62 C40 50 66 46 98 47 C128 48 156 53 180 57 L188 58 L188 66 L180 67 C156 71 128 76 98 77 C66 78 40 74 24 62 Z';
  const tail = 'M188 58 C198 50 210 42 224 36 C217 50 217 74 224 88 C210 82 198 74 188 66 Z';
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M102 47 C110 38 126 38 132 48 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M118 77 C124 82 134 82 138 76 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 54, x1: 174, top: 50, mid: 62, bot: 74 }, seed, 'M40 52 C78 46 134 50 178 58')}
    <path d="M50 52 C54 58 54 68 50 74" fill="none" stroke="${LINE}" stroke-width="1.6" opacity=".5" stroke-linecap="round"/>
    <path d="M25 63 C30 65 35 66 39 65" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".7" stroke-linecap="round"/>
    ${eye(42, 58, 3.1)}`;
}

/* 31. 대구·명태·도루묵형 — 대구·명태·도루묵: 방추형 + 등지느러미 3개 + 턱 밑 수염 + 큰 입 */
function drawCod(p, uid, seed) {
  const body = 'M16 62 C28 48 52 38 86 36 C120 34 152 40 178 52 L188 56 L188 68 L178 72 C152 84 120 90 86 88 C52 86 28 76 16 62 Z';
  const tail = 'M188 56 C200 48 214 42 228 40 C220 52 220 72 228 84 C214 80 200 74 188 68 Z';
  return `
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M62 40 C68 26 84 24 94 38 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M104 36 C112 24 130 24 138 40 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M146 44 C152 34 166 34 172 46 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M104 88 C112 100 128 100 136 86 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M146 84 C152 92 164 92 170 80 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M20 68 C20 76 24 84 30 90" fill="none" stroke="${p.finEdge}" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>
    ${bodyWithPattern(p, uid, body, { x0: 54, x1: 176, top: 42, mid: 62, bot: 82 }, seed, 'M42 46 C82 38 132 42 174 54')}
    <path d="M50 44 C58 54 58 70 50 80" fill="none" stroke="${LINE}" stroke-width="1.6" opacity=".45" stroke-linecap="round"/>
    <path d="M17 63 C26 66 36 67 44 66" fill="none" stroke="${LINE}" stroke-width="2.1" opacity=".7" stroke-linecap="round"/>
    <path d="M84 62 C92 70 104 72 112 65 C104 62 94 58 84 62 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${eye(38, 52, 3.3)}`;
}

/* 32. 꼼치·물메기·베도라치형 — 꼼치·물메기·미거지·베도라치: 큰 머리 + 물컹하게 가늘어지는 몸 + 꼬리까지 이어지는 긴 지느러미 */
function drawSnailfish(p, uid, seed) {
  const body = 'M12 66 C16 46 38 32 68 32 C98 32 118 46 146 54 C172 60 198 58 226 46 L228 52 C204 66 176 78 148 76 C118 74 98 88 68 88 C38 88 16 84 12 66 Z';
  const tail = 'M226 46 C232 42 238 40 240 42 C236 48 236 54 240 58 C234 58 230 54 228 52 Z';
  return `
    <path d="M60 34 C80 34 106 48 140 58 C170 66 200 62 228 50" fill="none" stroke="${p.fin}" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M74 86 C100 82 120 72 150 74 C178 76 204 64 226 52" fill="none" stroke="${p.fin}" stroke-width="5" stroke-linecap="round"/>
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 34, x1: 190, top: 40, mid: 62, bot: 82 }, seed, 'M24 56 C60 38 110 46 164 56')}
    <path d="M34 48 C42 58 42 72 36 82" fill="none" stroke="${LINE}" stroke-width="1.6" opacity=".45" stroke-linecap="round"/>
    <path d="M13 67 C20 69 28 69 34 67" fill="none" stroke="${LINE}" stroke-width="2.1" opacity=".7" stroke-linecap="round"/>
    <path d="M40 74 C48 82 54 86 60 82" fill="none" stroke="${p.fin}" stroke-width="6" stroke-linecap="round" opacity=".9"/>
    ${eye(32, 54, 3.2)}`;
}

/* 33. 홍어·가오리형 — 홍어(참홍어)·가오리(노랑가오리/간자미): 날개처럼 넓은 가슴지느러미 + 채찍 꼬리 */
function drawSkate(p, uid, seed) {
  const body = 'M14 62 C36 38 76 24 116 26 C154 28 184 44 206 60 C184 74 154 90 116 94 C76 96 36 86 14 62 Z';
  const tail = 'M204 60 C214 62 224 66 234 74 C222 70 212 68 202 64 Z';
  return `
    <path d="M200 60 C214 62 226 68 236 80" fill="none" stroke="${p.finEdge}" stroke-width="4" stroke-linecap="round" opacity=".45"/>
    <path d="M200 60 C214 62 226 68 236 80" fill="none" stroke="${p.body}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4"/>
    ${bodyWithPattern(p, uid, body, { x0: 46, x1: 186, top: 34, mid: 60, bot: 86 }, seed, 'M28 58 C66 34 130 34 190 58')}
    <path d="M56 60 C64 70 64 82 56 92" fill="none" stroke="${LINE}" stroke-width="1.4" opacity=".4" stroke-linecap="round"/>
    <circle cx="30" cy="58" r="3.4" fill="#FFFFFF" stroke="${LINE}" stroke-width="1.1" stroke-opacity=".5"/><circle cx="30" cy="58" r="1.9" fill="#11181E"/>
    <circle cx="42" cy="54" r="3.1" fill="#FFFFFF" stroke="${LINE}" stroke-width="1.1" stroke-opacity=".5"/><circle cx="42" cy="54" r="1.7" fill="#11181E"/>
    <path d="M14 62 C22 66 30 68 38 68" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".6" stroke-linecap="round"/>`;
}

/* 34. 자라형 — 자라: 타원 등딱지 + 긴 목·뾰족한 주둥이 + 물갈퀴 발 */
function drawTurtle(p, uid, seed) {
  const shell = 'M84 66 C84 42 116 30 152 30 C188 30 216 44 218 66 C216 88 188 100 152 100 C116 100 84 90 84 66 Z';
  return `
    <path d="M86 56 C70 52 54 48 40 44 C32 42 24 44 18 50 C26 52 34 54 40 58 C52 62 70 66 88 70 Z" fill="${p.body}" stroke="${LINE}" stroke-width="1.8" stroke-opacity=".5" stroke-linejoin="round"/>
    <path d="M84 76 C68 80 54 86 44 94 C54 94 68 90 84 86 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M200 78 C214 84 224 92 230 100 C220 98 206 92 194 86 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M188 48 C202 44 214 44 224 48 C214 52 202 54 190 56 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, shell, { x0: 98, x1: 204, top: 40, mid: 66, bot: 92 }, seed, 'M100 52 C128 34 176 34 210 58')}
    <ellipse cx="152" cy="42" rx="46" ry="8" fill="#FFFFFF" opacity=".14"/>
    <path d="M132 66 C138 56 150 52 164 52 C178 52 190 56 196 66" fill="none" stroke="${LINE}" stroke-width="1.2" opacity=".35"/>
    ${eye(34, 48, 3.1)}
    <path d="M18 50 C12 50 8 50 4 52" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".65" stroke-linecap="round"/>`;
}

/* 35. 철갑상어형 — 철갑상어: 긴 몸 + 골판(딱지) 줄 + 뾰족한 주둥이·수염 + 상어꼬리 */
function drawSturgeon(p, uid, seed) {
  const body = 'M14 66 C34 52 70 44 112 44 C156 44 196 50 228 56 L228 66 C196 74 156 82 112 82 C70 82 34 78 14 66 Z';
  const scutes = [];
  for (let x = 58; x < 200; x += 21) scutes.push([x, 47 - (x - 58) * 0.01]);
  return `
    <path d="M228 52 C236 40 240 26 240 14 C234 30 228 42 224 52 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M226 60 C232 68 236 78 238 86 C232 78 226 70 222 66 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M100 46 C110 38 122 38 130 46 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${bodyWithPattern(p, uid, body, { x0: 44, x1: 210, top: 50, mid: 62, bot: 76 }, seed, 'M30 60 C80 50 150 52 222 58')}
    ${scutes.map(([x, y]) => `<path d="M${x} ${y + 2} l4 -6 l4 6 l-4 4 z" fill="${p.belly}" stroke="${p.finEdge}" stroke-width="1.1" opacity=".9"/>`).join('')}
    <path d="M16 64 L4 70 L16 68 Z" fill="${p.body}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M14 68 C10 76 8 84 8 92 M20 70 C18 78 18 84 18 90" fill="none" stroke="${p.finEdge}" stroke-width="1.9" stroke-linecap="round" opacity=".8"/>
    <path d="M14 66 C26 68 40 70 52 68" fill="none" stroke="${LINE}" stroke-width="1.4" opacity=".5" stroke-linecap="round"/>
    ${eye(38, 58, 2.9)}`;
}

/* 36. 쏙·갯가재형 — 쏙(Upogebia major)·갯가재류 갑각류: 황갈·회갈색 마디 몸 + 집게발 + 부채 꼬리 (어류 실루엣 금지!) */
function drawMudShrimp(p, uid, seed) {
  const bodyD = 'M74 86 C56 76 52 58 64 46 C82 32 112 30 140 38 C160 44 176 52 190 60';
  return `
    <path d="${bodyD}" fill="none" stroke="${p.finEdge}" stroke-width="21" stroke-linecap="round" opacity=".32"/>
    <path d="${bodyD}" fill="none" stroke="${p.body}" stroke-width="17" stroke-linecap="round"/>
    <path d="M68 80 C58 68 60 54 72 46 C88 36 112 34 136 42" fill="none" stroke="${p.belly}" stroke-width="5" stroke-linecap="round" opacity=".75"/>
    <path d="M62 76 L72 84 M58 64 L68 68 M62 52 L74 58 M76 42 L82 54 M96 34 L98 48 M116 34 L114 48 M136 40 L132 54 M156 48 L150 60 M174 56 L168 66" stroke="${p.finEdge}" stroke-width="1.8" opacity=".7" stroke-linecap="round"/>
    <path d="M186 50 C200 42 218 40 232 44 C220 54 208 62 196 68 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M186 62 C202 64 218 70 232 82 C214 80 198 72 184 68 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M190 59 L232 46 M190 62 L230 78" stroke="${p.finEdge}" stroke-width="1.1" opacity=".55" stroke-linecap="round"/>
    <path d="M74 88 C62 96 48 100 36 98" fill="none" stroke="${p.fin}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M84 92 L78 110 M94 92 L92 110 M104 90 L106 108" stroke="${p.finEdge}" stroke-width="2" stroke-linecap="round"/>
    <path d="M64 74 C50 78 40 84 32 90" fill="none" stroke="${p.fin}" stroke-width="7" stroke-linecap="round"/>
    <path d="M34 90 C24 82 12 80 4 88 C-2 96 0 106 8 110 C14 104 22 102 30 106 C40 106 46 98 42 92 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M10 96 C16 94 22 96 26 100" fill="none" stroke="${p.finEdge}" stroke-width="1.5" opacity=".7" stroke-linecap="round"/>
    <path d="M66 50 C56 42 46 36 36 34" fill="none" stroke="${p.fin}" stroke-width="5" stroke-linecap="round"/>
    <path d="M36 34 C28 28 18 28 12 34 C18 36 22 40 24 46 C18 46 12 44 8 42 C12 52 24 54 34 48 C40 44 42 38 36 34 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M72 42 L62 34 L70 34 Z" fill="${p.body}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <circle cx="68" cy="64" r="4.6" fill="#FFFFFF" stroke="${LINE}" stroke-width="1.1" stroke-opacity=".5"/><circle cx="68" cy="64" r="2.4" fill="#11181E"/>
    <path d="M64 74 C58 70 56 64 58 58" fill="none" stroke="${p.finEdge}" stroke-width="2" stroke-linecap="round" opacity=".8"/>
    <path d="M62 72 C48 66 36 62 24 62" fill="none" stroke="${p.finEdge}" stroke-width="1.9" stroke-linecap="round" opacity=".8"/>`;
}

/* ───────────────────────── 렌더 ───────────────────────── */

const SHAPES = {
  'flounder-left': drawFlounderLeft,
  'flounder-right': drawFlounderRight,
  sole: drawSole,
  goby: drawGoby,
  loach: drawLoach,
  eel: drawEel,
  flathead: drawFlathead,
  rockfish: drawRockfish,
  bream: drawBream,
  mackerel: drawMackerel,
  hairtail: drawHairtail,
  puffer: drawPuffer,
  filefish: drawFilefish,
  needle: drawNeedle,
  herring: drawHerring,
  squid: drawSquid,
  cuttlefish: drawCuttlefish,
  octopus: drawOctopus,
  crab: drawCrab,
  shrimp: drawShrimp,
  'mud-shrimp': drawMudShrimp,
  shell: drawShell,
  abalone: drawAbalone,
  conch: drawConch,
  'sea-squirt': drawSeaSquirt,
  'sea-cucumber': drawSeaCucumber,
  carp: drawCarp,
  bass: drawBass,
  catfish: drawCatfish,
  trout: drawTrout,
  minnow: drawMinnow,
  cod: drawCod,
  snailfish: drawSnailfish,
  skate: drawSkate,
  turtle: drawTurtle,
  sturgeon: drawSturgeon,
};

// 2026-12-28 이전 10종 키(커스텀 어종 등) 호환 — 새 체형으로 연결
const SHAPE_ALIASES = {
  flat: 'flounder-left',
  fusiform: 'mackerel',
  elongate: 'eel',
  small: 'minnow',
  cephalopod: 'squid',
};

const FALLBACK = 'bass';

function resolveShapeKey(key) {
  if (SHAPES[key]) return key;
  if (SHAPE_ALIASES[key] && SHAPES[SHAPE_ALIASES[key]]) return SHAPE_ALIASES[key];
  return FALLBACK;
}

export function renderSilhouette(key, slug) {
  const shapeKey = resolveShapeKey(key);
  const palette = (slug && PALETTES[slug]) || FALLBACK_BY_KEY[shapeKey] || FALLBACK_BY_KEY.bass;
  UID += 1;
  const uid = `${UID}`;
  const seed = `${slug || shapeKey}-${uid}`;
  const inner = SHAPES[shapeKey](palette, uid, seed);
  return `<svg class="sil sil-${shapeKey}" viewBox="0 0 240 120" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
}

export function silhouetteKeys() {
  return Object.keys(SHAPES);
}

export function paletteSpeciesCount() {
  return Object.keys(PALETTES).length;
}
