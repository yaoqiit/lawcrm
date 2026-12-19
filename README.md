# 律所 CRM — 客户 · 案件 · 经营一体化管理系统

面向律所内部使用的客户关系与案件管理系统，覆盖「客户转化 → 案件办理 → 经营核算 → 人员交接」全链路。

- **线上地址**：http://180.76.247.110:8085
- **管理员账号**：`yuzhikun@yaoqiit.cn`（主任，全部权限；初始密码见交付说明，登录后请立即修改）
- **律师账号**：`lisi / 123456`、`wangxue / 123456`（登录框直接填邮箱或账号均可）

---

## 一、功能范围

| 模块 | 关键能力 |
| --- | --- |
| 工作台 | 在办案件、本月新增委托、本月回款、咨询转化率；案件阶段分布；异常提醒（超期案件 / 待办超期 / 待回款）；回款与收入趋势；最近动态；团队负载 |
| 客户管理 | 客户建档（个人 / 企业）、等级（重点 / 普通 / 潜在）、来源渠道、标签；咨询记录；四阶段跟进（首次沟通 → 需求分析 → 方案报价 → 签约达成）；签约登记自动生成合同 |
| 案件管理 | 案号、案由、承办法院、标的额、承办与协作团队；五节点关键流程（立案受理 / 证据交换 / 庭前会议 / 开庭审理 / 判决调解），节点完成自动重算进度与阶段；案件文书登记；案件待办；结案归档 |
| 经营核算 | 收入 / 成本 / 回款 / 利润、利润率与成本占比；近 6 个月趋势；收入构成环形图；律师业绩排行；收支流水登记 |
| 合同回款 | 合同台账、回款进度、逐笔回款登记（自动写入财务流水）、未收金额提醒 |
| 业务交接 | 原负责人 → 交接清单（客户档案 / 在办案件 / 待办节点 / 案件文书 / 新负责人）→ 接任人；逐项确认或一键确认，完成后自动变更客户与案件责任人、待办顺延 |
| 待办提醒 | 超期 / 今日到期 / 未来 7 天分类，逾期天数标注，一键完成 |
| 团队成员 | 成员与角色、在办负载、服务客户数、账号状态；管理员可新增成员与重置密码 |
| 操作日志 | 客户、案件、合同、财务等关键操作全程留痕，可按关键字检索 |

---

## 二、技术实现

- **后端**：Node.js 原生 HTTP 模块，**零第三方依赖**（不需要 npm install，无编译环节）
- **存储**：JSON 文件 + 原子写入（`data/db.json`），单进程部署足够支撑中小律所日常量级
- **前端**：原生 HTML / CSS / JavaScript 单页应用，无 CDN 依赖，图表为手写 SVG
- **鉴权**：邮箱账号 + 密码登录，登录框同时接受「登录账号」与「登录邮箱」；PBKDF2 密码哈希，Bearer Token 会话 7 天，所有业务接口均需登录

### 目录结构

```
lawcrm/
├── server/
│   ├── index.js      # HTTP 服务、路由、全部业务接口
│   ├── db.js         # JSON 存储层（原子写入、写合并）
│   ├── auth.js       # 密码哈希与会话
│   └── seed.js       # 演示数据生成
├── public/
│   ├── login.html    # 登录页
│   ├── app.html      # 主应用外壳
│   └── assets/
│       ├── css/main.css
│       └── js/{api,ui,charts,app}.js + views/*.js
├── data/db.json      # 运行期数据（首次启动自动生成）
└── tools/            # 本地测试与运维脚本
```

---

## 三、本地运行

```bash
cd lawcrm
node server/seed.js --force   # 生成演示数据（可选）
PORT=8085 node server/index.js
# 浏览器打开 http://127.0.0.1:8085
```

---

## 四、服务器部署（百度云 BCC · Ubuntu 22.04）

已完成的部署方式：

