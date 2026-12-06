// 메타 달소아청소년과 - 정적 파일 + 멀티플레이(WebSocket) 서버
const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
// public 폴더가 있으면 거기서, 없으면(파일을 폴더 없이 올린 경우) 이 폴더에서 화면 파일을 서빙
const PUB = path.join(__dirname, 'public');
const ROOT = fs.existsSync(PUB) ? PUB : __dirname;
const DENY = new Set(['scores.json', 'staff.json', 'settings.json', 'stats.html', 'server.js', 'package.json', 'package-lock.json', 'readme.txt', 'readme.md']);
const MAX_PLAYERS = 50;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.ico': 'image/x-icon'
};

// ---------- 닉네임 필터 / 말풍선 허용 문구 ----------
// 아이들이 쓰는 서비스라서 욕설·전화번호가 들어간 이름은 서버에서도 막습니다. (public/index.html 의 BADW 와 같은 목록)
const BADW = ['시발', '씨발', '씹', 'ㅅㅂ', 'ㅆㅂ', '병신', 'ㅂㅅ', '개새', '새끼', '좆', 'ㅈㄴ', '지랄', 'ㅈㄹ', '느금', '니미', '섹스', '야동', '자지', '보지', '걸레', '창녀', 'fuck', 'shit', 'bitch', 'sex', 'porn', 'dick', 'pussy', 'nigg'];
const badName = s => {
  const raw = String(s), t = raw.toLowerCase().replace(/[\s._\-~!@#$%^&*()+=\[\]{}|\\:;"'<>,?\/0-9]/g, '');
  return BADW.some(w => t.includes(w)) || /\d{7,}/.test(raw.replace(/[\s-]/g, ''));
};
const safeN = n => badName(n) ? '친구' : n;
// 말풍선은 앱이 정해 둔 문구만 다른 사람에게 전달합니다 (조작된 클라이언트가 임의 글을 보내는 것을 막음)
const normS = s => String(s).replace(/[\uFE0F\u200D\s]/g, '');
// 달이가 터치받았을 때 하는 말 (index.html 의 NL 과 같은 문장)
const NPC_TALK = ["안녕 반가워! 여기 너무 재밌는 것 같아 😊", "나는 달이야! 병원을 구경하는 중이야 🌙", "오늘은 어디부터 가 볼까? 🤔", "같이 돌아다니면 더 재밌을 것 같아!", "여기 친구들이 다 친절해서 좋아 💕", "구석구석 다녀 보면 신기한 게 많아 👀", "😊 버튼을 누르면 인사랑 박수를 할 수 있어! 나도 따라 할게 👋", "🎨 꾸미기에서 모자를 바꿔 봤어? 난 고양이 귀가 좋아 😺", "미션 점수를 모으면 새 모습이 열린대 🎯", "내 머리 위 이름표를 누르면 이름을 바꿀 수 있어 ✏️", "아래 버튼 줄은 옆으로 밀면 더 있어 ›", "매일 미션을 다 하면 보너스 점수를 준대 ⭐", "눈사람 게임 좀 복잡한 것 같아. 나쁜 음식은 터치해서 튕겨 내야 해 🍬", "크리스마스엔 아기 눈사람이 파티에 초대해 줘 ⛄", "접수 선생님 너무 멋져! 😎", "접수 선생님은 언제나 웃으면서 반겨 주셔 😊", "여기서 접수하면 진료받으러 가는 거야!", "접수 선생님 뒤 게시판에 소식이 붙어 있어 📋", "게시판에 진료 시간이 적혀 있어 📋", "목요일이랑 일요일은 병원이 쉬는 날이래!", "전화로 예약하고 오면 기다리는 시간이 짧대 📞", "여기 대기실 의자가 푹신푹신해서 너무 좋아 😌", "의자에 앉아서 기다리는 시간도 안 지루해!", "이 의자에 앉으면 괜히 기분이 좋아져 ✨", "카페 대기실은 조용하고 아늑해서 좋아 ☕", "여기 앉아 있으면 시간 가는 줄 몰라~", "카페 의자는 등받이가 있어서 편해 😴", "이 책은 달님 이야기가 나와서 좋아 🌙", "책을 읽으면 마음이 차분해져 📚", "계단 옆 책꽂이에 책이 엄청 많아!", "의사 선생님이 청진기를 대면 하나도 안 무서워 🩺", "의사 선생님 목소리가 다정해서 좋아 😊", "진료받고 나면 \"아주 건강해요!\" 하셔서 뿌듯해 👍", "주사 하나도 안 아프지 않았어? 💉", "난 주사 맞을 때 눈 질끈 감고 참았어 💪", "주사 선생님이 칭찬해 주면 기분 최고야 ⭐", "핑크 주사 선생님께 말을 걸면 주사 놓기 게임을 할 수 있어! 💉", "주사 놓기 게임은 혈관이 또렷할 때 눌러야 해 👀", "엑스레이 찍을 땐 숨을 크게 들이쉬어야 해 🫁", "찰칵 소리가 나면 사진이 찍힌 거야 📸", "수액방 침대에 누우면 잠이 솔솔 와 😴", "수액이 똑똑 떨어지는 소리가 신기해 💧", "간식장에 맛있는 게 한가득이야 🍪", "간식을 먹으면 힘이 번쩍 나!", "난 간식 중에 쿠키가 제일 좋아 🍪", "벤치에 앉으면 산책을 할 수 있더라! 🚶", "산책 게임은 노래 박자에 맞춰 타일 위에 착지해야 해 🎶", "이 벤치에 앉아 있으면 바람이 시원해 🍃", "오른쪽 벤치에 줄넘기 줄이 놓여 있어! 🪢", "줄넘기 게임 해봤어? 5단계는 너무 어렵더라 😵", "줄넘기를 하면 키가 쑥쑥 크는 느낌이야 🌱", "나무 아래에서 도토리를 주울 수 있어 🌰", "도토리를 들고 있으면 다람쥐가 다가와 🐿️", "다람쥐에게 도토리를 주면 정말 좋아해!", "풀숲에서 풀을 뽑아서 토끼에게 줘 봐 🐰", "토끼는 풀을 정말 좋아해 🌿", "풀을 들고 가만히 있으면 토끼가 와서 먹어!", "동물들은 가까이 가면 도망가 😅", "동물이 구석에 몰리면 꼭 안아 줄 수 있대 🥰", "토끼 머리띠를 하면 토끼가 덜 도망가더라 🐰"];
const SAY = new Set([
  '안녕하세요~! 👋', '폭신폭신~ 😌', '후~ 두근두근', '으앗... 따끔! 😣', '책을 펼쳐볼까~ 📖',
  '옛날 옛적, 하늘에 작은 달님이 살았어요 🌙', '달님은 아픈 친구들을 따뜻하게 안아 주었어요', '그래서 아이들은 금방 씩씩해졌답니다 ⭐', '재미있다! 또 읽고 싶어요 📚',
  '침대에 누워볼까~ 🛏️', '수액이 똑똑 들어가요 💧', '편안하다~ 😌', '수액 끝! 다 나았어요 🌟', '아늑하다~ ☕',
  '우와, 간식이다! 🍪', '냠냠~ 맛있다 😋', '안녕! 👋', '감사합니다 🙇', '야호! 🎉', '짝짝짝짝! 👏',
  '도토리를 주워 볼까~ 🌰', '풀을 뽑아 볼까~ 🌿', '꼭 안았어요 💕', '토끼야, 풀 먹어~ 🌿', '다람쥐야, 도토리 먹어~ 🌰',
  '병원엔 풀을 못 가져가요! 떨어뜨렸어요 🌿', '병원엔 도토리를 못 가져가요! 떨어뜨렸어요 🌰',
  '바람이 시원해~ 🍃', '산책하고 싶다~ 🚶', '조금 더 쉬었다 갈래~ 😌', '줄넘기 줄이다! 🪢', '다음에 할게요~ 👋', '다음에 갈게~ 👋', '이 게임은 지금 쉬는 중이에요 💤'
].concat(['도토리는 내려놓고 ', '풀은 내려놓고 ', ''].flatMap(a => ['풀을 뽑았어요 🌿 토끼에게 가 볼까?', '도토리를 주웠어요 🌰 다람쥐에게 가 볼까?'].map(b => a + b))).concat(NPC_TALK).map(normS));

const server = http.createServer(async (req, res) => {
  if ((req.url || '').startsWith('/admin/stats')) {          // 통계 대시보드 (STAFF_PIN 필요)
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    let pin = '';
    try { pin = new URL(req.url, 'http://x').searchParams.get('pin') || ''; } catch {}
    if (!checkPin(ip, pin)) { res.writeHead(403); return res.end('forbidden'); }
    if ((req.url || '').startsWith('/admin/stats.json')) {
      try { return jsonRes(res, 200, KV ? { ...(await statsData()), diag: stDiag() } : { error: 'nokv' }); }
      catch (e) { console.error('통계 읽기 실패:', e.message); return jsonRes(res, 500, { error: 'fail' }); }
    }
    const f = [path.join(__dirname, 'stats.html'), path.join(PUB, 'stats.html')].find(x => fs.existsSync(x));
    if (!f) { res.writeHead(404); return res.end('stats.html 파일을 server.js 옆에 넣어 주세요'); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(fs.readFileSync(f));
  }
  if ((req.url || '').startsWith('/admin/log')) {            // 접속 로그 보기 (STAFF_PIN 필요)
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    let pin = '', fu = '', fm = '', fg = '';
    try { const q = new URL(req.url, 'http://x').searchParams; pin = q.get('pin') || ''; fu = q.get('u') || ''; fm = q.get('m') || ''; fg = q.get('g') || ''; } catch {}
    if (!checkPin(ip, pin)) { res.writeHead(403); return res.end('forbidden'); }
    try {
      const rows = KV ? await kvCmd(['LRANGE', LOG_KEY, 0, 199]) : [];
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(rows && rows.length ? fmtLog(rows, { u: fu, m: fm, g: fg }, pin) : '기록 없음 (Upstash 미사용이면 Render Logs 탭에서 확인)');
    } catch (e) { res.writeHead(500); return res.end('error'); }
  }
  if ((req.url || '').startsWith('/api/game-score')) return gameApi(req, res);
  let p;
  try { p = decodeURIComponent((req.url || '/').split('?')[0]); }
  catch { res.writeHead(400); return res.end('bad request'); }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end('forbidden'); }
  const rel = path.relative(ROOT, file).split(path.sep);
  if (rel.some(x => x.startsWith('.') || x === 'node_modules') || DENY.has(path.basename(file).toLowerCase())) { res.writeHead(404); return res.end('not found'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    let type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    if (/euckr/i.test(path.basename(file))) type = 'text/html; charset=euc-kr';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': /\.html$|^sw\.js$/i.test(path.basename(file)) ? 'no-cache' : 'public, max-age=86400' });
    res.end(data);
  });
});

// ---------- 외부 저장소 (Upstash Redis) ----------
// Render 무료 서버는 재시작/재배포 때 파일이 사라지므로, 환경변수가 있으면 Upstash에 저장합니다.
// 환경변수(UPSTASH_URL, UPSTASH_TOKEN)가 없으면 예전처럼 파일(staff.json, scores.json)에 저장합니다.
const UP_URL = (process.env.UPSTASH_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
const UP_TOK = process.env.UPSTASH_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const KV = !!(UP_URL && UP_TOK);
const KV_STAFF = 'dalkids:staff', KV_SCORES = 'dalkids:scores';
async function kvCmd(cmd) {
  const r = await fetch(UP_URL, {
    method: 'POST', headers: { Authorization: 'Bearer ' + UP_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd), signal: AbortSignal.timeout(8000)
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || 'HTTP ' + r.status);
  return j.result;
}
async function kvLoad(key) {                       // 없으면 null, 오류면 throw
  const v = await kvCmd(['GET', key]);
  return v ? JSON.parse(v) : null;
}
const kvSave = (key, obj) => kvCmd(['SET', key, JSON.stringify(obj)]);

// ---------- 접속/퇴장/미션 로그 (최근 500건, IP는 저장하지 않음) ----------
const LOG_KEY = 'dalkids:log';
function logEv(e, d) {
  const line = JSON.stringify({ t: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19).replace('T', ' '), e, ...d });
  console.log(line);                                   // Render Logs 탭에도 남김
  if (KV) fetch(UP_URL + '/pipeline', {
    method: 'POST', headers: { Authorization: 'Bearer ' + UP_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify([['LPUSH', LOG_KEY, line], ['LTRIM', LOG_KEY, 0, 499]]), signal: AbortSignal.timeout(8000)
  }).catch(() => {});
}

// ---------- /admin/log 를 읽기 쉽게 정리 ----------
const GN = { snowman: '눈사람', tilehop: '타일홉', injection: '주사놓기', jumprope: '줄넘기' };
const MN = { recep: '접수하기', news: '소식보기', sit: '의자에 앉기', steth: '진료받기', shot: '주사맞기', snack: '간식먹기', cafe: '카페대기실', read: '책읽기', xray: '엑스레이', iv: '수액', rabbit: '토끼 먹이', squirrel: '다람쥐 먹이', hug: '동물 안기' };
const hx = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// f = { u: 기기코드, m: 미션id, g: 게임id } 중 하나로 걸러서 보기
function fmtLog(rows, f, pin) {
  f = f || {};
  const lk = (q, label) => '<a href="' + hx('?pin=' + encodeURIComponent(pin) + q) + '">' + hx(label) + '</a>';
  const ev = rows.map(r => { try { return JSON.parse(r); } catch { return null; } }).filter(Boolean).reverse();   // 오래된 것부터 처리
  const open = new Map(), out = [], users = new Set(), names = {};
  let joins = 0;
  const ms = t => Date.parse(String(t).replace(' ', 'T') + '+09:00');
  for (const e of ev) {
    const hasU = e.u && e.u !== '-';
    if (hasU && e.n) names[e.u] = e.n;
    const who = (hasU ? lk('&u=' + encodeURIComponent(e.u), e.n || '?') + ' (' + hx(e.u) + ')' : hx(e.n || '?'));
    let msg;
    if (e.e === '접속') {
      joins++; if (hasU) users.add(e.u); open.set(e.id + '|' + e.u, ms(e.t));
      msg = '🟢 들어옴  ' + who + '  · 현재 ' + hx(e.인원) + '명';
    } else if (e.e === '퇴장') {
      const k = e.id + '|' + e.u, s = open.get(k); let d = '';
      if (s != null) { const m = Math.round((ms(e.t) - s) / 60000); d = '  · ' + (m < 1 ? '1분 미만' : m + '분') + ' 머묾'; open.delete(k); }
      msg = '⚪ 나감    ' + who + d;
    } else if (e.e === '미션') msg = '⭐ 미션    ' + who + '  · ' + lk('&m=' + encodeURIComponent(e.m), MN[e.m] || e.m);
    else if (e.e === '게임시작') msg = '▶️ 게임시작 ' + who + '  · ' + lk('&g=' + encodeURIComponent(e.g), GN[e.g] || e.g);
    else if (e.e === '게임') msg = '🎮 게임끝  ' + who + '  · ' + lk('&g=' + encodeURIComponent(e.g), GN[e.g] || e.g) + ' ' + hx(e.s) + '점';
    else msg = '•  ' + hx(e.e) + '  ' + hx(JSON.stringify(e));
    out.push({ day: e.t.slice(5, 10), html: hx(e.t.slice(11, 16)) + '  ' + msg, u: e.u, m: e.m, g: e.g });
  }
  const keep = o => (!f.u || o.u === f.u) && (!f.m || o.m === f.m) && (!f.g || o.g === f.g);
  const shown = out.filter(keep).reverse();
  const lines = [];
  lines.push('<a href="' + hx('/admin/stats?pin=' + encodeURIComponent(pin)) + '">📊 통계 대시보드 보기</a>');
  lines.push('최근 ' + ev.length + '건 · 접속 ' + joins + '회 · 서로 다른 기기 ' + users.size + '대 (최신이 위)');
  if (f.u || f.m || f.g) {
    const what = f.u ? '👤 ' + (names[f.u] || '') + ' (' + f.u + ')' : f.m ? '⭐ ' + (MN[f.m] || f.m) : '🎮 ' + (GN[f.g] || f.g);
    lines.push('<b>' + hx(what) + '</b> 기록만 보는 중 · ' + shown.length + '건 · ' + lk('', '← 전체 보기'));
  }
  lines.push('');
  let day = '';
  for (const o of shown) { if (o.day !== day) { day = o.day; lines.push('── ' + hx(day) + ' ──'); } lines.push(o.html); }
  if (!shown.length) lines.push('해당하는 기록이 없어요');
  return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>접속 기록</title>'
    + '<style>:root{color-scheme:light dark}body{font:15px/1.9 -apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;padding:14px;max-width:780px;margin:0 auto;white-space:pre-wrap;word-break:break-all}a{color:#d6336c;text-decoration:none}a:hover{text-decoration:underline}</style></head><body>'
    + lines.join('\n') + '</body></html>';
}

// ---------- 선생님 이름표 (모든 접속자에게 공유) ----------
const STAFF_FILE = path.join(__dirname, 'staff.json');
const STAFF_DEF = { doc: '의사선생님', man: '접수선생님', nu1: '주사선생님민트', nu2: '주사선생님핑크', rad: '방사선선생님' };
// PIN은 코드에 적지 않고 Render 환경변수 STAFF_PIN 에만 둡니다. 없으면 이름표 변경 기능이 잠깁니다.
const STAFF_PIN = String(process.env.STAFF_PIN || '').trim();
if (!STAFF_PIN) console.warn('STAFF_PIN 환경변수가 없어 선생님 이름표 변경이 잠겨 있습니다.');
const sha = v => crypto.createHash('sha256').update(String(v)).digest();
const PIN_HASH = sha(STAFF_PIN);
const pinFails = new Map();                       // IP -> { n: 틀린 횟수, until: 잠금 해제 시각 }
const PIN_MAX = 5, PIN_LOCK_MS = 10 * 60 * 1000;
function checkPin(ip, pin) {
  if (!STAFF_PIN || typeof pin !== 'string' || pin.length > 32) return false;
  const f = pinFails.get(ip) || { n: 0, until: 0 };
  if (f.until > Date.now()) return false;          // 잠금 중에는 맞아도 거절
  if (crypto.timingSafeEqual(sha(pin), PIN_HASH)) { pinFails.delete(ip); return true; }
  if (++f.n >= PIN_MAX) { f.n = 0; f.until = Date.now() + PIN_LOCK_MS; }
  pinFails.set(ip, f);
  return false;
}
setInterval(() => { const t = Date.now(); for (const [k, f] of pinFails) if (f.until < t && f.n === 0) pinFails.delete(k); }, 600000);
const staff = {};
for (const k in STAFF_DEF) staff[k] = { on: false, name: STAFF_DEF[k] };
function applyStaff(saved) {
  for (const k in STAFF_DEF) if (saved && saved[k]) staff[k] = { on: !!saved[k].on, name: String(saved[k].name || STAFF_DEF[k]).slice(0, 24) };
}
try { applyStaff(JSON.parse(fs.readFileSync(STAFF_FILE, 'utf8'))); } catch {}
let staffTimer = null, staffDirty = false;
function writeStaff() {
  staffDirty = false;
  if (KV) return kvSave(KV_STAFF, staff).catch(e => { staffDirty = true; console.error('staff 저장 실패:', e.message); });
  fs.writeFile(STAFF_FILE, JSON.stringify(staff), () => {}); return Promise.resolve();
}
function saveStaff() { staffDirty = true; clearTimeout(staffTimer); staffTimer = setTimeout(writeStaff, 300); }

// ---------- 설정 (뷰: 기본/크리스마스 …, 모든 접속자에게 공유) ----------
const SET_FILE = path.join(__dirname, 'settings.json'), KV_SET = 'dalkids:settings';
const VIEWS = ['none', 'xmas'];                    // 새 뷰를 만들면 여기와 index.html 의 VIEWS 에 추가
const settings = { view: 'none', games: {} };      // games: { 게임id: true/false } 켜기/끄기 (기본 켜짐)
function applySettings(s) {
  if (s && VIEWS.includes(s.view)) settings.view = s.view;
  if (s && s.games && typeof s.games === 'object') for (const k in s.games) if (/^[a-z0-9]{1,20}$/.test(k) && typeof s.games[k] === 'boolean') settings.games[k] = s.games[k];
}
try { applySettings(JSON.parse(fs.readFileSync(SET_FILE, 'utf8'))); } catch {}
let setTimer = null, setDirty = false;
function writeSettings() {
  setDirty = false;
  if (KV) return kvSave(KV_SET, settings).catch(e => { setDirty = true; console.error('settings 저장 실패:', e.message); });
  fs.writeFile(SET_FILE, JSON.stringify(settings), () => {}); return Promise.resolve();
}
function saveSettings() { setDirty = true; clearTimeout(setTimer); setTimer = setTimeout(writeSettings, 300); }

// ---------- 미션 점수 (접속자별 누적, scores.json 에 저장) ----------
const SCORE_FILE = path.join(__dirname, 'scores.json');
const MS_D = ['recep', 'news', 'sit', 'steth', 'shot', 'snack', 'cafe', 'read'];
const MS_W = ['xray', 'iv', 'rabbit', 'squirrel', 'hug'];
const PTS = { d: 10, w: 15 }, BONUS = { d: 10, w: 20 };
const kst = () => new Date(Date.now() + 9 * 3600e3);
const dKey = () => { const d = kst(); return d.getUTCFullYear() + '-' + (d.getUTCMonth() + 1) + '-' + d.getUTCDate(); };
const wKey = () => { const d = kst(); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.getUTCFullYear() + '-' + (d.getUTCMonth() + 1) + '-' + d.getUTCDate(); };
let scores = {};
try { scores = JSON.parse(fs.readFileSync(SCORE_FILE, 'utf8')) || {}; } catch {}
let scoreTimer = null, scoresDirty = false;
function writeScores() {
  scoresDirty = false; scoreTimer = null;
  if (KV) return kvSave(KV_SCORES, scores).catch(e => { scoresDirty = true; console.error('scores 저장 실패:', e.message); });
  fs.writeFile(SCORE_FILE, JSON.stringify(scores), () => {}); return Promise.resolve();
}
// Upstash 사용 시 15초에 한 번만 저장(무료 명령 수 절약), 파일 저장 시 0.5초
function saveScores() { scoresDirty = true; if (scoreTimer) return; scoreTimer = setTimeout(writeScores, KV ? 15000 : 500); }
const uidOf = cid => crypto.createHash('sha1').update(cid).digest('hex').slice(0, 8);
function recOf(cid, name) {
  const r = scores[cid] || (scores[cid] = { n: name || '친구', total: 0, dk: '', wk: '', d: [], w: [], bd: false, bw: false, t: Date.now() });
  if (r.dk !== dKey()) { r.dk = dKey(); r.d = []; r.bd = false; }
  if (r.wk !== wKey()) { r.wk = wKey(); r.w = []; r.bw = false; }
  if (name) r.n = name;
  return r;
}
function award(cid, id, name) {
  const r = recOf(cid, name);
  for (const [c, list] of [['d', MS_D], ['w', MS_W]]) {
    if (!list.includes(id) || r[c].includes(id)) continue;
    r[c].push(id); r.total += PTS[c]; r.t = Date.now();
    if (r[c].length === list.length) { const b = c === 'd' ? 'bd' : 'bw'; if (!r[b]) { r[b] = true; r.total += BONUS[c]; } }
    saveScores();
  }
  return r;
}
function sendMs(ws) {
  if (!ws.cid) return;
  const r = recOf(ws.cid);
  send(ws, { t: 'ms', d: r.d, w: r.w, total: r.total, bd: r.bd, bw: r.bw, u: uidOf(ws.cid) });
}
let lbTimer = null;
function scheduleLb() { if (lbTimer) return; lbTimer = setTimeout(() => { lbTimer = null; broadcastLb(); }, 600); }
function broadcastLb() {
  const top = Object.entries(scores).filter(([, r]) => r.total > 0)
    .sort((a, b) => b[1].total - a[1].total || a[1].t - b[1].t).slice(0, 10).map(([c, r]) => [uidOf(c), safeN(r.n), r.total]);
  const on = [];
  for (const c of wss.clients) {
    const p = c.pid && players.get(c.pid);
    if (p && p.seen) on.push([p.id, c.cid ? uidOf(c.cid) : '', p.n, c.cid && scores[c.cid] ? scores[c.cid].total : 0]);
  }
  on.sort((a, b) => b[3] - a[3]);
  broadcast({ t: 'lb', top, on });
}
setInterval(() => { if (wss.clients.size) broadcastLb(); }, 5000);

// ---------- 게임 점수 (눈사람 게임 등) ----------
// 새 게임은 여기에 한 줄 추가하면 켜기/끄기도 자동 지원. cool: 같은 사람이 다시 제출할 수 있는 최소 간격(초)
const GAMES = { snowman: { min: -500, max: 5000, cool: 240 }, tilehop: { min: 0, max: 5000, cool: 60 }, injection: { min: 0, max: 300, cool: 60 }, jumprope: { min: 0, max: 1200, cool: 60 } };
const jsonRes = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
function gameApi(req, res) {
  if (req.method === 'GET') {
    let q; try { q = new URL(req.url, 'http://x').searchParams; } catch { return jsonRes(res, 400, { error: 'url' }); }
    const game = q.get('game'), cid = q.get('cid') || '';
    if (!GAMES[game]) return jsonRes(res, 400, { error: 'game' });
    const all = Object.entries(scores).filter(([, r]) => r.g && r.g[game] && r.g[game].best !== null)
      .map(([c, r]) => [c, r.g[game].best, safeN(r.n), r.g[game].t]).sort((a, b) => b[1] - a[1] || a[3] - b[3]);
    const i = all.findIndex(a => a[0] === cid);
    return jsonRes(res, 200, { top: all.slice(0, 10).map(a => ({ name: a[2], score: a[1] })), best: i >= 0 ? all[i][1] : null, rank: i >= 0 ? i + 1 : null });
  }
  if (req.method !== 'POST') return jsonRes(res, 405, {});
  let body = '';
  req.on('data', d => { body += d; if (body.length > 1024) req.destroy(); });
  req.on('end', () => {
    let m; try { m = JSON.parse(body); } catch { return jsonRes(res, 400, { error: 'json' }); }
    if (!m || typeof m !== 'object') return jsonRes(res, 400, { error: 'json' });
    const G = GAMES[m.game], sc = Math.round(Number(m.score));
    if (!G || typeof m.cid !== 'string' || !/^[A-Za-z0-9]{8,40}$/.test(m.cid) || !Object.hasOwn(scores, m.cid) || !Number.isFinite(sc) || sc < G.min || sc > G.max) return jsonRes(res, 400, { error: 'bad' });
    const r = scores[m.cid], g = (r.g = r.g || {}), s = (g[m.game] = g[m.game] || { best: null, t: 0, last: 0, plays: 0 });
    if (Date.now() - s.last < G.cool * 1000) return jsonRes(res, 429, { error: 'too fast' });
    s.last = Date.now(); s.plays++;
    if (s.best === null || sc > s.best) { s.best = sc; s.t = Date.now(); }
    saveScores(); logEv('게임', { u: uidOf(m.cid), n: r.n, g: m.game, s: sc }); stEv('gend'); stDay('ge:' + m.game); stDay('gsc:' + m.game, sc);
    jsonRes(res, 200, { ok: 1, best: s.best });
  });
  req.on('error', () => {});
}

// ---------- 통계 (5분·시간·일·주·월 집계를 Upstash 에 누적) ----------
// 접속/미션/게임이 일어날 때마다 메모리에 카운트만 올리고, 1분에 한 번 묶어서 저장해요 (Upstash 명령 수 절약).
const ST_DAY = 'dalkids:st:day', ST_DOW = 'dalkids:st:dow', ST_HLL = 'dalkids:st:u:';
const stT = dk => 'dalkids:st:t:' + dk;                         // 하루치 시간별·5분별 (35일 뒤 자동 삭제)
const pad2 = n => String(n).padStart(2, '0');
function kp(t) {                                                // 한국 시간 기준 날짜 조각
  const d = new Date((t || Date.now()) + 9 * 3600e3), mon = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400e3);
  const ds = x => x.getUTCFullYear() + '-' + pad2(x.getUTCMonth() + 1) + '-' + pad2(x.getUTCDate());
  const h = pad2(d.getUTCHours());
  return { day: ds(d), dk: ds(d).replace(/-/g, ''), mon: ds(mon), mo: ds(d).slice(0, 7), h, m5: h + pad2(Math.floor(d.getUTCMinutes() / 5) * 5), dow: (d.getUTCDay() + 6) % 7 };
}
const stPend = new Map(), stHll = new Map(), stPeak = new Map(), stSeen = new Set();
function stInc(hash, f, n) { let m = stPend.get(hash); if (!m) stPend.set(hash, m = new Map()); m.set(f, (m.get(f) || 0) + n); }
function stEv(metric, n = 1) {
  if (!KV) return; const p = kp();
  stInc(ST_DAY, p.day + '|' + metric, n); stInc(stT(p.dk), 'h' + p.h + '|' + metric, n); stInc(stT(p.dk), 'm' + p.m5 + '|' + metric, n);
  if (metric === 'join') stInc(ST_DOW, p.dow + '-' + p.h, 1);
}
const stDay = (f, n = 1) => { if (KV) stInc(ST_DAY, kp().day + '|' + f, n); };
function stUniq(uid) {                                          // 방문자 수(중복 없이): 하루·주·월·전체
  if (!KV) return; const p = kp(); if (stSeen.size > 5000) stSeen.clear();
  for (const k of ['d:' + p.day, 'w:' + p.mon, 'm:' + p.mo, 'all']) {
    const s = k + '|' + uid; if (stSeen.has(s)) continue; stSeen.add(s);
    let set = stHll.get(ST_HLL + k); if (!set) stHll.set(ST_HLL + k, set = new Set()); set.add(uid);
  }
}
function stPeakNow() {                                          // 동시 접속 최대
  if (!KV) return; const n = [...players.values()].filter(x => x.seen).length, p = kp();
  for (const [h, f] of [[ST_DAY, p.day + '|peak'], [stT(p.dk), 'h' + p.h + '|peak'], [stT(p.dk), 'm' + p.m5 + '|peak']]) { const k = h + '\n' + f; if ((stPeak.get(k) || 0) < n) stPeak.set(k, n); }
}
const PEAK_LUA = "local c=tonumber(redis.call('HGET',KEYS[1],ARGV[1]) or '0') if c<tonumber(ARGV[2]) then redis.call('HSET',KEYS[1],ARGV[1],ARGV[2]) end return 1";
async function kvPipe(cmds) {
  const r = await fetch(UP_URL + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + UP_TOK, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds), signal: AbortSignal.timeout(10000) });
  const j = await r.json(); if (!r.ok || !Array.isArray(j)) throw new Error('pipeline HTTP ' + r.status);
  return j;
}
let stBusy = false;
const stInfo = { last: 0, sent: 0, err: '', errAt: 0 };
const stDiag = () => { let pend = 0; for (const m of stPend.values()) pend += m.size; return { last: stInfo.last, sent: stInfo.sent, err: stInfo.err, errAt: stInfo.errAt, pend }; };
async function stFlush() {
  if (!KV || stBusy || !(stPend.size || stHll.size || stPeak.size)) return;
  stBusy = true;
  const pend = new Map(stPend), hll = new Map(stHll), peak = new Map(stPeak);
  stPend.clear(); stHll.clear(); stPeak.clear();
  try {
    const cmds = [];
    for (const [h, m] of pend) { for (const [f, n] of m) cmds.push(['HINCRBY', h, f, n]); if (h.startsWith('dalkids:st:t:')) cmds.push(['EXPIRE', h, 3024000]); }
    for (const [k, set] of hll) cmds.push(['PFADD', k, ...set]);
    for (const [k, v] of peak) { const [h, f] = k.split('\n'); cmds.push(['EVAL', PEAK_LUA, 1, h, f, v]); }
    const res = await kvPipe(cmds), bad = res.find(x => x.error);
    if (bad) { stInfo.err = String(bad.error); stInfo.errAt = Date.now(); console.error('통계 저장 일부 오류:', bad.error); } else stInfo.err = '';
    stInfo.last = Date.now(); stInfo.sent += cmds.length;
  } catch (e) {                                                 // 통신이 실패하면 다음 번에 다시 시도
    console.error('통계 저장 실패:', e.message); stInfo.err = String(e.message); stInfo.errAt = Date.now();
    for (const [h, m] of pend) for (const [f, n] of m) stInc(h, f, n);
    for (const [k, set] of hll) { let t = stHll.get(k); if (!t) stHll.set(k, t = new Set()); set.forEach(x => t.add(x)); }
    for (const [k, v] of peak) if ((stPeak.get(k) || 0) < v) stPeak.set(k, v);
  }
  stBusy = false;
}
setInterval(stFlush, 60000);

const h2o = a => { const o = {}; if (Array.isArray(a)) for (let i = 0; i + 1 < a.length; i += 2) o[a[i]] = +a[i + 1]; else if (a && typeof a === 'object') for (const k in a) o[k] = +a[k]; return o; };
const ST_M = ['join', 'leave', 'new', 'mission', 'gstart', 'gend', 'dur'];
const stEmpty = () => ({ join: 0, leave: 0, new: 0, mission: 0, gstart: 0, gend: 0, dur: 0, peak: 0 });
const stAdd = (a, b) => { for (const k of ST_M) a[k] += b[k]; a.peak = Math.max(a.peak, b.peak); return a; };
let stCache = null, stCacheT = 0;
async function statsData() {
  if (stCache && Date.now() - stCacheT < 30000) return stCache;
  await stFlush();
  const now = Date.now(), p0 = kp(now);
  const days = Array.from({ length: 30 }, (_, i) => kp(now - (29 - i) * 86400e3).day);
  const weeks = Array.from({ length: 12 }, (_, i) => kp(now - (11 - i) * 7 * 86400e3).mon);
  const months = []; { let y = +p0.mo.slice(0, 4), m = +p0.mo.slice(5); for (let i = 0; i < 12; i++) { months.unshift(y + '-' + pad2(m)); if (--m === 0) { m = 12; y--; } } }
  const tdays = [0, 1, 2].map(i => kp(now - i * 86400e3).dk);
  const cmds = [['HGETALL', ST_DAY], ['HGETALL', ST_DOW], ...tdays.map(d => ['HGETALL', stT(d)]),
    ...days.map(d => ['PFCOUNT', ST_HLL + 'd:' + d]), ...weeks.map(w => ['PFCOUNT', ST_HLL + 'w:' + w]), ...months.map(m => ['PFCOUNT', ST_HLL + 'm:' + m]), ['PFCOUNT', ST_HLL + 'all']];
  const r = (await kvPipe(cmds)).map(x => { if (x.error) throw new Error(x.error); return x.result; });
  const dayH = h2o(r[0]), dowH = h2o(r[1]), tH = tdays.map((_, i) => h2o(r[2 + i]));
  let o = 5; const uD = r.slice(o, o + 30); o += 30; const uW = r.slice(o, o + 12); o += 12; const uM = r.slice(o, o + 12); o += 12; const uAll = r[o];
  const D = {}, cum = stEmpty(), missions = {}, games = {};
  for (const k in dayH) {
    const [d, f] = k.split('|'), v = dayH[k], e = D[d] || (D[d] = stEmpty());
    if (ST_M.includes(f)) { e[f] += v; cum[f] += v; }
    else if (f === 'peak') { e.peak = Math.max(e.peak, v); cum.peak = Math.max(cum.peak, v); }
    else if (f.startsWith('ms:')) missions[f.slice(3)] = (missions[f.slice(3)] || 0) + v;
    else { const [t, g] = f.split(':'); if (g && (t === 'gs' || t === 'ge' || t === 'gsc')) { const x = games[g] || (games[g] = { start: 0, end: 0, score: 0 }); x[t === 'gs' ? 'start' : t === 'ge' ? 'end' : 'score'] += v; } }
  }
  const weekOf = d => kp(Date.parse(d + 'T12:00:00+09:00')).mon;
  const dayRows = days.map((d, i) => ({ t: d, ...(D[d] || stEmpty()), uniq: uD[i] }));
  const weekRows = weeks.map((w, i) => { const a = stEmpty(); for (const d in D) if (weekOf(d) === w) stAdd(a, D[d]); return { t: w, ...a, uniq: uW[i] }; });
  const monthRows = months.map((m, i) => { const a = stEmpty(); for (const d in D) if (d.slice(0, 7) === m) stAdd(a, D[d]); return { t: m, ...a, uniq: uM[i] }; });
  const row = (q, hh, label, ix) => { const x = { t: label }; for (const f of [...ST_M, 'peak']) x[f] = ix >= 0 ? (tH[ix][hh + '|' + f] || 0) : 0; return x; };
  const hourRows = [], minRows = [];
  for (let i = 71; i >= 0; i--) { const q = kp(now - i * 3600e3); hourRows.push(row(q, 'h' + q.h, q.day + ' ' + q.h + ':00', tdays.indexOf(q.dk))); }
  for (let i = 287; i >= 0; i--) { const q = kp(now - i * 300e3); minRows.push(row(q, 'm' + q.m5, q.day + ' ' + q.m5.slice(0, 2) + ':' + q.m5.slice(2), tdays.indexOf(q.dk))); }
  const dow = Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) => dowH[d + '-' + pad2(h)] || 0));
  const first = Object.keys(D).sort()[0] || null;
  stCache = { now, since: first, live: { online: [...players.values()].filter(x => x.seen).length, names: [...players.values()].filter(x => x.seen).map(x => x.n).slice(0, 30) },
    cum: { ...cum, uniq: uAll }, days: dayRows, weeks: weekRows, months: monthRows, hours: hourRows, mins: minRows, dow, missions, games };
  stCacheT = Date.now();
  return stCache;
}

