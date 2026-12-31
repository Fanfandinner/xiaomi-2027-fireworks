const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'rsvp_list.json');
const INDEX_FILE = path.join(__dirname, 'index.html');
const FIREWORKS_FILE = path.join(__dirname, 'fireworks.html');

function readList() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function saveList(list) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(list, null, 2), 'utf8');
}

const server = http.createServer((req, res) => {
  // 1. 首页：邀请函；/fireworks：小米 SU7 互动烟花版
  if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(INDEX_FILE));
  }
  if (req.method === 'GET' && (req.url === '/fireworks' || req.url === '/fireworks.html')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(FIREWORKS_FILE));
  }
  if (req.method === 'GET' && req.url.startsWith('/assets/')) {
    const safeName = path.basename(req.url);
    const assetPath = path.join(__dirname, 'assets', safeName);
    if (fs.existsSync(assetPath)) {
      const ext = path.extname(safeName).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : (ext === '.mp3' ? 'audio/mpeg' : 'image/jpeg');
      res.writeHead(200, { 'Content-Type': mime });
      return res.end(fs.readFileSync(assetPath));
    }
  }

  // 2. 接收“确认赴约”提交
  if (req.method === 'POST' && req.url === '/api/rsvp') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const data = JSON.parse(body || '{}');
        const list = readList();
        const passCode = 'VIP · SU7-' + String(1001 + list.length);
        const record = {
          id: list.length + 1,
          passCode,
          name: String(data.name || '').slice(0, 40),
          city: String(data.city || '').slice(0, 30),
          count: Number(data.count) || 1,
          phone: String(data.phone || '').slice(0, 30),
          submittedAt: new Date().toLocaleString('zh-CN', { hour12: false })
        };
        list.push(record);
        saveList(list);
        console.log(`[新报名] ${record.name} | ${record.city} | ${record.count}人 | ${record.phone} | ${passCode}`);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, passCode }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
      }
    });
    return;
  }

  // 3. 获取报名列表 JSON
  if (req.method === 'GET' && req.url === '/api/rsvp') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify(readList()));
  }

  // 4. 导出 CSV
  if (req.method === 'GET' && req.url === '/api/rsvp.csv') {
    const list = readList();
    const header = '\uFEFF序号,签到码,姓名/昵称,出发城市,同行人数,手机号,提交时间\n';
    const rows = list.map(r =>
      [r.id, r.passCode, r.name, r.city, r.count, r.phone, r.submittedAt]
        .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    ).join('\n');
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="xiaomi-2027-gala-rsvp.csv"'
    });
    return res.end(header + rows);
  }

  // 5. 极简后台看板 /admin
  if (req.method === 'GET' && req.url === '/admin') {
    const list = readList();
    const totalGuests = list.reduce((sum, r) => sum + (Number(r.count) || 1), 0);
    const html = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8"><title>年会赴约后台 · 小米汽车 2027</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: #0f0409; color: #f9efe2; padding: 32px; }
  h1 { color: #f5d38e; font-size: 22px; margin-bottom: 8px; }
  .stats { display: flex; gap: 16px; margin: 18px 0 24px; }
  .card { background: rgba(245,211,142,0.08); border: 1px solid rgba(245,211,142,0.28); padding: 14px 22px; border-radius: 12px; }
  .card b { font-size: 24px; color: #f5d38e; display: block; margin-top: 4px; }
  a.btn { display: inline-block; padding: 8px 18px; border-radius: 999px; background: #f5d38e; color: #1a060b; text-decoration: none; font-weight: 600; font-size: 13px; margin-bottom: 18px; }
  table { width: 100%; border-collapse: collapse; background: rgba(255,255,255,0.03); border-radius: 12px; overflow: hidden; }
  th, td { padding: 12px 14px; border-bottom: 1px solid rgba(245,211,142,0.14); text-align: left; font-size: 13px; }
  th { color: #f5d38e; background: rgba(245,211,142,0.08); }
</style></head><body>
  <h1>小米汽车陪你迎新年 · 赴约登记后台</h1>
  <div class="stats">
    <div class="card">已提交组数 <b>${list.length}</b></div>
    <div class="card">总赴约人数 <b>${totalGuests}</b></div>
  </div>
  <a class="btn" href="/api/rsvp.csv">导出 Excel / CSV 名单</a>
  <table>
    <thead><tr><th>#</th><th>签到码</th><th>姓名 / 昵称</th><th>出发城市</th><th>人数</th><th>手机号</th><th>提交时间</th></tr></thead>
    <tbody>${list.map(r => `<tr><td>${r.id}</td><td>${r.passCode}</td><td>${r.name}</td><td>${r.city}</td><td>${r.count}</td><td>${r.phone}</td><td>${r.submittedAt}</td></tr>`).join('') || '<tr><td colspan="7" style="text-align:center;opacity:0.6;">暂无报名记录</td></tr>'}</tbody>
  </table>
</body></html>`;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(html);
  }

  res.writeHead(404);
  res.end('Not Found');
});

server.listen(PORT, '0.0.0.0', () => {
  const nets = os.networkInterfaces();
  let lanIp = 'localhost';
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        lanIp = net.address;
        break;
      }
    }
  }
  console.log(`电脑打开:   http://localhost:${PORT}`);
  console.log(`手机打开:   http://${lanIp}:${PORT}  (需与电脑连同一个 Wi-Fi)`);
  console.log(`后台看板:   http://localhost:${PORT}/admin`);
});
