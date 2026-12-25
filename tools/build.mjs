// 將 content/ 轉成網頁使用的 data/bank.js，並檢查內容是否完整。
// 用法：node tools/build.mjs          檢查並產生 data/
//       node tools/build.mjs --strict  另外要求所有音檔與圖片都存在
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const strict = process.argv.includes('--strict');
const load = async (f) => (await import(pathToFileURL(join(ROOT, 'content', f)))).default;
const errors = [];
const need = (ok, msg) => { if (!ok) errors.push(msg); };
const hash = (s) => createHash('sha256').update(s).digest('hex');

const TAGS = ['p1', 'p2', 'p3', 'p4', 'tense', 'pos', 'prep', 'clause', 'vocab', 'read'];
const COUNT = { 1: 4, 2: 3 };

// 依題號決定選項順序：同一題每次建置結果都相同，新增題目也不會影響舊題與舊音檔。
function shuffle(id, q) {
  if (q.keep) return { ...q };
  const order = q.o.map((_, i) => i).sort((a, b) => hash(`${id}|${a}`).localeCompare(hash(`${id}|${b}`)));
  const pick = (arr) => arr && order.map((i) => arr[i]);
  return { ...q, o: pick(q.o), oz: pick(q.oz), ex: pick(q.ex), a: order.indexOf(0) };
}

const ids = new Set();
function prepare(u) {
  need(!ids.has(u.id), `重複的 id：${u.id}`); ids.add(u.id);
  const q = u.q.map((item, i) => {
    const id = u.q.length > 1 ? `${u.id}-${i + 1}` : u.id;
    const n = COUNT[u.part] || 4;
    need(item.o.length === n, `${id}：應有 ${n} 個選項`);
    need(item.ex?.length === item.o.length, `${id}：解析數量與選項不符`);
    if (u.part <= 2) need(item.oz?.length === item.o.length, `${id}：缺少選項翻譯`);
    need(new Set(item.o).size === item.o.length, `${id}：選項重複`);
    need(TAGS.includes(item.tag), `${id}：未知的 tag ${item.tag}`);
    need(item.pt && item.tip, `${id}：缺少觀念或技巧`);
    if (u.part === 5) need(item.s?.split('___').length === 2 && item.sz, `${id}：句子需有一個空格與翻譯`);
    if ([3, 4, 7].includes(u.part)) need(item.q && item.qz, `${id}：缺少題目或翻譯`);
    return { ...shuffle(id, item), id };
  });
  if (u.part >= 6) {
    need(u.docs.length === u.zh.length, `${u.id}：文章與翻譯篇數不符`);
    if (u.part === 6) q.forEach((_, i) => need(JSON.stringify(u.docs).includes(`___${i + 1}___`), `${u.id}：缺少空格 ${i + 1}`));
  }
  return { ...u, q };
}

const files = readdirSync(join(ROOT, 'content')).filter((f) => /^day\d+\.mjs$/.test(f)).sort();
const days = [];
for (const f of files) {
  const d = await load(f);
  need(d.vocab.length === 10, `第 ${d.day} 天：單字應為 10 個`);
  for (const [name, parts] of [['聽力', [1, 2, 3, 4]], ['文法', [5]], ['閱讀', [6, 7]]]) need(d.units.some((u) => parts.includes(u.part)), `第 ${d.day} 天：缺少${name}題`);
  days.push({ ...d, units: d.units.map(prepare) });
}
const pool = (await load('pool.mjs')).units.map(prepare);
const roadmap = await load('roadmap.mjs');
need(roadmap.length === 30, '學習地圖應為 30 天');
days.forEach((d) => need(roadmap[d.day - 1][0] === d.title, `第 ${d.day} 天標題與學習地圖不符`));

const words = new Set();
for (const d of days) for (const v of d.vocab) {
  need(!words.has(v[0]), `單字重複：${v[0]}`); words.add(v[0]);
  need(new RegExp(`\\b${v[0]}\\b`).test(v[5]), `${v[0]}：例句中找不到原形單字`);
}

