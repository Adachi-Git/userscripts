// ==UserScript==
// @name         X 点赞自动转帖（Like → Repost）
// @namespace    https://github.com/Adachi-Git/x-like-repost
// @version      2.0.1
// @description  在 X（Twitter）点击「喜欢」后自动转帖该帖；兼容 2026-12 新版界面（data-engagement-action + aria-pressed）与旧版界面（data-testid）。
// @author       Adachi
// @match        https://x.com/*
// @match        https://twitter.com/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  const VERSION = '2.0.1';

  // ==================== 可调参数 ====================
  const CONFIG = {
    likeWaitMs: 350,        // 点击「喜欢」后等多久再检查点赞是否生效（毫秒）
    likeVerifyMs: 2000,     // 等待「已喜欢」状态出现的最长时间
    menuWaitMs: 1000,       // 每轮等待转帖菜单出现的最长时间
    menuSettleMs: 300,      // 菜单出现后再等多久才选择（X 会忽略刚打开时的选择）
    menuCloseWaitMs: 400,   // 选择菜单项后等待菜单关闭的时间
    repostVerifyMs: 2500,   // 等待转帖成功的最长时间
    minIntervalMs: 1200,    // 两次自动转帖之间的最小间隔（毫秒）
    defaultDailyCap: 100,   // 每日自动转帖上限；0 表示不限制
    toastMs: 1800,          // 右下角提示停留时间
  };

  // ==================== 存储键与选择器 ====================
  const KEY_ENABLED = 'xlr.enabled';
  const KEY_DAILY_CAP = 'xlr.dailyCap';
  const KEY_STATS = 'xlr.stats';

  const SEL = {
    // ---- 旧版界面（data-testid）----
    oldLike: '[data-testid="like"]',
    oldUnlike: '[data-testid="unlike"]',
    oldRetweet: '[data-testid="retweet"]',
    oldUnretweet: '[data-testid="unretweet"]',
    oldRetweetConfirm: '[data-testid="retweetConfirm"]',

    // ---- 新版界面（2026-12 起：data-engagement-action，状态看 button 的 aria-pressed）----
    newLikeSlot: '[data-engagement-action="like"]',
    newRetweetSlot: '[data-engagement-action="retweet"]',
    newLikePressed:
      '[data-engagement-action="like"] button[aria-pressed="true"], [data-engagement-action="like"][aria-pressed="true"]',
    newRetweetPressed:
      '[data-engagement-action="retweet"] button[aria-pressed="true"], [data-engagement-action="retweet"][aria-pressed="true"]',
  };

  const LOG_PREFIX = '[X 点赞自动转帖]';

  // ==================== 小工具 ====================
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function debugLog(...args) {
    console.log(LOG_PREFIX, ...args);
  }

  /** 轮询等待：fn 返回真值即结束；超时返回 null */
  async function waitFor(fn, timeoutMs, intervalMs = 50) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const result = fn();
      if (result) return result;
      await sleep(intervalMs);
    }
    return fn() || null;
  }

  /** 元素是否真实可见（已挂载且有布局盒子） */
  function isVisible(el) {
    return !!(el && el.isConnected && el.getClientRects().length > 0);
  }

  // 优先用脚本管理器存储，不可用时退回 localStorage
  const store = {
    get(key, fallback) {
      try {
        if (typeof GM_getValue === 'function') {
          const value = GM_getValue(key, undefined);
          if (value !== undefined) return value;
        }
      } catch (_) {
        /* ignore */
      }
      try {
        const raw = window.localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (_) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        if (typeof GM_setValue === 'function') {
          GM_setValue(key, value);
          return;
        }
      } catch (_) {
        /* ignore */
      }
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch (_) {
        /* ignore */
      }
    },
  };

  // ==================== 开关 / 计数 ====================
  function isEnabled() {
    return Boolean(store.get(KEY_ENABLED, true));
  }

  function getDailyCap() {
    const value = Number(store.get(KEY_DAILY_CAP, CONFIG.defaultDailyCap));
    if (!Number.isFinite(value) || value < 0) return CONFIG.defaultDailyCap;
    return Math.floor(value);
  }

  function todayStr() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function getTodayCount() {
    const stats = store.get(KEY_STATS, null);
    if (!stats || stats.date !== todayStr()) return 0;
    return Number(stats.count) || 0;
  }

  function bumpTodayCount() {
    const stats = { date: todayStr(), count: getTodayCount() + 1 };
    store.set(KEY_STATS, stats);
    return stats.count;
  }

  // ==================== 右下角轻提示 ====================
  let toastHost = null;

  function showToast(message) {
    if (!document.body) return;

    if (!toastHost || !toastHost.isConnected) {
      toastHost = document.createElement('div');
      toastHost.id = 'xlr-toast-host';
      Object.assign(toastHost.style, {
        position: 'fixed',
        right: '20px',
        bottom: '20px',
        zIndex: '2147483647',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        gap: '8px',
        pointerEvents: 'none',
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif',
      });
      document.body.appendChild(toastHost);
    }

    const toast = document.createElement('div');
    toast.textContent = message;
    Object.assign(toast.style, {
      background: 'rgba(15, 20, 25, 0.92)',
      color: '#fff',
      padding: '8px 14px',
      borderRadius: '999px',
      fontSize: '13px',
      lineHeight: '1.4',
      whiteSpace: 'nowrap',
      boxShadow: '0 4px 14px rgba(0, 0, 0, 0.25)',
      opacity: '0',
      transform: 'translateY(6px)',
      transition: 'opacity 0.25s ease, transform 0.25s ease',
    });
    toastHost.appendChild(toast);

    requestAnimationFrame(() => {
      toast.style.opacity = '1';
      toast.style.transform = 'translateY(0)';
    });

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(6px)';
      setTimeout(() => toast.remove(), 300);
    }, CONFIG.toastMs);

    while (toastHost.children.length > 3) {
      toastHost.firstElementChild.remove();
    }
  }

  // ==================== DOM 定位 ====================
  /** 从动作栏 slot 里取出真正的按钮（新版 UI：slot 是 div，也可能直接是 button） */
  function controlButton(slot) {
    if (!slot) return null;
    if (slot.tagName === 'BUTTON') return slot;
    return slot.querySelector('button');
  }

  /** 找到被点赞帖子对应的容器（新版普通 article，旧版 article[data-testid="tweet"]） */
  function findTweetRoot(el) {
    const article = el.closest('article');
    if (article) return article;

    // 兜底：没有 article 时向上找同时含转帖与点赞控件的最近容器
    let node = el.parentElement;
    for (let depth = 0; node && depth < 18; depth += 1, node = node.parentElement) {
      if (!node.querySelector(SEL.oldRetweet) && !node.querySelector(SEL.newRetweetSlot)) continue;
      const slots = node.querySelectorAll(
        `${SEL.oldLike}, ${SEL.oldUnlike}, ${SEL.newLikeSlot}`
      );
      if (slots.length === 1) return node;
    }
    return null;
  }

  /** 判断这次点击是不是「去点赞」；点的是取消喜欢则返回 null */
  function findLikeTrigger(target) {
    // 旧版：data-testid="like" 只在未点赞时出现，点击即点赞
    const oldBtn = target.closest(SEL.oldLike);
    if (oldBtn) return oldBtn;

    // 新版：整个 slot 响应点击，用 aria-pressed 判断当前是否已喜欢
    const slot = target.closest(SEL.newLikeSlot);
    if (!slot) return null;
    const btn = controlButton(slot);
    if (!btn) return null;
    if (btn.getAttribute('aria-pressed') === 'true') return null; // 这是取消喜欢
    return btn;
  }

  function isLiked(article) {
    return !!(
      article.isConnected &&
      (article.querySelector(SEL.oldUnlike) || article.querySelector(SEL.newLikePressed))
    );
  }

  function isReposted(article) {
    return !!(
      article.isConnected &&
      (article.querySelector(SEL.oldUnretweet) || article.querySelector(SEL.newRetweetPressed))
    );
  }

  function findRetweetButton(article) {
    const oldBtn = article.querySelector(SEL.oldRetweet);
    if (oldBtn) return oldBtn;
    return controlButton(article.querySelector(SEL.newRetweetSlot));
  }

  // 按文案匹配「转帖 / Repost」菜单项（覆盖常见语言与简繁写法）
  const REPOST_TEXT_RE = /^(repost|retweet|转帖|转贴|转推|转发|轉帖|轉貼|轉推|轉發)/i;
  const BAD_TEXT_RE = /undo|quote|引用|取消|撤销|撤銷|リポストを元に戻|引用/i;

  /** 在当前打开的转帖菜单里找到「转帖」项 */
  function findRetweetMenuItem() {
    // 旧版界面
    const oldConfirm = document.querySelector(SEL.oldRetweetConfirm);
    if (isVisible(oldConfirm)) return oldConfirm;

    // 新版界面：优先带 data-open 的菜单，其次任意可见菜单 / XDS 菜单容器
    let menus = Array.from(document.querySelectorAll('[role="menu"][data-open]')).filter(
      isVisible
    );
    if (!menus.length) {
      menus = Array.from(
        document.querySelectorAll(
          '[role="menu"], [data-slot="xds-menu-content"], [data-testid="Dropdown"]'
        )
      ).filter(isVisible);
    }

    const items = [];
    for (const menu of menus) {
      const found = menu.querySelectorAll('[role="menuitem"], [data-slot="xds-menu-item"]');
      for (const item of found) {
        if (isVisible(item) && items.indexOf(item) === -1) items.push(item);
      }
    }
    if (!items.length) return null;

    // 优先按文案锁定转帖项，避开 Quote / Undo Repost
    const byText = items.find((item) => {
      const text = (item.textContent || '').trim();
      return REPOST_TEXT_RE.test(text) && !BAD_TEXT_RE.test(text);
    });
    if (byText) return byText;

    // 兜底：转帖菜单第一项就是 Repost（Quote 在第二项）；若第一项像「取消」则放弃，避免误点
    const first = items[0];
    const firstText = (first.textContent || '').trim();
    if (BAD_TEXT_RE.test(firstText) && !REPOST_TEXT_RE.test(firstText)) return null;
    return first;
  }

  // ==================== 模拟真实鼠标 / 键盘 ====================
  function dispatchMouseLike(el, type) {
    const isPointer = type.indexOf('pointer') === 0;
    // 注意：不要传 view（脚本管理器沙箱里的 window 不是真实 Window，构造事件会抛错）
    const init = {
      bubbles: true,
      cancelable: true,
      composed: true,
      button: 0,
    };
    if (isPointer) {
      init.pointerType = 'mouse';
      init.isPrimary = true;
    }

    let evt = null;
    if (isPointer && typeof PointerEvent === 'function') {
      try {
        evt = new PointerEvent(type, init);
      } catch (_) {
        evt = null; // 沙箱里 PointerEvent 不可构造时退回 MouseEvent
      }
    }
    if (!evt) {
      try {
        evt = new MouseEvent(type, init);
      } catch (_) {
        evt = null;
      }
    }
    if (!evt) {
      try {
        evt = new Event(type, { bubbles: true, cancelable: true, composed: true });
      } catch (_) {
        return;
      }
    }
    el.dispatchEvent(evt);
  }

  /** 派发完整鼠标序列：新版 UI 在 pointerdown/mousedown 时打开菜单，旧版 UI 响应 click */
  async function pressPointer(el, gapMs = 20) {
    dispatchMouseLike(el, 'pointerdown');
    dispatchMouseLike(el, 'mousedown');
    if (gapMs > 0) await sleep(gapMs);
    dispatchMouseLike(el, 'pointerup');
    dispatchMouseLike(el, 'mouseup');
    dispatchMouseLike(el, 'click');
  }

  function pressKey(el, key, keyCode) {
    for (const type of ['keydown', 'keyup']) {
      el.dispatchEvent(
        new KeyboardEvent(type, {
          key,
          code: key,
          keyCode,
          which: keyCode,
          bubbles: true,
          cancelable: true,
          composed: true,
        })
      );
    }
  }

  function pressEscape() {
    const target = document.activeElement || document.body;
    if (!target) return;
    for (const type of ['keydown', 'keyup']) {
      target.dispatchEvent(
        new KeyboardEvent(type, {
          key: 'Escape',
          code: 'Escape',
          keyCode: 27,
          which: 27,
          bubbles: true,
          cancelable: true,
          composed: true,
        })
      );
    }
  }

  async function closeMenuIfAny() {
    if (!findRetweetMenuItem()) return;
    pressEscape();
    await sleep(180);
    if (!findRetweetMenuItem()) return;
    await pressPointer(document.body, 0); // 点击空白处
    await sleep(180);
  }

  // ==================== 转帖菜单操作 ====================
  /** 打开转帖菜单并返回可点击的菜单项（已等待稳定） */
  async function openRepostMenu(rtBtn) {
    // 第一轮：完整鼠标序列（新版 UI 在 pointerdown/mousedown 打开）
    await pressPointer(rtBtn);
    let item = await waitFor(() => findRetweetMenuItem(), CONFIG.menuWaitMs);

    // 第二轮：普通 click()（旧版 UI / 部分场景只认 click）
    if (!item) {
      rtBtn.click();
      item = await waitFor(() => findRetweetMenuItem(), CONFIG.menuWaitMs);
    }
    if (!item) return null;

    // 菜单刚打开时会忽略选择，等它稳定；期间若重渲染则重新定位
    await sleep(CONFIG.menuSettleMs);
    for (let i = 0; i < 12; i += 1) {
      if (isVisible(item)) break;
      const fresh = findRetweetMenuItem();
      if (!fresh) return null;
      item = fresh;
      await sleep(50);
    }
    return isVisible(item) ? item : null;
  }

  /** 点中菜单项：依次尝试 click() → Enter → 鼠标序列，直到菜单关闭 */
  async function activateMenuItem(item) {
    const tries = [
      () => item.click(),
      () => {
        item.focus();
        pressKey(item, 'Enter', 13);
      },
      () => pressPointer(item, 0),
    ];

    for (const attempt of tries) {
      if (!isVisible(item)) return true;
      try {
        attempt();
      } catch (_) {
        /* ignore */
      }
      const closed = await waitFor(
        () => (!isVisible(item) ? true : null),
        CONFIG.menuCloseWaitMs
      );
      if (closed) return true;
      // 菜单还开着：重新定位同一条目再换下一种点法
      const fresh = findRetweetMenuItem();
      if (!fresh) return true;
      item = fresh;
      await sleep(80);
    }
    return !isVisible(item);
  }

  // ==================== 核心流程 ====================
  // 串行队列：快速连续点赞时依次处理，避免多个转帖菜单同时打开
  let queue = Promise.resolve();
  let lastActionAt = 0;

  function enqueue(task) {
    queue = queue
      .then(task)
      .catch((err) => console.warn(LOG_PREFIX, '任务出错：', err));
  }

  function handleLikeClick(likeBtn) {
    if (!isEnabled()) return;

    const article = findTweetRoot(likeBtn);
    if (!article) return;

    enqueue(async () => {
      // 1) 等界面切换成「已喜欢」，确认这次点击真的生效
      await sleep(CONFIG.likeWaitMs);
      const liked = await waitFor(
        () => (isLiked(article) ? true : null),
        CONFIG.likeVerifyMs
      );
      if (!liked) {
        debugLog('点赞状态未生效或已被取消，跳过');
        return;
      }

      if (!isEnabled() || !article.isConnected) return;

      // 2) 已经转帖过就跳过
      if (isReposted(article)) {
        debugLog('该帖已转帖，跳过');
        showToast('已转帖过，无需重复');
        return;
      }

      // 3) 每日上限
      const cap = getDailyCap();
      const used = getTodayCount();
      if (cap > 0 && used >= cap) {
        debugLog('已达每日上限', cap);
        showToast(`已达今日自动转帖上限（${cap}），已跳过`);
        return;
      }

      // 4) 与上一次自动转帖保持最小间隔
      const wait = CONFIG.minIntervalMs - (Date.now() - lastActionAt);
      if (wait > 0) await sleep(wait);
      if (!isEnabled() || !article.isConnected) return;

      // 5) 清理可能残留的菜单，找到转帖按钮
      await closeMenuIfAny();
      const retweetBtn = findRetweetButton(article);
      if (!retweetBtn) {
        debugLog('未找到转帖按钮（可能是不支持转帖的帖子），跳过');
        showToast('该帖不支持转帖，已跳过');
        return;
      }

      // 6) 打开菜单并选中「转帖」
      const menuItem = await openRepostMenu(retweetBtn);
      if (!menuItem) {
        await closeMenuIfAny();
        debugLog('未找到转帖菜单，跳过');
        showToast('未找到转帖菜单，已跳过');
        return;
      }

      const selected = await activateMenuItem(menuItem);
      lastActionAt = Date.now();
      if (!selected) {
        await closeMenuIfAny();
        debugLog('转帖菜单项未能选中，跳过');
        showToast('转帖菜单未能选中，已跳过');
        return;
      }

      // 7) 验证是否转帖成功
      const ok = await waitFor(
        () => (isReposted(article) ? true : null),
        CONFIG.repostVerifyMs
      );
      if (ok) {
        const count = bumpTodayCount();
        debugLog('自动转帖成功，今日第', count, '次');
        showToast(`已自动转帖 ✓ 今日第 ${count} 次`);
      } else {
        debugLog('转帖未生效');
        showToast('转帖失败，已跳过');
      }
    });
  }

  // ==================== 事件监听 ====================
  // 用捕获阶段挂在 window 上：无论页面后续怎么重渲染、是否阻止冒泡，都能收到点击
  function onWindowClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;

    const likeBtn = findLikeTrigger(target);
    if (!likeBtn) return;

    handleLikeClick(likeBtn);
  }

  // ==================== 自检 ====================
  function runSelfCheck() {
    const info = {
      version: VERSION,
      url: location.href,
      enabled: isEnabled(),
      todayCount: getTodayCount(),
      dailyCap: getDailyCap(),
      posts: document.querySelectorAll('article').length,
      newUI: {
        like: document.querySelectorAll('[data-engagement-action="like"] button').length,
        liked: document.querySelectorAll(SEL.newLikePressed).length,
        retweet: document.querySelectorAll('[data-engagement-action="retweet"] button').length,
        reposted: document.querySelectorAll(SEL.newRetweetPressed).length,
      },
      oldUI: {
        like: document.querySelectorAll('[data-testid="like"], [data-testid="unlike"]').length,
        retweet: document.querySelectorAll(
          '[data-testid="retweet"], [data-testid="unretweet"]'
        ).length,
      },
    };
    debugLog('自检信息：', info);
    showToast(
      info.newUI.like || info.oldUI.like
        ? `自检：识别到 ${info.newUI.like || info.oldUI.like} 个点赞按钮，详情见控制台`
        : '自检：页面上没找到点赞按钮，详情见控制台'
    );
    return info;
  }

  // ==================== 脚本菜单 ====================
  function registerMenuCommands() {
    if (typeof GM_registerMenuCommand !== 'function') return;

    GM_registerMenuCommand('切换：自动转帖 开 / 关', () => {
      const next = !isEnabled();
      store.set(KEY_ENABLED, next);
      showToast(next ? '已开启：点赞自动转帖' : '已关闭：点赞自动转帖');
    });

    GM_registerMenuCommand('设置每日转帖上限…', () => {
      const input = window.prompt(
        '每日自动转帖上限（输入 0 表示不限制）：',
        String(getDailyCap())
      );
      if (input === null) return;
      const n = Number(String(input).trim());
      if (!Number.isFinite(n) || n < 0) {
        showToast('输入无效，未修改');
        return;
      }
      const cap = Math.floor(n);
      store.set(KEY_DAILY_CAP, cap);
      showToast(`每日上限已设为 ${cap === 0 ? '不限制' : cap}`);
    });

    GM_registerMenuCommand('查看今日自动转帖次数', () => {
      window.alert(`今日已自动转帖 ${getTodayCount()} 次（上限：${getDailyCap() || '不限制'}）`);
    });

    GM_registerMenuCommand('重置今日自动转帖计数', () => {
      store.set(KEY_STATS, { date: todayStr(), count: 0 });
      showToast('今日计数已重置');
    });

    GM_registerMenuCommand('自检：输出页面识别结果到控制台', () => {
      runSelfCheck();
    });
  }

  // ==================== 启动 ====================
  window.addEventListener('click', onWindowClick, true);
  registerMenuCommands();
  debugLog(`v${VERSION} 已加载`);
})();