// ---------- 멀티플레이 ----------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });
const players = new Map();            // id -> 상태
let nextId = 1;
const num = (v, lo, hi, d) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const MODES = new Set(['idle', 'walk', 'sit', 'wave', 'steth', 'shot', 'eat', 'xr', 'read', 'lie', 'hug', 'feed', 'hi', 'bow', 'cheer', 'clap']);
const OPT = { g: ['f', 'm', 'bf', 'bm'], h: ['none', 'bunny', 'cat', 'crown', 'flower'], o: ['basic', 'spider', 'rain', 'acnl', 'boyStyle', 'mcraft', 'mc1', 'mc2', 'mc3'] };
const pick = (list, v, d) => list.includes(v) ? v : d;

function clean(m) {
  const c = m.c || {};
  return {
    x: num(m.x, -20, 20, 0), z: num(m.z, -20, 20, 0), ry: num(m.ry, -10, 10, 0),
    m: MODES.has(m.m) ? m.m : 'idle', sy: num(m.sy, -1, 1, 0.07),
    c: { g: pick(OPT.g, c.g, 'f'), h: pick(OPT.h, c.h, 'none'), o: pick(OPT.o, c.o, 'basic') },
    hd: pick(['', 'grass', 'acorn'], m.hd, '')
  };
}
function send(ws, obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function broadcast(obj, except) {
  const s = JSON.stringify(obj);
  for (const c of wss.clients) if (c !== except && c.readyState === 1 && c.pid) c.send(s);
}

// ---------- 자동 아바타 '달이' ----------
// 접속자 중 한 명(번호가 가장 작은 사람)의 브라우저가 달이를 움직이고(npcDriver), 서버는 그 위치를 모두에게 전달해요.
// 달이는 players 에 넣지 않아서 접속 인원·통계·점수·로그에 전혀 잡히지 않아요. 동물들만 달이를 사람처럼 알아봐요.
const NPC_ID = 1e9, NPC_NAME = '달이';
const npc = { id: NPC_ID, n: NPC_NAME, x: 0, z: 0, ry: 0, m: 'idle', sy: 0.07, c: { g: 'm', h: 'cat', o: 'rain' }, hd: '', hg: -1, seen: true, on: false, t: 0 };
let npcDriver = 0;
const npcPub = () => ({ x: npc.x, z: npc.z, ry: npc.ry, m: npc.m, sy: npc.sy, c: npc.c });
const byId = id => id === NPC_ID ? (npc.on ? npc : null) : players.get(id);
function npcSetDriver(nid) {
  const old = npcDriver; npcDriver = nid; npc.t = Date.now();
  for (const c of wss.clients) {
    if (old && c.pid === old) send(c, { t: 'npcd', on: false });
    if (nid && c.pid === nid) send(c, { t: 'npcd', on: true, npc: npc.on ? npcPub() : null });
  }
}
function npcElect(exclude) {
  const ids = [...players.values()].filter(p => p.seen && p.id !== exclude).map(p => p.id).sort((a, b) => a - b);
  const nid = ids[0] || 0;
  if (nid !== npcDriver) npcSetDriver(nid);
}
setInterval(() => { if (npcDriver && Date.now() - npc.t > 8000) npcElect(npcDriver); }, 3000);   // 운전자가 멈추면(탭이 가려짐 등) 다음 사람에게 넘김

wss.on('connection', (ws, req) => {
  ws.ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (players.size >= MAX_PLAYERS) { ws.close(1013, 'full'); return; }    // 1013: 클라이언트가 "병원이 꽉 찼어요" 안내를 띄움
  const id = nextId++;
  ws.pid = id; ws.alive = true; ws.seen = false; ws.cnt = 0; ws.lastSay = 0;
  const me = { id, n: '친구' + id, x: 0.2, z: 4, ry: Math.PI, m: 'idle', sy: 0.07, c: { g: 'f', h: 'none', o: 'basic' }, hd: '', hg: -1 };
  players.set(id, me);
  send(ws, { t: 'hello', id, players: [...players.values()].filter(p => p.id !== id && p.seen), npc: npc.on && npcDriver ? npcPub() : null, staff, view: settings.view, games: settings.games });

  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', raw => {
    if (++ws.cnt > 40) return;                        // 초당 40개 초과 무시
    let m; try { m = JSON.parse(raw.toString()); } catch { return; }
    if (m.t === 'u') {
      Object.assign(me, clean(m)); me.seen = true;
      if (!npcDriver) npcElect(0);
      if (typeof m.n === 'string') { const nn = m.n.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24); if (nn && !badName(nn)) { me.n = nn; if (ws.cid && scores[ws.cid]) scores[ws.cid].n = nn; } }
      if (!ws.seenOnce) { ws.seenOnce = true; ws.joinAt = Date.now(); stEv('join'); stPeakNow(); logEv('접속', { u: ws.cid ? uidOf(ws.cid) : '-', id, n: me.n, 인원: players.size }); scheduleLb(); }
      broadcast({ t: 'u', id, n: me.n, x: me.x, z: me.z, ry: me.ry, m: me.m, sy: me.sy, c: me.c }, ws);
    } else if (m.t === 'hi') {
      if (typeof m.cid === 'string' && /^[A-Za-z0-9]{8,40}$/.test(m.cid)) { ws.cid = m.cid; if (!Object.hasOwn(scores, m.cid)) stEv('new'); stUniq(uidOf(m.cid)); recOf(m.cid, me.seen ? me.n : undefined); sendMs(ws); scheduleLb(); }
    } else if (m.t === 'm') {
      if (ws.cid && typeof m.id === 'string') {
        const before = recOf(ws.cid).total;
        award(ws.cid, m.id, me.n);
        if (recOf(ws.cid).total > before) { logEv('미션', { u: uidOf(ws.cid), n: me.n, m: m.id }); stEv('mission'); stDay('ms:' + m.id); }
        sendMs(ws); scheduleLb();
      }
    } else if (m.t === 'npct') {                       // 달이 터치: 운전자에게 알려서 멈추고 말하게 함
      const nowT = Date.now(); if (nowT - (ws.lastTap || 0) < 600) return; ws.lastTap = nowT;
      if (!npcDriver || ws.pid === npcDriver) return;
      for (const c of wss.clients) if (c.pid === npcDriver) send(c, { t: 'npct', from: ws.pid });
    } else if (m.t === 'npc') {                        // 달이 상태 (운전자만)
      if (ws.pid !== npcDriver) return;
      Object.assign(npc, clean(m)); npc.on = true; npc.t = Date.now();
      broadcast({ t: 'u', id: NPC_ID, n: NPC_NAME, x: npc.x, z: npc.z, ry: npc.ry, m: npc.m, sy: npc.sy, c: npc.c }, ws);
    } else if (m.t === 'pin') {
      send(ws, { t: 'pinok', ok: checkPin(ws.ip, m.pin) });
    } else if (m.t === 'staff') {
      if (!(m.k in STAFF_DEF) || typeof m.on !== 'boolean' || !checkPin(ws.ip, m.pin)) return;
      const nm = typeof m.name === 'string' ? m.name.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24) : '';
      staff[m.k] = { on: m.on, name: nm || STAFF_DEF[m.k] };
      saveStaff();
      broadcast({ t: 'staff', k: m.k, on: staff[m.k].on, name: staff[m.k].name });
    } else if (m.t === 'view') {
      if (!VIEWS.includes(m.v) || !checkPin(ws.ip, m.pin)) return;
      settings.view = m.v; saveSettings(); logEv('뷰', { v: m.v });
      broadcast({ t: 'view', v: m.v });
    } else if (m.t === 'games') {                      // 미니 게임 켜기/끄기 (PIN 필요, 모든 접속자에게 전달)
      if (typeof m.g !== 'string' || !Object.hasOwn(GAMES, m.g) || typeof m.on !== 'boolean' || !checkPin(ws.ip, m.pin)) return;
      settings.games[m.g] = m.on; saveSettings(); logEv('게임설정', { g: m.g, on: m.on });
      broadcast({ t: 'games', g: m.g, on: m.on });
    } else if (m.t === 'g') {                          // 미니 게임 시작 기록 (로그용)
      if (typeof m.g === 'string' && Object.hasOwn(GAMES, m.g) && Date.now() - (ws.lastG || 0) > 2000) {
        ws.lastG = Date.now(); logEv('게임시작', { u: ws.cid ? uidOf(ws.cid) : '-', n: me.n, g: m.g }); stEv('gstart'); stDay('gs:' + m.g);
      }
    } else if (m.t === 'rel') {
      for (const a of ANIMALS) if (a.hug === id) releaseAnimal(a);
    } else if (m.t === 's' && typeof m.s === 'string') {
      const isN = m.npc === 1 && ws.pid === npcDriver, now = Date.now();   // 달이의 말풍선은 운전자가 대신 보냄
      if (now - (isN ? ws.lastNSay || 0 : ws.lastSay) < 300) return; if (isN) ws.lastNSay = now; else ws.lastSay = now;
      if (!SAY.has(normS(m.s))) return;                // 앱이 정한 문구가 아니면 전달하지 않음
      broadcast({ t: 's', id: isN ? NPC_ID : id, s: m.s.slice(0, 60), ms: num(m.ms, 1500, 5000, 2600) }, ws);
    }
  });
  ws.on('close', () => { if (me.seen) { stEv('leave'); if (ws.joinAt) stEv('dur', Math.round((Date.now() - ws.joinAt) / 1000)); } if (me.seen) logEv('퇴장', { u: ws.cid ? uidOf(ws.cid) : '-', id, n: me.n }); for (const a of ANIMALS) if (a.hug === id) releaseAnimal(a); players.delete(id); if (npcDriver === id) { npcDriver = 0; npcElect(0); } scheduleLb(); if (me.seen) broadcast({ t: 'bye', id }, ws); });
  ws.on('error', () => {});
});
setInterval(() => { for (const c of wss.clients) c.cnt = 0; }, 1000);
setInterval(() => {                                      // 끊긴 연결 정리
  for (const c of wss.clients) { if (!c.alive) { c.terminate(); continue; } c.alive = false; try { c.ping(); } catch {} }
}, 30000);


