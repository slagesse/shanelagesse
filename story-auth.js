// Password protection for stories/datacenters, served at /datacenters/.
//
// - The password lives in the STORY_PASSWORD config var, never in this repo:
//     heroku config:set STORY_PASSWORD=...
//   If it isn't set, the story is locked for everyone (fails closed).
// - After a correct password, the browser gets a signed cookie that lasts
//   COOKIE_DAYS. Changing STORY_PASSWORD signs everyone out.
// - The story's pages AND its data files (stories/datacenters/data/*.csv,
//   .xlsx) are only sent after that check. The site's general static handler
//   is told never to serve anything inside stories/ (see blocksStaticPath).

const crypto = require('crypto');
const path = require('path');
const express = require('express');

const MOUNT = '/datacenters';
const STORIES_DIR = path.join(__dirname, 'stories');
const STORY_DIR = path.join(STORIES_DIR, 'datacenters');
const COOKIE = 'dc_story';
const COOKIE_DAYS = 30;
const MAX_TRIES = 10;                  // wrong passwords allowed per IP...
const TRY_WINDOW_MS = 15 * 60 * 1000;  // ...per 15 minutes

const password = () => process.env.STORY_PASSWORD || '';
// Cookies are signed with SESSION_SECRET if set, otherwise with a key derived from the password
const signingKey = () => crypto.createHash('sha256')
  .update('dc-story:' + (process.env.SESSION_SECRET || password())).digest();
const sign = value => crypto.createHmac('sha256', signingKey()).update(value).digest('base64url');

// Constant-time comparison, so response timing doesn't leak how close a guess was
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

// The cookie holds its expiry time and a signature of it: "<ms>.<signature>"
function isSignedIn(req) {
  if (!password()) return false;
  const value = readCookie(req, COOKIE);
  if (!value) return false;
  const [expires, sig] = value.split('.');
  if (!expires || !sig || !safeEqual(sig, sign(expires))) return false;
  return Number(expires) > Date.now();
}

function setSessionCookie(res) {
  const expires = String(Date.now() + COOKIE_DAYS * 864e5);
  res.cookie(COOKIE, `${expires}.${sign(expires)}`, {
    httpOnly: true, sameSite: 'lax', path: MOUNT,
    secure: process.env.NODE_ENV === 'production',
    maxAge: COOKIE_DAYS * 864e5,
  });
}

// Heroku's router adds the real client IP as the LAST X-Forwarded-For entry
function clientIp(req) {
  const fwd = (req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
  return fwd.length ? fwd[fwd.length - 1] : req.socket.remoteAddress;
}
const tries = new Map();
function tooManyTries(ip) {
  const now = Date.now(), t = tries.get(ip);
  if (!t || now > t.reset) return false;
  return t.count >= MAX_TRIES;
}
function recordFailure(ip) {
  const now = Date.now(), t = tries.get(ip);
  if (!t || now > t.reset) tries.set(ip, { count: 1, reset: now + TRY_WINDOW_MS });
  else t.count += 1;
  if (tries.size > 10000) tries.clear();   // keep memory bounded
}

// True for any request whose path resolves inside stories/, however it is
// written (%-encoded, "..", different case), so express.static(__dirname)
// can't hand out the story or its data without the password.
function blocksStaticPath(req) {
  let p;
  try { p = decodeURIComponent(req.path); } catch { return true; }
  const full = path.resolve(__dirname, '.' + path.posix.normalize('/' + p.replace(/\\/g, '/')));
  const dir = STORIES_DIR.toLowerCase(), f = full.toLowerCase();
  return f === dir || f.startsWith(dir + path.sep);
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function loginPage(message = '') {
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow">
<title>Password required</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:lightgreen;
    font-family:'Trebuchet MS','Lucida Sans Unicode','Lucida Grande','Lucida Sans',Arial,sans-serif}
  form{width:min(340px,86vw)}
  h1{font-size:22px;margin:0 0 6px}
  p{margin:0 0 18px;color:#9fd89f;font-size:14px}
  label{display:block;font-size:13px;margin-bottom:6px}
  input{width:100%;box-sizing:border-box;padding:10px 12px;font:inherit;font-size:16px;background:#000;color:lightgreen;
    border:1px solid lightgreen;border-radius:4px}
  input:focus{outline:2px solid lightgreen;outline-offset:2px}
  button{margin-top:14px;padding:10px 16px;font:inherit;font-size:15px;background:lightgreen;color:#000;border:0;border-radius:4px;cursor:pointer}
  .err{color:#ff8a8a;margin:12px 0 0;font-size:14px}
</style></head><body>
<form method="post" action="${MOUNT}/login">
  <h1>&gt; data center story</h1>
  <p>This page is password protected.</p>
  <label for="pw">Password</label>
  <input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
  <button type="submit">Enter</button>
  ${message ? `<p class="err" role="alert">${esc(message)}</p>` : ''}
</form>
</body></html>`;
}

function storyRouter() {
  const router = express.Router();

  // Nothing here is cached by shared caches or indexed by search engines
  router.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  // /datacenters → /datacenters/ so the page's relative links (spend/embed.html, ../data/...) resolve
  router.use((req, res, next) => {
    if (req.originalUrl.split('?')[0].toLowerCase() === MOUNT) return res.redirect(301, MOUNT + '/');
    next();
  });

  router.get('/login', (req, res) => {
    if (isSignedIn(req)) return res.redirect(303, MOUNT + '/');
    res.type('html').send(loginPage());
  });

  router.post('/login', express.urlencoded({ extended: false, limit: '2kb' }), (req, res) => {
    const ip = clientIp(req);
    if (!password()) return res.status(503).type('html').send(loginPage('This page is not available yet.'));
    if (tooManyTries(ip)) return res.status(429).type('html').send(loginPage('Too many tries. Wait 15 minutes and try again.'));
    if (!safeEqual((req.body && req.body.password) || '', password())) {
      recordFailure(ip);
      return res.status(401).type('html').send(loginPage('That password is not right.'));
    }
    tries.delete(ip);
    setSessionCookie(res);
    res.redirect(303, MOUNT + '/');   // always the story, never a URL from the request
  });

  router.get('/logout', (req, res) => {
    res.clearCookie(COOKIE, { path: MOUNT });
    res.redirect(303, MOUNT + '/login');
  });

  // Everything below needs a signed-in browser: pages get the login page,
  // anything else (data files, embeds) a plain 401
  router.use((req, res, next) => {
    if (isSignedIn(req)) return next();
    if (req.method === 'GET' && (req.path === '/' || req.path === '/index.html')) return res.redirect(303, MOUNT + '/login');
    res.status(401).type('text').send('Password required');
  });

  // The story, its graphics and its data (stories/datacenters/data: CSV, XLSX and the map shapes)
  router.use(express.static(STORY_DIR, {
    index: 'index.html',
    dotfiles: 'deny',
    setHeaders: (res, file) => { if (file.endsWith('.csv')) res.set('Content-Type', 'text/csv; charset=utf-8'); },
  }));

  return router;
}

module.exports = { MOUNT, storyRouter, blocksStaticPath };
