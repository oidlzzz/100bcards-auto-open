// ==UserScript==
// @name         1000亿分之一（1 in 100 Billion）自动开包助手
// @namespace    local.100bcards.auto-open
// @version      1.0.1
// @description  为《1000亿分之一》（1 in 100 Billion，100bcards.com）自动开包、逐张翻卡，支持数量限制、稀有卡停止和随时暂停。
// @match        https://100bcards.com/*
// @match        https://www.100bcards.com/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

(() => {
  'use strict';
  const HOST_ID = 'bcards-auto-open-helper';
  if (window.top !== window.self || document.getElementById(HOST_ID)) return;
  const SETTINGS_KEY = 'bcards-auto-open-helper.settings.v1';
  const GRADES = ['N', 'R', 'SR', 'SSR', 'UR'];
  const $ = id => document.getElementById(id);
  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'all:initial;position:fixed;right:12px;bottom:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:2147483647;width:min(292px,calc(100vw - 24px));color-scheme:dark;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host{font-family:system-ui,"Microsoft YaHei",sans-serif;font-size:13px;color:#f5f1ff;line-height:1.5}
      *{box-sizing:border-box} .panel{background:#211d2b;border:1px solid #625078;border-radius:14px;box-shadow:0 8px 32px #0006;overflow:hidden}
      header{display:flex;align-items:center;justify-content:space-between;padding:10px 13px;background:#2c2539}
      strong{font-size:14px} button,input,select{font:inherit} button{cursor:pointer;border:0;border-radius:8px;padding:8px 10px;background:#493c5b;color:#fff}
      button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #c4a3ff;outline-offset:2px}
      button:disabled{opacity:.45;cursor:default} #fold{padding:2px 9px;font-size:17px;background:transparent}
      #body{padding:12px} [hidden]{display:none!important} .row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:9px}
      input[type=number],select{width:132px;min-width:0;padding:6px 8px;background:#15111d;border:1px solid #625078;color:#fff;border-radius:7px}
      .check{display:flex;gap:7px;align-items:center;margin:7px 0 11px} input[type=checkbox]{accent-color:#ba98ef}
      .buttons{display:flex;gap:8px}.buttons button{flex:1} #start{background:#a981df;color:#150c24;font-weight:700}
      #status{margin:10px 0 4px;overflow-wrap:anywhere;color:#e0c8ff} #stats{font-variant-numeric:tabular-nums;color:#fff}
      small{display:block;color:#b7aabd;margin-top:7px;font-size:11px} #last{color:#c8becf;overflow-wrap:anywhere;margin-top:3px}
    </style>
    <section class="panel" aria-label="自动开包助手">
      <header><strong>自动开包助手</strong><button id="fold" title="折叠面板" aria-label="折叠面板" aria-expanded="true">−</button></header>
      <div id="body">
        <label class="row">开包数量 <input id="limit" type="number" min="0" max="999999" step="1" value="100" title="0 表示不限数量"></label>
        <label class="row">翻卡间隔（毫秒） <input id="delay" type="number" min="300" max="10000" step="100" value="800"></label>
        <label class="row">稀有卡停止 <select id="rarity"><option value="none">不停</option><option value="SR">SR 及以上</option><option value="SSR">SSR 及以上</option><option value="UR">仅 UR</option></select></label>
        <label class="check"><input id="level" type="checkbox" checked>自动关闭升级提示</label>
        <div class="buttons"><button id="start">开始</button><button id="stop" disabled>停止</button></div>
        <div id="status" role="status" aria-live="polite">就绪，请在开包页面开始</div>
        <div id="stats">本次已开 0 包 · 已看 0 张</div><div id="last"></div>
        <small>数量填 0 可一直开到库存耗尽。保留原有动画。<br>Alt+P 开始／停止；Esc 停止。请保持标签页在前台。</small>
      </div>
    </section>`;
  document.body.append(host);
  const ui = Object.fromEntries(['fold', 'body', 'limit', 'delay', 'rarity', 'level', 'start', 'stop', 'status', 'stats', 'last'].map(id => [id, root.getElementById(id)]));
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (saved) {
      if (Number.isInteger(saved.limit) && saved.limit >= 0 && saved.limit <= 999999) ui.limit.value = saved.limit;
      if (Number.isInteger(saved.delay) && saved.delay >= 300 && saved.delay <= 10000) ui.delay.value = saved.delay;
      if (['none', 'SR', 'SSR', 'UR'].includes(saved.rarity)) ui.rarity.value = saved.rarity;
      if (typeof saved.level === 'boolean') ui.level.checked = saved.level;
    }
  } catch { /* 无法保存设置时仍可使用。 */ }

  let run = null;
  const setText = (element, text) => { if (element.textContent !== text) element.textContent = text; };
  const status = text => setText(ui.status, text);
  const drawCount = () => {
    const text = $('homeCount')?.querySelector('strong')?.textContent;
    if (!text || !/\d/.test(text)) return null;
    const n = Number(text.replace(/[^0-9]/g, ''));
    return Number.isSafeInteger(n) ? n : null;
  };
  const visible = element => !!element && !element.closest('[hidden]') && getComputedStyle(element).display !== 'none' && getComputedStyle(element).visibility !== 'hidden';
  function setRunning(on) {
    for (const key of ['limit', 'delay', 'rarity', 'level', 'start']) ui[key].disabled = on;
    ui.stop.disabled = !on;
  }
  function stop(message = '已停止') {
    if (run) clearInterval(run.timer);
    run = null;
    setRunning(false);
    status(message);
  }
  function start() {
    if (run) return;
    const limit = Number(ui.limit.value), delay = Number(ui.delay.value);
    if (!ui.limit.value.trim() || !Number.isInteger(limit) || limit < 0 || limit > 999999) return status('开包数量须为 0～999999 的整数');
    if (!ui.delay.value.trim() || !Number.isInteger(delay) || delay < 300 || delay > 10000) return status('翻卡间隔须为 300～10000 毫秒的整数');
    if (!['pouch', 'stage', 'personCard', 'cardStage', 'againButton', 'againDots', 'homeCount'].every(id => $(id)) || drawCount() === null) return status('未识别到开包页面，请等待网站加载后重试');
    if (!['home', 'result'].includes(document.body.dataset.screen)) return status('请先切换到主页或开包结果页');
    if (document.body.dataset.screen === 'result' && $('againButton').closest('.cta-row')?.hidden) return status('请先返回主页，图鉴和礼物结果页不支持开包');
    const settings = { limit, delay, rarity: ui.rarity.value, level: ui.level.checked };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* 设置保存失败不影响运行。 */ }
    run = { ...settings, baseline: drawCount(), packs: 0, cards: 0, marker: null, signature: '', lastProgress: Date.now(), actionAt: 0, openRequested: false, timer: null };
    setText(ui.last, '');
    setRunning(true);
    run.timer = setInterval(tick, 200);
    tick();
  }
  function moreCards() {
    const dots = [...$('againDots').children];
    return dots.length > 1 && dots.filter(dot => dot.classList.contains('on')).length < dots.length;
  }
  function tick() {
    const state = run;
    if (!state) return;
    try {
      const now = Date.now();
      if (document.hidden) { state.lastProgress = now; status('标签页在后台，等待回到前台'); return; }
      const count = drawCount();
      if (count === null || count < state.baseline) return stop('网站计数发生变化，请刷新页面后重试');
      state.packs = count - state.baseline;
      const screen = document.body.dataset.screen;
      const pouch = $('pouch'), stage = $('stage'), card = $('personCard'), cardStage = $('cardStage');
      const cta = $('againButton')?.closest('.cta-row');
      if (!pouch || !stage || !card || !cardStage || !cta) return stop('网站页面结构已变化，已停止');
      const marker = card.querySelector('#personName');
      const busy = pouch.getAttribute('aria-busy') === 'true';
      const signature = [screen, count, busy, stage.className, cta.className, cardStage.className, $('levelDialog')?.hidden].join('|');
      if (signature !== state.signature || (screen === 'result' && marker && marker !== state.marker)) { state.signature = signature; state.lastProgress = now; }
      if (screen === 'result' && !cta.hidden && marker && marker !== state.marker) {
        state.marker = marker;
        state.cards++;
        state.actionAt = now + state.delay;
        state.openRequested = false;
        const grade = GRADES.find(key => card.classList.contains(key));
        setText(ui.last, `${grade || ''} ${marker.textContent || ''}`.trim());
        if (state.rarity !== 'none' && grade && GRADES.indexOf(grade) >= GRADES.indexOf(state.rarity)) {
          setText(ui.stats, `本次已开 ${state.packs} 包 · 已看 ${state.cards} 张`);
          return stop(`遇到 ${grade}，已停止并保留当前卡片`);
        }
      }
      setText(ui.stats, `本次已开 ${state.packs} 包 · 已看 ${state.cards} 张`);
      if ($('dialog')?.open) return stop('遇到网站弹窗，请手动处理后再开始');
      const levelDialog = $('levelDialog');
      if (levelDialog && !levelDialog.hidden) {
        if (!state.level) return stop('遇到升级提示，已停止');
        if (now >= state.actionAt && visible($('levelDialogOk'))) {
          $('levelDialogOk').click(); state.actionAt = now + 400; state.lastProgress = now;
        }
        status('正在关闭升级提示');
        return;
      }
      if (!['home', 'result'].includes(screen)) return stop('已离开开包页面');
      if (screen === 'result' && cta.hidden) return stop('当前为图鉴或礼物结果，请先返回主页');
      if (now - state.lastProgress > 60000) return stop('页面超过 60 秒没有进展，已停止；请检查网站后重试');
      if (screen === 'result') {
        if (!marker) { status('等待卡片加载'); return; }
        if (state.limit && state.packs >= state.limit && !moreCards()) return stop(`已完成 ${state.packs} 包，保留最后一张卡片`);
        if (cta.classList.contains('waiting') || cardStage.classList.contains('advancing')) { status('等待翻卡动画'); return; }
        if (now >= state.actionAt && visible($('againButton')) && !$('againButton').disabled) {
          $('againButton').click(); state.actionAt = now + state.delay;
        }
        status('正在逐张翻卡');
        return;
      }
      if (busy || stage.classList.contains('swapping') || document.body.classList.contains('chest-collecting')) { status('等待开包动画'); return; }
      if (state.limit && state.packs >= state.limit) return stop(`已完成 ${state.packs} 包`);
      if (stage.classList.contains('no-packs')) return stop('卡包库存已耗尽');
      if (state.openRequested) { status('等待网站响应'); return; }
      if (now >= state.actionAt && visible(pouch) && !pouch.disabled) {
        state.openRequested = true;
        pouch.click();
        state.actionAt = now + state.delay;
      }
      status('正在自动开包');
    } catch (error) {
      console.error('[100bcards 自动开包助手]', error);
      stop('运行中断，已停止；请刷新页面后重试');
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
    if (event.key === 'Escape' && run) stop('已通过 Esc 停止');
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.repeat && event.code === 'KeyP') {
      event.preventDefault(); run ? stop() : start();
    }
  });
  document.addEventListener('click', event => {
    if (run && event.isTrusted && !event.composedPath().includes(host) && event.target instanceof Element && event.target.closest('#pouch,#againButton,#tray,.home-entries')) stop('检测到手动操作，已停止');
  }, true);
  window.addEventListener('pagehide', () => stop('页面已关闭或刷新'));
})();