// ---------- 동물 (서버가 계산해서 모든 접속자에게 똑같이 보여줌) ----------
// ※ 좌표/나무/건물 위치는 public/index.html 과 같은 값을 써야 합니다.
const K = 1 / 40, gx = px => px * K - 6.4, gz = py => py * K - 4.5;
const AR = { x1: gx(-280), x2: gx(780), z1: gz(-280), z2: gz(680) };
const TREES = [[-60, 520], [430, 590], [570, 500], [-150, 220], [640, 40]].map(([x, y]) => ({ x: gx(x), z: gz(y) }));
const BENCH = [[-273, 248, -217, 352], [712, 248, 768, 352]];   // index.html 의 벤치와 같은 위치
const inBldP = (x, y, p) => (x > -8 - p && x < 347 + p && y > -194 - p && y < 414 + p) || (x > 336 - p && x < 520 + p && y > -8 - p && y < 350 + p);
const free = (x, z) => {
  if (!(x > AR.x1 + .25 && x < AR.x2 - .25 && z > AR.z1 + .25 && z < AR.z2 - .25)) return false;
  if (TREES.some(t => Math.hypot(x - t.x, z - t.z) <= .4)) return false;
  const bx = (x + 6.4) / K, bz = (z + 4.5) / K;
  if (BENCH.some(r => bx > r[0] && bx < r[2] && bz > r[1] && bz < r[3])) return false;   // 벤치
  return !inBldP((x + 6.4) / K, (z + 4.5) / K, 14);
};
const FLEE = 3.2;
const ANIMALS = [['rabbit', 150, 520], ['squirrel', 460, 540], ['chick', 300, 600], ['rabbit', 600, 200], ['squirrel', -150, 90], ['chick', 500, -150]]
  .map(([type, x, y], i) => ({ i, type, x: gx(x), z: gz(y), hopT: 0, hdx: 0, hdz: 0, alt: 0, fast: 1.5, wait: Math.random() * 3, calm: 0, eat: 0, corner: 0, hug: 0, hugT: 0, mv: 0 }));
