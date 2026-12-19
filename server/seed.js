'use strict';
/**
 * 演示数据生成器
 * 用法：node server/seed.js --force
 * 生成：8 名成员 / 60 位客户 / 46 件案件 / 合同 / 财务流水 / 待办 / 一次完整业务交接 / 操作日志
 */
process.env.DATA_DIR = process.env.DATA_DIR || require('path').join(__dirname, '..', 'data');
const db = require('./db');
const { hashPassword } = require('./auth');

// ---------- 固定伪随机，保证每次生成结果一致 ----------
let _seed = 20261125;
function rnd() {
  _seed = (_seed * 1103515245 + 12345) & 0x7fffffff;
  return _seed / 0x7fffffff;
}
function pick(arr) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }
function int(min, max) { return min + Math.floor(rnd() * (max - min + 1)); }
function pad(n) { return String(n).padStart(2, '0'); }
function ymd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function iso(d) { return d.toISOString(); }
function daysAgo(n) { const d = new Date(); d.setHours(10, 0, 0, 0); d.setDate(d.getDate() - n); return d; }
function monthDay(offset, day) {
  const d = new Date();
  const target = new Date(d.getFullYear(), d.getMonth() + offset, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, maxDay));
  target.setHours(10, 0, 0, 0);
  return target;
}

const NOW = new Date();
const YEAR = NOW.getFullYear();
const THIS_MONTH = ymd(new Date(YEAR, NOW.getMonth(), 1)).slice(0, 7);
const LAST_MONTH = ymd(new Date(YEAR, NOW.getMonth() - 1, 1)).slice(0, 7);

const SURNAMES = ['张', '王', '李', '赵', '刘', '陈', '杨', '黄', '周', '吴', '徐', '孙', '马', '朱', '胡', '郭', '何', '林', '罗', '高'];
const GIVEN = ['女士', '先生', '总', '经理'];
const COMPANIES = [
  '北京远航科技有限公司', '上海恒瑞贸易有限公司', '深圳市云启智能科技有限公司', '杭州润泽建设工程有限公司',
  '青岛海联物流有限公司', '南京康泰医疗器械有限公司', '成都锦程文化传播有限公司', '苏州精工机械制造有限公司',
  '广州晟达供应链管理有限公司', '天津北方能源集团有限公司', '武汉光谷软件服务有限公司', '西安长风置业有限公司',
  '济南泉城食品有限公司', '烟台蓝海水产有限公司', '合肥智联电子有限公司', '长沙湘江建材有限公司',
  '郑州豫兴实业有限公司', '重庆两江融资租赁有限公司', '福州闽盛纺织有限公司', '无锡华翔精密模具有限公司',
];
const CASE_TYPES = ['合同纠纷', '劳动争议', '婚姻家事', '刑事辩护', '知识产权', '交通事故', '建设工程', '股权纠纷', '民间借贷', '行政诉讼'];
const COURTS = [
  '北京市朝阳区人民法院', '北京市海淀区人民法院', '北京市第三中级人民法院', '上海市浦东新区人民法院',
  '深圳市南山区人民法院', '杭州市余杭区人民法院', '烟台市芝罘区人民法院', '天津市和平区人民法院',
];
const SOURCES = ['官网咨询', '朋友介绍', '企业转介', '短视频获客', '线下拜访', '老客户推荐'];

