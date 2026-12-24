# HANDOFF · 拍板大王 JUST DO IT

> 更新时间：2026-11-01　|　分支：`dev`　|　前后端同一仓库
> 一句话：帮纠结的人决定「做不做」。Vue3 前端 + NestJS 后端 + DeepSeek LLM。

---

## 0. 工程速览

- **前端**：`src/` · Vue3 + Vite + Pinia + Tailwind + TS · **pnpm 10.19.0** · Vite 端口锁 **5174**，`/api` 代理到 `http://localhost:3000`。
- **后端**：`action-agent-nest/` · NestJS + TypeORM + MySQL · **npm** · 端口 `3000`。
- **依赖服务**：Redis（Docker `redis:7-alpine`，容器名 `redis`，`127.0.0.1:6379`，`restart unless-stopped`）、MySQL80。
- **锁文件**：根目录只留 `pnpm-lock.yaml`（`/package-lock.json`、`/yarn.lock` 被根 `.gitignore` 锚定忽略）；后端保留 `action-agent-nest/package-lock.json`。

**启动顺序**：`docker ps` 确认 Redis 在跑 → 后端 `npm run start:dev` → 前端 `pnpm dev`

**三条硬规则**

1. 改 `.env` 必须手动重启后端（watch 只监听 `.ts`）。
2. watch 增量编译失败会让 `dist` 残缺（报 `Cannot find module './app.module'`）→ 杀进程 + `Remove-Item -Recurse -Force dist` 再重启。
3. 3000 被旧进程占用会 `EADDRINUSE` → `Get-NetTCPConnection -LocalPort 3000` 找 PID 后 Stop-Process。

**环境变量（`.env`）**（对应 `src/config/configuration.ts`）

- **数据库**：`MYSQL_HOST` / `MYSQL_PORT` / `MYSQL_USER` / `MYSQL_PASSWORD` / `MYSQL_DATABASE` / `DB_SYNCHRONIZE`（默认 true，**生产必须 false**）
- **JWT**：`JWT_SECRET` / `JWT_EXPIRES_IN`（默认 7d）
- **LLM**：`LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`（当前 DeepSeek）
- **第三方 API**：`TAROT_API_KEY` / `WEATHER_API_KEY` / `MXNZP_APP_ID` / `MXNZP_APP_SECRET` / `BAIDU_MAP_AK`
- **邮箱**：`QQ_MAIL_USER` / `QQ_MAIL_AUTH_CODE`（SMTP，发验证码邮件）
- **Redis**：`REDIS_URL`（默认 `redis://localhost:6379`）
- **安全**：`DATA_ENCRYPTION_KEY`（字段级 AES-256-GCM）/ `CORS_ORIGINS`（白名单）
- **站点**：`APP_URL`（邮件链接跳转地址，默认 `https://8.166.131.200`）

---

## 1. 功能状态

**核心链路**

- 注册 / 登录（JWT，用户名或邮箱均可）：注册直接签发 token 返回，登录态存 `jdi_current_user`，24h 不活跃自动登出。
- 邮箱验证码（注册 / 找回密码 / 注销）：已迁 Redis，TTL 5min，启动探活失败即拒绝启动。
- 用户资料 / 偏好：`PATCH /user/profile`、`PATCH /user/preference`。
- 忘记密码：`/forgot-password` 页，邮箱验证码 + 重置。
- Agent 会话创建 / 列表 / 详情 / 历史 / 反馈 / 删除：真实接口。
- 游客模式：完整闭环——浏览器本地存 → 匿名 LLM 试用（每 IP 每日 30 次，内存滑动窗口限流）→ 登录后 import 落库 + 新旧 ID 映射。

**LLM 与神秘加成**

- DeepSeek LLM 建议，失败自动降级规则引擎。
- 答案之书 / 塔罗牌 / 天气：第三方接口失败有本地兜底；塔罗与答案之书同次调用输出同向解读。

**计划表与打卡**

- 待办 CRUD + 归档 + 「接受→执行」回写。
- 完成打卡 + Agent 回应：`POST /todos/:id/reflect`，两阶段弹窗。
- 定时「做了吗」询问：站内卡 + 邮件，cron 每分钟扫 + 前端 `checkinDueAt` 判断。

**记忆与探索**

- 记忆关键词 + 自我探索手册：规则引擎 3.4 + LLM 提炼 3.5 + 手册（Redis 快照 180 天，7 天自动重写）。
- 地点搜索：百度 suggestion + 定位三级兜底。

**后台与运营**

- 后台管理 `/admin`：仅 `role=admin`。
- 公告 / 意见反馈 / 访问统计：公告后端化，铃铛拉 API。

**其他**

- 新手引导 / 偏好问卷：注册后问卷 → 引导；随时可重开。
- 部署安全加固：字段级 AES-256-GCM + CORS 白名单 + 本地服务绑 127.0.0.1。

---

## 2. 功能模块

### 2.1 Agent 接口（`src/agent/`）

**需 JWT 的会话接口**

- `POST /agent/session/create`：建会话，存任务 → LLM/规则算建议 → 神秘加成 → 存库。
- `POST /agent/session/import`：游客登录后把浏览器本地会话原样写入当前用户，返回新旧 ID 映射。
- `GET /agent/sessions`：历史列表（SQL 层 userId 过滤）。
- `GET /agent/stats`：统计聚合（会话数 / 执行数 / 接受率 / 模式分布 / 意愿 vs 完成）。
- `GET /agent/session/:id`：会话详情，校验归属。
- `GET /agent/history/:id`：历史详情（会话 + 任务 + 反馈）。
- `POST /agent/action/record`：行为反馈 upsert；`withReply:true` 时二次调 LLM 生成回应。
- `DELETE /agent/session/:id`：级联删（待办 → 反馈 → 会话 → 任务）。
- `DELETE /agent/sessions`：批量删，body `{ ids: number[] }`，逐个校验归属。

