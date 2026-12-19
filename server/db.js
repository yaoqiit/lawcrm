'use strict';
/**
 * 轻量 JSON 持久化存储层
 * - 单进程同步读写 + 原子替换（先写 .tmp 再 rename），避免断电写坏文件
 * - 所有集合挂在 state 上，save() 落盘
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const COLLECTIONS = [
  'users', 'customers', 'consults', 'followups', 'contracts', 'cases',
  'caseNodes', 'caseDocs', 'finances', 'todos', 'handovers', 'logs', 'sessions'
];

let state = null;

function emptyState() {
  const s = { meta: { createdAt: new Date().toISOString(), version: 1 } };
  for (const c of COLLECTIONS) s[c] = [];
  return s;
}

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function load() {
  ensureDir();
  if (!fs.existsSync(DB_FILE)) {
    state = emptyState();
    save();
    return state;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    state = JSON.parse(raw);
    for (const c of COLLECTIONS) if (!Array.isArray(state[c])) state[c] = [];
  } catch (err) {
    // 文件损坏时备份后重建，避免服务起不来
    const bak = DB_FILE + '.broken-' + Date.now();
    try { fs.copyFileSync(DB_FILE, bak); } catch (_) {}
    console.error('[db] db.json 解析失败，已备份到', bak, err.message);
    state = emptyState();
    save();
  }
  return state;
}

function getState() {
  if (!state) load();
  return state;
}

let saveTimer = null;
function save() {
  ensureDir();
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

/** 高频写入合并：300ms 内多次写只落盘一次 */
function saveSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { save(); } catch (e) { console.error('[db] save failed', e.message); }
  }, 300);
}

/** 立即落盘（进程退出前调用，避免防抖窗口内的写入丢失） */
function flush() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (state) save();
}

// 被 kill / Ctrl+C / 正常退出时都要把内存里的改动写回磁盘
process.on('exit', () => { try { flush(); } catch (_) {} });
['SIGINT', 'SIGTERM', 'SIGHUP'].forEach((sig) => {
  process.on(sig, () => {
    try { flush(); } catch (_) {}
    process.exit(0);
  });
});

function table(name) {
  const s = getState();
  if (!s[name]) s[name] = [];
  return s[name];
}

function uid(prefix) {
  return (prefix ? prefix + '_' : '') + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
}

function find(name, id) {
  return table(name).find((x) => x.id === id) || null;
}

function insert(name, doc) {
  const row = Object.assign({ id: uid(name.slice(0, 2)) }, doc, {
    createdAt: doc.createdAt || new Date().toISOString(),
  });
  table(name).push(row);
  saveSoon();
  return row;
}

function update(name, id, patch) {
  const row = find(name, id);
  if (!row) return null;
  Object.assign(row, patch, { updatedAt: new Date().toISOString() });
  saveSoon();
  return row;
}

function remove(name, id) {
  const arr = table(name);
  const i = arr.findIndex((x) => x.id === id);
  if (i < 0) return false;
  arr.splice(i, 1);
  saveSoon();
  return true;
}

function removeWhere(name, predicate) {
  const arr = table(name);
  for (let i = arr.length - 1; i >= 0; i--) if (predicate(arr[i])) arr.splice(i, 1);
  saveSoon();
}

module.exports = {
  DATA_DIR, DB_FILE, COLLECTIONS,
  load, save, saveSoon, flush, getState, table, uid, find, insert, update, remove, removeWhere,
};
