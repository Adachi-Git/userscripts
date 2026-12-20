# X 点赞自动转帖（x-like-repost）

在 X（Twitter）网页版点击「喜欢」（♡）后，自动把同一条帖子转帖（Repost），省掉「点转帖 → 点菜单里的 Repost」这两步，适合刷信息流时随手点赞顺手转发。

> v2.0.1 起同时兼容 X 的两套界面：**新版 UI（2026-12 起推送，使用 `data-engagement-action` + `aria-pressed`，页面不再提供 `data-testid`）** 与 **旧版 UI（`data-testid="like"` 等）**。v1.0 在已切换到新版 UI 的账号上会完全无反应，直接替换为 v2 即可。

## 功能特性

- **点赞即转帖**：点 ♡ 后约 1 秒内自动完成转帖，右下角弹出轻提示「已自动转帖 ✓ 今日第 N 次」
- **新旧 UI 自适应**：按页面实际 DOM 识别，无需手动切换
- **支持键盘快捷键**：按 `L` 点赞同样会触发
- **防重复**：已经转帖过的帖子自动跳过
- **防连点**：所有动作进入串行队列，两次自动转帖之间至少间隔 1.2 秒
- **每日上限**：默认每天最多自动转帖 100 次（可改，0 表示不限制），降低账号被限流的风险
- **容错**：广告或不允许转帖的帖子找不到转帖按钮时跳过；未出现转帖菜单时自动按 Esc 关闭并跳过；点赞后取消喜欢则中止本次转帖
- **脚本菜单**：可随时开关、设置每日上限、查看/重置今日计数、运行自检
- **纯本地**：不联网、不请求任何第三方接口，仅用脚本管理器本地存储保存开关与计数（键名 `xlr.*`）

## 文件说明

| 文件 | 说明 |
|------|------|
| `x-like-repost.user.js` | 油猴脚本本体（当前 v2.0.1），直接安装 |
| `README.md` | 使用说明 |

## 安装