**公开接口（含游客 LLM，共享 IP 限流 30/日）**

- `POST /agent/session/guest-create`：游客建会话，只算不存库，sessionId 前端本地发号，返回 LLM 建议。
- `POST /agent/session/guest-reply`：游客反馈二次回复，会话不落库，上下文由前端随请求带回。
- `POST /agent/session/guest-checkin-reply`：游客打卡回应，仅按「任务内容 + 打卡感受」生成一句回应。
- `GET /agent/answer-book`：答案之书（uapis.cn）。
- `POST /agent/tarot`：塔罗抽 1 张（妖狐 API + 本地兜底），body `{ topicId?: number }`。
- `GET /agent/weather?city=武汉`：今日天气（whyta.cn）；**也支持 `?lat=&lng=`**，先百度逆地理（WGS84）转城市再查；未配置 key / 定位失败时 `data:null`。
- `GET /agent/cities`：省市两级联动（mxnzp，31 省 341 市，缓存 24h）。
- `GET /agent/place-search?keyword=&lat=&lng=&city=`：地点联想（百度 `place/v2/suggestion`），有坐标按距离排序，无坐标但有城市只搜该市。

**游客同步机制**：

- **visitorId**：前端 `src/utils/visitorId.ts`，首次访问 `crypto.randomUUID()` 存 localStorage `jdi_visitor_id`；localStorage 不可用时退化为内存临时值；与登录态无关，注册登录后仍保留。
- **登录后同步**（`userStore.offerGuestSync`）：检测本地是否有游客会话 / 待办，非空时设置 `guestPending`，App.vue 挂载 `GuestSyncPrompt.vue` 弹手绘确认框让用户决定——**不自动迁移**，否则登录任何已有账号都会把游客数据并入。
- `POST /agent/session/import`（需 JWT）：用户确认后把本地会话批量写入当前账号，返回新旧 ID 映射。
- 选择「不同步」：游客数据继续留在浏览器，退出登录后仍可查看。

**游客限流**：内存滑动窗口（`Map<string, number[]>`），覆盖 guest-create / guest-reply / guest-checkin-reply 三个接口共享 **30 次/日/IP**；登录接口不受影响；单实例部署够用，多实例 / 重启后计数归零，需 Redis 方案。

### 2.2 LLM 建议链路

**调用入口**

- `llm.service.ts` 是唯一调 DeepSeek 的地方，`response_format: json_object`。
- 超时/解析失败一律返回 `null`，不影响建会话主流程。
- 输出字段：`{ shouldGo, agentSuggestIndex, conclusion, persuadeMode, persuadeText, minAction }`。

**一致性**

- 后端强制 `shouldGo=true → 指数 ≥55`、`false → ≤45`，保证结论/指数/英文标题同向。
- 同类问题结论需与上一次一致，改口必须说明理由（最近一次会话注入 prompt）。

**劝说模式（3 选 1）**

- **激将**：不想做但该做（意愿 ≤4 且重要度 ≥7）。
- **温柔**：想做但做不动（精力 ≤4）。
- **理性**：需要权衡决断。

模式只决定语气表达，不决定结论方向——先独立判断 `shouldGo`，再选最能表达该结论的模式。结论为「暂缓」时，也用该模式的语气说明暂缓的理由。prompt 写明心理阻力判定标准 + 数值信号，并要求三种模式频率均衡。

**决策前五维权衡（2026-10-26 新增）**

- 在给出 `shouldGo` / `agentSuggestIndex` / `conclusion` 之前，prompt 强制 LLM 在内部先做一轮（不输出给用户）：收益 / 成本（金钱、时间、精力 + 机会成本）/ 风险后悔（不可逆成本、失败、暂缓代价）/ 当前状态（意愿、精力、重要度、限制）/ 用户偏好。
- 禁止先默认「应该去做」再找理由支持；也不要为规避风险一律暂缓。哪边净收益更高就选哪边。
- 不要把「不可退款、成本较高、需求不明确」这类事实强行解释成行动理由。

**偏好参与判断（2026-10-26 升级）**

- 偏好不只影响语气和措辞，**参与成本 / 收益 / 风险的相对权重**。
- 只有与当前任务相关的偏好才参与，不相关的不要强行套用。
- 「看重体验」≠ 一定去；「重视成本」≠ 一定不去——不机械翻译成固定结论。
- 偏好与任务事实冲突时，以实际成本收益为准；偏好确实改变权衡时，允许它改变最终决策方向。
- prompt 新增 `shouldGo=false` 的完整 JSON 示例，消除「false 是错答案」的暗示。

**二选一模式（2026-10-25 新增）**

- 第 16 条规则：用户勾选「这是二选一」时，必须明确点选 A 或 B，禁止和稀泥。
- `persuadeText` 对比两选项差异，`minAction` 落到所选选项的第一步。
- 前端把 A/B 与倾向滑块拼进补充条件，强制结论选边。

**回答质量约束（system 第 4~7 条）**

- 【数据先行】禁止编造数字，展示计算过程。
- 【直接回答】问数量必须给具体数字。
- 【钱包约束】`walletScore ≤3` 建议金额 ≤ 缺口 1.5 倍；`≤2` 砍非必需项。
- 【结论一致性】见上。

**兜底与历史**

- 规则兜底 `computeAdviceByRule`：指数 = `will×7 + energy×3 + importance×2 − 10`（钳 5–98）；`<40` 激将、`40–69` 温柔、`≥70` 理性。
- 历史注入：`buildHistorySummary`（最近 50 会话：整体/同类执行率 + 跨维度规律 top3，样本 ≥2 且差 ≥25pp）**只进 prompt，不再展示给用户**。