const USERS = [
  { username: 'admin', password: '123456', email: 'yuzhikun@yaoqiit.cn', name: '于志远', title: '主任 / 高级合伙人', role: 'admin', status: 'active', phone: '13800000001', color: '#1E3D2F', joinDate: '2016-03-01', specialty: '公司治理、重大商事诉讼' },
  { username: 'lisi', password: '123456', email: 'lisi@yaoqiit.cn', name: '李思', title: '执业律师', role: 'lawyer', status: 'active', phone: '13800000002', color: '#8C6A3F', joinDate: '2021-07-12', specialty: '合同纠纷、知识产权' },
  { username: 'zhangming', password: '123456', email: 'zhangming@yaoqiit.cn', name: '张明', title: '执业律师', role: 'lawyer', status: 'left', phone: '13800000003', color: '#5A6B5D', joinDate: '2019-04-08', leftDate: ymd(daysAgo(190)), specialty: '建设工程、房地产' },
  { username: 'wangxue', password: '123456', email: 'wangxue@yaoqiit.cn', name: '王雪', title: '执业律师', role: 'lawyer', status: 'active', phone: '13800000004', color: '#7A5C3E', joinDate: '2020-09-01', specialty: '婚姻家事、继承' },
  { username: 'chenhao', password: '123456', email: 'chenhao@yaoqiit.cn', name: '陈浩', title: '律师助理', role: 'lawyer', status: 'active', phone: '13800000005', color: '#46604F', joinDate: '2023-06-15', specialty: '民商事诉讼辅助' },
  { username: 'zhaomin', password: '123456', email: 'zhaomin@yaoqiit.cn', name: '赵敏', title: '财务 / 行政主管', role: 'finance', status: 'active', phone: '13800000006', color: '#9A7B4F', joinDate: '2018-02-26', specialty: '律所经营核算' },
  { username: 'sunqi', password: '123456', email: 'sunqi@yaoqiit.cn', name: '孙琪', title: '执业律师', role: 'lawyer', status: 'active', phone: '13800000007', color: '#3E5A4B', joinDate: '2022-03-14', specialty: '劳动争议、工伤赔偿' },
  { username: 'liuyang', password: '123456', email: 'liuyang@yaoqiit.cn', name: '刘洋', title: '实习律师', role: 'lawyer', status: 'active', phone: '13800000008', color: '#6B7F6E', joinDate: '2025-11-03', specialty: '诉讼文书、证据整理' },
];

function reset() {
  const state = db.getState();
  for (const key of db.COLLECTIONS) state[key] = [];
  db.save();
}

