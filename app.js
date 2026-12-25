/* 自包含的静态站点前端：无依赖、无外部请求，全部数据来自 data/*.json */

const state = {
  meta: null,
  daily: null,
  weeks: [],
  weekCache: new Map(),
  repos: [],
  repoById: new Map(),
  favorites: new Set(loadFavorites()),
  filters: { category: '', language: '' },
};

function loadFavorites() {
  try {
    const raw = JSON.parse(localStorage.getItem('gh-hot-favorites') || '[]');
    return Array.isArray(raw) ? raw.map(String) : [];
  } catch {
    return [];
  }
}

function saveFavorites() {
  try {
    localStorage.setItem('gh-hot-favorites', JSON.stringify([...state.favorites]));
  } catch {
    /* 隐私模式下忽略 */
  }
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function fmtNum(value) {
  return value === null || value === undefined ? '—' : Number(value).toLocaleString('en-US');
}

function fmtGrowth(entry) {
  if (entry.growth === null || entry.growth === undefined) return '—';
  const value = Number(entry.growth);
  const text = Math.abs(value).toLocaleString('en-US');
  if (entry.lowerBound) return `≥${text}`;
  if (entry.estimated) return `${text}*`;
  return value > 0 ? `+${text}` : value < 0 ? `-${text}` : '0';
}

function fmtDelta(delta) {
  if (delta === null || delta === undefined) return '—';
  if (delta === 'new') return '新上榜';
  if (delta > 0) return `↑${delta}`;
  if (delta < 0) return `↓${-delta}`;
  return '持平';
}

function fmtTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
}

function favButton(id) {
  const on = state.favorites.has(String(id));
  return `<button class="fav ${on ? 'on' : ''}" data-action="fav" data-id="${esc(id)}" title="${on ? '取消收藏' : '收藏'}">${on ? '★' : '☆'}</button>`;
}

function repoButton(card) {
  return `<button class="repo-link" data-action="detail" data-id="${esc(card.id)}">${esc(card.name)}</button>`;
}

function langBadge(language) {
  return language ? `<span class="badge lang">${esc(language)}</span>` : '—';
}

function catBadge(category) {
  return category ? `<span class="badge cat">${esc(category)}</span>` : '—';
}

function descCell(card) {
  return `<span class="desc" title="${esc(card.description)}">${esc(card.description || '—')}</span>`;
}