**反馈二次对话**

- `withReply:true` 时把「原建议 + 用户态度 + 是否入表 + 评论」打包，LLM 按原模式口吻回 30~60 字。
- `chatText()` 纯文本不强制 JSON；纯聊天不写记忆，`agentReply` 永不进记忆提炼输入。

**纠结分类（10 类）**

`work / study / life / shopping / health / social / finance / relationship / family / other`

- 行为记忆关键词前缀取分类名前两字（如「财务听劝」），避免四字分类生成 6 字关键词超限。
- 同步点：前端 `TaskCategory` + 3 张中文映射表；后端 `agent.prompt.ts` / `behavior-memory.service.ts` / `llm-memory.service.ts` / `agent.service.ts`。

### 2.3 神秘加成

- **塔罗**：先抽牌（第三方失败本地随机兜底）→ 牌面注入 prompt → 主回答多返回 `tarotReading`（≤40 字，与结论同向）。
- **答案之书**：uapis.cn 原文照调照显（保留随机感）→ 原文注入 prompt → 主回答多返回 `answerBookReading`（把矛盾圆回结论）。
- **天气**：`weather.service.ts` 调 whyta.cn，task 的 `weatherCity/weatherText/weatherScore` 齐全才注入；低分共情降门槛、户外任务提示天气成本、纯室内不谈天气；无效 key 返回「这个城市的天气没查到…可直接生成」。
- 解读字段只在 LLM 成功路径有值；规则兜底时为 `null`，前端不显示解读行。

### 2.4 Memory + 自我探索

**接口**

- `GET /memory`：全部记忆（`updatedAt` 倒序）。
- `GET /memory/summary`：LLM 综合论述（2-3 句整体画像，30min 内容哈希缓存）。
- `GET /memory/insight?refresh=1`：探索手册（2~3 章场景叙事 + 开导 + 自问，禁罗列数据）；手动刷新 10min 节流。
- `POST /memory`、`PATCH /memory/:id`、`DELETE /memory/:id`：手动增改删。

**表结构 `user_memory`**

- `memory_type`：记忆类型。
- `content`：内容。
- `confidence`：0~1。
- `memory_key`：可空，LLM upsert 键（同 key 豁免 Dice 去重，允许老记忆被改写）。
- `keyword`：可空，3-5 字汉字标签（`/^[一-龥]{3,5}$/`，不合法置 null 不丢条；统计页气泡用）。

**3.4 规则引擎（`behavior-memory.service.ts`）**

- 反馈后 `syncFromFeedback(userId, category)` 重算该类别：增/改/翻转/回收。
- 阈值：每类样本 ≥5 且 ≥4/5 同向（或 ≤1/5）才生成；样本不足 5 的旧关键词自动回收。
- 方案 A 放弃判定：有 deadline 按 deadline+2 天、否则反馈后 7 天，窗口内不进执行率分母。

**3.5 LLM 提炼（`llm-memory.service.ts`）**

- 反馈后异步 fire-and-forget，内存节流 10min。
- 门槛：攒够 10 条有反馈的会话才第一次调用，流水取最近 10 条。
- 校验：
  - `keyword` 必须匹配 `/^[一-龥]{3,5}$/`，不合法置 `null` 但不丢条。
  - 同 key 豁免 Dice 去重（否则老记忆永远改不了）。
  - 新 key 与已有记忆 Dice ≥0.6 丢弃。
  - 存量上限 12 条。
- 评论作为弱辅助证据（≥3 次同向才可用），绝不附 `agentReply`；偏好问卷作背景参照，须与行为互证。

**探索手册（2026-10-25 新增）**

- 门槛：5 条有反馈的纠结；快照存 Redis（180 天，连不上退内存），每 7 天自动重写。
- 手动「重新生成」10 分钟节流；输出超长自动裁剪。
- prompt 要求场景叙事 + 开导 + 自问，禁止罗列数据。

**删除语义**

- 删会话：规则受管记忆随重算回收；LLM 记忆（`memoryKey`）不删，用户可在关键词页手动删。

### 2.5 User / Todo

**User**

- 接口：`send-code` / `register`（注册即发 JWT）/ `login` / `reset-password` / `send-delete-code` / `delete-account` / `PATCH /user/profile` / `PATCH /user/preference`。
- 字段：`bio varchar(200)`、`preference simple-json`（可空）、`role varchar(10) default 'user'`。
- 验证码：ioredis + `REDIS_URL`，`SET key val EX 300`；启动探活失败即拒绝启动，不退回内存。
- `APP_URL`：邮件跳转站点地址，默认 `https://8.166.131.200`。
- `CORS_ORIGINS`：生产需包含前端域名。

**意见反馈 Feedback**（`src/feedback/`，`OptionalJwtGuard`，登录用户与游客均可提交）

- `POST /api/feedback`：body `{ content, visitorId? }`；登录用户自动记 `userId`，游客靠 body 里的 `visitorId` 识别（前端 `feedbackApi.submit` 会自动带 `getVisitorId()`）。
- `feedback` 表：`userId int nullable`（游客为 null）、`visitorId varchar(64) nullable`（登录用户为 null）、`content text`、`createdAt`。Dm 层校验 `content ≤ 1000` 字。
- 前端入口：`NoticeBell.vue` 铃铛弹层「意见反馈」tab。

**Todo 接口**

