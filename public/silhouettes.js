// 어종 컬러 일러스트 — 아웃도어 매거진 필드 가이드 톤
// 체형 10종(멀티톤 벡터: 등→몸통→배 그라데이션 + 지느러미 + 무늬 + 눈) × 어종별 팔레트 135종
// viewBox 0 0 240 120 · 어종은 왼쪽을 바라본다.
// 사용: renderSilhouette(silhouette_key, slug)  (slug 를 주면 어종별 색·무늬가 적용된다)

let UID = 0;
const LINE = '#1B242B';

function P(back, body, belly, fin, finEdge, pattern = 'none', pat = '', accent = '#C58B2A', extra = {}) {
  return { back, body, belly, fin, finEdge, pattern, pat: pat || finEdge, accent, ...extra };
}

/* ───────────────────────── 어종별 팔레트 (135종) ───────────────────────── */

const PALETTES = {
  // ── 바다 (1~40) ──
  'gwang-eo': P('#6E6A3F', '#8E8752', '#E4DDC0', '#7D7646', '#5A5530', 'spots', '#4A4424', '#C58B2A', { patSize: 3.8, patOpacity: 0.8 }),
  'u-reok': P('#3B4750', '#5A6771', '#C9D0D4', '#4A5560', '#D9A441', 'mottle', '#2B343B', '#D9A441', { patOpacity: 0.55 }),
  'bol-lak': P('#5A3B3B', '#8A5A50', '#E8D8CB', '#7A4B44', '#3B2626', 'bars', '#3A2222', '#E0A060', { patOpacity: 0.45 }),
  'jwi-noraemi': P('#5A5A34', '#8C8A50', '#E9E2C6', '#6F6E3D', '#4A4826', 'spots', '#E1C46A', '#D9A441', { patSize: 3, patOpacity: 0.8 }),
  'noraemi': P('#6B5A3A', '#9A8858', '#EDE4CC', '#7C6B44', '#4D3F25', 'spots', '#3F3320', '#C58B2A', { patSize: 2.8, patOpacity: 0.75, patRows: true }),
  'nong-eo': P('#4A5560', '#7C8B96', '#E4E9EC', '#5E6B76', '#2F3942', 'none', '', '#C58B2A'),
  'dodari': P('#7A6A4A', '#A08E68', '#EDE6D2', '#8A7852', '#5B4C2F', 'spots', '#5C4C2E', '#C58B2A', { patSize: 3.2, patOpacity: 0.6 }),
  'seodae': P('#8A7A5C', '#B3A17E', '#F0EADB', '#9A8868', '#6A5A40', 'none', '', '#C58B2A'),
  'cham-dom': P('#C0433E', '#E0685A', '#F7DCD2', '#D2544A', '#8E2A28', 'spots', '#5B8FD9', '#C58B2A', { patSize: 2.6, patOpacity: 0.85 }),
  'gamseong-dom': P('#3F4A54', '#7E8B95', '#E9EDF0', '#4E5A65', '#262E36', 'bars', '#2E3840', '#C58B2A', { patOpacity: 0.22 }),
  'dol-dom': P('#2E3A3E', '#5E6E70', '#E3E6E0', '#3A474A', '#1E282B', 'bars', '#1B2427', '#D9B23F', { patOpacity: 0.85 }),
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
  'jukkumi': P('#B04A42', '#D86A5A', '#F3C8B8', '#C2564A', '#7A2E28', 'spots', '#F2D3B0', '#F0C8A0', { patSize: 2.4, patOpacity: 0.8 }),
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
  'ssok': P('#B07A6A', '#D8A890', '#F4E4D8', '#C2907A', '#6E4A3E', 'none', '', '#E8C2A8'),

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
};