// 音檔清單，供 tools/make_audio.py 使用
const units = [...days.flatMap((d) => d.units), ...pool];
const LET = ['A', 'B', 'C', 'D'];
const audio = [];
for (const u of units) {
  const opt = (voice) => u.q[0].o.map((t, i) => ({ voice, letter: LET[i], text: t, gap: 0.9 }));
  if (u.part === 1) audio.push({ file: `${u.id}.mp3`, seg: opt(u.voice) });
  if (u.part === 2) audio.push({ file: `${u.id}.mp3`, seg: [{ voice: u.voices[0], text: u.say, gap: 1 }, ...opt(u.voices[1])] });
  if (u.part === 3 || u.part === 4) audio.push({ file: `${u.id}.mp3`, seg: u.lines.map(([w, t]) => ({ voice: u.voices[w], text: t, gap: 0.45 })) });
}
// 單獨唸時不夠清楚的單字，改用試聽比較後較清楚的聲音與寫法
const CLEAR = {
  assist: ['af_bella', 'assist'],
  lease: ['am_michael', 'Lease.'],
  tenant: ['af_heart', 'Tenant.'],
  spacious: ['am_fenrir', 'spacious'],
  freight: ['am_fenrir', 'freight'],
  hygiene: ['bm_george', 'hygiene'],
  edit: ['am_michael', 'edit'],
  cuisine: ['bf_emma', 'Cuisine.'],
  merge: ['af_heart', 'Merge.'],
  bid: ['am_michael', 'bid'],
  phase: ['af_heart', 'Phase.'],
  peak: ['af_bella', 'Peak.'],
  forecast: ['af_bella', 'Forecast.'],
  steady: ['bm_george', 'Steady.'],
  approve: ['am_michael', 'approve'],
  postpone: ['am_michael', 'Postpone.'],
  reimburse: ['am_michael', 'Reimburse.'],
  fare: ['am_michael', 'Fare.'],
};
days.forEach((d) => d.vocab.forEach((v, i) => {
  const voice = i % 2 ? 'am_michael' : 'af_heart';
  const slug = v[0].replace(/\W+/g, '-');
  audio.push({ file: `w-${slug}.mp3`, seg: [CLEAR[v[0]] ? { voice: CLEAR[v[0]][0], text: CLEAR[v[0]][1] } : { voice, text: v[0] }] }, { file: `w-${slug}-ex.mp3`, seg: [{ voice, text: v[5] }] });
}));
for (const a of audio) a.key = hash(JSON.stringify(a.seg)).slice(0, 12);

const photos = JSON.parse(readFileSync(join(ROOT, 'content', 'photos.json'), 'utf8'));
units.filter((u) => u.part === 1).forEach((u) => need(photos[u.img], `${u.id}：photos.json 沒有 ${u.img}`));

if (strict) {
  const lock = existsSync(join(ROOT, 'audio', 'lock.json')) ? JSON.parse(readFileSync(join(ROOT, 'audio', 'lock.json'), 'utf8')) : {};
  audio.forEach((a) => need(existsSync(join(ROOT, 'audio', a.file)) && lock[a.file] === a.key, `音檔缺少或已過期：${a.file}`));
  Object.keys(photos).forEach((k) => need(existsSync(join(ROOT, 'images', `${k}.jpg`)), `缺少圖片：${k}.jpg`));
}

if (errors.length) { console.error(`發現 ${errors.length} 個問題：\n- ${errors.join('\n- ')}`); process.exit(1); }

mkdirSync(join(ROOT, 'data'), { recursive: true });
const bank = `window.BANK=${JSON.stringify({ days, pool, roadmap, photos })};\n`;
writeFileSync(join(ROOT, 'data', 'bank.js'), bank);
writeFileSync(join(ROOT, 'data', 'audio-manifest.json'), JSON.stringify(audio, null, 1));

// 離線快取清單
const shell = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'js/store.js', 'js/logic.js', 'js/charts.js', 'js/app.js', 'data/bank.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
const v = createHash('sha256');
shell.slice(1).forEach((f) => existsSync(join(ROOT, f)) && v.update(readFileSync(join(ROOT, f))));
// 每個媒體檔附上版本識別，內容有變動時裝置只需重新下載該檔
const fileKey = (f) => (existsSync(join(ROOT, f)) ? createHash('sha256').update(readFileSync(join(ROOT, f))).digest('hex').slice(0, 8) : '0');
const media = Object.fromEntries([...Object.keys(photos).map((k) => `images/${k}.jpg`), ...audio.map((a) => `audio/${a.file}`)].map((f) => [f, fileKey(f)]));
v.update(JSON.stringify(media));
writeFileSync(join(ROOT, 'data', 'assets.js'), `self.ASSETS=${JSON.stringify({ v: v.digest('hex').slice(0, 10), shell, media })};\n`);

// 統計，協助檢查答案分布與選項長度偏差
const qs = units.flatMap((u) => u.q.map((q) => ({ ...q, part: u.part })));
const dist = (list) => list.reduce((m, q) => ({ ...m, [LET[q.a]]: (m[LET[q.a]] || 0) + 1 }), {});
const longest = qs.filter((q) => q.part !== 2 && q.o.every((o, i) => i === q.a || o.length < q.o[q.a].length)).length;
console.log(`題目 ${qs.length} 題（每日 ${days.map((d) => d.units.reduce((n, u) => n + u.q.length, 0)).join('/')}，加強題庫 ${pool.reduce((n, u) => n + u.q.length, 0)}），單字 ${words.size} 個，音檔 ${audio.length} 個`);
console.log('答案分布 四選一', dist(qs.filter((q) => q.o.length === 4)), '三選一', dist(qs.filter((q) => q.o.length === 3)));
console.log(`正確答案為最長選項：${longest}/${qs.filter((q) => q.part !== 2).length}`);
