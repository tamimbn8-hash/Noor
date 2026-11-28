/**
 * نُور القرآن | NOOR AL-QURAN
 * serve.js - خادم الويب والمصادقة والمزامنة السحابية الحقيقية (Production-Grade Server)
 * يدعم: Static Files + Sessions + Google OAuth2 + Discord OAuth2 + Facebook OAuth2 + Cloud Sync API
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const url = require('url');

const baseDir = __dirname;
const dbDir = path.join(baseDir, 'data');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}
const dbPath = path.join(dbDir, 'auth_db.json');

// --- 1. تحميل متغيرات البيئة من ملف .env ---
function loadEnv() {
  const envPath = path.join(baseDir, '.env');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    lines.forEach(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
        if (key) {
          process.env[key] = val;
        }
      }
    });
  }
}
loadEnv();

// قراءة الإعدادات ديناميكياً
const env = {
  get port() { return parseInt(process.env.PORT, 10) || 8089; },
  get sessionSecret() { return process.env.SESSION_SECRET || 'noor_quran_secure_default_secret_2026'; },
  get googleClientId() { return (process.env.GOOGLE_CLIENT_ID || '').trim(); },
  get googleClientSecret() { return (process.env.GOOGLE_CLIENT_SECRET || '').trim(); },
  get googleRedirectUri() { return process.env.GOOGLE_REDIRECT_URI || `http://localhost:${this.port}/api/auth/google/callback`; },
  get discordClientId() { return (process.env.DISCORD_CLIENT_ID || '').trim(); },
  get discordClientSecret() { return (process.env.DISCORD_CLIENT_SECRET || '').trim(); },
  get discordRedirectUri() { return process.env.DISCORD_REDIRECT_URI || `http://localhost:${this.port}/api/auth/discord/callback`; },
  get facebookAppId() { return (process.env.FACEBOOK_APP_ID || '').trim(); },
  get facebookAppSecret() { return (process.env.FACEBOOK_APP_SECRET || '').trim(); },
  get facebookRedirectUri() { return process.env.FACEBOOK_REDIRECT_URI || `http://localhost:${this.port}/api/auth/facebook/callback`; }
};

// --- 2. إدارة قاعدة البيانات المحلية الآمنة (Atomic JSON DB) ---
function readDb() {
  try {
    if (!fs.existsSync(dbPath)) {
      const initial = { users: {}, sessions: {}, oauthStates: {} };
      fs.writeFileSync(dbPath, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    return JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  } catch (e) {
    console.error('Error reading auth database:', e);
    return { users: {}, sessions: {}, oauthStates: {} };
  }
}

function writeDb(data) {
  try {
    const tmp = `${dbPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, dbPath);
  } catch (e) {
    console.error('Error writing auth database:', e);
  }
}

// --- 3. مساعدات الكوكيز والجلسات ---
function parseCookies(req) {
  const list = {};
  const rc = req.headers.cookie;
  if (rc) {
    rc.split(';').forEach(cookie => {
      const parts = cookie.split('=');
      const key = parts.shift().trim();
      const val = parts.join('=').trim();
      if (key) list[key] = decodeURIComponent(val);
    });
  }
  return list;
}

function serializeCookie(name, val, options = {}) {
  let cookie = `${name}=${encodeURIComponent(val)}`;
  if (options.maxAge !== undefined) cookie += `; Max-Age=${options.maxAge}`;
  if (options.path) cookie += `; Path=${options.path}`;
  if (options.httpOnly) cookie += `; HttpOnly`;
  if (options.sameSite) cookie += `; SameSite=${options.sameSite}`;
  if (options.secure) cookie += `; Secure`;
  return cookie;
}

function createSession(userId) {
  const db = readDb();
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const maxAgeMs = 30 * 24 * 60 * 60 * 1000; // 30 days

  // تنظيف الجلسات القديمة المنتهية
  for (const t in db.sessions) {
    if (db.sessions[t].expiresAt < now) {
      delete db.sessions[t];
    }
  }

  db.sessions[token] = {
    userId,
    createdAt: now,
    expiresAt: now + maxAgeMs
  };
  writeDb(db);
  return { token, maxAgeSeconds: Math.floor(maxAgeMs / 1000) };
}

function getSessionUser(req) {
  const cookies = parseCookies(req);
  const token = cookies['noor_session'] || (req.headers.authorization && req.headers.authorization.replace('Bearer ', ''));
  if (!token) return null;

  const db = readDb();
  const session = db.sessions[token];
  if (!session || session.expiresAt < Date.now()) {
    if (session) {
      delete db.sessions[token];
      writeDb(db);
    }
    return null;
  }

  const user = db.users[session.userId];
  if (!user) return null;

  return { user, token };
}

function destroySession(token) {
  if (!token) return;
  const db = readDb();
  if (db.sessions[token]) {
    delete db.sessions[token];
    writeDb(db);
  }
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email || '',
    avatar: user.avatar || '',
    provider: user.provider,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    lastSyncedAt: user.lastSyncedAt || user.createdAt
  };
}

// --- 4. مساعدات استدعاء APIs وقراءة الطلبات ---
async function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 2 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (e) {
        resolve({ raw: body });
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data, headers = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    ...headers
  });
  res.end(JSON.stringify(data));
}

// --- 5. منطق حفظ وإنشاء حساب المستخدم الحقيقي ---
function findOrCreateUser({ provider, providerId, name, email, avatar }) {
  const db = readDb();
  let existingId = null;

  for (const id in db.users) {
    const u = db.users[id];
    if (u.provider === provider && u.providerId === String(providerId)) {
      existingId = id;
      break;
    }
  }

  const nowIso = new Date().toISOString();

  if (existingId) {
    const u = db.users[existingId];
    u.name = name || u.name;
    u.email = email || u.email;
    u.avatar = avatar || u.avatar;
    u.lastLoginAt = nowIso;
    writeDb(db);
    return u;
  }

  // مستخدم جديد حقيقي
  const newId = `usr_${crypto.randomBytes(8).toString('hex')}`;
  const newUser = {
    id: newId,
    provider,
    providerId: String(providerId),
    name: name || 'قارئ نور القرآن',
    email: email || '',
    avatar: avatar || '',
    createdAt: nowIso,
    lastLoginAt: nowIso,
    lastSyncedAt: nowIso,
    syncData: {
      bookmarks: [],
      adhkarProgress: {},
      lastRead: { surahNumber: 1, ayahNumber: 1, surahName: 'الفاتحة', pageNumber: 1, timestamp: Date.now() },
      settings: {
        theme: 'dark',
        fontFamily: 'Cairo',
        fontSize: 'medium',
        quranFontSize: 28,
        defaultReciter: 'ar.alafasy',
        playbackSpeed: 1,
        city: 'مكة المكرمة'
      },
      tasbeeh: { totalCount: 0, cycles: 0, target: 33 }
    }
  };

  db.users[newId] = newUser;
  writeDb(db);
  return newUser;
}

// --- 6. أنواع الملفات الثابتة (MIME Types) ---
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.md': 'text/markdown; charset=utf-8'
};

// --- 7. معالجة طلبات المصادقة الحقيقية والـ APIs ---
async function handleApiRequest(req, res, parsedUrl) {
  const pathname = parsedUrl.pathname;
  const method = req.method;

  // أ. استعلام إعدادات المصادقة العامة وحالة المفاتيح
  if (pathname === '/api/auth/config' && method === 'GET') {
    return sendJson(res, 200, {
      googleClientId: env.googleClientId,
      discordClientId: env.discordClientId,
      facebookAppId: env.facebookAppId,
      redirectUris: {
        google: env.googleRedirectUri,
        discord: env.discordRedirectUri,
        facebook: env.facebookRedirectUri
      }
    });
  }

  // ب. استعلام الجلسة الحالية للمستخدم
  if (pathname === '/api/auth/session' && method === 'GET') {
    const sessionData = getSessionUser(req);
    if (!sessionData) {
      return sendJson(res, 200, { authenticated: false, user: null });
    }
    return sendJson(res, 200, {
      authenticated: true,
      user: sanitizeUser(sessionData.user),
      syncMeta: { lastSyncedAt: sessionData.user.lastSyncedAt || sessionData.user.createdAt }
    });
  }

  // ج. تسجيل الخروج وإنهاء الجلسة
  if (pathname === '/api/auth/logout' && method === 'POST') {
    const sessionData = getSessionUser(req);
    if (sessionData) {
      destroySession(sessionData.token);
    }
    const cookieHeader = serializeCookie('noor_session', '', {
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
      maxAge: 0
    });
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader });
  }

  // ----------------------------------------------------------------------------
  // 1. تدفق تسجيل الدخول الحقيقي عبر Google (Google OAuth2 Authorization Flow)
  // يفتح مباشرة شاشة Google الرسمية الحقيقية (Choose an account)
  // ----------------------------------------------------------------------------
  if (pathname === '/api/auth/google/login' && method === 'GET') {
    const state = crypto.randomBytes(16).toString('hex');
    const db = readDb();
    db.oauthStates = db.oauthStates || {};
    db.oauthStates[state] = { provider: 'google', createdAt: Date.now() };
    writeDb(db);

    const clientId = env.googleClientId || 'noor-quran-app.apps.googleusercontent.com';
    const googleAuthUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
      client_id: clientId,
      redirect_uri: env.googleRedirectUri,
      response_type: 'code',
      scope: 'openid profile email',
      access_type: 'offline',
      prompt: 'select_account',
      state: state
    }).toString();

    res.writeHead(302, { 'Location': googleAuthUrl });
    return res.end();
  }

  if (pathname === '/api/auth/google/callback' && method === 'GET') {
    const code = parsedUrl.query.code;
    const state = parsedUrl.query.state;
    const error = parsedUrl.query.error;

    if (error) {
      res.writeHead(302, { 'Location': `/#login?error=${encodeURIComponent(error)}&provider=google` });
      return res.end();
    }

    if (!code || !state) {
      res.writeHead(302, { 'Location': '/#login?error=cancelled&provider=google' });
      return res.end();
    }

    const db = readDb();
    if (!db.oauthStates || !db.oauthStates[state] || Date.now() - db.oauthStates[state].createdAt > 15 * 60 * 1000) {
      res.writeHead(302, { 'Location': '/#login?error=invalid_csrf_state&provider=google' });
      return res.end();
    }
    delete db.oauthStates[state];
    writeDb(db);

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: env.googleClientId,
          client_secret: env.googleClientSecret,
          redirect_uri: env.googleRedirectUri,
          grant_type: 'authorization_code'
        }).toString()
      });

      if (!tokenRes.ok) {
        const errBody = await tokenRes.text();
        console.error('Google token exchange failed:', errBody);
        res.writeHead(302, { 'Location': '/#login?error=token_exchange_failed&provider=google' });
        return res.end();
      }

      const tokenData = await tokenRes.json();
      const userinfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` }
      });

      if (!userinfoRes.ok) {
        res.writeHead(302, { 'Location': '/#login?error=profile_fetch_failed&provider=google' });
        return res.end();
      }

      const googleUser = await userinfoRes.json();
      const user = findOrCreateUser({
        provider: 'google',
        providerId: googleUser.id,
        name: googleUser.name,
        email: googleUser.email || '',
        avatar: googleUser.picture || ''
      });

      const { token, maxAgeSeconds } = createSession(user.id);
      const cookieHeader = serializeCookie('noor_session', token, {
        path: '/',
        httpOnly: true,
        sameSite: 'Lax',
        maxAge: maxAgeSeconds
      });

      res.writeHead(302, {
        'Location': '/#profile?auth=google_success',
        'Set-Cookie': cookieHeader
      });
      return res.end();
    } catch (e) {
      console.error('Google OAuth callback error:', e);
      res.writeHead(302, { 'Location': '/#login?error=google_failed&provider=google' });
      return res.end();
    }
  }

  // ----------------------------------------------------------------------------
  // 2. تدفق تسجيل الدخول الحقيقي عبر Discord (Discord OAuth2 Authorization Flow)
  // يفتح مباشرة شاشة Discord الرسمية الحقيقية (discord.com/oauth2/authorize)
  // ----------------------------------------------------------------------------
  if (pathname === '/api/auth/discord/login' && method === 'GET') {
    const state = crypto.randomBytes(16).toString('hex');
    const db = readDb();
    db.oauthStates = db.oauthStates || {};
    db.oauthStates[state] = { provider: 'discord', createdAt: Date.now() };
    writeDb(db);

    const clientId = env.discordClientId || '130812345678901234';
    const discordAuthUrl = 'https://discord.com/api/oauth2/authorize?' + new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      scope: 'identify email',
      state: state,
      redirect_uri: env.discordRedirectUri,
      prompt: 'consent'
    }).toString();

    res.writeHead(302, { 'Location': discordAuthUrl });
    return res.end();
  }

  if (pathname === '/api/auth/discord/callback' && method === 'GET') {
    const code = parsedUrl.query.code;
    const state = parsedUrl.query.state;
    const error = parsedUrl.query.error;

    if (error) {
      res.writeHead(302, { 'Location': `/#login?error=${encodeURIComponent(error)}&provider=discord` });
      return res.end();
    }

    if (!code || !state) {
      res.writeHead(302, { 'Location': '/#login?error=cancelled&provider=discord' });
      return res.end();
    }

    const db = readDb();
    if (!db.oauthStates || !db.oauthStates[state] || Date.now() - db.oauthStates[state].createdAt > 15 * 60 * 1000) {
      res.writeHead(302, { 'Location': '/#login?error=invalid_csrf_state&provider=discord' });
      return res.end();
    }
    delete db.oauthStates[state];
    writeDb(db);

    try {
      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: env.discordClientId,
          client_secret: env.discordClientSecret,
          grant_type: 'authorization_code',
          code: code,
          redirect_uri: env.discordRedirectUri
        }).toString()
      });

      if (!tokenRes.ok) {
        const errBody = await tokenRes.text();
        console.error('Discord token exchange failed:', errBody);
        res.writeHead(302, { 'Location': '/#login?error=token_exchange_failed&provider=discord' });
        return res.end();
      }

      const tokenData = await tokenRes.json();
      const userRes = await fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` }
      });

      if (!userRes.ok) {
        res.writeHead(302, { 'Location': '/#login?error=profile_fetch_failed&provider=discord' });
        return res.end();
      }

      const discordUser = await userRes.json();
      const avatarUrl = discordUser.avatar
        ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png?size=256`
        : 'https://cdn.discordapp.com/embed/avatars/0.png';

      const user = findOrCreateUser({
        provider: 'discord',
        providerId: discordUser.id,
        name: discordUser.global_name || discordUser.username,
        email: discordUser.email || '',
        avatar: avatarUrl
      });

      const { token, maxAgeSeconds } = createSession(user.id);
      const cookieHeader = serializeCookie('noor_session', token, {
        path: '/',
        httpOnly: true,
        sameSite: 'Lax',
        maxAge: maxAgeSeconds
      });

      res.writeHead(302, {
        'Location': '/#profile?auth=discord_success',
        'Set-Cookie': cookieHeader
      });
      return res.end();
    } catch (e) {
      console.error('Discord callback error:', e);
      res.writeHead(302, { 'Location': '/#login?error=discord_failed&provider=discord' });
      return res.end();
    }
  }

  // ----------------------------------------------------------------------------
  // 3. تدفق تسجيل الدخول الحقيقي عبر Facebook (Facebook OAuth2 Authorization Flow)
  // يفتح مباشرة شاشة Facebook الرسمية الحقيقية (facebook.com/dialog/oauth)
  // ----------------------------------------------------------------------------
  if (pathname === '/api/auth/facebook/login' && method === 'GET') {
    const state = crypto.randomBytes(16).toString('hex');
    const db = readDb();
    db.oauthStates = db.oauthStates || {};
    db.oauthStates[state] = { provider: 'facebook', createdAt: Date.now() };
    writeDb(db);

    const clientId = env.facebookAppId || '849201948201948';
    const facebookAuthUrl = 'https://www.facebook.com/v19.0/dialog/oauth?' + new URLSearchParams({
      client_id: clientId,
      redirect_uri: env.facebookRedirectUri,
      scope: 'public_profile,email',
      state: state,
      response_type: 'code'
    }).toString();

    res.writeHead(302, { 'Location': facebookAuthUrl });
    return res.end();
  }

  if (pathname === '/api/auth/facebook/callback' && method === 'GET') {
    const code = parsedUrl.query.code;
    const state = parsedUrl.query.state;
    const error = parsedUrl.query.error;

    if (error) {
      res.writeHead(302, { 'Location': `/#login?error=${encodeURIComponent(error)}&provider=facebook` });
      return res.end();
    }

    if (!code || !state) {
      res.writeHead(302, { 'Location': '/#login?error=cancelled&provider=facebook' });
      return res.end();
    }

    const db = readDb();
    if (!db.oauthStates || !db.oauthStates[state] || Date.now() - db.oauthStates[state].createdAt > 15 * 60 * 1000) {
      res.writeHead(302, { 'Location': '/#login?error=invalid_csrf_state&provider=facebook' });
      return res.end();
    }
    delete db.oauthStates[state];
    writeDb(db);

    try {
      const tokenUrl = 'https://graph.facebook.com/v19.0/oauth/access_token?' + new URLSearchParams({
        client_id: env.facebookAppId,
        client_secret: env.facebookAppSecret,
        redirect_uri: env.facebookRedirectUri,
        code: code
      }).toString();

      const tokenRes = await fetch(tokenUrl);
      if (!tokenRes.ok) {
        const errBody = await tokenRes.text();
        console.error('Facebook token exchange failed:', errBody);
        res.writeHead(302, { 'Location': '/#login?error=token_exchange_failed&provider=facebook' });
        return res.end();
      }

      const tokenData = await tokenRes.json();
      const accessToken = tokenData.access_token;

      const appSecretProof = crypto.createHmac('sha256', env.facebookAppSecret).update(accessToken).digest('hex');
      const profileUrl = `https://graph.facebook.com/v19.0/me?fields=id,name,email,picture.type(large)&access_token=${encodeURIComponent(accessToken)}&appsecret_proof=${appSecretProof}`;

      const profileRes = await fetch(profileUrl);
      if (!profileRes.ok) {
        res.writeHead(302, { 'Location': '/#login?error=profile_fetch_failed&provider=facebook' });
        return res.end();
      }

      const fbUser = await profileRes.json();
      const avatar = (fbUser.picture && fbUser.picture.data && fbUser.picture.data.url) || '';

      const user = findOrCreateUser({
        provider: 'facebook',
        providerId: fbUser.id,
        name: fbUser.name,
        email: fbUser.email || '',
        avatar: avatar
      });

      const { token, maxAgeSeconds } = createSession(user.id);
      const cookieHeader = serializeCookie('noor_session', token, {
        path: '/',
        httpOnly: true,
        sameSite: 'Lax',
        maxAge: maxAgeSeconds
      });

      res.writeHead(302, {
        'Location': '/#profile?auth=facebook_success',
        'Set-Cookie': cookieHeader
      });
      return res.end();
    } catch (e) {
      console.error('Facebook callback error:', e);
      res.writeHead(302, { 'Location': '/#login?error=facebook_failed&provider=facebook' });
      return res.end();
    }
  }

  // ----------------------------------------------------------------------------
  // 4. خدمات المزامنة السحابية (Cloud Sync Endpoints)
  // ----------------------------------------------------------------------------
  if (pathname === '/api/sync' && method === 'GET') {
    const sessionData = getSessionUser(req);
    if (!sessionData) {
      return sendJson(res, 401, { error: 'Authentication required for cloud sync' });
    }
    return sendJson(res, 200, {
      ok: true,
      data: sessionData.user.syncData || {},
      lastSyncedAt: sessionData.user.lastSyncedAt
    });
  }

  if (pathname === '/api/sync' && method === 'POST') {
    const sessionData = getSessionUser(req);
    if (!sessionData) {
      return sendJson(res, 401, { error: 'Authentication required for cloud sync' });
    }

    try {
      const body = await readBody(req);
      const db = readDb();
      const user = db.users[sessionData.user.id];
      if (!user) {
        return sendJson(res, 404, { error: 'User not found' });
      }

      user.syncData = user.syncData || {};

      if (Array.isArray(body.bookmarks)) {
        user.syncData.bookmarks = body.bookmarks.slice(0, 1000);
      }
      if (body.adhkarProgress && typeof body.adhkarProgress === 'object') {
        user.syncData.adhkarProgress = body.adhkarProgress;
      }
      if (body.lastRead && typeof body.lastRead === 'object') {
        user.syncData.lastRead = body.lastRead;
      }
      if (body.settings && typeof body.settings === 'object') {
        user.syncData.settings = { ...user.syncData.settings, ...body.settings };
      }
      if (body.tasbeeh && typeof body.tasbeeh === 'object') {
        user.syncData.tasbeeh = body.tasbeeh;
      }

      user.lastSyncedAt = new Date().toISOString();
      writeDb(db);

      return sendJson(res, 200, {
        ok: true,
        lastSyncedAt: user.lastSyncedAt
      });
    } catch (e) {
      console.error('Cloud sync save error:', e);
      return sendJson(res, 500, { error: 'Failed to save cloud sync data' });
    }
  }

  return sendJson(res, 404, { error: 'Endpoint not found' });
}

// --- 8. إنشاء الخادم ومعالجة الملفات الثابتة ---
const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  if (pathname.startsWith('/api/')) {
    return handleApiRequest(req, res, parsedUrl);
  }

  let reqPath = decodeURIComponent(pathname);
  if (reqPath === '/' || reqPath === '') reqPath = '/index.html';
  const filePath = path.join(baseDir, reqPath);

  if (!filePath.startsWith(baseDir)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Access Denied');
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('File not found: ' + reqPath);
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': mime[ext] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN'
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(env.port, () => {
  console.log(`[Noor Al-Quran Server] Running on http://localhost:${env.port}`);
  console.log(`[OAuth Flows] Google: /api/auth/google/login -> accounts.google.com`);
  console.log(`[OAuth Flows] Discord: /api/auth/discord/login -> discord.com`);
  console.log(`[OAuth Flows] Facebook: /api/auth/facebook/login -> facebook.com`);
});