1. 在浏览器安装脚本管理器扩展：[Tampermonkey](https://www.tampermonkey.net/)（Chrome / Edge / Firefox 均可），Violentmonkey 同样可用
2. 安装脚本（任选一种）：
   - **粘贴安装（推荐）**：点扩展图标 → 「添加新脚本」→ 清空模板 → 把 `x-like-repost.user.js` 全文粘贴进去 → `Ctrl + S` 保存
   - **已装过 v1.0**：打开 Tampermonkey 管理面板 → 本脚本「编辑」→ 全选删除 → 粘贴 v2.0.1 全文 → 保存
   - **文件安装**：在扩展管理页打开「允许访问文件网址」，然后把 `x-like-repost.user.js` 拖进浏览器窗口按提示确认安装
3. 打开 [x.com](https://x.com)，**刷新页面**（脚本只在网页加载时注入），正常浏览即可

> Chrome / Edge 138+ 如出现「扩展程序被阻止运行」类提示：在 `chrome://extensions/` 打开右上角「开发者模式」，并确认 Tampermonkey 详情里允许用户脚本（扩展面板会有引导）。

## 使用方法

- 点任意帖子上的 ♡，等待右下角提示即可
- 之后如需调整，点扩展图标 → 本脚本的菜单项：
  - `切换：自动转帖 开 / 关`
  - `设置每日转帖上限…`
  - `查看今日自动转帖次数`
  - `重置今日自动转帖计数`
  - `自检：输出页面识别结果到控制台`

## 配置项（脚本顶部 `CONFIG`）

| 参数 | 默认值 | 说明 |
|------|--------|------|
| `likeWaitMs` | `350` | 点击「喜欢」后等多久再检查点赞是否生效（毫秒） |
| `likeVerifyMs` | `2000` | 等待「已喜欢」状态出现的最长时间 |
| `menuWaitMs` | `1000` | 每轮等待转帖菜单出现的最长时间 |
| `menuSettleMs` | `300` | 菜单出现后再等多久才选择（X 会忽略刚打开时的选择） |
| `menuCloseWaitMs` | `400` | 选择菜单项后等待菜单关闭的时间 |
| `repostVerifyMs` | `2500` | 等待转帖成功（状态变为已转帖）的最长时间 |
| `minIntervalMs` | `1200` | 两次自动转帖之间的最小间隔（毫秒） |
| `defaultDailyCap` | `100` | 每日自动转帖上限，`0` 表示不限制 |
| `toastMs` | `1800` | 右下角提示停留时间（毫秒） |

## 工作原理

1. 在 `window` 的捕获阶段监听点击事件：
   - 旧版 UI：命中 `[data-testid="like"]`（未点赞状态）
   - 新版 UI：命中 `[data-engagement-action="like"]` 内的 `button`，且其 `aria-pressed` 不为 `"true"`（是点赞而非取消喜欢）
2. 定位帖子容器 `article`，等待约 350ms 后确认状态已变为「已喜欢」：
   - 旧版：出现 `[data-testid="unlike"]`
   - 新版：`[data-engagement-action="like"] button[aria-pressed="true"]`
3. 若已转帖过则跳过（旧版 `[data-testid="unretweet"]` / 新版 `[data-engagement-action="retweet"] button[aria-pressed="true"]`）
4. 校验每日上限与最小间隔后打开转帖菜单：
   - 新版 UI 在 `pointerdown / mousedown` 时打开菜单，因此派发完整鼠标序列（`pointerdown → mousedown → pointerup → mouseup → click`）；若没出现菜单再退回普通 `click()`
5. 轮询找到可见菜单项：旧版 `[data-testid="retweetConfirm"]`；新版优先 `[role="menu"][data-open] [role="menuitem"]` 中文案为 Repost / 转帖 / 转推 / 转发 的项（找不到文案时取菜单第一项，避开 Quote / Undo Repost）
6. 等菜单稳定约 300ms 后再选择（X 会忽略刚打开时的点击），依次尝试 `click()` → 聚焦后按 `Enter` → 鼠标序列，直到菜单关闭
7. 轮询确认状态变为已转帖后计数并弹出提示

## 自检与排查

1. 打开 x.com，按 `F12` → Console，确认有启动日志：`[X 点赞自动转帖] v2.0.1 已加载`
2. 扩展菜单点 `自检：输出页面识别结果到控制台`，控制台会输出 `自检信息`：
   - `newUI.like` / `oldUI.like`：页面上识别到的点赞按钮数量；为 0 说明页面结构又变了，请把这段输出反馈给作者
   - `posts`：页面上 `article` 数量；`enabled`：脚本开关状态
3. 点一个赞，看控制台是否出现 `自动转帖成功` 或其他 `跳过` 日志
4. 如果**完全没有启动日志**：脚本没被注入。检查 Tampermonkey 是否启用本脚本、浏览器是否允许扩展运行用户脚本、地址是否是 `https://x.com/...` 或 `https://twitter.com/...`，保存后是否刷新过页面

## 更新记录

- **v2.0.1**：修复脚本管理器沙箱里 `new PointerEvent(..., { view: window })` 抛 `TypeError: Failed to convert value to 'Window'` 导致转帖菜单打不开的问题。构造鼠标事件不再传 `view`，`PointerEvent` 构造失败时自动退回 `MouseEvent`，再不行退回 `Event`。
- **v2.0.0**：适配 X 2026-12 新版 UI（`data-engagement-action` + `aria-pressed`），转帖菜单改由完整鼠标序列触发并等待稳定后再选择，兼容旧版 UI。
- **v1.0.0**：初版（仅旧版 UI）。

## 注意事项与限制

- 这是运行在自己浏览器里的个人效率脚本，操作的是自己的账号；但 X 的平台规则对脚本化、批量自动化行为有限制，建议保留默认间隔与上限，不要调得过激，否则可能出现限流或临时限制账号功能
- 仅支持桌面浏览器的网页版（脚本管理器所在浏览器），不支持手机 App
- 取消喜欢**不会**自动取消转帖；如果你点的是「取消喜欢」按钮（新版 `aria-pressed="true"`），脚本不会做任何事
- 如果点击喜欢后又很快取消（约 350ms 内），可能仍会完成转帖，属于正常现象
- X 前端改版可能导致选择器失效：新版 UI 的入口都在 `SEL` 与 `findLikeTrigger` / `isLiked` / `isReposted` / `findRetweetMenuItem` 中，旧版选择器也在 `SEL` 里，按自检输出更新即可
- 不提供调用官方 API 的版本（API 写操作需付费档位，且平台同样不建议自动化批量操作）；本脚本不保存账号密码、Cookie 或令牌
