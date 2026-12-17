'use strict';
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const monitor = require('./monitor');
const { Session } = require('./session');
const files = {
  '/': ['index.html', 'text/html'],
  '/ui.js': ['ui.js', 'application/javascript'],
  '/ui.css': ['ui.css', 'text/css'],
};

function handler(session, meter, token, origin) {
  return async (req, res) => {
    const headers = {
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; style-src 'self' 'unsafe-inline'; object-src 'none'",
    };
    const send = (code, data, type = 'application/json') => {
      res.writeHead(code, {
        ...headers,
        'Content-Type': type + '; charset=utf-8',
      });
      res.end(type === 'application/json' ? JSON.stringify(data) : data);
    };
    if (req.headers.host !== origin.slice(7))
      return send(403, { error: 'Bad host' });
    if (req.method === 'GET' && Object.hasOwn(files, req.url)) {
      const [name, type] = files[req.url];
      return send(200, fs.readFileSync(path.join(__dirname, name)), type);
    }
    if (
      req.headers['x-sparelane'] !== token ||
      (req.headers.origin && req.headers.origin !== origin)
    )
      return send(403, {
        error: 'Use the current private link from the launcher.',
      });
    if (req.url === '/report' && req.method === 'GET') {
      const { ledger, boosts, history, days } = session.data;
      return send(200, { ledger, boosts, history, days });
    }
    if (req.url === '/state' && req.method === 'GET')
      return send(200, { ...session.view(), network: meter.read() });
    if (
      req.url === '/action' &&
      req.method === 'POST' &&
      req.headers.origin === origin &&
      req.headers['content-type'] === 'application/json'
    ) {
      let input = '';
      try {
        req.setEncoding('utf8');
        for await (const part of req) {
          input += part;
          if (input.length > 8192)
            return send(413, { error: 'Link is too long.' });
        }
        session.action(JSON.parse(input));
        return send(200, { ok: true });
      } catch (e) {
        return send(400, { error: e.message });
      }
    }
    send(404, { error: 'Unavailable' });
  };
}
function start() {
  const token = randomBytes(32).toString('hex');
  const root = path.join(os.homedir(), 'SpareLane');
  const origin = 'http://127.0.0.1:43671';
  const server = http.createServer();
  server.on('error', (e) => {
    console.error(
      e.code === 'EADDRINUSE'
        ? 'Port 43671 is busy. Check the original launcher window.'
        : e.message,
    );
    process.exitCode = 1;
  });
  server.listen(43671, '127.0.0.1', () => {
    const session = new Session(root);
    const meter = monitor();
    server.on('request', handler(session, meter, token, origin));
    const link = origin + '/#' + token;
    const timer = setInterval(() => session.tick(), 20);
    const save = setInterval(() => {
      if (session.jobs.some(Boolean) && !session.practice) session.save();
    }, 3000);
    console.log(
      '\nSpareLane Desktop 0.5.0\nKeep this window open. Use Ctrl+C to stop.\nPrivate dashboard link (do not share)\n' +
        link +
        '\nFiles: ' +
        session.folder,
    );
    if (process.platform === 'win32' && !process.argv.includes('--no-open')) {
      const browser = spawn(
        path.join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe'),
        [link],
        { detached: true, stdio: 'ignore' },
      );
      browser.once('error', () => console.log('Open the link above manually.'));
      browser.unref();
    }
    let closed = false;
    function stop() {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      clearInterval(save);
      session.close();
      meter.close();
      server.close();
      server.closeAllConnections();
    }
    if (process.argv.includes('--tray')) {
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', (chunk) => {
        if (chunk.trim() === 'quit') {
          process.stdin.pause();
          stop();
        }
      });
      process.stdin.on('end', stop);
    }
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(sig, stop);
  });
}
if (require.main === module) start();
module.exports = handler;