const FOOD = { rabbit: 'grass', squirrel: 'acorn', chick: '-' };

function releaseAnimal(a) {
  const p = byId(a.hug), pid = a.hug;
  a.hug = 0; a.hugT = 0; a.calm = 1.5; a.corner = 0;
  if (p) {
    p.hg = -1;
    let nx = p.x, nz = p.z;
    outer: for (const dd of [.8, 1.1, 1.5]) for (const off of [0, 1.57, -1.57, 3.14, .8, -.8]) {
      const x = p.x + Math.sin(p.ry + off) * dd, z = p.z + Math.cos(p.ry + off) * dd;
      if (free(x, z)) { nx = x; nz = z; break outer; }
    }
    a.x = nx; a.z = nz;
  }
  broadcast({ t: 'rel', a: a.i, p: pid, x: Math.round(a.x * 100) / 100, z: Math.round(a.z * 100) / 100 });
}

function animalsTick(dt) {
  const ps = [...players.values()].filter(p => p.seen);
  if (npc.on && npcDriver) ps.push(npc);              // 달이도 사람처럼 (동물이 피하고, 먹이를 받고, 안기기도 함)
  for (const a of ANIMALS) {
    a.mv = 0;
    if (a.hug) {
      const p = byId(a.hug);
      if (!p || !p.seen) { releaseAnimal(a); continue; }
      a.x = p.x + Math.sin(p.ry) * .32; a.z = p.z + Math.cos(p.ry) * .32;
      a.hugT -= dt; if (a.hugT <= 0) releaseAnimal(a);
      continue;
    }
    a.calm = Math.max(0, a.calm - dt);
    let np = null, nd = 1e9, wp = null, wd = 1e9;
    for (const p of ps) {
      const d = Math.hypot(p.x - a.x, p.z - a.z) || .001;
      if (p.hg < 0 && d < nd) { np = p; nd = d; }
      if (p.hd === FOOD[a.type] && d < wd) { wp = p; wd = d; }
    }
    const want = wp && wd < 5.5;
    let vx = 0, vz = 0, sp = 0;
    if (a.eat > 0) { a.eat -= dt; a.corner = 0; }
    else if (want) {
      if (wd > .78) { vx = (wp.x - a.x) / wd; vz = (wp.z - a.z) / wd; sp = 2.4; }
      else { wp.hd = ''; a.eat = 2.2; broadcast({ t: 'eat', a: a.i, p: wp.id }); }
    } else if (np && nd < FLEE && a.calm <= 0) {
      if (a.hopT <= 0) {
        const bx = (a.x - np.x) * -1 / nd, bz = (a.z - np.z) * -1 / nd;   // 동물 -> 사람 방향
        const cand = a.alt % 2 === 0 ? [135, 225, 180, 90, 270, 55, 305] : [225, 135, 180, 270, 90, 305, 55];
        a.alt++; let ok2 = false;
        for (const dg of cand) {
          const ang = dg * Math.PI / 180, c = Math.cos(ang), sn = Math.sin(ang), hx = bx * c - bz * sn, hz = bx * sn + bz * c;
          if (free(a.x + hx * .5, a.z + hz * .5) && free(a.x + hx * 1.2, a.z + hz * 1.2)) { a.hdx = hx; a.hdz = hz; ok2 = true; break; }
        }
        if (!ok2) { a.hdx = 0; a.hdz = 0; }
        a.hopT = .4; a.fast = (a.type === 'rabbit' && np.c && np.c.h === 'bunny') ? 2.4 : 4.1;
      }
      a.hopT -= dt; vx = a.hdx; vz = a.hdz; sp = a.fast; a.wait = .4;
    } else if (a.hopT > 0) { vx = a.hdx; vz = a.hdz; sp = a.fast || 1.5; a.hopT -= dt; }
    else {
      a.wait -= dt;
      if (a.wait <= 0) { a.wait = 2 + Math.random() * 3; const r = Math.random() * Math.PI * 2; a.hdx = Math.cos(r); a.hdz = Math.sin(r); a.hopT = .3; a.fast = 1.5; }
    }
    if (sp > 0 && (vx || vz)) {
      const nx = a.x + vx * sp * dt, nz = a.z + vz * sp * dt;
      if (free(nx, nz)) { a.x = nx; a.z = nz; a.mv = 1; }
      else if (free(nx, a.z) && Math.abs(vx) > .2) { a.x = nx; a.mv = 1; }
      else if (free(a.x, nz) && Math.abs(vz) > .2) { a.z = nz; a.mv = 1; }
      else a.hopT = 0;
    }
    if (np && nd < .58 && a.eat <= 0 && a.calm <= 0 && !want) {
      a.corner += dt;
      if (a.corner >= .35) { a.corner = 0; a.hug = np.id; a.hugT = 3.5; a.hopT = 0; np.hg = a.i; broadcast({ t: 'hug', a: a.i, p: np.id }); }
    } else if (nd >= .58) a.corner = 0;
  }
}
let anTick = 0;
setInterval(() => {
  if (wss.clients.size === 0) return;
  animalsTick(.05);
  if (++anTick % 2 === 0) {
    const r = v => Math.round(v * 100) / 100;
    broadcast({ t: 'an', a: ANIMALS.map(a => [r(a.x), r(a.z), a.mv | (a.eat > 0 ? 2 : 0), a.hug]) });
  }
}, 50);