// 알 수 없는 slug 일 때 체형별 기본 팔레트
const FALLBACK_BY_KEY = {
  bream: P('#B05A4A', '#D98A72', '#F7E2D6', '#C46A56', '#7E3A2C', 'none', '', '#C58B2A'),
  flat: P('#7A6E4C', '#A89A70', '#EFE8D4', '#8E7E5C', '#524834', 'none', '', '#C58B2A'),
  fusiform: P('#33586E', '#6E96AC', '#EAF0F2', '#4A7288', '#204056', 'none', '', '#C58B2A'),
  rockfish: P('#44525A', '#6A7A84', '#DDE2E2', '#566670', '#2A363C', 'none', '', '#C58B2A'),
  elongate: P('#4E5A44', '#7E8A66', '#E4E2C4', '#647052', '#303A28', 'none', '', '#C58B2A'),
  small: P('#5E7684', '#A6BAC4', '#F2F4F2', '#7E96A0', '#3A4E5A', 'none', '', '#DCE6EA'),
  cephalopod: P('#C87A6A', '#E8A08E', '#F8E2D6', '#D68A7A', '#8A4A3E', 'none', '', '#E8C23F'),
  octopus: P('#9A4A3E', '#C46A58', '#EAC6B2', '#A85A48', '#622C22', 'none', '', '#E8C2A8'),
  crab: P('#B8523C', '#DC7054', '#F4D2BE', '#C25E46', '#7E2E22', 'none', '', '#F0C8A8'),
  catfish: P('#46503A', '#667254', '#DAD6BC', '#505C40', '#283022', 'none', '', '#C58B2A'),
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
  if (type === 'band') {
    return `<path d="M${x0 - 6} ${mid + 1} C ${(x0 + w * 0.3).toFixed(1)} ${mid - 7}, ${(x1 - w * 0.34).toFixed(1)} ${mid - 6}, ${x1 + 4} ${mid + 3}" fill="none" stroke="${pat}" stroke-width="${p.patWidth || 7}" stroke-linecap="round" opacity="${op}"/>`;
  }
  if (type === 'lateral') {
    return `<path d="M${x0 - 8} ${mid} C ${(x0 + w * 0.28).toFixed(1)} ${mid - 6}, ${(x1 - w * 0.36).toFixed(1)} ${mid - 5}, ${x1 + 4} ${mid + 3}" fill="none" stroke="${pat}" stroke-width="${p.patWidth || 4.4}" stroke-linecap="round" opacity="${op}"/>`
      + `<path d="M${x0 - 4} ${mid - 3.5} C ${(x0 + w * 0.28).toFixed(1)} ${mid - 9}, ${(x1 - w * 0.36).toFixed(1)} ${mid - 8}, ${x1 + 2} ${mid}" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity=".4"/>`;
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

/* ───────────────────────── 체형 10종 ───────────────────────── */

function drawFusiform(p, uid, seed) {
  const body = 'M16 62 C26 46 50 32 86 28 C120 24 152 34 178 50 L186 54 L186 70 L178 74 C152 90 120 98 86 94 C50 90 26 78 16 62 Z';
  const tail = 'M186 54 C196 43 210 31 224 24 C216 44 216 80 224 100 C210 93 196 81 186 70 Z';
  const geo = { x0: 60, x1: 174, top: 35, mid: 62, bot: 88 };
  return `
    <defs>${gradDef(uid, p)}<clipPath id="fc-${uid}"><path d="${body}"/></clipPath></defs>
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M205 30 L207 62 M205 92 L207 62" stroke="${p.finEdge}" stroke-width="1" opacity=".4" fill="none"/>
    <path d="M72 30 C82 17 104 15 122 28 C106 26 88 27 72 30 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M79 26 L85 20 M89 24 L95 17 M101 24 L106 17" stroke="${p.finEdge}" stroke-width="1" opacity=".45" fill="none"/>
    <path d="M112 94 C118 98 126 98 131 92 C126 90 118 90 112 94 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4"/>
    <path d="M136 32 l7 -5 M149 36 l7 -5 M158 39 l7 -5" stroke="${p.finEdge}" stroke-width="1.7" stroke-linecap="round" opacity=".75"/>
    <path d="M134 91 l7 4 M147 88 l7 4 M157 85 l7 4" stroke="${p.finEdge}" stroke-width="1.7" stroke-linecap="round" opacity=".75"/>
    <path d="${body}" fill="url(#fg-${uid})" stroke="${LINE}" stroke-width="1.8" stroke-opacity=".5" stroke-linejoin="round"/>
    <g clip-path="url(#fc-${uid})">
      ${patternLayer(p, geo, seed)}
      <path d="M60 40 C90 34 130 36 168 48" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity=".14"/>
      <path d="M64 57 C96 51 132 55 170 62" fill="none" stroke="${p.accent}" stroke-width="1.6" opacity=".55"/>
    </g>
    <path d="M58 42 C64 52 64 72 58 82" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>
    <path d="M16 63 C21 66 26 67 31 65" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    <path d="M80 60 C88 68 100 70 108 63 C100 60 90 57 80 60 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${eye(42, 54, 3.4)}`;
}

function drawBream(p, uid, seed) {
  const body = 'M22 62 C24 42 46 28 80 24 C112 20 146 32 172 50 L180 54 L180 70 L172 74 C146 92 112 100 80 96 C46 92 24 82 22 62 Z';
  const tail = 'M180 54 C190 45 202 35 216 27 C210 46 210 78 216 97 C202 89 190 79 180 70 Z';
  const geo = { x0: 66, x1: 168, top: 33, mid: 61, bot: 90 };
  return `
    <defs>${gradDef(uid, p)}<clipPath id="fc-${uid}"><path d="${body}"/></clipPath></defs>
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M196 34 L198 62 M196 90 L198 62" stroke="${p.finEdge}" stroke-width="1.1" opacity=".4" fill="none"/>
    <path d="M52 29 L58 12 L68 24 L75 8 L85 22 L93 6 L103 20 L111 10 L119 22 L127 16 L134 32 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M108 98 L112 110 L122 102 L130 112 L138 100 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M90 95 C92 104 100 107 106 99 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="${body}" fill="url(#fg-${uid})" stroke="${LINE}" stroke-width="1.8" stroke-opacity=".5" stroke-linejoin="round"/>
    <g clip-path="url(#fc-${uid})">
      ${patternLayer(p, geo, seed)}
      <path d="M52 34 C86 28 126 32 166 48" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity=".14"/>
      <path d="M68 54 C98 48 130 52 166 60" fill="none" stroke="${p.accent}" stroke-width="1.6" opacity=".55"/>
    </g>
    <path d="M54 39 C62 52 62 72 54 85" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>
    <path d="M23 63 C28 66 32 67 36 66" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    <path d="M82 62 C90 70 102 72 110 65 C102 62 92 58 82 62 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${eye(40, 55, 3.4)}`;
}

function drawFlat(p, uid, seed) {
  const body = 'M12 62 C24 50 48 40 84 37 C122 34 160 42 188 52 C193 54 196 57 198 60 L198 64 C196 67 193 70 188 72 C160 82 122 90 84 87 C48 84 24 74 12 62 Z';
  const tail = 'M198 60 C208 55 218 50 228 46 C224 56 224 68 228 78 C218 74 208 69 198 64 Z';
  const geo = { x0: 46, x1: 176, top: 46, mid: 62, bot: 80 };
  return `
    <defs>${gradDef(uid, p)}<clipPath id="fc-${uid}"><path d="${body}"/></clipPath></defs>
    <path d="M22 52 C40 36 66 27 96 26 C128 25 158 32 184 44" fill="none" stroke="${p.fin}" stroke-width="9" stroke-linecap="round"/>
    <path d="M22 72 C40 88 66 97 96 98 C128 99 158 92 184 80" fill="none" stroke="${p.fin}" stroke-width="9" stroke-linecap="round"/>
    <path d="M50 39 L49 32 M68 38 L68 30 M86 37 L86 28 M104 35 L104 27 M122 34 L122 27 M140 36 L141 28 M158 40 L159 32 M174 45 L176 37" stroke="${p.finEdge}" stroke-width="1.3" opacity=".6" stroke-linecap="round"/>
    <path d="M50 84 L49 91 M68 85 L68 93 M86 87 L86 95 M104 89 L104 96 M122 90 L122 97 M140 88 L141 95 M158 84 L159 92 M174 79 L176 86" stroke="${p.finEdge}" stroke-width="1.3" opacity=".6" stroke-linecap="round"/>
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="2" stroke-linejoin="round"/>
    <path d="${body}" fill="url(#fg-${uid})" stroke="${LINE}" stroke-width="1.8" stroke-opacity=".5" stroke-linejoin="round"/>
    <g clip-path="url(#fc-${uid})">
      ${patternLayer(p, geo, seed)}
      <path d="M40 48 C80 36 130 38 176 50" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity=".14"/>
      <path d="M88 56 C118 52 148 55 178 62" fill="none" stroke="${p.accent}" stroke-width="1.6" opacity=".55"/>
    </g>
    <path d="M58 44 C64 54 64 70 58 80" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>
    <path d="M14 63 C18 65 22 66 26 65" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    <path d="M64 56 C72 64 84 66 92 60 C84 57 74 54 64 56 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3" stroke-linejoin="round"/>
    ${eye(34, 56, 3.4)}
    <circle cx="45" cy="49" r="2.1" fill="none" stroke="${LINE}" stroke-width="1.3" opacity=".6"/>`;
}

function drawRockfish(p, uid, seed) {
  const body = 'M14 62 C16 48 30 34 54 27 C78 20 104 18 128 24 C152 30 172 44 188 54 L196 55 L196 69 L188 70 C174 82 156 92 132 95 C106 98 80 96 58 88 C38 82 22 74 14 62 Z';
  const tail = 'M196 55 C206 46 216 38 228 30 C222 48 222 76 228 94 C216 86 206 78 196 69 Z';
  const geo = { x0: 62, x1: 170, top: 32, mid: 62, bot: 88 };
  return `
    <defs>${gradDef(uid, p)}<clipPath id="fc-${uid}"><path d="${body}"/></clipPath></defs>
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M210 40 L212 62 M210 86 L212 62" stroke="${p.finEdge}" stroke-width="1.1" opacity=".4" fill="none"/>
    <path d="M56 27 L62 12 L72 25 L78 8 L88 23 L96 6 L106 21 L116 10 L126 22 L134 18 L140 29 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M140 29 C150 26 158 30 164 40 C154 36 146 34 138 34 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M108 97 L112 109 L122 101 L130 111 L138 99 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M78 92 C80 102 90 104 95 96 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="${body}" fill="url(#fg-${uid})" stroke="${LINE}" stroke-width="1.8" stroke-opacity=".5" stroke-linejoin="round"/>
    <g clip-path="url(#fc-${uid})">
      ${patternLayer(p, geo, seed)}
      <path d="M46 30 C80 22 122 22 160 40" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity=".14"/>
      <path d="M66 56 C98 50 130 54 168 60" fill="none" stroke="${p.accent}" stroke-width="1.6" opacity=".55"/>
    </g>
    <path d="M52 40 C62 52 62 72 54 84" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>
    <path d="M46 64 C52 70 52 78 48 84" fill="none" stroke="${LINE}" stroke-width="1.3" opacity=".4" stroke-linecap="round"/>
    <path d="M15 64 C22 67 30 68 37 66" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    <path d="M78 64 C88 74 100 76 108 68 C100 62 90 58 78 64 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    ${eye(36, 54, 3.8)}`;
}

function drawElongate(p, uid, seed) {
  const body = 'M10 82 C26 58 50 46 76 48 C102 50 124 64 150 62 C176 60 200 44 230 24 L232 32 C206 50 180 70 154 76 C128 84 102 80 78 72 C56 64 34 70 20 94 C14 92 10 88 10 82 Z';
  const geo = { x0: 40, x1: 196, top: 50, mid: 64, bot: 78 };
  return `
    <defs>${gradDef(uid, p)}<clipPath id="fc-${uid}"><path d="${body}"/></clipPath></defs>
    <path d="M50 50 C84 44 112 56 148 56 C174 56 200 44 228 26" fill="none" stroke="${p.fin}" stroke-width="5" stroke-linecap="round"/>
    <path d="${body}" fill="url(#fg-${uid})" stroke="${LINE}" stroke-width="1.7" stroke-opacity=".5" stroke-linejoin="round"/>
    <g clip-path="url(#fc-${uid})">
      ${patternLayer(p, geo, seed)}
      <path d="M20 74 C40 54 90 52 150 64 C184 68 208 48 226 30" fill="none" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" opacity=".2"/>
      <path d="M30 72 C60 54 110 68 150 68 C182 64 206 48 226 30" fill="none" stroke="${p.accent}" stroke-width="1.5" opacity=".55"/>
    </g>
    <path d="M44 66 C52 66 58 70 58 78 C52 74 46 72 40 74 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M30 66 C36 74 36 84 30 92" fill="none" stroke="${LINE}" stroke-width="1.7" opacity=".5" stroke-linecap="round"/>
    <path d="M11 82 C16 85 21 86 26 85" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".7" stroke-linecap="round"/>
    ${eye(26, 73, 3.1)}`;
}

function drawSmall(p, uid, seed) {
  const body = 'M24 62 C40 50 66 46 98 47 C128 48 156 53 180 57 L188 58 L188 66 L180 67 C156 71 128 76 98 77 C66 78 40 74 24 62 Z';
  const tail = 'M188 58 C198 50 210 42 224 36 C217 50 217 74 224 88 C210 82 198 74 188 66 Z';
  const geo = { x0: 54, x1: 174, top: 50, mid: 62, bot: 74 };
  return `
    <defs>${gradDef(uid, p)}<clipPath id="fc-${uid}"><path d="${body}"/></clipPath></defs>
    <path d="${tail}" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M102 47 C110 38 126 38 132 48 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M118 77 C124 82 134 82 138 76 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="${body}" fill="url(#fg-${uid})" stroke="${LINE}" stroke-width="1.7" stroke-opacity=".5" stroke-linejoin="round"/>
    <g clip-path="url(#fc-${uid})">
      ${patternLayer(p, geo, seed)}
      <path d="M40 52 C78 46 134 50 178 58" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" opacity=".2"/>
      <path d="M62 60 C92 57 130 61 170 62" fill="none" stroke="${p.accent}" stroke-width="1.4" opacity=".55"/>
    </g>
    <path d="M50 52 C54 58 54 68 50 74" fill="none" stroke="${LINE}" stroke-width="1.6" opacity=".5" stroke-linecap="round"/>
    <path d="M25 63 C30 65 35 66 39 65" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".7" stroke-linecap="round"/>
    <path d="M70 64 C76 68 82 68 86 64 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.2" stroke-linejoin="round"/>
    ${eye(42, 58, 3.1)}`;
}

function drawCephalopod(p, uid, seed) {
  const body = 'M222 60 L200 38 C188 46 166 48 142 48 L130 48 C124 52 124 68 130 72 L142 72 C166 72 188 74 200 82 Z';
  const arms = [
    'M130 50 C104 40 78 34 44 26', 'M130 54 C100 48 70 48 24 50',
    'M130 58 C98 58 68 62 20 70', 'M130 62 C100 68 74 80 42 96',
    'M131 46 C110 34 88 20 66 10', 'M131 70 C110 84 88 100 66 110',
    'M129 44 C96 30 56 18 18 14', 'M129 74 C98 90 62 104 26 106',
  ];
  const suckers = [[118, 46], [106, 43], [94, 39], [120, 55], [106, 54], [92, 53], [118, 66], [104, 67], [90, 69], [122, 78], [108, 84], [94, 90], [124, 42], [112, 37], [100, 33]];
  const geo = { x0: 150, x1: 212, top: 46, mid: 60, bot: 76 };
  return `
    <defs>${gradDef(uid, p)}<clipPath id="fc-${uid}"><path d="${body}"/></clipPath></defs>
    ${arms.map((d) => `<path d="${d}" fill="none" stroke="${p.finEdge}" stroke-width="6.4" stroke-linecap="round" opacity=".35"/>`).join('')}
    ${arms.map((d) => `<path d="${d}" fill="none" stroke="${p.body}" stroke-width="4" stroke-linecap="round"/>`).join('')}
    ${suckers.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="1.5" fill="${p.belly}" opacity=".95"/>`).join('')}
    <path d="M212 44 L236 28 L236 92 L212 76 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="${body}" fill="url(#fg-${uid})" stroke="${LINE}" stroke-width="1.8" stroke-opacity=".5" stroke-linejoin="round"/>
    <g clip-path="url(#fc-${uid})">
      ${patternLayer(p, geo, seed)}
      <path d="M150 50 C170 48 190 48 208 44" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".16"/>
      <path d="M150 68 C170 68 190 68 206 72" fill="none" stroke="${LINE}" stroke-width="1" opacity=".25"/>
      <path d="M150 60 L214 60" fill="none" stroke="${p.accent}" stroke-width="1" opacity=".3" stroke-dasharray="2 4"/>
    </g>
    <path d="M150 52 C170 52 190 52 204 48" fill="none" stroke="${LINE}" stroke-width="1.1" opacity=".3"/>
    ${eye(148, 60, 3.2)}`;
}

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
  const geo = { x0: 146, x1: 192, top: 24, mid: 46, bot: 68 };
  return `
    <defs>${gradDef(uid, p)}<clipPath id="fc-${uid}"><path d="${body}"/></clipPath></defs>
    ${arms.map((d) => `<path d="${d}" fill="none" stroke="${p.finEdge}" stroke-width="8.6" stroke-linecap="round" opacity=".35"/>`).join('')}
    ${arms.map((d) => `<path d="${d}" fill="none" stroke="${p.body}" stroke-width="6" stroke-linecap="round"/>`).join('')}
    ${suckers.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="1.7" fill="${p.belly}" opacity=".95"/>`).join('')}
    <path d="${body}" fill="url(#fg-${uid})" stroke="${LINE}" stroke-width="1.8" stroke-opacity=".5" stroke-linejoin="round"/>
    <g clip-path="url(#fc-${uid})">
      ${patternLayer(p, geo, seed)}
      <ellipse cx="162" cy="30" rx="20" ry="8" fill="#FFFFFF" opacity=".16"/>
    </g>
    <path d="M146 32 C154 26 168 24 180 28" fill="none" stroke="${LINE}" stroke-width="1.2" opacity=".35" stroke-linecap="round"/>
    <circle cx="156" cy="46" r="5" fill="#FFFFFF" stroke="${LINE}" stroke-width="1.1" stroke-opacity=".5"/><circle cx="156" cy="46" r="2.6" fill="#11181E"/>
    <circle cx="176" cy="48" r="5" fill="#FFFFFF" stroke="${LINE}" stroke-width="1.1" stroke-opacity=".5"/><circle cx="176" cy="48" r="2.6" fill="#11181E"/>`;
}

function drawCrab(p, uid, seed) {
  const body = 'M66 66 C66 46 92 34 120 34 C148 34 174 46 174 66 C174 82 152 92 120 92 C88 92 66 82 66 66 Z';
  const legsL = ['M72 74 L48 78 L34 92', 'M74 82 L54 90 L44 104', 'M86 88 L70 98 L64 110', 'M100 92 L92 102 L90 112'];
  const legsR = ['M168 74 L192 78 L206 92', 'M166 82 L186 90 L196 104', 'M154 88 L170 98 L176 110', 'M140 92 L148 102 L150 112'];
  const geo = { x0: 74, x1: 168, top: 42, mid: 66, bot: 88 };
  const legStroke = (list, w, col, extra = '') => list.map((d) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`).join('');
  return `
    <defs>${gradDef(uid, p)}<clipPath id="fc-${uid}"><path d="${body}"/></clipPath></defs>
    ${legStroke(legsL, 5, p.finEdge, 'opacity=".45"')}${legStroke(legsR, 5, p.finEdge, 'opacity=".45"')}
    ${legStroke(legsL, 3.2, p.fin)}${legStroke(legsR, 3.2, p.fin)}
    <path d="M68 56 C58 48 48 40 40 30" fill="none" stroke="${p.finEdge}" stroke-width="5.4" stroke-linecap="round" opacity=".5"/>
    <path d="M68 56 C58 48 48 40 40 30" fill="none" stroke="${p.fin}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M40 28 C32 16 18 14 8 22 C17 23 24 27 29 34 C22 34 15 32 10 28 C13 40 26 46 38 42 C44 40 46 32 40 28 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M172 56 C182 48 192 40 200 30" fill="none" stroke="${p.finEdge}" stroke-width="5.4" stroke-linecap="round" opacity=".5"/>
    <path d="M172 56 C182 48 192 40 200 30" fill="none" stroke="${p.fin}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M200 28 C208 16 222 14 232 22 C223 23 216 27 211 34 C218 34 225 32 230 28 C227 40 214 46 202 42 C196 40 194 32 200 28 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="${body}" fill="url(#fg-${uid})" stroke="${LINE}" stroke-width="1.8" stroke-opacity=".5" stroke-linejoin="round"/>
    <g clip-path="url(#fc-${uid})">
      ${patternLayer(p, geo, seed)}
      <ellipse cx="120" cy="46" rx="36" ry="10" fill="#FFFFFF" opacity=".16"/>
    </g>
    <path d="M84 66 C92 56 104 52 120 52 C136 52 148 56 156 66" fill="none" stroke="${LINE}" stroke-width="1.3" opacity=".4" stroke-linecap="round"/>
    <path d="M102 78 C110 84 130 84 138 78" fill="none" stroke="${LINE}" stroke-width="1.3" opacity=".4" stroke-linecap="round"/>
    <path d="M114 88 L114 95 M126 88 L126 95" stroke="${LINE}" stroke-width="1.4" opacity=".5" stroke-linecap="round"/>
    <path d="M104 36 C102 30 100 26 98 22" fill="none" stroke="${p.finEdge}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M136 36 C138 30 140 26 142 22" fill="none" stroke="${p.finEdge}" stroke-width="1.6" stroke-linecap="round"/>
    ${eye(98, 21, 2.8)}${eye(142, 21, 2.8)}`;
}

function drawCatfish(p, uid, seed) {
  const body = 'M12 64 C18 46 38 34 64 33 C90 32 114 42 140 48 C164 54 188 52 206 42 C220 34 232 46 228 60 C232 74 220 88 206 80 C188 70 164 68 140 74 C114 80 90 95 64 94 C38 93 18 82 12 64 Z';
  const geo = { x0: 48, x1: 200, top: 42, mid: 64, bot: 84 };
  const barbels = p.noBarbels ? '' : `
    <path d="M16 70 C26 82 32 96 30 106" fill="none" stroke="${p.finEdge}" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>
    <path d="M18 60 C10 48 8 36 12 26" fill="none" stroke="${p.finEdge}" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>
    <path d="M28 78 C36 90 38 100 36 108" fill="none" stroke="${p.finEdge}" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>`;
  return `
    <defs>${gradDef(uid, p)}<clipPath id="fc-${uid}"><path d="${body}"/></clipPath></defs>
    <path d="M96 38 C102 30 114 30 120 40 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M110 82 C134 84 158 76 180 66" fill="none" stroke="${p.fin}" stroke-width="5.5" stroke-linecap="round"/>
    <path d="${body}" fill="url(#fg-${uid})" stroke="${LINE}" stroke-width="1.8" stroke-opacity=".5" stroke-linejoin="round"/>
    <g clip-path="url(#fc-${uid})">
      ${patternLayer(p, geo, seed)}
      <path d="M40 44 C80 34 140 42 196 46" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity=".14"/>
      <path d="M58 64 C92 60 128 66 168 62 C190 60 208 58 222 54" fill="none" stroke="${p.accent}" stroke-width="1.5" opacity=".5"/>
    </g>
    <path d="M40 44 C48 56 48 72 42 84" fill="none" stroke="${LINE}" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>
    <path d="M12 66 C20 68 28 68 34 66" fill="none" stroke="${LINE}" stroke-width="2" opacity=".7" stroke-linecap="round"/>
    <path d="M78 64 C86 72 98 74 106 67 C98 62 88 59 78 64 Z" fill="${p.fin}" stroke="${p.finEdge}" stroke-width="1.3" stroke-linejoin="round"/>
    ${barbels}
    ${eye(34, 54, 3.2)}`;
}

/* ───────────────────────── 렌더 ───────────────────────── */

const SHAPES = {
  bream: drawBream,
  flat: drawFlat,
  fusiform: drawFusiform,
  rockfish: drawRockfish,
  elongate: drawElongate,
  small: drawSmall,
  cephalopod: drawCephalopod,
  octopus: drawOctopus,
  crab: drawCrab,
  catfish: drawCatfish,
};

const FALLBACK = 'fusiform';

export function renderSilhouette(key, slug) {
  const shapeKey = SHAPES[key] ? key : FALLBACK;
  const palette = (slug && PALETTES[slug]) || FALLBACK_BY_KEY[shapeKey];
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
