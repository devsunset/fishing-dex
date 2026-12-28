"""fishing-dex 테스트용 로컬 wrangler pages dev 실행 헬퍼."""
import os
import shutil
import signal
import subprocess
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOG_PATH = Path('/tmp/fishing-dex-dev.log')


def find_node():
    cands = [
        os.environ.get('NODE_BIN'),
        shutil.which('node'),
        '/workspace/.local/lib/python3.12/site-packages/playwright/driver/node',
        '/usr/local/bin/node',
        '/usr/bin/node',
    ]
    for c in cands:
        if c and Path(c).exists():
            return c
    raise RuntimeError('node 실행 파일을 찾지 못했습니다. NODE_BIN 환경변수로 지정하세요.')


def find_wrangler():
    cands = [
        os.environ.get('WRANGLER_BIN'),
        shutil.which('wrangler'),
        '/workspace/.npm/_npx/c943b712072b77c4/node_modules/.bin/wrangler',
    ]
    for c in cands:
        if c and Path(c).exists():
            return c
    raise RuntimeError('wrangler 실행 파일을 찾지 못했습니다. WRANGLER_BIN 환경변수로 지정하세요.')


def base_env():
    env = os.environ.copy()
    node = find_node()
    wr = find_wrangler()
    env['PATH'] = f"{Path(wr).parent}:{Path(node).parent}:{env.get('PATH', '')}"
    env['WRANGLER_SEND_METRICS'] = 'false'
    env['CI'] = '1'
    return env


def reset_db():
    state = ROOT / '.wrangler' / 'state'
    if state.exists():
        shutil.rmtree(state)
    r = subprocess.run(
        [find_wrangler(), 'd1', 'migrations', 'apply', 'fishing-dex-db', '--local'],
        cwd=ROOT, env=base_env(), capture_output=True, text=True, timeout=120,
    )
    if r.returncode != 0:
        raise RuntimeError('D1 migration failed:\n' + (r.stdout or '')[-1500:] + (r.stderr or '')[-1500:])


def ensure_migrated():
    """state 가 없을 때만 마이그레이션 적용."""
    state = ROOT / '.wrangler' / 'state'
    if not state.exists():
        reset_db()


class DevServer:
    def __init__(self, port=8788, bindings=None):
        self.port = port
        self.base = f'http://127.0.0.1:{port}'
        self.bindings = dict(bindings or {})
        self.proc = None
        self.log = None

    def __enter__(self):
        self.log = open(LOG_PATH, 'w')
        cmd = [find_wrangler(), 'pages', 'dev', 'public', '--ip', '127.0.0.1', '--port', str(self.port)]
        for k, v in self.bindings.items():
            cmd += ['--binding', f'{k}={v}']
        self.proc = subprocess.Popen(
            cmd,
            cwd=ROOT, env=base_env(), stdout=self.log, stderr=subprocess.STDOUT,
            start_new_session=True,
        )
        deadline = time.time() + 50
        while time.time() < deadline:
            if self.proc.poll() is not None:
                raise RuntimeError('wrangler pages dev exited early:\n' + LOG_PATH.read_text()[-2000:])
            try:
                with urllib.request.urlopen(f'{self.base}/api/health', timeout=1) as r:
                    if r.status == 200:
                        return self
            except Exception:
                time.sleep(0.4)
        raise RuntimeError('wrangler pages dev 가 준비되지 않았습니다:\n' + LOG_PATH.read_text()[-2000:])

    def __exit__(self, *exc):
        if self.proc:
            try:
                os.killpg(os.getpgid(self.proc.pid), signal.SIGTERM)
            except Exception:
                pass
            try:
                self.proc.wait(timeout=5)
            except Exception:
                try:
                    os.killpg(os.getpgid(self.proc.pid), signal.SIGKILL)
                except Exception:
                    pass
        if self.log:
            self.log.close()
        return False
