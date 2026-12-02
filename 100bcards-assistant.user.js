// ==UserScript==
// @name         1000亿分之一（1 in 100 Billion）自动领包开包助手
// @namespace    local.100bcards.assistant
// @version      2.1.1
// @description  为1000亿分之一（1 in 100 Billion，100bcards.com）自动领包开包、收藏全部卡片并生成可分享卡的分享码，支持全图鉴批处理和分享码导出。
// @match        https://100bcards.com/*
// @match        https://www.100bcards.com/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

(() => {
  'use strict';
  const HOST_ID = 'bcards-assistant-helper';
  const $ = id => document.getElementById(id);
  if (window.top !== window.self || $(HOST_ID)) return;
  const SETTINGS_KEY = 'bcards-assistant.settings.v2';
  const SHARES_KEY = 'bcards-assistant.share-codes.v1';
  const GRADES = ['N', 'R', 'SR', 'SSR', 'UR'];
  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'all:initial;position:fixed;right:12px;bottom:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:2147483647;width:min(310px,calc(100vw - 24px));color-scheme:dark;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host{font-family:system-ui,"Microsoft YaHei",sans-serif;font-size:13px;color:#f5f1ff;line-height:1.5}
      *{box-sizing:border-box}[hidden]{display:none!important}.panel{background:#211d2b;border:1px solid #625078;border-radius:14px;box-shadow:0 8px 32px #0006;overflow:hidden;max-height:calc(100dvh - 32px);display:flex;flex-direction:column}
      header{display:flex;align-items:center;justify-content:space-between;padding:10px 13px;background:#2c2539;flex-shrink:0}strong{font-size:14px}
      button,input,select{font:inherit}button{cursor:pointer;border:0;border-radius:8px;padding:8px 10px;background:#493c5b;color:#fff}button:disabled{opacity:.45;cursor:default}
      button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid #c4a3ff;outline-offset:2px}
      #fold{padding:2px 9px;font-size:17px;background:transparent}#body{padding:12px;overflow:auto}.row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:9px}
      input[type=number],select{width:160px;min-width:0;padding:6px 8px;background:#15111d;border:1px solid #625078;color:#fff;border-radius:7px}
      .check{display:flex;gap:7px;align-items:center;margin:8px 0}input[type=checkbox]{accent-color:#ba98ef}summary{cursor:pointer;color:#d4c3e7;margin:7px 0}
      .buttons{display:flex;gap:8px;margin-top:12px}.buttons button{flex:1}#start{background:#a981df;color:#150c24;font-weight:700}
      #status{margin:10px 0 4px;overflow-wrap:anywhere;color:#e0c8ff}#stats{font-variant-numeric:tabular-nums}#last,#timers{color:#c8becf;overflow-wrap:anywhere;font-size:12px;margin-top:3px}
      small{display:block;color:#b7aabd;margin-top:8px;font-size:11px}
    </style>
    <section class="panel" aria-label="自动领包开包助手">
      <header><strong>自动领包＋开包助手</strong><button id="fold" title="折叠面板" aria-label="折叠面板" aria-expanded="true">−</button></header>
      <div id="body">
        <label class="row">运行模式<select id="mode"><option value="both">自动领包＋开包</option><option value="open">只自动开包</option><option value="claim">只自动领包</option><option value="cards">处理全部图鉴卡片</option></select></label>
        <label class="row">开包数量<input id="limit" type="number" min="0" max="999999" step="1" value="100" title="0 表示不限数量"></label>
        <label class="row">间隔（毫秒）<input id="delay" type="number" min="600" max="10000" step="100" value="800"></label>
        <label class="row">稀有卡停止<select id="rarity"><option value="none">不停</option><option value="SR">SR 及以上</option><option value="SSR">SSR 及以上</option><option value="UR">仅 UR</option></select></label>
        <label class="check"><input id="wait" type="checkbox" checked>没有可领卡包时等待刷新</label>
        <label class="check"><input id="level" type="checkbox" checked>自动关闭升级提示</label>
        <label class="check"><input id="favorite" type="checkbox" checked>自动收藏全部卡片</label>
        <label class="check"><input id="share" type="checkbox" checked>自动生成全部可分享卡的分享码</label>
        <details><summary>领取哪些免费礼包</summary>
          <label class="check"><input id="base" type="checkbox" checked>基础礼包（5 分钟，每次 5 包）</label>
          <label class="check"><input id="shelf" type="checkbox" checked>货架（每 15 分钟刷新）</label>
          <label class="check"><input id="gold" type="checkbox" checked>商场已解锁的等级礼包</label>
          <label class="check"><input id="chest" type="checkbox" checked>主页升级宝箱（领取全部）</label>
        </details>
        <div class="buttons"><button id="start">开始</button><button id="stop" disabled>停止</button></div>
        <div id="status" role="status" aria-live="polite">就绪：领包后自动返回开包</div>
        <div id="stats">已开 0 包 · 已看 0 张 · 已领 0 次</div><div id="upgradeStats">升级宝箱已领 0 个</div><div id="cardStats">已收藏 0 张 · 已生成 0 份分享码</div><div id="last"></div><div id="timers"></div>
        <button id="exportShares" disabled style="margin-top:8px;width:100%">导出分享码</button>
        <small>数量填 0 可持续领包、开包。保持标签页在前台。<br>Alt+P 开始／停止；Esc 停止。请停用旧版两个脚本。</small>
      </div>
    </section>`;
  document.body.append(host);
  const fields = ['mode', 'limit', 'delay', 'rarity', 'wait', 'level', 'base', 'shelf', 'gold', 'chest', 'favorite', 'share'];
  const ui = Object.fromEntries([...fields, 'fold', 'body', 'start', 'stop', 'status', 'stats', 'upgradeStats', 'cardStats', 'exportShares', 'last', 'timers'].map(id => [id, root.getElementById(id)]));
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (saved) {
      if (['both', 'open', 'claim', 'cards'].includes(saved.mode)) ui.mode.value = saved.mode;
      if (Number.isInteger(saved.limit) && saved.limit >= 0 && saved.limit <= 999999) ui.limit.value = saved.limit;
      if (Number.isInteger(saved.delay) && saved.delay >= 600 && saved.delay <= 10000) ui.delay.value = saved.delay;
      if (['none', 'SR', 'SSR', 'UR'].includes(saved.rarity)) ui.rarity.value = saved.rarity;
      for (const key of ['wait', 'level', 'base', 'shelf', 'gold', 'chest', 'favorite', 'share']) if (typeof saved[key] === 'boolean') ui[key].checked = saved[key];
    }
  } catch { /* 设置不可保存时仍可运行。 */ }

  let run = null;
  const shareRecords = new Map();
  try {
    const cached = JSON.parse(localStorage.getItem(SHARES_KEY) || '[]');
    if (Array.isArray(cached)) for (const record of cached) {
      if (record && typeof record.key === 'string' && ((record.status === 'generated' && typeof record.code === 'string' && record.code.trim()) || record.status === 'unsupported')) shareRecords.set(record.key, record);
    }
  } catch { /* 缓存损坏时重新生成。 */ }
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const status = text => setText(ui.status, text);
  const visible = node => !!node && !node.closest('[hidden]') && getComputedStyle(node).display !== 'none' && getComputedStyle(node).visibility !== 'hidden';
  const oldVersionPresent = () => !!($('bcards-auto-open-helper') || $('bcards-auto-claim-helper'));
  function drawCount() {
    const text = $('homeCount')?.querySelector('strong')?.textContent;
    if (!text || !/\d/.test(text)) return null;
    const n = Number(text.replace(/[^0-9]/g, ''));
    return Number.isSafeInteger(n) ? n : null;
  }
  const hasStock = () => !$('stage').classList.contains('no-packs');
  const marketUnlocked = () => visible($('marketButton')) && !$('marketButton').disabled;
  const marketSelected = state => state.base || state.shelf || state.gold;
  const chestBusy = () => document.body.classList.contains('chest-collecting') || $('levelChest')?.getAttribute('aria-busy') === 'true';
  function chestCount() {
    const badge = $('chestBadge');
    if (!badge || badge.hidden) return 0;
    const n = Number(badge.textContent.replace(/[^0-9]/g, ''));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  }
  function renderStats(state) {
    setText(ui.stats, `已开 ${state.packs} 包 · 已看 ${state.cards} 张 · 已领 ${state.claims} 次`);
    setText(ui.upgradeStats, `升级宝箱已领 ${state.chests} 个`);
    setText(ui.cardStats, `已收藏 ${state.favorites} 张 · 已生成 ${state.shared} 份分享码${state.skipped ? ` · 不支持 ${state.skipped} 张` : ''}`);
  }
  function updateExport() {
    const count = [...shareRecords.values()].filter(record => record.status === 'generated').length;
    ui.exportShares.disabled = shareRecords.size === 0;
    setText(ui.exportShares, `导出分享码${shareRecords.size ? `（${count} 份）` : ''}`);
  }
  function rememberShare(record) {
    shareRecords.set(record.key, record); updateExport();
    try { localStorage.setItem(SHARES_KEY, JSON.stringify([...shareRecords.values()])); }
    catch { setText(ui.last, '分享码当前只保存在本页，请点击导出后再关闭页面'); }
  }
  const cardFingerprint = () => ['.serial', '#personName', '.origin', '.life', '.card-score', '.wish'].map(selector => $('personCard')?.querySelector(selector)?.textContent?.trim() || '').join('|');
  function ownsShareDialog(job) {
    return !!job?.ownDialog?.open && job.ownDialog === $('dialog') && !!job.ownContent && ($('dialogBody') || job.ownDialog).firstElementChild === job.ownContent;
  }
  function invalidateDrawnCardShares(state) {
    if (!state.share) return;
    const serialNode = $('personCard').querySelector('.serial');
    if (!serialNode) return;
    const id = serialNode.textContent.replace(/[^0-9]/g, '').replace(/^0+/, '') || '0';
    let changed = false;
    for (const key of shareRecords.keys()) {
      if (key.split(':')[0].replace(/^0+/, '') !== id) continue;
      shareRecords.delete(key); state.cardSeen.delete(key); changed = true;
    }
    if (changed) {
      state.initialCardsDone = false; updateExport();
      try { localStorage.setItem(SHARES_KEY, JSON.stringify([...shareRecords.values()])); } catch { /* 保留本页最新缓存。 */ }
    }
  }
  function setRunning(on) {
    for (const key of [...fields, 'start']) ui[key].disabled = on;
    ui.stop.disabled = !on;
  }
  function stop(message = '已停止') {
    if (run) {
      clearInterval(run.timer);
      if (ownsShareDialog(run.cardJob)) run.cardJob.ownDialog.close();
    }
    run = null; setRunning(false); status(message);
  }
  function navigate(state, id, expected) {
    if (state.navigation || Date.now() < state.actionAt) return;
    const button = $(id);
    if (!visible(button) || button.disabled) return stop('页面入口尚未就绪，请手动检查后再开始');
    state.navigation = { expected, deadline: Date.now() + 5000 };
    state.actionAt = Date.now() + 600;
    button.click();
    status(expected === 'market' ? '正在前往商场领包' : expected === 'binder' ? '正在进入图鉴处理全部卡片' : '正在返回主页开包');
  }
  function start() {
    if (run) return;
    if (oldVersionPresent()) return status('请先在篡改猴停用旧版开包、领包脚本，再刷新页面');
    const limit = Number(ui.limit.value), delay = Number(ui.delay.value), mode = ui.mode.value;
    if (!ui.limit.value.trim() || !Number.isInteger(limit) || limit < 0 || limit > 999999) return status('开包数量须为 0～999999 的整数');
    if (!ui.delay.value.trim() || !Number.isInteger(delay) || delay < 600 || delay > 10000) return status('间隔须为 600～10000 毫秒的整数');
    if (['both', 'claim'].includes(mode) && !ui.base.checked && !ui.shelf.checked && !ui.gold.checked && !ui.chest.checked) return status('请至少选择一种免费礼包或升级宝箱');
    if (mode === 'cards' && !ui.favorite.checked && !ui.share.checked) return status('请勾选自动收藏或生成分享码');
    const required = ['pouch', 'stage', 'personCard', 'cardStage', 'againButton', 'againDots', 'homeCount', 'marketButton', 'homeButton', 'marketView', 'marketGrid', 'marketFree'];
    if (!required.every(id => $(id)) || drawCount() === null) return status('请等待游戏加载完成后重试');
    if ((ui.favorite.checked || ui.share.checked || mode === 'cards') && !['binderButton', 'binderList', 'binderPager', 'allTab', 'tierFilter', 'resultBack', 'shareButton', 'shareRow', 'favoriteButton'].every(id => $(id))) return status('未识别到完整图鉴，请等待游戏加载后重试');
    const screen = document.body.dataset.screen;
    if (!['home', 'result', 'market', 'binder'].includes(screen)) return status('请先返回主页、图鉴或市场');
    const cta = $('againButton').closest('.cta-row');
    if (screen === 'result' && (!cta || cta.hidden || mode === 'claim' || mode === 'cards')) return status('请先返回主页或图鉴，当前结果页不能启动此模式');
    if (screen === 'binder' && !ui.favorite.checked && !ui.share.checked) return status('请先返回主页或市场');
    if (mode === 'claim' && screen === 'home' && !marketUnlocked() && (ui.base.checked || ui.shelf.checked || ui.gold.checked) && !(ui.chest.checked && chestCount())) return status('市场尚未解锁，请先开包升级到 2 级');
    if (mode === 'claim' && ($('pouch').getAttribute('aria-busy') === 'true' || document.body.classList.contains('chest-collecting'))) return status('请等待当前动画完成后再领包');
    if ($('dialog')?.open) return status('请先手动处理网站弹窗');
    const settings = { mode, limit, delay, rarity: ui.rarity.value, wait: ui.wait.checked, level: ui.level.checked, base: ui.base.checked, shelf: ui.shelf.checked, gold: ui.gold.checked, chest: ui.chest.checked, favorite: ui.favorite.checked, share: ui.share.checked };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* 设置保存失败不影响运行。 */ }
    const now = Date.now();
    const task = mode === 'claim' || (mode === 'both' && screen !== 'result' && $('pouch').getAttribute('aria-busy') !== 'true' && (screen === 'market' || marketUnlocked())) ? 'claim' : 'open';
    run = { ...settings, task, baseline: drawCount(), packs: 0, cards: 0, claims: 0, chests: 0, chestFailures: 0, chestProgress: '', chestProgressAt: now, homeSettleUntil: 0, expHead: null, expTail: null, expCount: 0, expProgressAt: now, upgradeHomeCheckAt: now, upgradeCycleChecked: false, previousScreen: null, favorites: 0, shared: 0, skipped: 0, cardSeen: new Set(), cardJob: null, initialCardsDone: false, cardsDirty: false, finishing: null, marker: null, signature: '', lastProgress: now, actionAt: 0, nextMarketAt: 0, openRequested: false, navigation: null, cycleClaims: 0, stockBeforeClaim: hasStock(), verifyHome: mode === 'both', failures: 0, timer: null };
    setText(ui.last, ''); setText(ui.timers, ''); renderStats(run); setRunning(true);
    run.timer = setInterval(tick, 200);
    if (mode === 'cards') beginCards(run, screen, 'stop');
    else if (task === 'open' && screen === 'market' && !settings.favorite && !settings.share) navigate(run, 'homeButton', 'home');
    tick();
  }
  function moreCards() {
    const dots = [...$('againDots').children];
    return dots.length > 1 && dots.filter(dot => dot.classList.contains('on')).length < dots.length;
  }
  function favoriteCurrent(state) {
    if (!state.favorite) return true;
    const button = $('favoriteButton');
    if (!visible(button) || button.disabled) return false;
    if (button.getAttribute('aria-pressed') === 'true') return true;
    if (button.getAttribute('aria-pressed') !== 'false') return false;
    button.click();
    if (button.getAttribute('aria-pressed') !== 'true') return false;
    state.favorites++; renderStats(state); return true;
  }
  function beginCards(state, screen, after = state.task) {
    state.cardJob = { phase: screen === 'binder' ? 'all' : 'enter', after, current: null, ownDialog: null, ownContent: null, pageSawNew: false, restoreKey: null };
    state.task = 'cards'; state.lastProgress = Date.now();
    if (screen !== 'binder' && Date.now() >= state.actionAt) navigate(state, 'binderButton', 'binder');
  }
  function markCardDone(state) {
    const job = state.cardJob;
    state.cardSeen.add(job.current.key);
    job.phase = 'back'; renderStats(state);
  }
  function completeCards(state, now) {
    const job = state.cardJob;
    state.initialCardsDone = true; state.cardsDirty = false; state.lastProgress = now;
    if (job.after === 'finish') {
      const fingerprint = state.finishing?.fingerprint;
      job.restoreKey ||= [...shareRecords.values()].find(record => record.fingerprint === fingerprint)?.key || null;
      if (job.restoreKey) { job.phase = 'restoreAll'; return; }
      return stop(`${state.finishing?.message || '处理完成'}；分享码可导出`);
    }
    if (job.after === 'stop') return stop(`全部图鉴处理完成，共检查 ${state.cardSeen.size} 张卡；分享码可导出`);
    state.task = job.after; state.cardJob = null;
    navigate(state, 'homeButton', 'home');
  }
  function tickCards(state, screen, now) {
    const job = state.cardJob;
    if (!job) return stop('图鉴任务状态已变化，已停止');
    if (now - state.lastProgress > 60000) return stop('图鉴处理超过 60 秒没有进展，已停止');
    if (now < state.actionAt) return;
    if (job.phase === 'enter') {
      if (screen === 'binder') job.phase = 'all';
      else { navigate(state, 'binderButton', 'binder'); return; }
    }
    if (job.phase === 'all' || job.phase === 'restoreAll') {
      if (screen !== 'binder' || !visible($('allTab'))) return stop('图鉴入口状态异常，已停止');
      $('allTab').click(); state.actionAt = now + state.delay;
      job.phase = job.phase === 'all' ? 'tier' : 'restoreFind';
      return;
    }
    if (job.phase === 'tier') {
      const selected = $('tierFilter').querySelector('[data-tier][aria-pressed="true"]');
      if (selected) { selected.click(); state.actionAt = now + state.delay; return; }
      job.phase = 'list';
    }
    if (job.phase === 'list' || job.phase === 'restoreFind') {
      if (screen !== 'binder' || !visible($('binderList'))) return stop('已离开图鉴列表，已停止');
      const entries = [...$('binderList').querySelectorAll('button.binder-open[data-person]')];
      if (job.phase === 'restoreFind') {
        const target = entries.find(button => button.dataset.person === job.restoreKey);
        if (target) { target.click(); job.phase = 'restoreStop'; state.actionAt = now + state.delay; return; }
      } else {
        const target = entries.find(button => !state.cardSeen.has(button.dataset.person));
        if (target) {
          const key = target.dataset.person;
          job.pageSawNew = true;
          const name = target.querySelector('strong')?.textContent?.trim() || target.textContent.trim();
          const favorite = [...$('binderList').querySelectorAll('button[data-favorite]')].find(button => button.dataset.favorite === key);
          if (state.favorite) {
            if (!favorite || !['true', 'false'].includes(favorite.getAttribute('aria-pressed'))) return stop('未能识别卡片收藏状态，已停止');
            if (favorite.getAttribute('aria-pressed') === 'false') {
              favorite.click();
              if (favorite.getAttribute('aria-pressed') !== 'true') return stop('收藏未得到网站确认，已停止');
              state.favorites++;
            }
          }
          const cached = shareRecords.get(key);
          if (!state.share || cached) {
            state.cardSeen.add(key);
            if (state.share && cached?.status === 'unsupported') state.skipped++;
            if (cached?.fingerprint === state.finishing?.fingerprint) job.restoreKey = key;
            renderStats(state); state.actionAt = now + state.delay;
            status(`正在处理全部图鉴：已检查 ${state.cardSeen.size} 张卡`); return;
          }
          job.current = { key, name };
          target.click(); job.phase = 'detail'; state.actionAt = now + state.delay;
          renderStats(state); status(`正在生成分享码：${name.slice(0, 50)}`); return;
        }
        if (state.initialCardsDone && !job.pageSawNew) return completeCards(state, now);
        if (!entries.length && !$('binderList').querySelector('.empty')) return stop('图鉴列表尚未就绪，请稍后重试');
      }
      const next = $('binderPager').querySelector('button[data-page="1"]');
      if (next && !next.disabled && visible(next)) {
        next.click(); job.pageSawNew = false; state.actionAt = now + state.delay; return;
      }
      if (job.phase === 'restoreFind') return stop(`${state.finishing?.message || '已完成'}；分享码已汇总，未能返回原卡片`);
      return completeCards(state, now);
    }
    if (job.phase === 'detail') {
      if (screen !== 'result' || !$('againButton').closest('.cta-row')?.hidden) return stop('当前不是图鉴卡片详情，已停止');
      job.current.fingerprint = cardFingerprint();
      if (job.current.fingerprint === state.finishing?.fingerprint) job.restoreKey = job.current.key;
      if (!visible($('shareRow')) || !visible($('shareButton')) || $('shareButton').disabled) {
        rememberShare({ ...job.current, status: 'unsupported', reason: '该卡未提供分享入口', at: new Date().toISOString() });
        state.skipped++; markCardDone(state); state.actionAt = now + state.delay; return;
      }
      if ($('dialog')?.open) return stop('分享前出现其他弹窗，已停止');
      $('shareButton').click();
      if (!$('dialog')?.open) return stop('网站未生成分享弹窗，已停止');
      job.ownDialog = $('dialog'); job.ownContent = ($('dialogBody') || job.ownDialog).firstElementChild;
      job.phase = 'readShare'; state.actionAt = now + state.delay;
      return;
    }
    if (job.phase === 'readShare') {
      const dialog = job.ownDialog;
      if (!ownsShareDialog(job)) return stop('分享窗口已被关闭或替换，已停止并保留其他弹窗');
      const code = dialog.querySelector('.share-code')?.textContent?.trim();
      if (code) {
        rememberShare({ ...job.current, code, status: 'generated', at: new Date().toISOString() }); state.shared++;
      } else {
        rememberShare({ ...job.current, status: 'unsupported', reason: '网站限制该卡分享', at: new Date().toISOString() }); state.skipped++;
      }
      dialog.close(); job.ownDialog = null; job.ownContent = null; markCardDone(state);
      state.actionAt = now + state.delay; return;
    }
    if (job.phase === 'back') {
      if (screen !== 'result' || !visible($('resultBack'))) return stop('无法返回图鉴，已停止');
      navigate(state, 'resultBack', 'binder'); job.phase = 'list'; job.current = null; return;
    }
    if (job.phase === 'restoreStop') {
      if (screen !== 'result') return stop('未能返回最后一张卡片，请手动查看图鉴');
      return stop(state.finishing?.message || '已完成全部卡片处理');
    }
  }
  function finishWithCards(state, message, now, cta, cardStage) {
    if (!state.share || !state.cardsDirty) return stop(message);
    if (moreCards()) return stop(`${message}；这一包的分享码会在下次图鉴处理时补齐`);
    if (cta.classList.contains('waiting') || cardStage.classList.contains('advancing') || now < state.actionAt) { status('等待最后一张卡片动画，随后生成分享码'); return; }
    state.finishing = { message, fingerprint: cardFingerprint() };
    $('againButton').click(); state.actionAt = now + state.delay;
    status('正在处理最后一包的收藏与分享码');
  }
  function handleUpgradeRewards(state, screen, now, openingBusy) {
    const button = $('levelChest'), badge = $('chestBadge');
    if (chestBusy()) {
      const progress = [badge?.hidden, badge?.textContent, button?.getAttribute('aria-busy'), document.body.classList.contains('chest-collecting')].join('|');
      if (progress !== state.chestProgress) { state.chestProgress = progress; state.chestProgressAt = now; state.lastProgress = now; }
      if (now - state.chestProgressAt > 60000) { stop('升级宝箱动画超过 60 秒没有进展，已停止；请检查网站'); return true; }
      if (state.navigation) state.navigation.deadline = now + 5000;
      status('升级宝箱已入库，等待整批卡包动画完成');
      return true;
    }
    if (state.chestProgress) { state.chestProgress = ''; state.lastProgress = now; }
    if (!state.chest || !button || state.mode === 'cards' || state.task === 'cards' || state.finishing || (state.mode !== 'claim' && state.limit && state.packs >= state.limit)) return false;
    const count = chestCount();
    if (screen === 'market') {
      if ((count || (state.mode === 'claim' && (!marketSelected(state) || now >= state.upgradeHomeCheckAt))) && now >= state.actionAt) {
        navigate(state, 'homeButton', 'home'); return true;
      }
      return false;
    }
    if (screen !== 'home' || openingBusy || $('stage').classList.contains('swapping') || state.openRequested) return false;
    const exp = [...document.querySelectorAll('.exp-tag')];
    if (exp.length) {
      if (state.expHead !== exp[0] || state.expTail !== exp.at(-1) || state.expCount !== exp.length) {
        state.expHead = exp[0]; state.expTail = exp.at(-1); state.expCount = exp.length; state.expProgressAt = now; state.lastProgress = now;
      }
      if (now - state.expProgressAt > 60000) { stop('升级经验动画超过 60 秒没有进展，已停止'); return true; }
      state.homeSettleUntil = now + 1200;
      status('等待升级经验结算，再领取全部升级宝箱');
      return true;
    }
    state.expHead = state.expTail = null; state.expCount = 0;
    if (now < state.homeSettleUntil) { status('等待升级奖励结算'); return true; }
    if (!count) { state.upgradeHomeCheckAt = now + 60000; return false; }
    if (now < state.actionAt) { status('准备继续领取升级宝箱'); return true; }
    if (!visible(button) || button.disabled) { stop('升级宝箱入口尚未就绪，请手动检查'); return true; }
    state.actionAt = now + state.delay;
    button.click();
    if (chestBusy() || chestCount() < count) {
      state.chests += count; state.claims++; state.chestFailures = 0; state.chestProgress = ''; state.chestProgressAt = now; state.lastProgress = now;
      renderStats(state); setText(ui.last, `刚领取：升级宝箱 ×${count}`);
      status(chestBusy() ? '已领取整批升级宝箱，等待卡包全部落地' : '升级宝箱已全部领取');
    } else if (++state.chestFailures >= 3) stop('升级宝箱连续 3 次未响应，已停止；请检查网站');
    else status('等待网站确认升级宝箱领取');
    return true;
  }
  function beginClaims(state) {
    state.task = 'claim'; state.stockBeforeClaim = hasStock(); state.cycleClaims = 0;
    state.verifyHome = false; state.failures = 0; state.lastProgress = Date.now();
    navigate(state, 'marketButton', 'market');
  }
  function claimCandidates(state) {
    const selectors = [];
    if (state.base) selectors.push('#baseOffer button[data-base]');
    if (state.shelf) selectors.push('#marketGrid button[data-claim]');
    if (state.gold) selectors.push('#marketFree button[data-free]');
    return selectors.length ? [...document.querySelectorAll(selectors.join(','))].filter(button => visible(button) && !button.disabled && !button.closest('.taken,.locked,.claiming') && !button.closest('[aria-busy="true"]')) : [];
  }
  function tickClaim(state, screen, now) {
    if (screen === 'home') {
      if ($('pouch').getAttribute('aria-busy') === 'true' || document.body.classList.contains('chest-collecting')) { status('等待当前动画完成后领包'); return; }
      if (!marketSelected(state)) {
        state.lastProgress = now;
        if (state.mode === 'both' && hasStock()) { state.task = 'open'; status('升级宝箱已领取，继续开启已有卡包'); return; }
        if (!state.wait) return stop(`升级宝箱已领完，共领取 ${state.chests} 个`);
        status('升级宝箱已领完，等待新升级奖励'); return;
      }
      if (!marketUnlocked()) {
        if (state.mode === 'both' && hasStock()) { state.task = 'open'; state.nextMarketAt = 0; status('先开包升级，市场将在 2 级解锁'); return; }
        return stop('市场尚未解锁，请先完成新手开包升级');
      }
      navigate(state, 'marketButton', 'market'); return;
    }
    if (screen !== 'market' || !visible($('marketView'))) return stop('已离开商场领取流程');
    const timers = [state.base ? $('baseTimer')?.textContent?.trim() : '', state.shelf ? $('marketTimer')?.textContent?.trim() : ''].filter(Boolean);
    setText(ui.timers, timers.join(' · '));
    if (now < state.actionAt) return;
    const candidates = claimCandidates(state);
    if (!candidates.length) {
      if ($('marketView').querySelector('.offer.claiming:not(.taken):not(.locked)')) { status('等待领取动画'); return; }
      if (state.mode === 'claim' && state.chest && !state.upgradeCycleChecked) {
        state.upgradeCycleChecked = true; navigate(state, 'homeButton', 'home'); return;
      }
      if (state.mode === 'both' && (state.cycleClaims || state.stockBeforeClaim || state.verifyHome)) {
        state.task = 'open'; state.verifyHome = false; state.nextMarketAt = now + 60000;
        state.lastProgress = now; navigate(state, 'homeButton', 'home'); return;
      }
      if (!state.wait) return stop(state.mode === 'claim' ? `本轮领取完成，已领 ${state.claims} 次` : '库存已用完，当前没有可领取的卡包');
      state.lastProgress = now;
      status(state.mode === 'claim' ? '礼包已领完，等待网站刷新' : '库存已用完，等待免费卡包刷新后继续');
      return;
    }
    const button = candidates[0], grid = $('marketGrid'), slot = grid.dataset.slot;
    const shelf = button.hasAttribute('data-claim');
    const label = button.closest('.offer')?.querySelector('.offer-name')?.textContent?.trim() || '免费礼包';
    state.actionAt = now + state.delay;
    button.click();
    if (button.isConnected && button.disabled && (!shelf || grid.dataset.slot === slot)) {
      state.claims++; state.cycleClaims++; state.failures = 0; state.lastProgress = now; state.upgradeCycleChecked = false;
      renderStats(state); setText(ui.last, `刚领取：${label.slice(0, 70)}`); status('正在领取商场免费卡包');
    } else if (!button.isConnected) {
      state.lastProgress = now; status('货架已刷新，正在重新检查');
    } else if (++state.failures >= 3) {
      stop('领取按钮连续 3 次未响应，已停止；请检查网站');
    } else { status('等待网站确认领取'); }
  }
  function tickOpen(state, screen, now, busy, cta, cardStage) {
    if (screen === 'result') {
      if (cta.hidden) return stop('当前为图鉴或礼物结果，已停止');
      if (!state.marker) { status('等待卡片加载'); return; }
      if (state.stopOnCard) return finishWithCards(state, state.stopOnCard, now, cta, cardStage);
      if (state.limit && state.packs >= state.limit && !moreCards()) return finishWithCards(state, `已完成 ${state.packs} 包，保留最后一张卡片`, now, cta, cardStage);
      if (cta.classList.contains('waiting') || cardStage.classList.contains('advancing')) { status('等待翻卡动画'); return; }
      if (now >= state.actionAt && visible($('againButton')) && !$('againButton').disabled) {
        $('againButton').click(); state.actionAt = now + state.delay;
      }
      status('正在逐张翻卡'); return;
    }
    if (screen !== 'home') return stop('已离开开包流程');
    if (busy || $('stage').classList.contains('swapping') || document.body.classList.contains('chest-collecting')) { status('等待开包动画'); return; }
    if (state.limit && state.packs >= state.limit) return stop(`已完成 ${state.packs} 包`);
    if (state.openRequested) { status('等待网站开包响应'); return; }
    if (state.mode === 'both' && marketSelected(state) && marketUnlocked() && (!hasStock() || now >= state.nextMarketAt)) {
      beginClaims(state); return;
    }
    if (state.mode === 'both' && !marketSelected(state) && !hasStock() && state.chest) { state.task = 'claim'; return; }
    if (!hasStock()) return stop(state.mode === 'both' ? '库存已用完，市场尚未解锁' : '卡包库存已耗尽');
    if (now >= state.actionAt && visible($('pouch')) && !$('pouch').disabled) {
      state.openRequested = true; $('pouch').click(); state.actionAt = now + state.delay;
    }
    status('正在自动开包');
  }
  function tick() {
    const state = run;
    if (!state) return;
    try {
      const now = Date.now();
      if (document.hidden) { state.lastProgress = now; state.chestProgressAt = now; state.expProgressAt = now; if (state.navigation) state.navigation.deadline = now + 5000; status('标签页在后台，返回前台后继续'); return; }
      if (oldVersionPresent()) return stop('检测到旧版脚本，请停用旧版并刷新后重试');
      const count = drawCount();
      if (count === null || count < state.baseline) return stop('游戏计数发生变化，请刷新页面后重试');
      state.packs = count - state.baseline;
      const screen = document.body.dataset.screen, card = $('personCard'), cardStage = $('cardStage');
      if (screen !== state.previousScreen) {
        state.previousScreen = screen;
        if (screen === 'home') { state.homeSettleUntil = now + 600; state.expProgressAt = now; }
      }
      const cta = $('againButton')?.closest('.cta-row'), stage = $('stage');
      if (!card || !cardStage || !cta || !stage || !$('pouch') || !$('marketGrid') || !$('marketFree')) return stop('游戏页面结构已变化，已停止');
      const busy = $('pouch').getAttribute('aria-busy') === 'true';
      const marker = card.querySelector('#personName');
      const signature = [state.task, screen, count, busy, stage.className, cta.className, cardStage.className, $('levelDialog')?.hidden, state.cardJob?.phase, state.cardJob?.current?.key, $('binderPager')?.querySelector('b')?.textContent, state.cardSeen.size].join('|');
      if (signature !== state.signature || (state.task !== 'cards' && screen === 'result' && marker && marker !== state.marker)) { state.signature = signature; state.lastProgress = now; }
      if (state.task !== 'cards' && screen === 'result' && !cta.hidden && marker && marker !== state.marker && state.mode !== 'claim') {
        state.marker = marker; state.cards++; state.openRequested = false; state.actionAt = now + state.delay;
        state.cardsDirty = state.share;
        invalidateDrawnCardShares(state);
        const grade = GRADES.find(key => card.classList.contains(key));
        setText(ui.last, `${grade || ''} ${marker.textContent || ''}`.trim()); renderStats(state);
        if (!favoriteCurrent(state)) return stop('当前卡片收藏未得到确认，已停止');
        if (state.rarity !== 'none' && grade && GRADES.indexOf(grade) >= GRADES.indexOf(state.rarity)) state.stopOnCard = `遇到 ${grade}，已停止并保留当前卡片`;
      }
      renderStats(state);
      if ($('dialog')?.open && state.cardJob?.ownDialog !== $('dialog')) return stop('遇到网站弹窗，请手动处理后再开始');
      const levelDialog = $('levelDialog');
      if (levelDialog && !levelDialog.hidden) {
        if (!state.level) return stop('遇到升级提示，已停止');
        if (now >= state.actionAt && visible($('levelDialogOk'))) { $('levelDialogOk').click(); state.actionAt = now + 600; state.lastProgress = now; }
        status('正在关闭升级提示'); return;
      }
      if (!['home', 'result', 'market', 'binder'].includes(screen)) return stop('已离开自动流程，已停止');
      if (state.navigation) {
        if (screen === state.navigation.expected) { state.navigation = null; state.lastProgress = now; }
        else if (chestBusy()) { handleUpgradeRewards(state, screen, now, busy); return; }
        else if (now > state.navigation.deadline) return stop('页面切换未完成，已停止；请手动检查网站');
        else { status('等待页面切换'); return; }
      }
      if (handleUpgradeRewards(state, screen, now, busy)) return;
      if (state.task === 'cards') { tickCards(state, screen, now); return; }
      if (state.finishing && ['home', 'market', 'binder'].includes(screen) && now < state.actionAt) { status('等待最后一包完成，随后补齐分享码'); return; }
      if ((state.favorite || state.share) && (!state.initialCardsDone || state.cardsDirty || state.finishing) && ['home', 'market', 'binder'].includes(screen) && !busy && !document.body.classList.contains('chest-collecting') && now >= state.actionAt) {
        beginCards(state, screen, state.finishing ? 'finish' : state.task); return;
      }
      if (state.task === 'claim') tickClaim(state, screen, now);
      else {
        setText(ui.timers, '');
        if (now - state.lastProgress > 60000) return stop('开包页面超过 60 秒没有进展，已停止');
        tickOpen(state, screen, now, busy, cta, cardStage);
      }
    } catch (error) {
      console.error('[100bcards 自动领包开包助手]', error);
      stop('自动流程中断，已停止；请刷新页面后重试');
    }
  }
  ui.start.addEventListener('click', start);
  updateExport();
  ui.exportShares.addEventListener('click', () => {
    const records = [...shareRecords.values()];
    if (!records.length) return;
    const data = { game: '1000亿分之一（1 in 100 Billion）', source: 'https://100bcards.com/', exportedAt: new Date().toISOString(), cards: records };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = '100bcards-share-codes.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });
  ui.stop.addEventListener('click', () => stop());
  ui.fold.addEventListener('click', () => {
    ui.body.hidden = !ui.body.hidden; ui.fold.textContent = ui.body.hidden ? '+' : '−';
    ui.fold.setAttribute('aria-expanded', String(!ui.body.hidden));
    const label = ui.body.hidden ? '展开面板' : '折叠面板'; ui.fold.setAttribute('aria-label', label); ui.fold.title = label;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && run) stop('已通过 Esc 停止');
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.repeat && event.code === 'KeyP') { event.preventDefault(); run ? stop() : start(); }
  });
  document.addEventListener('click', event => {
    if (run && event.isTrusted && !event.composedPath().includes(host) && event.target instanceof Element && event.target.closest('#pouch,#againButton,#levelChest,#tray,.home-entries,#marketView button[data-base],#marketView button[data-free],#marketGrid button[data-claim],#binderList button,#binderPager button,#allTab,#favoritesTab,#tierFilter button,#shareButton')) stop('检测到手动操作，自动流程已停止');
  }, true);
  window.addEventListener('pagehide', () => stop('页面已关闭或刷新'));
})();