function seed() {
  reset();
  const st = db.getState();

  // ---------- 成员 ----------
  const users = USERS.map((u) => {
    const row = {
      id: db.uid('us'),
      username: u.username,
      password: hashPassword(u.password),
      email: u.email || '',
      name: u.name,
      title: u.title,
      role: u.role,
      status: u.status,
      phone: u.phone,
      color: u.color,
      joinDate: u.joinDate,
      leftDate: u.leftDate || null,
      specialty: u.specialty,
      createdAt: iso(new Date(u.joinDate)),
    };
    st.users.push(row);
    return row;
  });
  const byName = (n) => users.find((u) => u.name === n);
  const activeLawyers = users.filter((u) => u.status === 'active' && u.role !== 'finance');
  const zhangming = byName('张明');
  const lisi = byName('李思');
  const yulaoban = byName('于志远');
  const zhaomin = byName('赵敏');

  // ---------- 客户 ----------
  // 前 8 位为核心客户，带完整故事线
  const coreCustomers = [
    { name: '张女士', type: 'person', phone: '139****6621', company: '', source: '官网咨询', level: 'key', status: 'signed', ownerId: lisi.id, tags: ['婚姻家事', '高意向'], remark: '离婚财产分割，涉及两套房产与公司股权，客户对隐私要求高。' },
    { name: '北京远航科技有限公司', type: 'company', phone: '138****8888', company: '北京远航科技有限公司', source: '企业转介', level: 'key', status: 'signed', ownerId: lisi.id, tags: ['重点客户', '合同纠纷', '年度法律顾问'], remark: '原由张明律师负责，2024-05-20 完成交接至李思律师。' },
    { name: '上海恒瑞贸易有限公司', type: 'company', phone: '136****2233', company: '上海恒瑞贸易有限公司', source: '老客户推荐', level: 'key', status: 'signed', ownerId: yulaoban.id, tags: ['买卖合同', '涉外'], remark: '长期法律顾问单位，年度顾问费 12 万元。' },
    { name: '刘先生', type: 'person', phone: '137****4410', company: '', source: '朋友介绍', level: 'normal', status: 'following', ownerId: byName('王雪').id, tags: ['继承纠纷'], remark: '遗产继承，三兄妹意见分歧，处于方案沟通阶段。' },
    { name: '深圳市云启智能科技有限公司', type: 'company', phone: '135****7788', company: '深圳市云启智能科技有限公司', source: '短视频获客', level: 'key', status: 'signed', ownerId: byName('孙琪').id, tags: ['劳动争议', '批量案件'], remark: '员工集体仲裁，涉及 11 名员工。' },
    { name: '杭州润泽建设工程有限公司', type: 'company', phone: '133****9900', company: '杭州润泽建设工程有限公司', source: '线下拜访', level: 'normal', status: 'signed', ownerId: byName('王雪').id, tags: ['建设工程', '工程款'], remark: '工程款结算纠纷，标的 286 万元。' },
    { name: '陈先生', type: 'person', phone: '150****3321', company: '', source: '官网咨询', level: 'potential', status: 'consult', ownerId: byName('陈浩').id, tags: ['交通事故'], remark: '交通事故人身损害赔偿，首次咨询，尚未面谈。' },
    { name: '青岛海联物流有限公司', type: 'company', phone: '186****5544', company: '青岛海联物流有限公司', source: '企业转介', level: 'normal', status: 'signed', ownerId: yulaoban.id, tags: ['运输合同', '常年顾问'], remark: '货运合同违约索赔。' },
  ];

  const customers = [];
  coreCustomers.forEach((c, i) => {
    const row = Object.assign({
      id: db.uid('cu'),
      consultCount: int(2, 6),
      followCount: int(3, 8),
      contractAmount: 0,
      createdAt: iso(daysAgo(120 - i * 9)),
      lastFollowAt: iso(daysAgo(int(1, 9))),
    }, c);
    st.customers.push(row);
    customers.push(row);
  });

  const LEVELS = ['key', 'normal', 'normal', 'potential'];
  for (let i = 0; i < 52; i++) {
    const isCompany = rnd() > 0.45;
    const company = isCompany ? COMPANIES[i % COMPANIES.length] + (i >= COMPANIES.length ? `（${i}）` : '') : '';
    const name = isCompany ? company : pick(SURNAMES) + pick(GIVEN);
    const status = pick(['signed', 'signed', 'following', 'consult', 'consult', 'lost']);
    const row = {
      id: db.uid('cu'),
      name,
      type: isCompany ? 'company' : 'person',
      company,
      phone: `${pick(['138', '139', '137', '136', '150', '186', '133'])}****${int(1000, 9999)}`,
      source: pick(SOURCES),
      level: pick(LEVELS),
      status,
      ownerId: pick(activeLawyers).id,
      tags: [pick(CASE_TYPES)],
      remark: '',
      consultCount: int(1, 5),
      followCount: int(1, 7),
      contractAmount: 0,
      createdAt: iso(daysAgo(int(10, 300))),
      lastFollowAt: iso(daysAgo(int(0, 40))),
    };
    st.customers.push(row);
    customers.push(row);
  }

  // ---------- 案件 ----------
  const STAGE_PLAN = [
    ['咨询', 9, 8], ['受理', 5, 14], ['办案中', 18, 45], ['待结案', 4, 60], ['已结案', 7, 90], ['已归档', 3, 150],
  ];
  const cases = [];
  let caseSeq = 1200;
  const signedCustomers = customers.filter((c) => c.status === 'signed' || c.status === 'following');
  const allCaseOwners = [lisi, yulaoban, byName('王雪'), byName('孙琪'), byName('陈浩'), byName('刘洋')];

  STAGE_PLAN.forEach(([stage, count, ageDays]) => {
    for (let i = 0; i < count; i++) {
      caseSeq += int(1, 40);
      const cust = signedCustomers[Math.floor(rnd() * signedCustomers.length)];
      const type = pick(CASE_TYPES);
      const owner = pick(allCaseOwners);
      const progressMap = { '咨询': 5, '受理': 20, '办案中': 60, '待结案': 85, '已结案': 100, '已归档': 100 };
      const created = daysAgo(ageDays + int(0, 60));
      const row = {
        id: db.uid('ca'),
        no: `(${YEAR})京0105民初${caseSeq}号`,
        title: `${cust.name}${type}案`,
        customerId: cust.id,
        type,
        stage,
        progress: progressMap[stage] + (stage === '办案中' ? int(-15, 25) : int(-5, 5)),
        ownerId: owner.id,
        teamIds: [owner.id, pick(allCaseOwners).id].filter((v, idx, a) => a.indexOf(v) === idx),
        court: pick(COURTS),
        nextHearing: ['受理', '办案中'].includes(stage) ? ymd(daysAgo(-int(-6, 25))) : null,
        amount: int(3, 60) * 10000,
        status: stage === '已归档' || stage === '已结案' ? 'closed' : 'active',
        handoverStatus: null,
        createdAt: iso(created),
        closedAt: ['已结案', '已归档'].includes(stage) ? iso(daysAgo(int(1, 40))) : null,
      };
      row.progress = Math.max(3, Math.min(100, row.progress));
      st.cases.push(row);
      cases.push(row);
    }
  });

  // 案件关键节点
  const NODE_TEMPLATE = ['立案受理', '证据交换', '庭前会议', '开庭审理', '判决 / 调解'];
  cases.forEach((c) => {
    const idx = { '咨询': 0, '受理': 1, '办案中': 2, '待结案': 4, '已结案': 5, '已归档': 5 }[c.stage];
    NODE_TEMPLATE.forEach((name, i) => {
      let status = 'pending';
      if (i < idx) status = 'done';
      else if (i === idx) status = c.stage === '咨询' ? 'pending' : 'doing';
      if (['已结案', '已归档'].includes(c.stage)) status = 'done';
      st.caseNodes.push({
        id: db.uid('cn'),
        caseId: c.id,
        name,
        date: status === 'pending' ? null : ymd(daysAgo(int(2, 120))),
        status,
        operatorId: c.ownerId,
        createdAt: c.createdAt,
      });
    });
    // 案件文书
    const docPool = ['起诉状.pdf', '证据清单.pdf', '庭审笔录.pdf', '委托代理合同.pdf', '法律意见书.pdf', '判决书.pdf'];
    const docCount = int(2, 5);
    for (let i = 0; i < docCount; i++) {
      st.caseDocs.push({
        id: db.uid('cd'),
        caseId: c.id,
        name: docPool[i],
        ext: 'pdf',
        size: int(120, 3600) * 1024,
        uploaderId: c.ownerId,
        createdAt: iso(daysAgo(int(1, 100))),
      });
    }
    // 待办
    if (c.stage !== '已归档') {
      const todoTitles = ['证据保全申请', '庭前会议准备', '补充证据提交', '客户回访', '结案报告整理', '诉讼费缴纳'];
      const n = int(1, 3);
      for (let i = 0; i < n; i++) {
        const due = daysAgo(int(-20, 30));
        const isOverdue = due.getTime() < Date.now();
        st.todos.push({
          id: db.uid('td'),
          title: pick(todoTitles),
          caseId: c.id,
          customerId: c.customerId,
          dueDate: ymd(due),
          status: isOverdue ? (rnd() > 0.6 ? 'done' : 'overdue') : 'pending',
          ownerId: c.ownerId,
          createdAt: iso(daysAgo(int(1, 30))),
        });
      }
    }
  });

  // ---------- 合同 ----------
  customers.filter((c) => c.status === 'signed').forEach((cust) => {
    const c = cases.find((x) => x.customerId === cust.id);
    const amount = c ? c.amount : int(2, 30) * 10000;
    const signDate = ymd(daysAgo(int(5, 260)));
    const receivedRate = pick([0, 0.3, 0.5, 0.69, 1, 1]);
    const row = {
      id: db.uid('ct'),
      no: `HT${signDate.replace(/-/g, '')}${int(10, 99)}`,
      customerId: cust.id,
      caseId: c ? c.id : null,
      title: `${cust.name}${c ? c.type : '法律顾问'}委托合同`,
      amount,
      received: Math.round(amount * receivedRate),
      signDate,
      status: receivedRate >= 1 ? 'settled' : 'active',
      ownerId: cust.ownerId,
      createdAt: iso(new Date(signDate)),
    };
    st.contracts.push(row);
    cust.contractAmount = amount;
  });

  // ---------- 财务流水 ----------
  // 收入（律师费确认）、成本（办案支出）、回款
  const incomeCats = ['诉讼代理费', '法律顾问费', '非诉专项服务', '刑事辩护费', '文书代写'];
  const costCats = ['差旅费', '鉴定费', '调查取证费', '外包协作费', '诉讼费垫付'];
  for (let m = -5; m <= 0; m++) {
    const cnt = m === 0 ? 6 : 5;
    let incomeTotal = 0;
    for (let i = 0; i < cnt; i++) {
      const c = pick(cases);
      const amount = int(8, 55) * 1000;
      incomeTotal += amount;
      st.finances.push({
        id: db.uid('fi'), type: 'income', category: pick(incomeCats),
        amount, date: ymd(monthDay(m, int(2, 27))),
        caseId: c.id, customerId: c.customerId, note: `${c.title} 律师费`, operatorId: zhaomin.id,
        createdAt: iso(monthDay(m, 1)),
      });
    }
    // 成本按当月收入的 30%~42% 摊销，贴近律所真实成本结构
    const costTotal = Math.round(incomeTotal * (0.3 + rnd() * 0.12));
    const parts = m === 0 ? 5 : 4;
    let remain = costTotal;
    for (let i = 0; i < parts; i++) {
      const c = pick(cases);
      const amount = i === parts - 1 ? Math.max(1000, remain) : Math.round((costTotal / parts) * (0.7 + rnd() * 0.6));
      remain -= amount;
      st.finances.push({
        id: db.uid('fi'), type: 'cost', category: pick(costCats),
        amount, date: ymd(monthDay(m, int(2, 27))),
        caseId: c.id, customerId: c.customerId, note: `${c.title} 办案支出`, operatorId: zhaomin.id,
        createdAt: iso(monthDay(m, 1)),
      });
    }
    const rcnt = m === 0 ? 8 : 6;
    for (let i = 0; i < rcnt; i++) {
      const ct = st.contracts.length ? pick(st.contracts) : null;
      st.finances.push({
        id: db.uid('fi'), type: 'receipt', category: '合同回款',
        amount: int(3, 18) * 10000, date: ymd(monthDay(m, int(1, 27))),
        caseId: ct ? ct.caseId : null, customerId: ct ? ct.customerId : null,
        contractId: ct ? ct.id : null,
        note: ct ? `${ct.title} 回款` : '案件回款', operatorId: zhaomin.id,
        createdAt: iso(monthDay(m, 1)),
      });
    }
  }

  // ---------- 咨询记录 / 跟进过程 ----------
  customers.forEach((cust) => {
    const n = int(1, 3);
    for (let i = 0; i < n; i++) {
      st.consults.push({
        id: db.uid('co'),
        customerId: cust.id,
        content: pick([
          '客户来电咨询离婚财产分割的分配比例，重点关心公司股权如何估值。',
          '上门面谈，了解工程款拖欠经过，已查看施工合同与结算单。',
          '咨询员工批量仲裁的应诉策略，涉及 11 名员工的经济补偿。',
          '咨询交通事故责任认定与伤残赔偿标准，尚未做伤残鉴定。',
          '企业常年法律顾问需求，希望覆盖合同审查与劳动用工。',
          '咨询买卖合同货款追讨，对方已拖欠 8 个月。',
        ]),
        channel: pick(['电话', '到访', '微信', '官网表单']),
        userId: cust.ownerId,
        date: ymd(daysAgo(int(26, 90))),
        createdAt: iso(daysAgo(int(26, 90))),
      });
    }
    const stages = ['首次沟通', '需求分析', '方案报价', '签约达成'];
    const reach = cust.status === 'signed' ? 4 : cust.status === 'following' ? int(1, 3) : 1;
    for (let i = 0; i < reach; i++) {
      st.followups.push({
        id: db.uid('fu'),
        customerId: cust.id,
        stage: stages[i],
        note: ['确认基本案情与诉求', '梳理争议焦点，评估胜诉概率', '出具报价方案与代理思路', '签署委托代理合同，进入办案流程'][i],
        date: ymd(daysAgo(40 - i * 6 + int(0, 5))),
        userId: cust.ownerId,
        done: true,
        createdAt: iso(daysAgo(45 - i * 6)),
      });
    }
  });

  // ---------- 本月业务校准：让「本月」有真实的咨询量、签约量与结构 ----------
  const consultRows = st.consults;
  for (let i = 0; i < 28 && i < consultRows.length; i++) {
    consultRows[i].date = ymd(monthDay(0, int(1, 24)));
  }
  [6, 5, 4, 3, 2, 1].forEach(function (idx) {
    if (st.contracts[idx]) st.contracts[idx].signDate = ymd(monthDay(0, int(2, 22)));
  });
  [9, 8, 7].forEach(function (idx) {
    if (st.contracts[idx]) st.contracts[idx].signDate = ymd(monthDay(-1, int(2, 26)));
  });

  // ---------- 业务交接（张明离职 → 李思接任） ----------
  const yuanhang = customers.find((c) => c.name === '北京远航科技有限公司');
  // 先让张明名下有真实的客户与在办案件，再整体移交
  const zhangCustomers = [yuanhang, customers[3], customers[6]].filter(Boolean);
  zhangCustomers.forEach((c) => { c.ownerId = zhangming.id; });
  const zhangCases = cases.filter((c) => c.status === 'active').slice(0, 3);
  zhangCases.forEach((c) => { c.ownerId = zhangming.id; c.teamIds = [zhangming.id]; });
  const handoverCase = zhangCases[0] || null;
  const handoverCustomers = zhangCustomers.slice();
  const handoverCases = zhangCases.slice();
  handoverCustomers.forEach((c) => { c.ownerId = lisi.id; c.handedOver = true; });
  handoverCases.forEach((c) => {
    c.ownerId = lisi.id;
    c.teamIds = c.teamIds.filter((id) => id !== zhangming.id).concat(lisi.id);
    c.handoverStatus = '已交接';
  });
  st.handovers.push({
    id: db.uid('ho'),
    fromUserId: zhangming.id,
    toUserId: lisi.id,
    customerIds: handoverCustomers.map((c) => c.id),
    caseIds: handoverCases.map((c) => c.id),
    items: {
      customerArchive: true, openCases: true, nodes: true, documents: true, newOwner: true,
    },
    status: 'done',
    note: '张明律师离职，全部在办案件与客户资料完成交接，待办事项自动顺延至接任律师。',
    customerCount: handoverCustomers.length,
    caseCount: handoverCases.length,
    docCount: handoverCases.length * 3 + 2,
    todoCount: 7,
    startedAt: iso(daysAgo(190)),
    completedAt: iso(daysAgo(189)),
    createdAt: iso(daysAgo(190)),
  });
  if (handoverCase) handoverCase.handoverStatus = '已交接';

  // ---------- 操作日志 ----------
  const logActions = [
    ['login', '登录系统'], ['customer.create', '新增客户'], ['customer.follow', '记录跟进'],
    ['case.update', '更新案件进度'], ['doc.upload', '上传案件文书'], ['finance.record', '登记回款'],
  ];
  for (let i = 0; i < 40; i++) {
    const a = pick(logActions);
    const c = pick(cases);
    st.logs.push({
      id: db.uid('lg'),
      userId: pick(users).id,
      action: a[0],
      target: a[1],
      detail: `${c.no} ${c.title}`,
      createdAt: iso(daysAgo(int(0, 15))),
    });
  }

  // 会话表清空
  st.sessions = [];
  db.save();

  const count = (k) => st[k].length;
  console.log('[seed] 完成：');
  console.log(`  成员 ${count('users')} / 客户 ${count('customers')} / 案件 ${count('cases')}`);
  console.log(`  合同 ${count('contracts')} / 财务流水 ${count('finances')} / 待办 ${count('todos')}`);
  console.log(`  咨询 ${count('consults')} / 跟进 ${count('followups')} / 交接 ${count('handovers')} / 日志 ${count('logs')}`);
  console.log('  登录账号：yuzhikun@yaoqiit.cn（主任，密码见交付说明）　lisi / 123456（律师）');
}

if (require.main === module) {
  db.load();
  if (!process.argv.includes('--force') && db.table('users').length > 0) {
    console.log('[seed] 已有数据，如需重建请加 --force');
    process.exit(0);
  }
  seed();
}

module.exports = { seed };