// ---------- 시작: Upstash에서 불러온 뒤에 접속을 받음 ----------
async function boot() {
  if (KV) {
    for (let i = 1; ; i++) {
      try {
        const st = await kvLoad(KV_STAFF); if (st) applyStaff(st);
        const sc = await kvLoad(KV_SCORES); if (sc) scores = sc;
        const vs = await kvLoad(KV_SET); if (vs) applySettings(vs);
        // 처음 연결이면(저장소가 비어 있으면) 지금 값을 한 번 저장해 둠
        if (!st) await kvSave(KV_STAFF, staff);
        if (!sc) await kvSave(KV_SCORES, scores);
        if (!vs) await kvSave(KV_SET, settings);
        console.log('Upstash에서 불러옴: 점수 기록 ' + Object.keys(scores).length + '명');
        break;
      } catch (e) {
        console.error('Upstash 불러오기 실패 (' + i + '/4):', e.message);
        // 불러오기에 실패한 채로 시작하면 빈 데이터로 덮어쓸 수 있으므로 시작하지 않음
        if (i >= 4) { console.error('저장소에 연결할 수 없어 종료합니다.'); process.exit(1); }
        await new Promise(r => setTimeout(r, 2000 * i));
      }
    }
  } else console.log('UPSTASH_URL/UPSTASH_TOKEN 없음 → 파일에 저장합니다 (Render 무료에서는 재시작 시 사라짐)');
  server.listen(PORT, () => console.log('달소아청소년과 서버 실행: http://localhost:' + PORT));
}
boot();

// Render가 서버를 멈추기 전(SIGTERM)에 아직 저장 안 된 값을 바로 저장
let closing = false;
async function shutdown() {
  if (closing) return; closing = true;
  try { await stFlush(); clearTimeout(scoreTimer); clearTimeout(staffTimer); clearTimeout(setTimer); if (setDirty) await writeSettings(); if (scoresDirty) await writeScores(); if (staffDirty) await writeStaff(); } catch {}
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
