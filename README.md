# 律所 CRM · 客户 / 案件 / 经营一体化管理系统

面向中小律所内部使用的客户关系与案件管理系统，覆盖「客户转化 → 案件办理 → 经营核算 → 人员交接」全链路。零框架、零运行时依赖，单条 `node` 命令即可启动。

| 项目 | 说明 |
| --- | --- |
| 版本 | v1.0.0 |
| 运行环境 | Node.js ≥ 16（生产环境实测 Node 22.11） |
| 运行时依赖 | **无**（`jsdom` 仅用于测试，属 devDependency） |
| 代码仓库 | https://github.com/yaoqiit/lawcrm |

---

## 一、在线访问

目前有两套独立部署，**数据各自独立、互不同步**：

| 部署 | 地址 | 说明 |
| --- | --- | --- |
| 百度云 BCC | http://180.76.247.110:8085 | 自建 Ubuntu 22.04，systemd 守护 + 开机自启，主用环境 |
| 工作台云 | https://lawcrm.app.workbuddy.host/?sharecode=MDCRG4NRLO | WorkBuddy 托管，分享链接必须带上 `sharecode` |

> 工作台云网关要求每个请求都携带 `sharecode`，访问与转发链接时请保留完整参数，否则会看到「链接不完整」。详见 [8.2 工作台云](#82-工作台云workbuddy-托管)。

---

## 二、功能模块

| 模块 | 关键能力 |
| --- | --- |
| 工作台 | 在办案件、本月新增委托、本月回款、咨询转化率；案件阶段分布；异常提醒（超期案件 / 待办超期 / 待回款）；回款与收入趋势；最近动态；团队负载 |
| 客户管理 | 客户建档（个人 / 企业）、等级（重点 / 普通 / 潜在）、来源渠道、标签；咨询记录；四阶段跟进（首次沟通 → 需求分析 → 方案报价 → 签约达成）；签约登记自动生成合同 |
| 案件管理 | 案号、案由、承办法院、标的额、承办与协作团队；五节点关键流程（立案受理 / 证据交换 / 庭前会议 / 开庭审理 / 判决调解），节点完成自动重算进度与阶段；案件文书登记；案件待办；结案归档 |
| 经营核算 | 收入 / 成本 / 回款 / 利润、利润率与成本占比；近 6 个月趋势；收入构成环形图；律师业绩排行；收支流水登记 |
| 合同回款 | 合同台账、回款进度、逐笔回款登记（自动写入财务流水）、未收金额提醒 |
| 业务交接 | 原负责人 → 交接清单（客户档案 / 在办案件 / 待办节点 / 案件文书 / 新负责人）→ 接任人；逐项或一键确认，完成后自动变更客户与案件责任人、待办顺延 |
| 待办提醒 | 超期 / 今日到期 / 未来 7 天分类，逾期天数标注；列表铺满整宽，行内「编辑 / 删除」，编辑弹窗可直接修改办案进度（阶段 + 关键节点） |
| 团队成员 | 成员与角色、在办负载、服务客户数、账号状态；管理员可新增成员、编辑信息与重置密码 |
| 操作日志 | 客户、案件、合同、财务等关键操作全程留痕，可按关键字检索 |

---

## 三、技术架构

- **后端**：Node.js 原生 `http` 模块，无 Express、无第三方运行时依赖，不需要编译
- **存储**：单文件 JSON（`data/db.json`），同步读写 + 先写 `.tmp` 再 `rename` 原子替换，300ms 防抖落盘，退出时 `flush`
- **前端**：原生 HTML / CSS / JavaScript 单页应用（hash 路由），无 CDN、无构建步骤；图表为手写 SVG
- **密码**：PBKDF2-SHA256，12 万次迭代 + 随机盐；接口不回传密码字段
- **会话**：HMAC-SHA256 签名的无状态令牌，有效期 7 天；兼容旧版存库会话
- **鉴权头**：优先读取 `X-Auth-Token`，兼容标准 `Authorization: Bearer <token>`
- **静态资源**：按文件最新修改时间生成 `?v=` 版本号破除缓存；HTML 响应 `Cache-Control: no-store`
- **页面输出**：服务端可把页面引用的 CSS / JS 内联进 HTML（用于应对托管网关对子资源请求的拦截）

### 两项针对托管平台的关键设计

1. **静态资源内联**：工作台云的网关会对未携带 `sharecode` 的子资源请求返回 403，同时转发前会剥离查询串，导致服务端拿不到分享码。因此服务端把 CSS 与全部 JS 直接内联进 HTML，页面不再发起子资源请求。
2. **令牌走自定义头**：该网关会用自己的 `Authorization` 覆盖客户端令牌，但会透传自定义头。于是前端同时发送 `X-Auth-Token`，服务端优先取它，直连部署（百度云）仍兼容 Bearer。

这两项对直连部署没有副作用。

---

## 四、目录结构

```
律所CRM系统/
├── server/
│   ├── index.js        # HTTP 服务、路由、静态资源、全部业务接口（39 个）
│   ├── db.js           # JSON 存储层（原子写入、写合并）
│   ├── auth.js         # 密码哈希、无状态令牌签发与校验
│   └── seed.js         # 演示数据生成（首启自动调用）
├── public/
│   ├── login.html      # 登录页（含账号提醒条与「一键填入」）
│   ├── app.html        # 主应用外壳
│   └── assets/
│       ├── css/main.css
│       └── js/{api,ui,charts,app}.js + views/*.js（9 个视图）
├── tools/              # 测试、诊断与运维脚本
├── data/               # 运行期数据（首次启动自动生成，已 gitignore）
├── package.json
└── README.md
```

> `data/`、`node_modules/`、`*.log` 已写入 `.gitignore`，仓库中只有源码，不含业务数据与令牌。

---

## 五、快速开始

### 5.1 启动

```bash
# 无需 npm install，直接启动
node server/index.js
# 浏览器打开 http://127.0.0.1:8085
```

首次启动时若库中没有用户，会自动调用 `seed.js` 写入一套演示数据（8 名成员、60 个客户、46 个案件、82 条待办，以及 21 份合同、94 条财务流水、122 条咨询、135 条跟进、40 条日志等），登录后即可看到完整界面。

### 5.2 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `8085` | 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址；仅内网可改为 `127.0.0.1` |
| `DATA_DIR` | `<项目>/data` | 数据文件所在目录 |
| `AUTH_SECRET` | 由管理员密码哈希派生 | 令牌签名密钥；多实例部署时建议显式固定 |
| `ADMIN_EMAIL` | `yuzhikun@yaoqiit.cn` | 管理员登录邮箱（邮箱登录时匹配） |

### 5.3 重置演示数据

```bash
node server/seed.js --force    # 或 npm run seed；会清空现有数据重建
```

---

## 六、账号与登录

登录页同时接受「登录账号」或「登录邮箱」，两者等价。

| 角色 | 登录账号 | 登录邮箱 | 说明 |
| --- | --- | --- | --- |
| 主任（管理员） | `admin` | `yuzhikun@yaoqiit.cn` | 全部权限：成员管理、删除、交接确认等 |
| 执业律师 | `lisi` | `lisi@yaoqiit.cn` | 业务数据读写，无成员管理权限 |
| 执业律师 | `wangxue` | `wangxue@yaoqiit.cn` | 同上 |
| 其他演示成员 | `zhangming`（离职）、`chenhao`、`zhaomin`、`sunqi`、`liuyang` | 同账号前缀 | 由 `seed.js` 生成 |

- 初始密码在交付说明中给出；`seed.js` 里的默认口令仅用于演示数据，**正式使用前请立即修改**。
- 登录页自带提醒条，可点「一键填入」自动填写管理员账号密码，方便首次登录。
- 忘记管理员密码时，停服后重置（不会动业务数据）：

```bash
/opt/lawcrm/tools/server-start.sh stop
cd /opt/lawcrm && node tools/set-admin-password.js admin 新密码
/opt/lawcrm/tools/server-start.sh start
```

---

## 七、接口概览

所有业务接口均需登录，请求头带 `X-Auth-Token: <token>`（或 `Authorization: Bearer <token>`）。共 39 个接口：

| 分组 | 接口 |
| --- | --- |
| 认证 | `POST /api/auth/login`、`GET /api/auth/me`、`POST /api/auth/logout` |
| 基础数据 | `GET /api/bootstrap`（成员、阶段、案由等字典） |
| 工作台 | `GET /api/dashboard` |
| 客户 | `GET/POST /api/customers`、`GET/PUT/DELETE /api/customers/:id`、`POST /api/customers/:id/consults`、`POST /api/customers/:id/followups` |
| 案件 | `GET/POST /api/cases`、`GET/PUT/DELETE /api/cases/:id`、`PUT /api/cases/:id/nodes/:nodeId`、`POST /api/cases/:id/docs`、`DELETE /api/cases/:id/docs/:docId` |
| 合同 | `GET/POST /api/contracts`、`PUT /api/contracts/:id`、`POST /api/contracts/:id/receipt` |
| 财务 | `GET/POST /api/finances`、`DELETE /api/finances/:id`、`GET /api/finance/summary` |
| 待办 | `GET/POST /api/todos`、`PUT/DELETE /api/todos/:id` |
| 交接 | `GET/POST /api/handovers`、`PUT /api/handovers/:id` |
| 成员 | `GET/POST /api/users`、`PUT /api/users/:id` |
| 日志 | `GET /api/logs` |
| 健康检查 | `GET /api/health`（无需登录） |

---

## 八、部署

### 8.1 百度云 BCC（Ubuntu 22.04）

| 项 | 值 |
| --- | --- |
| 实例 | 百度智能云 BCC，华北-北京，2 核 4G，公网 3Mbps |
| 代码目录 | `/opt/lawcrm` |
| 运行端口 | `8085`（应用直接监听 `0.0.0.0`） |
| 数据文件 | `/opt/lawcrm/data/db.json` |
| 运行日志 | `/opt/lawcrm/app.log` |
| 进程守护 | systemd 单元 `/etc/systemd/system/lawcrm.service`，`Restart=always`、`RestartSec=3`，已 `enable` 开机自启 |
| 运维脚本 | `/opt/lawcrm/tools/server-start.sh start\|stop\|restart\|status\|log` |

常用命令：

```bash
systemctl status lawcrm          # 查看状态（应为 active）
systemctl restart lawcrm         # 重启（代码更新后）
journalctl -u lawcrm -n 50       # 或 tail -f /opt/lawcrm/app.log
```

**更新代码**：静态文件（`public/` 下的 HTML / CSS / JS）上传后即时生效，无需重启；改到 `server/` 才需要 `systemctl restart lawcrm`。以 scp 为例（静态文件被安全策略拦截时，可在服务器上从工作台云链接 `curl` 取回同版本文件）：

```powershell
scp "D:\安装目录\spaces\2026_11_25_14-41-28\律所CRM系统\server\index.js" bcc:/opt/lawcrm/server/index.js
```

**数据备份**：`db.json` 含客户隐私，建议每日备份并限制文件权限：

```bash
cp /opt/lawcrm/data/db.json /opt/lawcrm/data/db-$(date +%F).json
```

### 8.2 工作台云（WorkBuddy 托管）

- 地址：`https://lawcrm.app.workbuddy.host/?sharecode=MDCRG4NRLO`
- 启动方式：`node server/index.js`，端口 `8085`，不安装依赖（运行时零依赖）
- 应用由 `.wbapp_*.genie` 描述，其中 `localDir` 指向本地项目目录；发布通过 WorkBuddy 的站点发布能力完成
- 每次重新发布是**整包快照**：会把本地 `data/db.json` 作为云端初始数据带上；运行后云端与百度云各自独立变化

### 8.3 两端数据关系

| | 百度云 | 工作台云 |
| --- | --- | --- |
| 数据位置 | `/opt/lawcrm/data/db.json` | 云端沙箱内 `data/db.json` |
| 是否同步 | 否 | 否 |
| 适用 | 日常正式使用 | 演示、外网访问、验收 |

如需统一数据，需要另做同步方案（例如其中一端作为唯一后端、另一端反代转发）。

---

## 九、测试

测试脚本位于 `tools/`，需要 Node 18+（内置 `fetch`）。除纯单元测试外，需先启动服务；`jsdom` 仅测试脚本使用：

```bash
npm install                                        # 只装 jsdom 等开发依赖
node server/index.js &                             # 先起服务（默认 8085/8099 视脚本默认值）
BASE=http://127.0.0.1:8085 node tools/dom-test.js
```

| 脚本 | 用途 | 依赖服务 |
| --- | --- | --- |
| `tools/dom-test.js` | jsdom 真实加载前端，校验各视图渲染与登录流程（27 项） | 是，`BASE` 可配，默认 8085 |
| `tools/view-unit-test.js` | 视图单元测试：待办勾选与编辑弹窗（30 项） | 否（直接读本地文件） |
| `tools/todo-layout-test.js` | 待办列表布局：无复选框列、6 列、铺满整宽（12 项） | 是，默认 8099；密码可用 `ADMIN_PWD` 覆盖 |
| `tools/todo-click-test.js` | 待办勾选交互回归 | 是，`BASE` 可配 |
| `tools/live-edit-test.js` | 待办编辑弹窗与办案进度渲染（12 项） | 是，默认百度云地址；`BASE` / `ADMIN_PWD` 可配 |
| `tools/cloud-e2e.js` | 真实走网关的云端端到端验证（8 项） | 云端（内置分享码） |
| `tools/cloud-probe.js` / `cloud-probe2.js` | 云端链路诊断（令牌透传、子资源拦截） | 云端 |
| `tools/api-test.js` | 业务流程接口快速回归 | 是，写死 `127.0.0.1:8085` |
| `tools/set-admin-password.js` | 停服状态下重置管理员密码 | 否 |

---

## 十、数据模型

`data/db.json` 内 13 个集合：

| 集合 | 说明 |
| --- | --- |
| `users` | 成员：角色（admin / lawyer / finance）、状态、负载统计 |
| `customers` | 客户：类型、等级、来源、标签、负责人、跟进阶段 |
| `consults` | 咨询记录 |
| `followups` | 客户跟进记录（四阶段） |
| `cases` | 案件：案号、案由、法院、标的额、阶段、进度、承办与协作 |
| `caseNodes` | 案件五节点（含完成时间） |
| `caseDocs` | 案件文书登记 |
| `contracts` | 合同：金额、已收、状态、关联客户/案件 |
| `finances` | 财务收支流水（回款自动写入） |
| `todos` | 待办事项：类型、截止日、优先级、关联对象、完成状态 |
| `handovers` | 业务交接单及清单项 |
| `logs` | 操作日志 |
| `sessions` | 旧版会话（仅兼容保留，新令牌无状态） |

---

## 十一、安全建议

1. **修改默认口令**：首次登录后立即在「团队成员」中修改管理员密码；登录页提醒条也可按需关闭。
2. **开启 HTTPS**：当前公网为 `http://IP:8085`，建议绑定域名并通过 Nginx 配置证书反代到 `127.0.0.1:8085`。
3. **固定 `AUTH_SECRET`**：多实例或重新部署后，设置固定环境变量可让已签发令牌继续有效；未设置时密钥由管理员密码哈希派生，**改密后所有旧令牌失效**。
4. **保护数据文件**：`data/db.json` 不得提交到仓库，限制服务器目录权限并纳入备份。
5. **访问控制**：仅在内部使用时可将 `HOST` 设为 `127.0.0.1`，由 Nginx 加白名单或 Basic Auth；云安全组仅放行必要端口。

---

## 十二、已知限制

- 单进程、单 JSON 文件，适合中小律所日常量级；高并发或多实例写入需换成数据库
- 无文件上传与在线文档预览，文书仅登记信息
- 工作台云与百度云数据不互通，见 8.3
- 前端无构建与压缩，首屏依赖内联脚本，HTTPS 下首次加载约 200KB HTML

---

## 更新记录

- **2026-12-20**：补全并重写 README（架构、双端部署、接口、测试、安全、限制）
- **2026-12-20**：源码上传 GitHub `yaoqiit/lawcrm`（33 个文件，排除 `node_modules` 与 `data`）
- **2026-12-02**：百度云配置 systemd（`Restart=always`、开机自启、LF 格式单元文件、修正 `StartLimitIntervalSec` 段位）
- **2026-11-30**：修复服务器内核升级重启后服务未自启导致的不可访问
- **2026-11-25**：修复工作台云登录（静态资源内联、无状态签名令牌、`X-Auth-Token` 透传）；登录页加账号提醒条；待办页移除复选框列并铺满整宽

## 许可

MIT