- `GET /todos`：未归档（含未完成 + 已完成）。
- `GET /todos/archived`：已归档。
- `POST /todos`：新建，自动算 `checkinDueAt`。
- `PATCH /todos/:id`：更新（`done=true` 写 `completedAt`）。
- `PATCH /todos/:id/archive`：单条归档。
- `DELETE /todos/clear-done`：批量归档全部已完成。
- `DELETE /todos/:id`：移出计划表（物理删除）。
- `POST /todos/:id/reflect`：完成打卡 + Agent 回应（两阶段弹窗，评价不写也能跳过）。
- `POST /todos/:id/postpone`：答「还没」顺延。

**提醒规则（2026-10-25 调整）**

- 有截止时间：`checkinDueAt` = **截止时刻**（原为时长 1/3）。
- 无截止时间：`checkinDueAt` = 创建 + 24h。
- 顺延：有未来 DDL → 剩余时间 1/3；无 DDL 或已过 → +24h；最短 10min。
- 邮件：`TodoCheckinService` cron **每分钟**扫一次，条件 `done=false AND archived=false AND checkinDueAt <= NOW()`；同一轮只发一封（`lastCheckinAt >= checkinDueAt` 跳过）；启动 20s 预热补跑。
- 邮件按钮链接 `${APP_URL}/login?redirect=/`，已登录自动跳首页。

**Todo 字段**

- `reflectionComment text nullable`（加密）
- `reflectionReply text nullable`（加密）
- `checkinDueAt datetime nullable`
- `lastCheckinAt datetime nullable`

**action_record**

- `addToTodo tinyint default 0`：记录用户是否选择加入计划表。
- 会话详情据 5 种状态显示文案：待办在表中 / 已完成 / 已归档 / 已删除可重加 / 从未加入。

### 2.6 地点搜索

- 前端 `SketchPlacePicker.vue`：手绘风搜索框 + 奶米弹层 + 薄荷高亮，300ms 防抖，键盘上下/回车/Esc。
- 后端 `place.service.ts` 用百度 **`place/v2/suggestion`**（不要用 `place/v2/search`，全国时只返回城市统计），复用 `BAIDU_MAP_AK`，过滤空壳联想项。
- 三级兜底：
  1. 浏览器定位坐标 → `location=lat,lng&coordtype=wgs84ll`（按距离排序）。
  2. 无坐标 → localStorage `jdi_weather_city` → `region=该城市`。
  3. 都没有 → `region=全国`。

### 2.7 前端要点

**数据层**

- `http.ts` 的 `authRequest` 统一带 token，401 抛 `UnauthorizedError`。
- 网络错误自动重试两次（0.7s / 1.5s），最终失败显示「重新加载」，不再误判为空账号。
- `userStore`：JWT + user + `lastActiveAt` 存 `jdi_current_user`。

**页面**

- `Dashboard.vue`：计划表 + 历史会话分类抽屉（默认全折叠）+ 管理模式批量删除；顶部「到点问问」卡（`checkinDueAt <= now` 的未完成待办）。
- `TaskCreate.vue`：分类按钮 + 三滑块 + 耗时 / 截止 / 地点（`SketchPlacePicker`）；神秘加成三开关（答案之书默认开）；购物钱包面板；**二选一模式**（自动切 A/B + 倾向滑块）；两个 `SketchTooltip` 提示「纠结内容」「前提条件」。
- `SessionResult.vue`：标题「结果」；反馈区（可选评论 + 接受先追问是否入表）；按待办状态显示 5 种文案；已移除历史摘要。
- `Stats.vue`：墨圈气泡 + LLM 论述 + 五个统计板块（纯 SVG，零三方图表库）+ 归档记录抽屉（按分类分组，默认全折叠，条数显示，每条带 ✕ 删除 + 手绘确认框）。
- `MemoryKeywords.vue`：更名「自我探索」页，关键词 / 探索手册双页切换（移动端可滑动，过渡动画）；老用户可随时编辑偏好。
- `Register.vue`：注册成功签发 JWT；偏好问卷（3 步）→ 新手引导（由 App.vue 监听 guideOpen 关闭后弹出，避免 Register 卸载时 watch 销毁）。
- `Login.vue`：已登录访问 `/login` 自动跳 `?redirect=` 参数指定的目标页；邮件链接带 `?redirect=/`。
- `ForgotPassword.vue`：找回密码，邮箱验证码 + 重置。
- `NotFound.vue`：404 手绘卡片 + 回首页；路由末尾 `/:pathMatch(.*)*` 兜底。

**新手引导**

- `OnboardingGuide.vue`：手绘卡片分步，小圆点分页 + 可跳过；首次进首页自动弹（`jdi_onboarded`）。
- `FloatingHelpButton.vue`：右侧悬浮「?」，随时重开。
- `SketchTooltip.vue`：18px 手绘 `?` 圆圈；桌面 hover、移动 click 切换、点外部关闭。

**完成打卡**

- `SketchReflectDialog` 两阶段：输入感受 → 提交后展示「我：评价」+「Agent：回应」。
- 2026-10-25 新增：打卡成功播放 10 秒五彩纸屑（`canvas-confetti`，尊重 reduced-motion）。

**手绘组件库**

`SketchBorder` / `LinearButton` / `SketchCheckbox` / `SketchClock` / `DecorDotCluster` / `DualTextBlock` / `PageWrapper` / `SketchSelect` / `SketchDatePicker` / `SketchPlacePicker` / `SketchConfirmDialog` / `SketchTooltip` / `SketchReflectDialog`

**全局约束**

- 全站无 `window.alert` / `window.confirm`：错误用行内错误条（`text-xs + border-sketch-line/40`），删除确认用 `SketchConfirmDialog`。
- 加载动画：Teleport 挂 body，全屏奶米底 95% 不透明，波点 18px 居中；最少 1.6s，返回后再停 0.8s。
- 2026-10-25 起页面统一中文单标题，`DualTextBlock` 不再渲染英文行。

