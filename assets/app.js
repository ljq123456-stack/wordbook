(function () {
  'use strict';

  const WORDS = Array.isArray(window.WORDS) ? window.WORDS : [];
  const PAGE_SIZE = 60;
  const LEARNED_KEY = 'wordbook.learned.v1';
  const FAVORITE_KEY = 'wordbook.favorites.v1';
  const THEME_KEY = 'wordbook.theme';
  const MODE_KEY = 'wordbook.mode';

  const listView = document.getElementById('listView');
  const detailView = document.getElementById('detailView');
  const searchInput = document.getElementById('searchInput');
  const clearSearch = document.getElementById('clearSearch');
  const wordList = document.getElementById('wordList');
  const emptyState = document.getElementById('emptyState');
  const emptyText = document.getElementById('emptyText');
  const resetFilters = document.getElementById('resetFilters');
  const loadMoreBtn = document.getElementById('loadMoreBtn');
  const resultInfo = document.getElementById('resultInfo');
  const statLearned = document.getElementById('statLearned');
  const statFav = document.getElementById('statFav');
  const statTotal = document.getElementById('statTotal');
  const progressBar = document.getElementById('progressBar');
  const progress = document.querySelector('.progress');
  const tabs = Array.from(document.querySelectorAll('.tab'));
  const modeButtons = Array.from(document.querySelectorAll('.mode-btn'));
  const tabCounts = Array.from(document.querySelectorAll('.tab-count'));
  const randomBtn = document.getElementById('randomBtn');
  const themeBtn = document.getElementById('themeBtn');
  const detailWord = document.getElementById('detailWord');
  const detailBadges = document.getElementById('detailBadges');
  const detailMeanings = document.getElementById('detailMeanings');
  const detailSynonymsSection = document.getElementById('detailSynonymsSection');
  const detailSynonyms = document.getElementById('detailSynonyms');
  const detailSynonymsHeading = detailSynonymsSection.querySelector('h2');
  const detailLearnedBtn = document.getElementById('detailLearnedBtn');
  const detailFavBtn = document.getElementById('detailFavBtn');
  const backBtn = document.getElementById('backBtn');
  const toast = document.getElementById('toast');

  const wordMap = new Map();
  WORDS.forEach(w => {
    if (w && typeof w.word === 'string') {
      wordMap.set(w.word, w);
      w._search = (w.word + ' ' + (w.meanings || []).map(m => ((m && m.definition) || '') + ' ' + ((m && m.definitionZh) || '') + ' ' + ((m && m.phrase) || '')).join(' ') + ' ' + (w.zh || '')).toLowerCase();
    }
  });

  function loadStore(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveStore(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  function loadMode() {
    try {
      return localStorage.getItem(MODE_KEY) === 'zh' ? 'zh' : 'en';
    } catch (e) {
      return 'en';
    }
  }

  const learned = loadStore(LEARNED_KEY);
  const favorite = loadStore(FAVORITE_KEY);
  let cleaned = false;
  Object.keys(learned).forEach(w => {
    if (!wordMap.has(w)) { delete learned[w]; cleaned = true; }
  });
  Object.keys(favorite).forEach(w => {
    if (!wordMap.has(w)) { delete favorite[w]; cleaned = true; }
  });
  if (cleaned) {
    saveStore(LEARNED_KEY, learned);
    saveStore(FAVORITE_KEY, favorite);
  }

  const state = {
    query: '',
    filter: 'all',
    visibleCount: PAGE_SIZE,
    mode: loadMode()
  };
  let currentFiltered = WORDS;
  let currentDetailWord = '';
  let searchTimer = null;
  let toastTimer = null;
  let lastListScroll = 0;
  const textbookCount = WORDS.filter(w => w.units && w.units.length).length;

  function zhLines(w) {
    return String((w && w.zh) || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  }

  function zhPreview(w) {
    return zhLines(w)[0] || '';
  }

  function exampleEntries(w) {
    const out = [];
    const seen = new Set();
    for (const m of (w.meanings || [])) {
      const phrase = m && m.phrase ? String(m.phrase).trim() : '';
      for (const ex of (m.examples || [])) {
        if (!ex || seen.has(ex)) continue;
        seen.add(ex);
        out.push({ phrase, example: ex });
      }
    }
    return out;
  }

  function updateModeUI() {
    modeButtons.forEach(btn => {
      const active = btn.dataset.mode === state.mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function setMode(mode) {
    if (mode !== 'en' && mode !== 'zh') return;
    if (state.mode === mode) return;
    state.mode = mode;
    try { localStorage.setItem(MODE_KEY, mode); } catch (e) {}
    updateModeUI();
    if (!detailView.hidden) renderDetail(currentDetailWord);
    else renderList();
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 1600);
  }

  function getFilteredWords() {
    const q = state.query.trim().toLowerCase();
    const filter = state.filter;
    const out = [];
    for (const w of WORDS) {
      if (filter === 'learned' && !learned[w.word]) continue;
      if (filter === 'unlearned' && learned[w.word]) continue;
      if (filter === 'favorites' && !favorite[w.word]) continue;
      if (filter === 'textbook' && !(w.units && w.units.length)) continue;
      let score = 0;
      if (q) {
        const word = w.word;
        if (word === q) score = 0;
        else if (word.startsWith(q)) score = 1;
        else if (word.includes(q)) score = 2;
        else if ((w._search || '').includes(q)) score = 3;
        else continue;
      }
      out.push({ w, score });
    }
    if (q) out.sort((a, b) => a.score - b.score || a.w.word.localeCompare(b.w.word));
    return out.map(x => x.w);
  }

  function countBy(filter) {
    const learnedCount = Object.keys(learned).length;
    if (filter === 'all') return WORDS.length;
    if (filter === 'learned') return learnedCount;
    if (filter === 'favorites') return Object.keys(favorite).length;
    if (filter === 'unlearned') return Math.max(0, WORDS.length - learnedCount);
    if (filter === 'textbook') return textbookCount;
    return 0;
  }

  function updateTabs() {
    tabs.forEach(tab => {
      const active = tab.dataset.filter === state.filter;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    tabCounts.forEach(el => {
      el.textContent = countBy(el.dataset.count);
    });
  }

  function updateStats() {
    const learnedCount = Object.keys(learned).length;
    const favCount = Object.keys(favorite).length;
    statLearned.textContent = learnedCount;
    statFav.textContent = favCount;
    statTotal.textContent = WORDS.length;
    const pct = WORDS.length ? Math.round(learnedCount / WORDS.length * 100) : 0;
    progressBar.style.width = pct + '%';
    if (progress) progress.setAttribute('aria-valuenow', String(pct));
  }

  function renderWordCard(w) {
    const isLearned = Boolean(learned[w.word]);
    const isFav = Boolean(favorite[w.word]);
    const first = (w.meanings && w.meanings[0]) || { pos: '', definition: '' };
    const posLabel = state.mode === 'zh' ? '中文' : (first.pos || '');
    const firstZh = (first.definitionZh && String(first.definitionZh).trim()) || '';
    const preview = state.mode === 'zh' ? (firstZh || zhPreview(w) || '（暂无中文释义）') : (first.definition || '');
    const units = (w.units || []).map(u => '<span class="unit-badge">' + esc(u) + '</span>').join('');
    const learnedLabel = isLearned ? '取消已学' : '标记为已学';
    const favLabel = isFav ? '取消收藏' : '收藏';
    return `
      <article class="word-card" data-word="${esc(w.word)}">
        <a class="word-card-main" href="#/word/${encodeURIComponent(w.word)}" aria-label="查看单词 ${esc(w.word)}">
          <div class="word-card-head">
            <h3 class="word-title">${esc(w.word)}</h3>
            <div class="badge-row">${units}</div>
          </div>
          <span class="word-pos">${esc(posLabel)}</span>
          <p class="word-preview">${esc(preview)}</p>
        </a>
        <div class="word-card-actions">
          <button class="icon-btn small learned-toggle ${isLearned ? 'on' : ''}" data-action="learned" data-word="${esc(w.word)}" type="button" aria-label="${learnedLabel}" title="${learnedLabel}">${isLearned ? '✓' : '○'}</button>
          <button class="icon-btn small fav-toggle ${isFav ? 'on' : ''}" data-action="favorite" data-word="${esc(w.word)}" type="button" aria-label="${favLabel}" title="${favLabel}">${isFav ? '★' : '☆'}</button>
        </div>
      </article>
    `;
  }

  function renderList() {
    const filtered = getFilteredWords();
    currentFiltered = filtered;
    const shown = Math.min(state.visibleCount, filtered.length);
    const query = state.query.trim();

    if (query) {
      resultInfo.textContent = '找到 ' + filtered.length + ' 个与“' + query + '”相关的单词';
    } else if (state.filter === 'all') {
      resultInfo.textContent = '共 ' + filtered.length + ' 个单词';
    } else {
      const names = { unlearned: '未学', learned: '已学', favorites: '收藏', textbook: '教材' };
      resultInfo.textContent = (names[state.filter] || '') + ' ' + filtered.length + ' 个单词';
    }

    updateTabs();
    updateStats();

    if (filtered.length === 0) {
      wordList.innerHTML = '';
      wordList.hidden = true;
      emptyState.hidden = false;
      if (query) emptyText.textContent = '没有找到与“' + query + '”相关的单词。';
      else if (state.filter === 'learned') emptyText.textContent = '还没有学过的单词。在单词卡片上点 ○ 标记已学吧。';
      else if (state.filter === 'favorites') emptyText.textContent = '还没有收藏的单词。点 ☆ 把喜欢的词收藏起来。';
      else if (state.filter === 'textbook') emptyText.textContent = '当前词库里没有教材标记的单词。';
      else emptyText.textContent = '这里暂时没有单词。';
      loadMoreBtn.hidden = true;
      return;
    }

    emptyState.hidden = true;
    wordList.hidden = false;
    wordList.innerHTML = filtered.slice(0, shown).map(renderWordCard).join('');
    if (shown < filtered.length) {
      loadMoreBtn.hidden = false;
      loadMoreBtn.textContent = '加载更多（已显示 ' + shown + ' / ' + filtered.length + '）';
    } else {
      loadMoreBtn.hidden = true;
    }
  }

  function updateDetailButtons(word) {
    const isLearned = Boolean(learned[word]);
    const isFav = Boolean(favorite[word]);
    detailLearnedBtn.classList.toggle('is-learned', isLearned);
    detailLearnedBtn.setAttribute('aria-pressed', isLearned ? 'true' : 'false');
    detailLearnedBtn.textContent = isLearned ? '已学 ✓' : '标记为已学';
    detailFavBtn.classList.toggle('is-fav', isFav);
    detailFavBtn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
    detailFavBtn.textContent = isFav ? '已收藏 ★' : '收藏';
  }

  function renderDetail(word) {
    currentDetailWord = word || '';
    document.title = (word || 'Word') + ' · Wordbook';
    const w = wordMap.get(word);
    if (!w) {
      detailWord.textContent = word || '未找到';
      detailBadges.innerHTML = '';
      detailMeanings.innerHTML = '<p class="not-found">这个词不在当前词库中。可以返回搜索其他单词。</p>';
      detailSynonymsSection.hidden = true;
      detailLearnedBtn.hidden = true;
      detailFavBtn.hidden = true;
      return;
    }
    detailLearnedBtn.hidden = false;
    detailFavBtn.hidden = false;
    detailWord.textContent = w.word;
    detailBadges.innerHTML = (w.units || []).map(u => '<span class="unit-badge">' + esc(u) + '</span>').join('');

    if (state.mode === 'zh') {
      const meanings = w.meanings || [];
      const hasZhDef = meanings.some(m => m && m.definitionZh && String(m.definitionZh).trim());
      if (hasZhDef) {
        detailMeanings.innerHTML = meanings.map(m => {
          const examples = (m.examples || []).filter(Boolean);
          const phrase = (m && m.phrase) ? String(m.phrase).trim() : '';
          const exPrefix = phrase ? '<span class="ex-phrase">' + esc(phrase) + '</span> ' : '';
          const exHtml = examples.length
            ? '<ul class="examples">' + examples.map(ex => '<li>' + exPrefix + esc(ex) + '</li>').join('') + '</ul>'
            : '';
          const headHtml = '<div class="meaning-head">' +
            '<span class="pos-label">' + esc(m.pos || '') + '</span>' +
            (phrase ? '<span class="phrase-label">' + esc(phrase) + '</span>' : '') +
            '</div>';
          const dz = (m && m.definitionZh) ? String(m.definitionZh).trim() : '';
          const defText = dz || '（暂无中文释义）';
          return '<section class="meaning">' +
            headHtml +
            '<p class="definition">' + esc(defText) + '</p>' +
            exHtml +
            '</section>';
        }).join('');
      } else {
        const lines = zhLines(w);
        const exs = exampleEntries(w);
        const zhHtml = lines.length
          ? '<div class="zh-defs">' + lines.map(line => '<p class="definition">' + esc(line) + '</p>').join('') + '</div>'
          : '<p class="not-found">这个词暂时没有中文释义。</p>';
        let html = '<section class="meaning"><span class="pos-label">中文释义</span>' + zhHtml + '</section>';
        if (exs.length) {
          html += '<section class="meaning"><span class="pos-label">例句</span><ul class="examples">' +
            exs.map(e => '<li>' + (e.phrase ? '<span class="ex-phrase">' + esc(e.phrase) + '</span>' : '') + esc(e.example) + '</li>').join('') +
            '</ul></section>';
        }
        detailMeanings.innerHTML = html;
      }
    } else {
      const meanings = (w.meanings || []).map(m => {
        const examples = (m.examples || []).filter(Boolean);
        const exHtml = examples.length
          ? '<ul class="examples">' + examples.map(ex => '<li>' + esc(ex) + '</li>').join('') + '</ul>'
          : '';
        const phrase = (m && m.phrase) ? String(m.phrase).trim() : '';
        const headHtml = '<div class="meaning-head">' +
          '<span class="pos-label">' + esc(m.pos || '') + '</span>' +
          (phrase ? '<span class="phrase-label">' + esc(phrase) + '</span>' : '') +
          '</div>';
        return '<section class="meaning">' +
          headHtml +
          '<p class="definition">' + esc(m.definition || '') + '</p>' +
          exHtml +
          '</section>';
      }).join('');
      detailMeanings.innerHTML = meanings || '<p class="not-found">这个词暂时没有英文释义。</p>';
    }

    if (detailSynonymsHeading) {
      detailSynonymsHeading.textContent = state.mode === 'zh' ? '同义词' : 'Synonyms';
    }
    const syns = w.synonyms || [];
    if (syns.length) {
      detailSynonymsSection.hidden = false;
      detailSynonyms.innerHTML = syns.map(s => '<span class="chip">' + esc(s) + '</span>').join('');
    } else {
      detailSynonymsSection.hidden = true;
      detailSynonyms.innerHTML = '';
    }
    updateDetailButtons(w.word);
  }

  function showDetailView(word) {
    listView.hidden = true;
    detailView.hidden = false;
    renderDetail(word);
    window.scrollTo(0, 0);
  }
  function showListView() {
    detailView.hidden = true;
    listView.hidden = false;
    document.title = 'Wordbook · 英语单词本';
    renderList();
    window.scrollTo(0, lastListScroll || 0);
  }

  function route() {
    const hash = window.location.hash || '#/';
    if (hash.indexOf('#/word/') === 0) {
      let word = '';
      try {
        word = decodeURIComponent(hash.slice('#/word/'.length));
      } catch (e) {
        word = hash.slice('#/word/'.length);
      }
      showDetailView(word);
    } else {
      showListView();
    }
  }

  function openWord(word) {
    if (!listView.hidden) lastListScroll = window.scrollY;
    window.location.hash = '#/word/' + encodeURIComponent(word);
  }

  function toggleLearned(word) {
    if (!wordMap.has(word)) return;
    if (learned[word]) {
      delete learned[word];
      showToast('已取消已学');
    } else {
      learned[word] = Date.now();
      showToast('已标记为已学');
    }
    saveStore(LEARNED_KEY, learned);
    renderList();
    if (!detailView.hidden && detailWord.textContent === word) updateDetailButtons(word);
  }

  function toggleFavorite(word) {
    if (!wordMap.has(word)) return;
    if (favorite[word]) {
      delete favorite[word];
      showToast('已取消收藏');
    } else {
      favorite[word] = Date.now();
      showToast('已收藏');
    }
    saveStore(FAVORITE_KEY, favorite);
    renderList();
    if (!detailView.hidden && detailWord.textContent === word) updateDetailButtons(word);
  }

  wordList.addEventListener('click', e => {
    const actionBtn = e.target.closest('button[data-action]');
    if (actionBtn) {
      e.stopPropagation();
      const word = actionBtn.dataset.word;
      if (actionBtn.dataset.action === 'learned') toggleLearned(word);
      else toggleFavorite(word);
      return;
    }
    const link = e.target.closest('a.word-card-main');
    if (link) lastListScroll = window.scrollY;
  });

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      state.filter = tab.dataset.filter || 'all';
      state.visibleCount = PAGE_SIZE;
      renderList();
    });
  });

  loadMoreBtn.addEventListener('click', () => {
    state.visibleCount += PAGE_SIZE;
    renderList();
  });

  resetFilters.addEventListener('click', () => {
    state.query = '';
    state.filter = 'all';
    state.visibleCount = PAGE_SIZE;
    searchInput.value = '';
    clearSearch.hidden = true;
    renderList();
  });

  searchInput.addEventListener('input', () => {
    state.query = searchInput.value.trim();
    clearSearch.hidden = !searchInput.value;
    state.visibleCount = PAGE_SIZE;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderList, 120);
  });

  searchInput.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      searchInput.value = '';
      state.query = '';
      clearSearch.hidden = true;
      state.visibleCount = PAGE_SIZE;
      renderList();
    }
  });

  clearSearch.addEventListener('click', () => {
    searchInput.value = '';
    state.query = '';
    clearSearch.hidden = true;
    state.visibleCount = PAGE_SIZE;
    renderList();
    searchInput.focus();
  });

  backBtn.addEventListener('click', () => {
    window.location.hash = '#/';
  });

  detailLearnedBtn.addEventListener('click', () => {
    const word = detailWord.textContent;
    if (wordMap.has(word)) toggleLearned(word);
  });

  detailFavBtn.addEventListener('click', () => {
    const word = detailWord.textContent;
    if (wordMap.has(word)) toggleFavorite(word);
  });

  randomBtn.addEventListener('click', () => {
    const pool = currentFiltered && currentFiltered.length ? currentFiltered : WORDS;
    if (!pool.length) return;
    const w = pool[Math.floor(Math.random() * pool.length)];
    if (w) openWord(w.word);
  });

  function updateThemeButton() {
    const isDark = document.documentElement.dataset.theme === 'dark';
    themeBtn.textContent = isDark ? '☀' : '☾';
    themeBtn.setAttribute('aria-label', isDark ? '切换到浅色模式' : '切换到深色模式');
    themeBtn.title = isDark ? '切换到浅色模式' : '切换到深色模式';
  }

  modeButtons.forEach(btn => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode || 'en'));
  });

  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    updateThemeButton();
  });

  if (!Array.isArray(window.WORDS)) {
    wordList.innerHTML = '<p class="loading">词库加载失败，请刷新页面重试。</p>';
  }
  updateThemeButton();
  updateModeUI();
  window.addEventListener('hashchange', route);
  route();
})();
