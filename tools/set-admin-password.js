'use strict';
/**
 * 设置管理员登录邮箱与密码（不重置业务数据）
 * 用法：node tools/set-admin-password.js <email> <password>
 * 需在服务停止状态下执行，避免运行中的进程用内存数据覆盖。
 */
const db = require('../server/db');
const auth = require('../server/auth');

const email = String(process.argv[2] || '').trim().toLowerCase();
const password = String(process.argv[3] || '');

if (!email || !password) {
  console.error('用法: node tools/set-admin-password.js <email> <password>');
  process.exit(1);
}

db.load();
const admin = db.table('users').find((u) => u.role === 'admin');
if (!admin) {
  console.error('未找到管理员账号');
  process.exit(1);
}

const dup = db.table('users').find((u) => u.id !== admin.id && String(u.email || '').toLowerCase() === email);
if (dup) {
  console.error('该邮箱已被其他成员占用：' + dup.name);
  process.exit(1);
}

db.update('users', admin.id, { email, password: auth.hashPassword(password) });
db.flush();
console.log(`已更新管理员：${admin.name}  登录邮箱=${email}  密码=${'*'.repeat(password.length)}`);