### 2.8 后台管理

- **Admin 模块**（`src/admin/`）：`AdminGuard` 在 JwtAuthGuard 后校验 `user.role === 'admin'`。
- 接口：
  - `GET /api/admin/overview`：用户总数 / 总访问 / 今日访问 / 今日活跃 / **游客去重总数 / 今日游客 / 活跃游客列表**；活跃用户取最近 20 人。
  - `GET /api/admin/users`：登录用户列表。
  - `GET /api/admin/guests`：活跃游客列表（按 visitorId 分组统计访问次数）。
  - `GET /api/admin/feedbacks`：倒序 100 条，加 `isGuest` 标识区分游客 / 登录用户提交。
  - 公告 CRUD `/api/admin/announcements`。
- **公告后端化**：`announcement` 表（`title/date/items simple-json/createdAt`）；`GET /api/announcements` 只返回最近 7 天。
- **访问统计**：`visit` 表（`userId` 可空 / `visitorId` 可空 / `createdAt`）；`POST /api/track/visit` 用 `OptionalJwtGuard`，App.vue 每会话上报一次（`jdi_visited` 去重）。
- **Admin.vue**：统计卡片（用户 + 游客）+ 活跃用户 / 活跃游客 + 反馈收集（区分游客）+ 公告管理；路由 `meta.requiresAdmin`；NavBar 仅管理员显示「管理」。
- 设置管理员：`UPDATE user SET role='admin' WHERE username='xxx';`

---

## 3. 变更日志（新的在上）

### 3.1 2026-10-26 ~ 10-29（已提交，4 个 commit）

`300c82c` 优化提示词逻辑、对接前后端　`ff66bba` 设计游客模式，数据库版本更新　`3708511` 优化游客变真账号之后会话是否保留　`3425e0a` 修复游客访问数据链路问题

**新增**

- **游客模式完整闭环**：`POST /agent/session/guest-create` / `guest-reply` / `guest-checkin-reply` 三条公开接口（共享 IP 限流 30/日，内存滑动窗口）；前端本地存会话（`guestStorage.ts`）和迁移逻辑（`guestMigration.ts`）；登录后 `POST /agent/session/import` 批量落库并返回新旧 ID 映射；前端 visitorId（`utils/visitorId.ts`，`crypto.randomUUID()` 存 localStorage `jdi_visitor_id`）。
- **GuestSyncPrompt.vue**：登录/注册后检测本地游客数据，弹手绘确认框让用户决定是否同步到当前账号——**不自动迁移**，否则登录任何已有账号都会把游客数据并入；选择「不同步」则游客数据继续留在浏览器，退出登录后仍可查看。
- **批量删会话**：`DELETE /agent/sessions`，body `{ ids: number[] }`，逐个校验归属。
- **忘记密码页**：`ForgotPassword.vue`（路由 `/forgot-password`），邮箱验证码 + 重置。
- **意见反馈游客化**：`POST /api/feedback` 从 `JwtAuthGuard` 改成 `OptionalJwtGuard`，登录 / 游客均可提交；feedback 表 `userId` 改成 nullable，新增 `visitorId varchar(64) nullable`。
- **Admin 游客统计**：`GET /api/admin/overview` 加 `totalGuests` / `todayGuests` / `activeGuests`；新增 `GET /api/admin/guests` 活跃游客列表；`GET /api/admin/users` 登录用户列表；`GET /api/admin/feedbacks` 每条加 `isGuest` 标识。visit 表加 `visitorId` 列。
- **二选一模式**：`TaskCreate` 新增「这是二选一」勾选，自动按「还是/或者」切 A/B，配 1~10 倾向滑块并实时显示倾向文字。
- **自我探索页**：`MemoryKeywords` 更名，新增「关键词 / 探索手册」双页切换与过渡动画。
- **探索手册**：后端 `GET /api/memory/insight` + `memory-insight.prompt.ts`，Redis 快照 180 天、7 天自动重写。
- **打卡纸屑**：`canvas-confetti` 10 秒动效。

**优化**

- **HANDOFF.md 重排**：9 张表格全部改成文字描述；补全游客模式链路、环境变量完整清单、Feedback 模块、Admin 游客统计、ForgotPassword 页、批量删接口、天气 lat/lng 逆地理、Vite 端口锁 5174。
- **全局字体换衬线**：Google Fonts 从 `Inter + Noto Sans SC` 换成 `Noto Serif SC`（可变字重 200–900）；`tailwind.config.ts` 三族 `sans/sc/en` 统一改为 serif 栈；SVG 内联 `font-family`（`SketchClock`、`Stats`）同步改，不再加载 Inter。
- **LLM prompt 重构**：给出结论前强制内部完成「收益 / 成本 / 风险后悔 / 当前状态 / 用户偏好」五维权衡，禁止先默认「应该去做」再找理由；偏好不只改语气，参与成本收益相对权重；`persuadeMode` 明确只决定表达，不决定结论方向；新增 `shouldGo=false` 的完整 JSON 示例。
- **天气接口补逆地理**：`GET /agent/weather` 新增 `lat&lng` 查询参数，先百度逆地理（WGS84）转城市再查。
- 提醒规则：有 DDL 时 `checkinDueAt` 直接取截止时刻；cron 改为每分钟扫。
- 邮件扫描加日志，到点 1 分钟内送达。
- 金额字段支持两位小数（价格下限 0.01），影响 `itemPrice` / `walletBalance`。
- 记忆提炼 prompt 接入偏好问卷，要求与行为互相印证。
- `SessionResult` 标题改为「结果」，分类/截止改中文标签并格式化日期。
- `NoticeBell` 下拉面板贴铃铛右下，按视口收缩，窄屏不铺满。
- 全站去掉英文副标题与单位：`Dashboard` / `Stats` / `Profile` / `Admin` / `NotFound` / `OnboardingGuide` / `SketchClock` / `SketchNetworkGate` / `DualTextBlock`。

