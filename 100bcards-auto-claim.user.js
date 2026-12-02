// ==UserScript==
// @name         1000亿分之一（1 in 100 Billion）商场自动领包助手
// @namespace    local.100bcards.auto-claim
// @version      1.0.0
// @description  为1000亿分之一（1 in 100 Billion，100bcards.com）自动领取市场基础礼包、免费货架和等级礼包，支持持续等待刷新。
// @match        https://100bcards.com/*
// @match        https://www.100bcards.com/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

(() => {
  'use strict';
  const HOST_ID = 'bcards-auto-claim-helper';
  if (window.top !== window.self || document.getElementById(HOST_ID)) return;
  const SETTINGS_KEY = 'bcards-auto-claim-helper.settings.v1';
  const $ = id => document.getElementById(id);
  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'all:initial;position:fixed;left:12px;top:16px;top:calc(16px + env(safe-area-inset-top));z-index:2147483647;width:min(292px,calc(100vw - 24px));color-scheme:dark;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host{font-family:system-ui,"Microsoft YaHei",sans-serif;font-size:13px;color:#eefcf5;line-height:1.5}
      *{box-sizing:border-box}[hidden]{display:none!important}.panel{background:#172b27;border:1px solid #4e8071;border-radius:14px;box-shadow:0 8px 32px #0006;overflow:hidden}
      header{display:flex;align-items:center;justify-content:space-between;padding:10px 13px;background:#213d35}strong{font-size:14px}
      button,input,select{font:inherit}button{cursor:pointer;border:0;border-radius:8px;padding:8px 10px;background:#34594b;color:#fff}
      button:disabled{opacity:.45;cursor:default}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #99e8be;outline-offset:2px}
      #fold{padding:2px 9px;font-size:17px;background:transparent}#body{padding:12px}.row{display:flex;align-items:center;justify-content:space-between;gap:9px;margin-bottom:9px}
      select,input[type=number]{width:160px;min-width:0;padding:6px 8px;background:#10201c;border:1px solid #4e8071;border-radius:7px;color:#fff}
      .check{display:flex;gap:7px;align-items:center;margin:8px 0}input[type=checkbox]{accent-color:#8cdab1}.buttons{display:flex;gap:8px;margin-top:12px}.buttons button{flex:1}
      #start{background:#8cdab1;color:#10251a;font-weight:700}#status{margin:10px 0 4px;color:#bce9d2;overflow-wrap:anywhere}#stats{font-variant-numeric:tabular-nums}
      #last,#timers{color:#b4cbbf;overflow-wrap:anywhere;font-size:12px;margin-top:3px}small{display:block;color:#a4bdb0;font-size:11px;margin-top:8px}
    </style>
    <section class="panel" aria-label="商场自动领包助手">
      <header><strong>商场自动领包助手</strong><button id="fold" title="折叠面板" aria-label="折叠面板" aria-expanded="true">−</button></header>
      <div id="body">
        <label class="row">领取模式<select id="mode"><option value="continuous">持续领取，等待刷新</option><option value="once">只领当前一轮</option></select></label>
        <label class="row">间隔（毫秒）<input id="delay" type="number" min="600" max="10000" step="100" value="800"></label>
        <label class="check"><input id="base" type="checkbox" checked>基础礼包（每次 5 包）</label>
        <label class="check"><input id="shelf" type="checkbox" checked>免费货架（每轮 6 个）</label>
        <label class="check"><input id="gold" type="checkbox" checked>已解锁的等级礼包</label>
        <div class="buttons"><button id="start">开始领包</button><button id="stop" disabled>停止</button></div>
        <div id="status" role="status" aria-live="polite">就绪，可从主页或市场开始</div>
        <div id="stats">本次领取 0 次</div><div id="last"></div><div id="timers"></div>
        <small>开始后进入市场，请保持标签页在前台。<br>Alt+M 开始／停止；Esc 停止。自动开包与领包请分时运行。</small>
      </div>
    </section>`;
  document.body.append(host);
  const ui = Object.fromEntries(['body', 'fold', 'mode', 'delay', 'base', 'shelf', 'gold', 'start', 'stop', 'status', 'stats', 'last', 'timers'].map(id => [id, root.getElementById(id)]));
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (saved) {
      if (['continuous', 'once'].includes(saved.mode)) ui.mode.value = saved.mode;
      if (Number.isInteger(saved.delay) && saved.delay >= 600 && saved.delay <= 10000) ui.delay.value = saved.delay;
      for (const key of ['base', 'shelf', 'gold']) if (typeof saved[key] === 'boolean') ui[key].checked = saved[key];
    }
  } catch { /* 设置不可保存时仍可使用。 */ }

  let run = null;
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const status = text => setText(ui.status, text);
  const visible = node => !!node && !node.closest('[hidden]') && getComputedStyle(node).display !== 'none' && getComputedStyle(node).visibility !== 'hidden';
  function setRunning(on) {
    for (const key of ['mode', 'delay', 'base', 'shelf', 'gold', 'start']) ui[key].disabled = on;
    ui.stop.disabled = !on;
  }
  function stop(message = '已停止领包') {
    if (run) clearInterval(run.timer);
    run = null;
    setRunning(false);
    status(message);
  }
  function openerRunning() {
    return $('bcards-auto-open-helper')?.shadowRoot?.getElementById('start')?.disabled === true;
  }
  function start() {
    if (run) return;
    if (openerRunning()) return status('请先停止自动开包助手，再开始商场领包');
    const delay = Number(ui.delay.value);
    if (!ui.delay.value.trim() || !Number.isInteger(delay) || delay < 600 || delay > 10000) return status('领取间隔须为 600～10000 毫秒的整数');
    if (!ui.base.checked && !ui.shelf.checked && !ui.gold.checked) return status('请至少选择一种礼包');
    if (!['marketView', 'marketButton', 'marketGrid', 'marketFree'].every(id => $(id))) return status('未识别到市场，请等待网站加载后重试');
    if ($('dialog')?.open || ($('levelDialog') && !$('levelDialog').hidden)) return status('请先手动处理网站弹窗');
    if (!['home', 'market'].includes(document.body.dataset.screen)) return status('请先返回主页或打开市场');
    if ($('pouch')?.getAttribute('aria-busy') === 'true' || document.body.classList.contains('chest-collecting')) return status('请等待网站动画结束后再开始');
    if (document.body.dataset.screen === 'home') $('marketButton').click();
    if (document.body.dataset.screen !== 'market') return status('未能进入市场，请手动打开市场后重试');
    const settings = { mode: ui.mode.value, delay, base: ui.base.checked, shelf: ui.shelf.checked, gold: ui.gold.checked };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* 设置保存失败不影响运行。 */ }
    run = { ...settings, counts: { base: 0, shelf: 0, gold: 0 }, nextAt: Date.now() + 200, failures: 0, timer: null };
    setText(ui.stats, '本次领取 0 次'); setText(ui.last, ''); setText(ui.timers, '');
    setRunning(true);
    run.timer = setInterval(tick, 400);
    tick();
  }
  const total = state => state.counts.base + state.counts.shelf + state.counts.gold;
  function candidates(state) {
    const selectors = [];
    if (state.base) selectors.push('#baseOffer button[data-base]');
    if (state.shelf) selectors.push('#marketGrid button[data-claim]');
    if (state.gold) selectors.push('#marketFree button[data-free]');
    return selectors.length ? [...document.querySelectorAll(selectors.join(','))].filter(button => visible(button) && !button.disabled && !button.closest('.taken,.locked,.claiming') && !button.closest('[aria-busy="true"]')) : [];
  }
  function tick() {
    const state = run;
    if (!state) return;
    try {
      const now = Date.now();
      if (document.hidden) { status('标签页在后台，返回前台后继续领取'); return; }
      if (openerRunning()) return stop('自动开包正在运行，已停止领包');
      if ($('dialog')?.open || ($('levelDialog') && !$('levelDialog').hidden)) return stop('遇到网站弹窗，请手动处理后再开始');
      if (document.body.dataset.screen !== 'market') return stop('已离开市场，自动领取已停止');
      if (!visible($('marketView')) || !$('marketGrid') || !$('marketFree')) return stop('市场页面结构已变化，已停止领包');
      const timers = [state.base ? $('baseTimer')?.textContent?.trim() : '', state.shelf ? $('marketTimer')?.textContent?.trim() : ''].filter(Boolean);
      setText(ui.timers, timers.join(' · '));
      if (now < state.nextAt) return;
      const buttons = candidates(state);
      if (!buttons.length) {
        if ($('marketView').querySelector('.offer.claiming:not(.taken):not(.locked)')) { status('等待领取动画'); return; }
        if (state.mode === 'once') return stop(`本轮领取完成，共领取 ${total(state)} 次`);
        status('当前可领礼包已领完，等待网站刷新');
        return;
      }
      const button = buttons[0];
      const kind = button.hasAttribute('data-base') ? 'base' : button.hasAttribute('data-free') ? 'gold' : 'shelf';
      const grid = $('marketGrid'), slot = grid.dataset.slot;
      const label = button.closest('.offer')?.querySelector('.offer-name')?.textContent?.trim() || { base: '基础礼包', shelf: '货架礼包', gold: '等级礼包' }[kind];
      state.nextAt = now + state.delay;
      button.click();
      if (button.isConnected && button.disabled && (kind !== 'shelf' || grid.dataset.slot === slot)) {
        state.counts[kind]++;
        state.failures = 0;
        setText(ui.stats, `本次领取 ${total(state)} 次 · 基础 ${state.counts.base} / 货架 ${state.counts.shelf} / 等级 ${state.counts.gold}`);
        setText(ui.last, `刚领取：${label.slice(0, 70)}`);
        status('正在自动领取免费卡包');
      } else if (!button.isConnected) {
        status('货架已刷新，正在重新检查');
      } else if (++state.failures >= 3) {
        stop('领取按钮连续 3 次未响应，已停止；请检查网站');
      } else {
        status('等待网站确认领取');
      }
    } catch (error) {
      console.error('[100bcards 商场自动领包助手]', error);
      stop('领包中断，已停止；请刷新页面后重试');
    }
  }
  ui.start.addEventListener('click', start);
  ui.stop.addEventListener('click', () => stop());
  ui.fold.addEventListener('click', () => {
    ui.body.hidden = !ui.body.hidden;
    ui.fold.textContent = ui.body.hidden ? '+' : '−';
    ui.fold.setAttribute('aria-expanded', String(!ui.body.hidden));
    ui.fold.setAttribute('aria-label', ui.body.hidden ? '展开面板' : '折叠面板');
    ui.fold.title = ui.body.hidden ? '展开面板' : '折叠面板';
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && run) stop('已通过 Esc 停止领包');
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.repeat && event.code === 'KeyM') {
      event.preventDefault(); run ? stop() : start();
    }
  });
  document.addEventListener('click', event => {
    if (run && event.isTrusted && !event.composedPath().includes(host) && event.target instanceof Element && event.target.closest('#marketView button[data-base],#marketView button[data-free],#marketGrid button[data-claim],.home-entries')) stop('检测到手动操作，已停止自动领包');
  }, true);
  window.addEventListener('pagehide', () => stop('页面已关闭或刷新'));
})();