function table(headers, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headers
    .map((header) => `<th${header.align ? ` class="${header.align}"` : ''}>${esc(header.label)}</th>`)
    .join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

function applyFilters(cards) {
  return cards.filter(
    (card) =>
      (!state.filters.category || card.category === state.filters.category) &&
      (!state.filters.language || card.language === state.filters.language),
  );
}

function filterBar(cards) {
  const categories = [...new Set(cards.map((card) => card.category).filter(Boolean))].sort();
  const languages = [...new Set(cards.map((card) => card.language).filter(Boolean))].sort();
  return `<div class="filters">
    <select data-filter="category" aria-label="按分类筛选">
      <option value="">全部分类</option>
      ${categories.map((name) => `<option value="${esc(name)}" ${state.filters.category === name ? 'selected' : ''}>${esc(name)}</option>`).join('')}
    </select>
    <select data-filter="language" aria-label="按语言筛选">
      <option value="">全部语言</option>
      ${languages.map((name) => `<option value="${esc(name)}" ${state.filters.language === name ? 'selected' : ''}>${esc(name)}</option>`).join('')}
    </select>
  </div>`;
}

function rankingRow(card) {
  return `<tr>
    <td class="num">${esc(card.rank ?? '')}</td>
    <td class="repo">${favButton(card.id)} ${repoButton(card)}</td>
    <td class="num growth">${fmtGrowth(card)}</td>
    <td class="num">${fmtNum(card.stars)}</td>
    <td>${langBadge(card.language)}</td>
    <td>${catBadge(card.category)}</td>
    <td class="desc-cell">${descCell(card)}</td>
    <td class="num">${esc(fmtDelta(card.delta))}</td>
  </tr>`;
}

const RANKING_HEADERS = [
  { label: '#', align: 'num' },
  { label: '仓库' },
  { label: '涨星', align: 'num' },
  { label: '总 star', align: 'num' },
  { label: '语言' },
  { label: '分类' },
  { label: '描述' },
  { label: '对比', align: 'num' },
];

function simpleRow(card) {
  const starsOrGrowth = card.growth !== undefined ? fmtGrowth(card) : fmtNum(card.stars);
  return `<tr>
    <td class="num">${esc(card.rank ?? '')}</td>
    <td class="repo">${favButton(card.id)} ${repoButton(card)}</td>
    <td class="num ${card.growth !== undefined ? 'growth' : ''}">${starsOrGrowth}</td>
    <td class="num">${fmtNum(card.stars)}</td>
    <td>${langBadge(card.language)}</td>
    <td>${catBadge(card.category)}</td>
    <td class="desc-cell">${descCell(card)}</td>
  </tr>`;
}

const SIMPLE_HEADERS = [
  { label: '#', align: 'num' },
  { label: '仓库' },
  { label: '今日涨星', align: 'num' },
  { label: '总 star', align: 'num' },
  { label: '语言' },
  { label: '分类' },
  { label: '描述' },
];

function cardRow(card) {
  return `<tr>
    <td class="repo">${favButton(card.id)} ${repoButton(card)}</td>
    <td class="num">${fmtNum(card.stars)}</td>
    <td>${langBadge(card.language)}</td>
    <td>${catBadge(card.category)}</td>
    <td class="desc-cell">${descCell(card)}</td>
  </tr>`;
}

const CARD_HEADERS = [{ label: '仓库' }, { label: '总 star', align: 'num' }, { label: '语言' }, { label: '分类' }, { label: '描述' }];

async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} 加载失败（HTTP ${response.status}）`);
  return response.json();
}

function renderStatus() {
  const meta = state.meta;
  const scan = meta.latestScan;
  const ok = Boolean(scan && scan.complete);
  const parts = [];
  if (scan) {
    parts.push(`<span class="pill ${ok ? 'ok' : 'warn'}">${ok ? '扫描完整' : '最近一次扫描异常'}</span>`);
    parts.push(
      `最近数据：${esc(scan.date || '')} ${esc(fmtTime(scan.finishedAt || scan.startedAt))}（≥${esc(scan.threshold ?? '')} 星 ${fmtNum(scan.repoCount)} 个仓库）`,
    );
    if (!ok) parts.push(`<span class="pill warn">${esc(scan.error || '结果不完整')}</span>`);
  } else {
    parts.push('<span class="pill warn">暂无扫描记录</span>');
  }
  parts.push(`追踪：核心 ${fmtNum(meta.counts.core)} · 新星 ${fmtNum(meta.counts.rising)}`);
  if (meta.updated) parts.push(`更新于 ${esc(fmtTime(meta.updated))}（北京时间）`);
  document.getElementById('status-line').innerHTML = parts.join(' <span class="sep">·</span> ');
}

function emptyBox(text) {
  return `<div class="empty">${esc(text)}</div>`;
}

function renderDaily() {
  const daily = state.daily;
  if (!daily || daily.day === null) return emptyBox('还没有扫描记录，等第一次每日任务跑完就有了。');
  const sections = [];
  sections.push(`<div class="panel">
    <div class="panel-head">
      <h2>今日涨星 Top ${daily.entries.length || 20}</h2>
      <span class="hint">${esc(daily.dayDate)} vs ${esc(daily.prevDate)}（UTC 日，≥${esc(state.meta.threshold)} 星）</span>
    </div>
    ${daily.entries.length ? table(SIMPLE_HEADERS, daily.entries.map(simpleRow)) : '<p class="muted">暂无可对比的前一日数据（刚上线时只有一天的快照）。</p>'}
  </div>`);
  sections.push(`<div class="panel">
    <div class="panel-head"><h2>今日新进 ${esc(state.meta.threshold)} 星</h2><span class="hint">昨日还没有达到门槛或未被收录</span></div>
    ${daily.newcomers.length ? table(CARD_HEADERS, daily.newcomers.map(cardRow)) : '<p class="muted">今天没有新进门槛的仓库。</p>'}
  </div>`);
  sections.push(`<div class="panel">
    <div class="panel-head"><h2>今日新发现（新星池 &lt;${esc(state.meta.threshold)} 星）</h2><span class="hint">当天首次进入监测的新星小项目，不编造涨星</span></div>
    ${daily.discovered.length ? table(CARD_HEADERS, daily.discovered.map(cardRow)) : '<p class="muted">今天没有新发现的新星。</p>'}
  </div>`);
  return sections.join('');
}

async function getWeek(label) {
  if (!state.weekCache.has(label)) {
    const data = await loadJson(`data/weeks/${label}.json`);
    state.weekCache.set(label, data);
  }
  return state.weekCache.get(label);
}

function weekSidebar(activeLabel, prefix) {
  return `<aside class="week-list">${state.weeks
    .map(
      (week) =>
        `<a class="week-link ${week.label === activeLabel ? 'active' : ''}" href="#${prefix}/${esc(week.label)}">${esc(week.label)}<small>${esc(week.start)} ~ ${esc(week.end)}</small></a>`,
    )
    .join('')}</aside>`;
}

async function renderWeekly(label) {
  if (state.weeks.length === 0) return emptyBox('还没有生成周报。周一至周三的任务会在满一周数据后产出第一期。');
  const active = state.weeks.find((week) => week.label === label)?.label ?? state.weeks[0].label;
  const week = await getWeek(active);
  const all = [...week.main, ...week.newStars];
  const main = applyFilters(week.main);
  const newStars = applyFilters(week.newStars);
  const mainPanel = `<div class="panel">
    <div class="panel-head">
      <h2>周榜 · ${esc(week.label)}</h2>
      <span class="hint">${esc(week.start)} ~ ${esc(week.end)}（UTC） · ≥${esc(week.threshold)} 星 · 主榜 ${week.main.length} 条</span>
    </div>
    ${filterBar(all)}
    ${main.length ? table(RANKING_HEADERS, main.map(rankingRow)) : '<p class="muted">筛选后没有符合条件的仓库。</p>'}
  </div>`;
  const newPanel = `<div class="panel" style="margin-top:16px">
    <div class="panel-head">
      <h2>新星榜 · ${esc(week.label)}</h2>
      <span class="hint">周末仍低于 ${esc(week.threshold)} 星的新星池 · 周内新建=全部星数 · ≥ 表示本周才被发现</span>
    </div>
    ${newStars.length ? table(RANKING_HEADERS, newStars.map(rankingRow)) : '<p class="muted">本期没有符合条件的新星。</p>'}
  </div>`;
  return `<div class="week-layout">${weekSidebar(active, 'weekly')}<div class="week-main">${mainPanel}${newPanel}</div></div>`;
}

async function renderRising(label) {
  if (state.weeks.length === 0) return emptyBox('还没有生成周报，新星榜随周报一起产出。');
  const active = state.weeks.find((week) => week.label === label)?.label ?? state.weeks[0].label;
  const week = await getWeek(active);
  const newStars = applyFilters(week.newStars);
  return `<div class="week-layout">${weekSidebar(active, 'rising')}<div class="week-main">
    <div class="panel">
      <div class="panel-head">
        <h2>新星榜 · ${esc(week.label)}</h2>
        <span class="hint">${esc(week.start)} ~ ${esc(week.end)}（UTC） · 周末 star 仍低于 ${esc(week.threshold)} 的新星池</span>
      </div>
      ${filterBar(week.newStars)}
      ${newStars.length ? table(RANKING_HEADERS, newStars.map(rankingRow)) : '<p class="muted">本期没有符合条件的新星。</p>'}
      <p class="hint" style="margin-top:10px">口径：周内新建的仓库，涨星 = 全部星数；此前已收录的按 7 天日级历史算差值；本周才被发现的只统计发现后可见的增量，标 ≥。</p>
    </div>
  </div></div>`;
}

function renderFavorites() {
  const rows = [...state.favorites]
    .map((id) => state.repoById.get(String(id)))
    .filter(Boolean)
    .sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0));
  if (rows.length === 0) return emptyBox('还没有收藏。点仓库名旁边的 ☆ 收藏，数据只存在当前设备的浏览器里。');
  return `<div class="panel">
    <div class="panel-head"><h2>我的收藏</h2><span class="hint">只存在当前设备（localStorage）</span></div>
    ${table(
      [
        { label: '仓库' },
        { label: '总 star', align: 'num' },
        { label: '语言' },
        { label: '分类' },
        { label: '描述' },
        { label: '上周榜' },
      ],
      rows.map(
        (row) => `<tr>
          <td class="repo">${favButton(row.id)} ${repoButton(row)}</td>
          <td class="num">${fmtNum(row.stars)}</td>
          <td>${langBadge(row.language)}</td>
          <td>${catBadge(row.category)}</td>
          <td class="desc-cell">${descCell(row)}</td>
          <td>${row.weekly?.length ? esc(row.weekly[0].week) : '—'}</td>
        </tr>`,
      ),
    )}
  </div>`;
}

function openDetail(id) {
  const row = state.repoById.get(String(id));
  if (!row) return;
  const modal = document.getElementById('modal');
  modal.dataset.repoId = String(id);
  const history = row.weekly || [];
  const historyTable = history.length
    ? table(
        [
          { label: '周' },
          { label: '榜单' },
          { label: '名次', align: 'num' },
          { label: '涨星', align: 'num' },
          { label: '对比', align: 'num' },
        ],
        history.map(
          (item) => `<tr>
            <td>${esc(item.week)}</td>
            <td>${item.list === 'newStars' ? '新星榜' : '主榜'}</td>
            <td class="num">${esc(item.rank)}</td>
            <td class="num growth">${fmtGrowth(item)}</td>
            <td class="num">${esc(fmtDelta(item.delta))}</td>
          </tr>`,
        ),
      )
    : '<p class="muted">暂无周榜记录。</p>';
  document.getElementById('modal-content').innerHTML = `
    <div class="detail-head"><h3>${esc(row.name)}</h3>${favButton(row.id)}</div>
    <p class="detail-desc">${esc(row.description || '暂无描述')}</p>
    <div class="detail-meta">
      <span class="badge">★ ${fmtNum(row.stars)}</span>
      ${row.language ? `<span class="badge lang">${esc(row.language)}</span>` : ''}
      ${row.category ? `<span class="badge cat">${esc(row.category)}</span>` : ''}
      ${row.created ? `<span class="badge">创建 ${esc(row.created)}</span>` : ''}
    </div>
    ${row.topics?.length ? `<div class="topics">${row.topics.map((topic) => `<span class="topic">#${esc(topic)}</span>`).join('')}</div>` : ''}
    <p><a class="gh-link" href="https://github.com/${esc(row.name)}" target="_blank" rel="noopener">在 GitHub 打开 ↗</a></p>
    <h4>周榜记录</h4>
    ${historyTable}
  `;
  modal.classList.remove('hidden');
}

function closeDetail() {
  document.getElementById('modal').classList.add('hidden');
}

async function render() {
  const raw = location.hash.replace(/^#/, '') || 'daily';
  const [tabRaw, ...rest] = raw.split('/');
  const tab = ['daily', 'weekly', 'rising', 'favorites'].includes(tabRaw) ? tabRaw : 'daily';
  const arg = decodeURIComponent(rest.join('/'));
  for (const link of document.querySelectorAll('.tabs a')) {
    link.classList.toggle('active', link.dataset.tab === tab);
  }
  renderStatus();
  const view = document.getElementById('view');
  try {
    let html = '';
    if (tab === 'daily') html = renderDaily();
    else if (tab === 'weekly') html = await renderWeekly(arg);
    else if (tab === 'rising') html = await renderRising(arg);
    else html = renderFavorites();
    view.innerHTML = html;
  } catch (error) {
    view.innerHTML = emptyBox(`加载失败：${error.message}`);
  }
}

function toggleFavorite(id) {
  const key = String(id);
  if (state.favorites.has(key)) state.favorites.delete(key);
  else state.favorites.add(key);
  saveFavorites();
  const modal = document.getElementById('modal');
  const openId = modal.classList.contains('hidden') ? null : modal.dataset.repoId;
  render().then(() => {
    if (openId) openDetail(openId);
  });
}

function updateSearchResults() {
  const input = document.getElementById('search-input');
  const box = document.getElementById('search-results');
  const query = input.value.trim().toLowerCase();
  if (!query) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  const matches = state.repos
    .filter((repo) => {
      const haystack = [repo.name, repo.description, repo.language, repo.category, ...(repo.topics ?? [])].join(' ').toLowerCase();
      return haystack.includes(query);
    })
    .slice(0, 20);
  if (matches.length === 0) {
    box.innerHTML = '<div class="search-item"><span class="sub">没有匹配的仓库</span></div>';
  } else {
    box.innerHTML = matches
      .map(
        (repo) => `<button class="search-item" data-action="detail" data-id="${esc(repo.id)}">
          <span class="name">${esc(repo.name)}</span>
          <span class="sub">★ ${fmtNum(repo.stars)} · ${esc(repo.language || '未知语言')} · ${esc(repo.category || '')} · ${esc(repo.description || '')}</span>
        </button>`,
      )
      .join('');
  }
  box.classList.remove('hidden');
}

function bindEvents() {
  document.addEventListener('click', (event) => {
    const actionEl = event.target.closest('[data-action]');
    if (actionEl) {
      const action = actionEl.dataset.action;
      if (action === 'fav') {
        event.preventDefault();
        toggleFavorite(actionEl.dataset.id);
      } else if (action === 'detail') {
        event.preventDefault();
        if (actionEl.classList.contains('search-item')) {
          document.getElementById('search-results').classList.add('hidden');
        }
        openDetail(actionEl.dataset.id);
      }
      return;
    }
    const modal = document.getElementById('modal');
    if (!modal.classList.contains('hidden') && (event.target === modal || event.target.id === 'modal-close')) closeDetail();
    if (!event.target.closest('.search-box') && !event.target.closest('.search-results')) {
      document.getElementById('search-results').classList.add('hidden');
    }
  });
  document.getElementById('view').addEventListener('change', (event) => {
    const select = event.target.closest('select[data-filter]');
    if (!select) return;
    state.filters[select.dataset.filter] = select.value;
    render();
  });
  document.getElementById('search-input').addEventListener('input', updateSearchResults);
  document.getElementById('search-input').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.target.value = '';
      updateSearchResults();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeDetail();
  });
}

async function init() {
  try {
    const [meta, daily, weeksPayload, reposPayload] = await Promise.all([
      loadJson('data/meta.json'),
      loadJson('data/daily.json'),
      loadJson('data/weeks/index.json'),
      loadJson('data/repos.json'),
    ]);
    state.meta = meta;
    state.daily = daily;
    state.weeks = weeksPayload.weeks || [];
    state.repos = reposPayload.repos || [];
    for (const repo of state.repos) state.repoById.set(String(repo.id), repo);
    bindEvents();
    window.addEventListener('hashchange', render);
    if (!location.hash) history.replaceState(null, '', '#daily');
    await render();
  } catch (error) {
    document.getElementById('view').innerHTML = emptyBox(`站点数据加载失败：${error.message}`);
  }
}

init();