**修复**

- 二选一提交时结论和稀泥 → prompt 第 16 条强制选边。
- 游客模式登录已有账号时自动并入 → 改成用户确认机制。

### 3.2 2026-10-23

**新增**

- 邮件定时「做了吗」询问：`node-cron` + `APP_URL` 跳转链接。
- 完成打卡 Agent 回应：`POST /todos/:id/reflect` + 两阶段弹窗。
- 新手引导：4 步 `OnboardingGuide` + `FloatingHelpButton` + `SketchTooltip`。
- 纠结分类扩到 10 类（新增财务 / 情感 / 家庭）。

**修复**

- `FeedbackModule` / `AdminModule` 缺 `PassportModule.register({ defaultStrategy: 'jwt' })` → 补齐。
- `OptionalJwtGuard.handleRequest` 返回类型不兼容 → 改泛型签名。
- `dist` 残缺导致 `MODULE_NOT_FOUND` → 清空重编。
- `user.entity.ts` 补 `role` 列。

### 3.3 2026-10-22

- **后台管理 `/admin`**：统计概览、反馈列表、公告 CRUD，`AdminGuard` 守卫。
- **公告后端化**：`announcement` 表；前端硬编码公告文件删除，铃铛改拉接口；新增「清除全部」。
- **访问统计**：`visit` 表 + `POST /api/track/visit`。
- **小铃铛**：公告 + 意见反馈两个 tab；`feedback` 表（`userId/content/createdAt`），`POST /api/feedback` 需 JWT。
- **偏好问卷修复**：改由 App.vue 监听引导关闭后弹问卷（Register 卸载导致 watch 销毁）。

### 3.4 2026-10-21

- **偏好问卷**：`preference` 列（`interests/agonizeOver/decisionStyle/values/customNote`）+ `PATCH /user/preference`；`PreferenceQuestionnaire.vue` 3 步问卷；LLM prompt 注入【用户主动填写的偏好】。
- **404 兜底页**：`NotFound.vue` + 兜底路由。
- **打卡结果展示**：两阶段弹窗，评价与回应可回看。
- **引导补充**：第 4 步讲完成后的评价。

### 3.5 2026-10-07

- 站名定为「拍板大王」（NavBar + Dashboard）。
- 风格统一：alert 清零、原生 select 换 `SketchSelect`。
- 归档记录按分类再分抽屉，默认全折叠。
- 地点搜索上线（百度 suggestion + 三级兜底）。
- `DecorDotCluster` 卡死修复（确定性环形生成 / rAF 幂等 / `document.hidden` 暂停）。

### 3.6 2026-10-06

- 验证码迁 Redis（commit `6275d12`）。
- 字段级 AES-256-GCM 加密（`DATA_ENCRYPTION_KEY`，前缀 `enc:v1`，迁移 `npm run encrypt:data`）。
- CORS 收紧为 `CORS_ORIGINS` 白名单。
- 本地 Redis 容器与 MySQL 只绑回环地址。
- 待办：HTTPS、防火墙只开 22/80/443、生产关闭 `synchronize`。

### 3.7 2026-10-01

- `PATCH /user/profile`；`GET /agent/stats` SQL 聚合；`/sessions` 改 SQL 过滤。
- 关键词汇总页（墨圈气泡 + 记忆 CRUD）。
- 历史会话分类抽屉；「归档已完成」；删除改「移出计划表」。
- 购物钱包评估（`itemPrice/walletBalance/walletScore`，仅 shopping）。
- LLM 回答质量四条约束；反馈二次对话；接受先追问是否入表。

### 3.8 2026-09-29/30

- 天气加成（whyta + 城市映射 + 打分注入）。
- 塔罗/答案之书解读并入主 LLM 一次调用。
- `/memory/summary` 综合论述（30min 哈希缓存）。
- `user_memory` 加 `keyword`；3.5 Dice 去重豁免同 key。
- 天气自动定位；省市联动（341 城，24h 缓存）；`SketchSelect` / `SketchDatePicker`。
- 加载失败自动重试。

### 3.9 2026-09-15 ~ 09-23

- `949a271` / `eae085c` / `ab25930`：后端模块 + 前端页面 + 锁文件。
- `6900a5d`：DeepSeek 接入。
- `91caa89`：历史行为注入 prompt。
- `9f50839`：Memory 3.1-3.3。
- 登录 24h 滑动过期。

---

## 4. 已知限制

- **ts-jest 单测全挂**：项目级 `rootDir` 配置问题，与业务代码无关。
- **浏览器定位成功率低**：已由地点搜索三级兜底覆盖（坐标 → 天气选过的城市 → 全国）。
- **游客限流是内存滑动窗口**：单实例部署够用；多实例 / 重启后计数归零，若部署多实例需 Redis 方案。
- **探索手册联调**：依赖新接口 `GET /memory/insight`，尚未实测全链路。

---

## 5. 部署

