// Claude Code runs this on its events. It passes them to Phone Deck and, for a
// permission, prints the answer given on the panel. If Phone Deck is closed or
// nobody answers it prints nothing, and Claude Code asks on the computer as usual.
import fs from 'node:fs';
import http from 'node:http';

try {
  const { port, key } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const body = fs.readFileSync(0);
  const req = http.request({
    host: '127.0.0.1', port, path: '/api/hook', method: 'POST', timeout: 1_805_000,
    headers: { 'Content-Type': 'application/json', 'Content-Length': body.length, Authorization: `Bearer ${key}` },
  }, (res) => {
    let text = '';
    res.setEncoding('utf8').on('data', (d) => (text += d)).on('end', () => { if (res.statusCode === 200 && text !== '{}') process.stdout.write(text); });
  });
  req.on('error', () => {}).on('timeout', () => req.destroy());
  req.end(body);
} catch { /* never get in Claude's way */ }
