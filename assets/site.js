(function () {
  'use strict';
  document.body.classList.add('js');

  var params = new URLSearchParams(location.search);
  var asof = document.body.dataset.asof || new Date().toISOString().slice(0, 10);

  function writeUrl() {
    var next = new URLSearchParams();
    var active = document.querySelector('.tab.active');
    if (active && active.dataset.paneTarget !== 'latest') next.set('tab', active.dataset.paneTarget);
    ['brand', 'price', 'energy', 'body', 'eff', 'power', 'drive', 'date', 'q'].forEach(function (key) {
      var el = document.getElementById('f-' + key);
      if (el && el.value) next.set(key, el.value);
    });
    var brandQ = document.getElementById('f-brand-q');
    if (brandQ && brandQ.value.trim()) next.set('bq', brandQ.value.trim());
    var query = next.toString();
    history.replaceState(null, '', location.pathname + (query ? '?' + query : '') + location.hash);
  }

  function selectTab(key, skipUrl) {
    var tabs = document.querySelectorAll('.tab[data-pane-target]');
    var panes = document.querySelectorAll('.pane[data-pane]');
    var found = false;
    tabs.forEach(function (tab) {
      var on = tab.dataset.paneTarget === key;
      tab.classList.toggle('active', on);
      tab.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) found = true;
    });
    panes.forEach(function (pane) { pane.hidden = pane.dataset.pane !== key; });
    if (!found && tabs.length) {
      tabs[0].classList.add('active');
      tabs[0].setAttribute('aria-pressed', 'true');
      panes.forEach(function (pane) { pane.hidden = pane.dataset.pane !== tabs[0].dataset.paneTarget; });
    }
    if (!skipUrl) writeUrl();
  }

  document.querySelectorAll('.tab[data-pane-target]').forEach(function (tab) {
    tab.addEventListener('click', function () { selectTab(tab.dataset.paneTarget); });
  });

  var PRICE_BINS = {
    'lt10': [-Infinity, 10], '10-20': [10, 20], '20-30': [20, 30],
    '30-50': [30, 50], 'gt50': [50, Infinity]
  };
  var NEV = ['BEV', 'PHEV', 'EREV', 'FCEV'];
  var dateCutoff = function (months) {
    var d = new Date(asof + 'T00:00:00');
    d.setMonth(d.getMonth() - months);
    return d.toISOString().slice(0, 10);
  };

  function cardMatches(card) {
    var d = card.dataset;
    var val = function (id) { var el = document.getElementById('f-' + id); return el ? el.value : ''; };
    if (val('brand') && d.brand !== val('brand')) return false;
    var brandQ = document.getElementById('f-brand-q');
    if (brandQ && brandQ.value.trim()) {
      var bq = brandQ.value.trim().toLowerCase();
      if ((d.brand || '').toLowerCase().indexOf(bq) < 0) return false;
    }
    if (val('energy') && d.energy !== val('energy')) return false;
    if (val('body') && d.body !== val('body')) return false;
    if (val('drive') && d.drive !== val('drive')) return false;
    if (val('power') && !(d.power && Number(d.power) >= Number(val('power')))) return false;
    if (val('date')) {
      var wanted = val('date');
      if (wanted === '3m' && d.date < dateCutoff(3)) return false;
      if (wanted === '6m' && d.date < dateCutoff(6)) return false;
      if (wanted === '1y' && d.date < dateCutoff(12)) return false;
      if (/^\d{4}$/.test(wanted) && d.date.slice(0, 4) !== wanted) return false;
    }
    if (val('price')) {
      var bin = PRICE_BINS[val('price')];
      var lo = d.priceMin ? Number(d.priceMin) : NaN;
      var hi = d.priceMax ? Number(d.priceMax) : NaN;
      if (!bin || isNaN(lo) || isNaN(hi) || !(hi > bin[0] && lo < bin[1])) return false;
    }
    if (val('eff')) {
      var eff = val('eff');
      if (eff.indexOf('range') === 0) {
        if (NEV.indexOf(d.energy) < 0 || !d.rangeMax || Number(d.rangeMax) < Number(eff.slice(5))) return false;
      } else if (eff.indexOf('fuel') === 0) {
        if (NEV.indexOf(d.energy) >= 0 || !d.fuelMax || Number(d.fuelMax) > Number(eff.slice(4))) return false;
      }
    }
    if (val('q')) {
      var q = val('q').toLowerCase();
      if ((d.search || '').toLowerCase().indexOf(q) < 0) return false;
    }
    return true;
  }

  function applyFilters(skipUrl) {
    var box = document.getElementById('filter-result');
    if (!box) return;
    var cards = box.querySelectorAll('.car-card');
    var shown = 0;
    cards.forEach(function (card) {
      var ok = cardMatches(card);
      card.hidden = !ok;
      if (ok) shown += 1;
    });
    var counter = document.getElementById('filter-count');
    if (counter) counter.textContent = '符合条件：' + shown + ' 款 / 共 ' + cards.length + ' 款';
    if (!skipUrl) writeUrl();
  }

  var filterIds = ['brand', 'price', 'energy', 'body', 'eff', 'power', 'drive', 'date', 'q'];

  // 品牌下拉：按拼音 A-Z 排序，文本输入框只过滤选项，不触发表格筛选
  var brandSelect = document.getElementById('f-brand');
  var brandQuery = document.getElementById('f-brand-q');
  var brandChoices = brandSelect ? Array.prototype.map.call(brandSelect.options, function (opt) {
    return { value: opt.value, text: opt.textContent };
  }).filter(function (item) { return item.value !== ''; }) : [];
  var collator = new Intl.Collator('zh-CN');

  function rebuildBrandOptions(query) {
    if (!brandSelect) return;
    var current = brandSelect.value;
    var q = (query || '').trim().toLowerCase();
    var list = brandChoices.filter(function (item) {
      return !q || item.text.toLowerCase().indexOf(q) >= 0 || item.value.toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return collator.compare(a.value, b.value); });
    if (current && !list.some(function (item) { return item.value === current; })) current = '';
    brandSelect.innerHTML = '<option value="">全部</option>' + list.map(function (item) {
      return '<option value="' + escAttr(item.value) + '">' + escAttr(item.text) + '</option>';
    }).join('');
    brandSelect.value = current;
  }

  function escAttr(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  rebuildBrandOptions('');
  if (brandQuery) brandQuery.addEventListener('input', function () {
    rebuildBrandOptions(brandQuery.value);
  });

  var applyBtn = document.getElementById('filter-apply');
  if (applyBtn) applyBtn.addEventListener('click', function () { applyFilters(); });

  var reset = document.getElementById('filter-reset');
  if (reset) reset.addEventListener('click', function () {
    filterIds.forEach(function (key) {
      var el = document.getElementById('f-' + key);
      if (el) el.value = '';
    });
    if (brandQuery) brandQuery.value = '';
    rebuildBrandOptions('');
    applyFilters();
  });

  // 从 URL 恢复状态；仅接受页面中实际存在的选择项作为白名单
  filterIds.forEach(function (key) {
    var el = document.getElementById('f-' + key);
    var value = params.get(key);
    if (!el || value === null) return;
    if (el.tagName === 'SELECT') {
      var allowed = Array.prototype.some.call(el.options, function (o) { return o.value === value; });
      if (allowed) el.value = value;
    } else if (value.length <= 60) {
      el.value = value;
    }
  });
  if (brandQuery && params.get('bq')) {
    brandQuery.value = params.get('bq');
    rebuildBrandOptions(brandQuery.value);
  }
  selectTab(params.get('tab') || 'latest', true);
  applyFilters(true);

  window.addEventListener('popstate', function () {
    var p = new URLSearchParams(location.search);
    selectTab(p.get('tab') || 'latest', true);
    if (brandQuery) {
      brandQuery.value = p.get('bq') || '';
      rebuildBrandOptions(brandQuery.value);
    }
    filterIds.forEach(function (key) {
      var el = document.getElementById('f-' + key);
      if (!el) return;
      if (el.tagName === 'SELECT') {
        var allowed = Array.prototype.some.call(el.options, function (o) { return o.value === p.get(key); });
        el.value = allowed ? p.get(key) : '';
      } else {
        el.value = p.get(key) || '';
      }
    });
    applyFilters(true);
  });

  var showAll = document.getElementById('latest-show-all');
  if (showAll) showAll.addEventListener('click', function () {
    var extras = document.querySelectorAll('.latest-extra');
    var expand = Array.prototype.some.call(extras, function (el) { return el.hidden; });
    extras.forEach(function (el) { el.hidden = !expand; });
    showAll.textContent = expand ? '收起' : '全部车型';
  });
})();