> 完整步骤见 [服务器IP部署指南.md](file:///d:/just%20do%20it/%E6%9C%8D%E5%8A%A1%E5%99%A8IP%E9%83%A8%E7%BD%B2%E6%8C%87%E5%8D%97.md)。这里只记要点与决策。

### 5.1 架构（已部署）

- **入口**：Nginx 80 端口，托管前端静态文件 + 反代 `/api` 到后端。
- **后端**：NestJS 跑 `127.0.0.1:3000`，pm2 守护（进程名 `jdi-backend`），开机自启。
- **数据库**：MySQL80 本机，`utf8mb4`，库名 `jdi`，只绑 `127.0.0.1:3306`。
- **Redis**：Docker `redis:7-alpine`（容器名 `redis`），`127.0.0.1:6379`，`restart unless-stopped`。
- **端口放行**：安全组只开 80 + 22 SSH；3306、6379、3000 **不放行**，公网访问不到。
- **纯 HTTP**（暂未上域名 / HTTPS），CORS 白名单是 `http://服务器IP`。

### 5.2 服务器一次性安装

```bash
# Node.js 20 LTS + pnpm
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt install -y nodejs
sudo corepack enable

# Docker + Nginx + pm2 + MySQL8
curl -fsSL https://get.docker.com | sh && sudo usermod -aG docker $USER && newgrp docker
sudo apt install -y nginx mysql-server && sudo mysql_secure_installation
sudo npm install -g pm2
```

### 5.3 `.env` 生产必核对项

- `MYSQL_HOST=127.0.0.1`（本机 MySQL）
- `DB_SYNCHRONIZE=false`（生产**必须** false；首次建表临时 true、改完立刻改回）
- `CORS_ORIGINS=http://服务器公网IP`（纯 IP 访问时写 IP；上域名后改成 `https://域名`）
- `DATA_ENCRYPTION_KEY`：**必须与本地完全一致**，丢了 / 不一致会导致历史加密字段（反馈内容 / 钱包信息）解不开
- `REDIS_URL=redis://127.0.0.1:6379`
- `APP_URL=http://服务器公网IP`（邮件跳转用，上域名后改成 `https://域名`）
- LLM / 邮箱 / 天气 / 百度地图等 key 照本地 `.env` 填

### 5.4 首次部署顺序

```bash
# 1. MySQL 建库
sudo mysql -e "CREATE DATABASE jdi CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'jdi'@'localhost' IDENTIFIED BY '密码';
GRANT ALL PRIVILEGES ON jdi.* TO 'jdi'@'localhost'; FLUSH PRIVILEGES;"

# 2. Redis 容器
cd ~/jdi/action-agent-nest && docker compose up -d

# 3. 后端（首次 DB_SYNCHRONIZE=true 让 TypeORM 自动建表）
npm install && npm run build
pm2 start ecosystem.config.cjs && pm2 save && pm2 startup
# 确认表建好 → 立刻改回 false 再重启
sed -i 's/DB_SYNCHRONIZE=true/DB_SYNCHRONIZE=false/' .env && pm2 restart jdi-backend

# 4. 前端
cd ~/jdi && pnpm install && pnpm build
sudo mkdir -p /var/www/jdi && sudo cp -r dist/* /var/www/jdi/

# 5. Nginx
sudo cp action-agent-nest/deploy/nginx-jdi.conf /etc/nginx/sites-available/jdi
sudo sed -i 's/<SERVER_IP>/你的公网IP/g' /etc/nginx/sites-available/jdi
sudo ln -sf /etc/nginx/sites-available/jdi /etc/nginx/sites-enabled/jdi
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

# 6. 防火墙
sudo ufw allow 80/tcp && sudo ufw allow OpenSSH && sudo ufw --force enable
```

### 5.5 后续更新（按改动类型选分支）

| 改动内容 | 要做的步骤 |
| --- | --- |
| 只改前端（`.vue` / 样式 / 前端 ts） | `pnpm build` → 拷 `dist/*` 到 `/var/www/jdi/`。后端不动 |
| 只改后端逻辑（controller / service，实体字段没变） | `npm install && npm run build` → `pm2 restart jdi-backend` |
| 改了实体字段（新增 / 删改数据库列） | **先备份** → 编译 → 临时 `DB_SYNCHRONIZE=true` 重启同步 → **立刻改回 false 再重启** |
| 只改 `.env` | 不用 build，直接 `pm2 restart jdi-backend` |
| 改了依赖版本 | 前端 `pnpm install`、后端 `npm install`，再各自 build |

**实体字段改动最危险**：`synchronize` 只负责「把表改成和实体一致」，**它不会保留被删列的旧数据**。务必按「备份 → true 同步 → 验证 → false 重启」的顺序来。

### 5.6 数据库备份

```bash
chmod +x action-agent-nest/deploy/backup-mysql.sh
crontab -e
# 每天凌晨 3 点，保留 7 天
0 3 * * * /home/用户名/jdi/action-agent-nest/deploy/backup-mysql.sh >> /var/log/jdi-backup.log 2>&1
```

**备份里不含 `DATA_ENCRYPTION_KEY`**，密钥必须另行备份，两样齐了数据才能恢复。

### 5.7 常见问题速查

- 浏览器打不开 / 超时：安全组没放 80；`systemctl status nginx`；`sudo ufw status`。
- 502 Bad Gateway：`pm2 logs jdi-backend`，后端没起来；常见为 MySQL / Redis 未运行。
- 登录后接口 ECONNREFUSED：`docker ps`（Redis）→ `pm2 status`（后端）→ MySQL 状态，按顺序查。
- 登录提示跨域：`.env` 的 `CORS_ORIGINS` 没写对 `http://服务器IP`，改完 `pm2 restart jdi-backend`。
- 老数据解不开 / 乱码：服务器上的 `DATA_ENCRYPTION_KEY` 与本地不一致。
- 中文或 emoji 异常：确认库和表是 `utf8mb4`（建库语句已指定）。

### 5.8 未来 HTTPS 升级路径

1. 域名备案完成、A 记录解析到本服务器 IP。
2. 换 Caddy（自动续期证书）或用 certbot 配 Nginx。
3. `.env` 里 `CORS_ORIGINS` 改成 `https://域名`，`APP_URL` 同步改。
4. MySQL / Redis / pm2 / 加密密钥 **完全不用动**，平滑切换。

---

## 6. 踩坑记录

### 6.1 后端 / 数据库

1. **MySQL Access denied**：`.env` 密码是占位符 → 改真实密码。
2. **TEXT/BLOB 不能设 default** → `nullable: true`。
3. **`EADDRINUSE :::3000`**：查 PID 后 Stop-Process。
4. **改 `.env` 不生效**：watch 只监听 `.ts`，手动重启。
5. **TypeORM 回滚列遇外键（ER_DROP_INDEX_FK）**：按「删外键→删索引→删列→重建外键」处理。
6. **`isolatedModules` 装饰器类型导入（TS1272）**：entity 字段用 `string`，枚举只做运行时校验。
7. **ECONNREFUSED 排查顺序**：`docker ps`（Redis）→ `netstat :3000`（后端）；vite 代理报错＝后端没起，ioredis 报错＝Redis 没起。
8. **`dist` 残缺** → 清空重编，否则新进程抢不到 3000。
9. **模块用了 `JwtAuthGuard` 却没 import `PassportModule`** → 启动依赖解析失败，每个模块都要 `PassportModule.register({ defaultStrategy: 'jwt' })`。
10. **`OptionalJwtGuard.handleRequest` 返回类型 `{}` 不兼容** → 改泛型签名。

### 6.2 LLM / 第三方 API

11. **指数与结论打架** → 加 `shouldGo` 布尔并强制对齐 55/45。
12. **DeepSeek 不爱用激将** → 写清心理阻力类型 + 数值信号 + 频率均衡。
13. **结论摇摆 / 编造数字** → 数据先行、直接回答、钱包约束、结论一致性，并注入最近会话。
14. **随机神谕与结论打架** → 原文保留随机感，主 LLM 同次输出同向解读。
15. **whyta 天气结构与文档不符**：外层 `{status,message,data}`，`weatherDesc` 可能是 `[{value}]`；key 无效时 HTTP 200 + message 报错 → 两种结构都要兼容。
16. **Dice 去重必须豁免同 key**，否则老记忆无法改写。
17. **塔罗 API**：缘分居示例 key 是假的，最终用妖狐 API。
18. **百度 `place/v2/search` 全国搜不到门店** → 改用 `suggestion`，并过滤空壳回显项。
19. **LLM key 占位符含全角连字符 `‑`** → 换半角 `-`。

### 6.3 前端 / UI

20. **Vue 组件没 import**：渲染空白且无报错，`vue-tsc` 能查。
21. **401 必须主动清登录态跳登录**，不要当普通报错。
22. **原生控件风格割裂**：全站零原生弹窗零原生下拉；复用 `SketchSelect` / `SketchDatePicker` / `SketchPlacePicker` / `SketchConfirmDialog` / `SketchTooltip`，别新建重复组件。
23. **`SketchBorder` 宽卡片压线**：`preserveAspectRatio="none"` 会等比拉伸，宽卡片 padding ≥ `2rem 3rem`，气泡区 `3.5rem 4rem`，记忆卡片左 padding 44px。
24. **加载失败误显示空状态** → 自动重试 + 「重新加载」。
25. **散点图 y 轴刻度必须与层距同源**。
26. **`DecorDotCluster` 卡死四根因**：拒绝采样死循环 / 每帧改响应式数组 / ResizeObserver 自激 / rAF 泄漏。改完必做冒烟测试：DevTools CPU 4x slowdown，切路由 + 缩放窗口 10 秒。
27. **动画通用守则**：`markRaw` 或直接操作 DOM；加 `document.hidden` 与耗时预算守卫；参数 prop 在 watch 中 clamp。
28. **邮件跳转必须带 `/login?redirect=/`**，登录页已登录时要 `router.push(redirect)`。

### 6.4 工具链

29. **PowerShell**：不支持 `&&`（用 `;`）、curl 是别名（用 `curl.exe`）、commit 不能用 heredoc（多个 `-m`）、中文经请求体会变 `?`（用 node fetch）。
30. **pnpm 10 拦构建脚本**：esbuild / vue-demi 走可选依赖，无需 approve-builds。
31. **E2E**：注册要验证码，用 node 脚本直插 DB 造账号；`actualCostMin` 是必传整数；3.5 提炼 10min 节流，连续测试需重启后端。

---

## 7. 常用命令

```powershell
# 前端（d:\just do it，pnpm）
pnpm install
pnpm dev
pnpm vue-tsc --noEmit
pnpm build

# 后端（d:\just do it\action-agent-nest，npm）
npm install
npm run start:dev
npm test
npm run encrypt:data

# 本地依赖
docker ps

# 公开接口
irm "http://localhost:3000/api/agent/answer-book?question=test"
irm "http://localhost:3000/api/agent/tarot" -Method Post -ContentType "application/json" -Body '{}'
curl.exe -s "http://localhost:3000/api/agent/weather?city=武汉"
curl.exe -s "http://localhost:3000/api/agent/cities"
curl.exe -s "http://localhost:3000/api/agent/place-search?keyword=麦当劳&city=潮州"
curl.exe -s "http://localhost:3000/api/announcements"

# 受保护接口（先登录拿 token）
$h = @{ Authorization = "Bearer <token>" }
irm "http://localhost:3000/api/agent/sessions" -Headers $h
irm "http://localhost:3000/api/agent/stats" -Headers $h
irm "http://localhost:3000/api/memory" -Headers $h
irm "http://localhost:3000/api/memory/insight" -Headers $h
irm "http://localhost:3000/api/todos/archived" -Headers $h
irm "http://localhost:3000/api/admin/overview" -Headers $h

# Git（根目录操作）
git status
git add action-agent-nest/ src/
git commit -m "title" -m "body"
git push
```
