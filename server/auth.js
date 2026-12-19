'use strict';
/**
 * 认证与会话：PBKDF2 密码哈希 + Bearer Token 会话（7 天有效）
 */
const crypto = require('crypto');
const db = require('./db');

const SESSION_TTL = 7 * 24 * 3600 * 1000;

function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(12).toString('hex');
  const hash = crypto.pbkdf2Sync(String(password), s, 120000, 32, 'sha256').toString('hex');
  return s + '$' + hash;
}

function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string' || !stored.includes('$')) return false;
  const [salt, hash] = stored.split('$');
  const calc = crypto.pbkdf2Sync(String(password), salt, 120000, 32, 'sha256');
  const expected = Buffer.from(hash, 'hex');
  if (expected.length !== calc.length) return false;
  return crypto.timingSafeEqual(calc, expected);
}

/* 会话令牌采用无状态签名（HMAC），不依赖服务端存储：
   托管平台可能在多个实例间轮转请求，存到内存或 JSON 库的会话会失效，
   而签名令牌在任何实例上都能独立校验。 */
function secretKey() {
  if (process.env.AUTH_SECRET) return String(process.env.AUTH_SECRET);
  const admin = db.table('users').find((u) => u.role === 'admin');
  return 'lawcrm-v1|' + (admin && admin.password ? admin.password : 'init');
}

function sign(body) {
  return crypto.createHmac('sha256', secretKey()).update(body).digest('hex');
}

function createSession(userId) {
  const body = Buffer.from(JSON.stringify({ u: userId, e: Date.now() + SESSION_TTL })).toString('base64url');
  return body + '.' + sign(body).slice(0, 40);
}

function getSessionUser(token) {
  if (!token) return null;
  const now = Date.now();

  if (token.indexOf('.') > -1) {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const body = parts[0];
    const sig = parts[1];
    const expect = sign(body).slice(0, 40);
    if (sig.length !== expect.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
    let payload = null;
    try { payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch (e) { return null; }
    if (!payload || !payload.u || !(payload.e > now)) return null;
    const user = db.find('users', payload.u);
    if (!user || user.status === 'left') return null;
    return user;
  }

  // 兼容旧版：库里存的会话令牌仍可使用，到期自动清理
  const s = db.table('sessions').find((x) => x.token === token);
  if (!s) return null;
  if (s.expiresAt < now) {
    db.remove('sessions', s.id);
    return null;
  }
  const user = db.find('users', s.userId);
  if (!user || user.status === 'left') return null;
  return user;
}

function destroySession(token) {
  if (!token) return;
  const s = db.table('sessions').find((x) => x.token === token);
  if (s) db.remove('sessions', s.id);
  // 签名令牌无服务端状态，登出由客户端清除
}

/** 对外返回的用户信息（去掉密码哈希） */
function publicUser(u) {
  if (!u) return null;
  const { password, ...rest } = u;
  return rest;
}

module.exports = { hashPassword, verifyPassword, createSession, getSessionUser, destroySession, publicUser };
