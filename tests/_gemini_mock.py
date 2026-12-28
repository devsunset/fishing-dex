"""테스트용 Gemini generateContent 목업 HTTP 서버 (같은 프로세스 스레드).

wrangler pages dev 를 `--binding GEMINI_API_BASE=http://127.0.0.1:<port>` 로 띄워
실제 identify.js 가 이 목업을 호출하게 한다. 테스트는 mock.mode 를 바꿔 응답을 제어한다.
"""
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

OK_TEXT = json.dumps({
    'detected_fish': True,
    'candidates': [
        {'species_id': 2, 'name_ko': '우럭', 'water_type': 'sea', 'confidence': 88,
         'reason': '등지느러미 가시와 검은 체측 무늬'},
        {'species_id': 1, 'name_ko': '광어', 'water_type': 'sea', 'confidence': 41,
         'reason': '납작한 몸과 한쪽으로 몰린 눈'},
        {'species_id': 9999, 'name_ko': '없는물고기', 'water_type': 'sea', 'confidence': 99,
         'reason': '도감에 없는 환각 id'},
    ],
    'not_in_dex_name': None,
}, ensure_ascii=False)


class GeminiMock:
    def __init__(self):
        self.mode = 'ok'
        self.requests = []
        self.models_seen = []
        self.busy_count = 0
        self.name_fix_id = None
        mock = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_POST(self):
                length = int(self.headers.get('content-length') or 0)
                raw = self.rfile.read(length) if length else b''
                try:
                    body = json.loads(raw.decode('utf-8'))
                except Exception:
                    body = None
                headers = {k.lower(): v for k, v in self.headers.items()}
                mock.requests.append({'path': self.path, 'headers': headers, 'body': body})
                model = ''
                if '/models/' in self.path:
                    model = self.path.split('/models/')[1].split(':')[0]
                mock.models_seen.append(model)
                status, payload = mock._respond(mock.mode)
                data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
                self.send_response(status)
                self.send_header('content-type', 'application/json; charset=utf-8')
                self.send_header('content-length', str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        self._srv = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.port = self._srv.server_address[1]
        self.base = f'http://127.0.0.1:{self.port}'
        self._thread = threading.Thread(target=self._srv.serve_forever, daemon=True)
        self._thread.start()

    def close(self):
        self._srv.shutdown()
        self._srv.server_close()

    @staticmethod
    def _wrap(text):
        return 200, {
            'candidates': [{
                'content': {'role': 'model', 'parts': [{'text': text}]},
                'finishReason': 'STOP',
            }],
            'usageMetadata': {'promptTokenCount': 1200, 'candidatesTokenCount': 120},
        }

    def _respond(self, mode):
        if mode == 'ok':
            return self._wrap(OK_TEXT)
        if mode == 'slow':
            time.sleep(1.4)
            return self._wrap(OK_TEXT)
        if mode == 'not_fish':
            return self._wrap(json.dumps({'detected_fish': False, 'candidates': [], 'not_in_dex_name': None}))
        if mode == 'not_in_dex':
            return self._wrap(json.dumps({
                'detected_fish': True, 'candidates': [], 'not_in_dex_name': '개복치',
            }, ensure_ascii=False))
        if mode == 'ok_with_extra':
            return self._wrap(json.dumps({
                'detected_fish': True,
                'candidates': [
                    {'species_id': 2, 'name_ko': '우럭', 'water_type': 'sea', 'confidence': 55,
                     'reason': '어두운 체색'},
                ],
                'not_in_dex_name': '개복치',
            }, ensure_ascii=False))
        if mode == 'name_fix':
            sp_id = self.name_fix_id or 9999
            return self._wrap(json.dumps({
                'detected_fish': True,
                'candidates': [
                    {'species_id': sp_id, 'name_ko': '고등어', 'water_type': 'sea', 'confidence': 77,
                     'reason': '등 쪽 푸른 줄무늬'},
                    {'species_id': 1, 'name_ko': '광어', 'water_type': 'fresh', 'confidence': 250,
                     'reason': 'x' * 300},
                ],
                'not_in_dex_name': '우럭',
            }, ensure_ascii=False))
        if mode == 'quota':
            return 429, {'error': {'code': 429, 'status': 'RESOURCE_EXHAUSTED',
                                   'message': 'Quota exceeded. key=SHOULD-NOT-LEAK'}}
        if mode == 'busy':
            return 503, {'error': {'code': 503, 'status': 'UNAVAILABLE',
                                   'message': 'This model is currently experiencing high demand.'}}
        if mode == 'busy_once':
            self.busy_count += 1
            if self.busy_count == 1:
                return 503, {'error': {'code': 503, 'status': 'UNAVAILABLE', 'message': 'high demand'}}
            return self._wrap(OK_TEXT)
        if mode == 'error':
            return 500, {'error': {'code': 500, 'status': 'INTERNAL',
                                   'message': 'backend exploded; api key=SHOULD-NOT-LEAK'}}
        if mode == 'auth_error':
            return 400, {'error': {'code': 400, 'status': 'INVALID_ARGUMENT',
                                   'message': 'API key not valid: SHOULD-NOT-LEAK'}}
        if mode == 'blocked':
            return 200, {'candidates': [{'finishReason': 'SAFETY', 'content': {'parts': []}}],
                         'promptFeedback': {'blockReason': 'OTHER'}}
        if mode == 'bad_json':
            return self._wrap('이건 JSON 이 아닙니다')
        if mode == 'fenced_json':
            return self._wrap('```json\n' + OK_TEXT + '\n```')
        if mode == 'exclude_retry':
            # '다시 판별' 목업 — 제외된 우럭(2)·광어(1)을 섞어 보내도 서버가 걸러 새 후보 불락(3)만 남겨야 한다
            return self._wrap(json.dumps({
                'detected_fish': True,
                'candidates': [
                    {'species_id': 2, 'name_ko': '우럭', 'water_type': 'sea', 'confidence': 70,
                     'reason': '제외한 후보 1'},
                    {'species_id': 1, 'name_ko': '광어', 'water_type': 'sea', 'confidence': 55,
                     'reason': '제외한 후보 2'},
                    {'species_id': 3, 'name_ko': '불락', 'water_type': 'sea', 'confidence': 48,
                     'reason': '겨울 밤 방파제 집어등 아래'},
                ],
                'not_in_dex_name': None,
            }, ensure_ascii=False))
        if mode == 'exclude_all':
            # 제외 대상만 응답 — 서버 후처리 필터 후 후보 0개
            return self._wrap(json.dumps({
                'detected_fish': True,
                'candidates': [
                    {'species_id': 2, 'name_ko': '우럭', 'water_type': 'sea', 'confidence': 80,
                     'reason': '제외 대상'},
                    {'species_id': 1, 'name_ko': '광어', 'water_type': 'sea', 'confidence': 60,
                     'reason': '제외 대상'},
                ],
                'not_in_dex_name': None,
            }, ensure_ascii=False))
        return self._wrap(OK_TEXT)