| 项 | 值 |
| --- | --- |
| 代码目录 | `/opt/lawcrm` |
| 运行端口 | `8085`（应用直接监听，`HOST=0.0.0.0`） |
| 数据文件 | `/opt/lawcrm/data/db.json` |
| 运行日志 | `/opt/lawcrm/app.log` |
| 启动脚本 | `/opt/lawcrm/start.sh` |

常用命令：

```bash
/opt/lawcrm/start.sh                 # 启动（已在运行则直接提示）
cd /opt/lawcrm && tail -f app.log    # 查看实时日志
```

### 更新代码

本地执行（只需同步 `server/` 与 `public/`，`data/` 不会被覆盖）：

```bash
cd lawcrm
tar czf - --exclude=./data server public package.json \
  | ssh bcc "tar xzf - -C /opt/lawcrm && /opt/lawcrm/start.sh"
```

### 数据备份

```bash
# 服务器上执行，建议加入日常维护
cp /opt/lawcrm/data/db.json /opt/lawcrm/data/db-$(date +%F).json
```

---

## 五、安全与运维建议

1. **尽快更换管理员密码**：初始密码仅用于首次交付，请在「团队成员 → 编辑」中改为强密码；建议同时把服务放到内网或加 Nginx 白名单。
2. **开启 HTTPS**：当前为 `http://IP:8085`，若绑定域名，建议在 Nginx 上配置证书并反代到 `127.0.0.1:8085`。
3. **进程守护**：当前以常驻进程运行，服务器重启后需执行 `/opt/lawcrm/start.sh`。如需开机自启，可让运维同学创建 systemd 服务（`Restart=always`）。
4. **数据安全**：`data/db.json` 含客户隐私数据，请限制服务器文件权限并纳入备份；不要将其提交到代码仓库。
5. **访问控制**：如需仅限内网访问，可将 `HOST` 改为 `127.0.0.1` 并通过 Nginx 加白名单或 Basic Auth。

---

## 六、接口概览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` | 登录（账号或邮箱 + 密码），返回 token |
| GET | `/api/bootstrap` | 基础字典（成员、阶段、案由） |
| GET | `/api/dashboard` | 工作台全部指标 |
| GET/POST/PUT/DELETE | `/api/customers...` | 客户增删改查 |
| POST | `/api/customers/:id/consults` | 记录咨询 |
| POST | `/api/customers/:id/followups` | 推进跟进阶段 |
| GET/POST/PUT/DELETE | `/api/cases...` | 案件增删改查 |
| PUT | `/api/cases/:id/nodes/:nodeId` | 更新关键节点 |
| POST | `/api/cases/:id/docs` | 登记案件文书 |
| GET/POST/PUT | `/api/contracts...` | 合同管理 |
| POST | `/api/contracts/:id/receipt` | 登记回款 |
| GET | `/api/finance/summary` | 经营核算汇总 |
| GET/POST/DELETE | `/api/finances...` | 收支流水 |
| GET/POST/PUT | `/api/todos...` | 待办 |
| GET/POST/PUT | `/api/handovers...` | 业务交接 |
| GET/POST/PUT | `/api/users...` | 团队成员 |
| GET | `/api/logs` | 操作日志 |


---

## 七、账号与登录

| 角色 | 账号 | 密码 |
| --- | --- | --- |
| 主任（管理员） | `yuzhikun@yaoqiit.cn` | 交付时指定的 6 位数字密码 |
| 执业律师 | `lisi` / `lisi@yaoqiit.cn` | `123456` |
| 执业律师 | `wangxue` / `wangxue@yaoqiit.cn` | `123456` |

- 登录框接受**登录邮箱**或**登录账号**，两者等价。
- 密码用 PBKDF2（12 万次迭代 + 随机盐）哈希后存储，接口不会回传密码字段。
- 新增成员或重置密码：「团队成员 → 新增 / 编辑」，邮箱留空则该成员只能用账号登录。
- 需要临时重置管理员密码且忘记旧密码时：

```bash
/opt/lawcrm/tools/server-start.sh stop
cd /opt/lawcrm && node tools/set-admin-password.js yuzhikun@yaoqiit.cn 新密码
/opt/lawcrm/tools/server-start.sh start
```
