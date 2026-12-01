(function () {
  'use strict';
  document.body.classList.add('js', 'compare-page');

  var MAX_CARS = 6;
  var state = { fields: [], groups: [], cars: [], byId: {}, selected: [], committed: [], brandChoices: [] };
  var keyIndex = {};
  var params = new URLSearchParams(location.search);
  var collator = new Intl.Collator('zh-CN');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function val(car, key) {
    var i = keyIndex[key];
    var v = i === undefined ? '' : car[i];
    return v == null ? '' : String(v);
  }

  function label(car) {
    return [val(car, 'brand'), val(car, 'model'), val(car, 'variant')]
      .filter(Boolean).join(' ').trim();
  }

  function modelLabel(car) {
    var parts = [val(car, 'model'), val(car, 'variant')].filter(Boolean);
    var extra = [val(car, 'release_date'), val(car, 'energy_label')].filter(Boolean).join(' · ');
    return parts.join(' ') + (extra ? '（' + extra + '）' : '');
  }

  function writeUrl() {
    var next = new URLSearchParams();
    if (state.committed.length) next.set('ids', state.committed.join(','));
    var q = next.toString();
    history.replaceState(null, '', location.pathname + (q ? '?' + q : ''));
  }

  function renderChips() {
    var box = document.getElementById('cmp-selected');
    if (!box) return;
    if (!state.selected.length) {
      box.innerHTML = '<span class="compare-hint">尚未选择车型，请点击“添加车辆”。</span>';
    } else {
      box.innerHTML = state.selected.map(function (id) {
        var car = state.byId[id];
        return '<span class="compare-chip"><a href="/cars/' + encodeURIComponent(id) + '/">'
          + esc(label(car)) + '</a><button type="button" data-remove="' + esc(id)
          + '" aria-label="移除">×</button></span>';
      }).join('');
    }
    var count = document.getElementById('cmp-count');
    if (count) count.textContent = '已选 ' + state.selected.length + ' 款 / 最多 ' + MAX_CARS + ' 款';
    box.querySelectorAll('[data-remove]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.dataset.remove;
        state.selected = state.selected.filter(function (x) { return x !== id; });
        state.committed = state.committed.filter(function (x) { return x !== id; });
        renderChips();
        renderTable();
        writeUrl();
      });
    });
  }

  function renderTable() {
    var box = document.getElementById('compare-table');
    if (!box) return;
    if (state.committed.length < 2) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    var cars = state.committed.map(function (id) { return state.byId[id]; });
    var html = ['<table class="compare-table"><thead><tr><th class="row-head">参数配置</th>'];
    cars.forEach(function (car) {
      html.push('<th><a href="/cars/' + encodeURIComponent(val(car, 'id')) + '/">'
        + esc(label(car)) + '</a></th>');
    });
    html.push('</tr></thead><tbody>');
    state.groups.forEach(function (group) {
      html.push('<tr class="group-row"><th colspan="' + (cars.length + 1) + '">'
        + esc(group[0]) + '</th></tr>');
      group[1].forEach(function (key) {
        if (keyIndex[key] === undefined) return;
        html.push('<tr><th class="row-head">' + esc(keyIndex[key + '__label'] || key) + '</th>');
        cars.forEach(function (car) {
          var v = val(car, key);
          html.push('<td' + (v ? '' : ' class="missing"') + '>' + (v ? esc(v) : '—') + '</td>');
        });
        html.push('</tr>');
      });
    });
    html.push('</tbody></table>');
    box.innerHTML = html.join('');
  }

  function setOptions(select, options, placeholder) {
    select.innerHTML = '<option value="">' + esc(placeholder) + '</option>' + options.map(function (o) {
      return '<option value="' + esc(o.value) + '">' + esc(o.text) + '</option>';
    }).join('');
    select.disabled = !options.length;
    select.value = '';
  }

  function refreshSeries() {
    var brandSel = document.getElementById('cmp-brand');
    var seriesSel = document.getElementById('cmp-series');
    var modelSel = document.getElementById('cmp-model');
    var addBtn = document.getElementById('cmp-add-selected');
    var brand = brandSel.value;
    var seriesMap = {};
    state.cars.forEach(function (car) {
      if (brand && val(car, 'brand') === brand) {
        var s = val(car, 'series') || val(car, 'model');
        if (s) seriesMap[s] = true;
      }
    });
    var series = Object.keys(seriesMap).sort(collator.compare);
    setOptions(seriesSel, series.map(function (s) { return { value: s, text: s }; }),
      brand ? '请选择车系' : '请先选择品牌');
    setOptions(modelSel, [], '请先选择车系');
    if (addBtn) addBtn.disabled = true;
    updatePreview();
  }

  function refreshModels() {
    var brand = document.getElementById('cmp-brand').value;
    var series = document.getElementById('cmp-series').value;
    var modelSel = document.getElementById('cmp-model');
    var addBtn = document.getElementById('cmp-add-selected');
    var options = [];
    state.cars.forEach(function (car, idx) {
      if (val(car, 'brand') !== brand) return;
      var s = val(car, 'series') || val(car, 'model');
      if (s !== series) return;
      options.push({ value: String(idx), text: modelLabel(car) });
    });
    options.sort(function (a, b) { return collator.compare(a.text, b.text); });
    setOptions(modelSel, options, series ? '请选择车型全称' : '请先选择车系');
    if (addBtn) addBtn.disabled = true;
    updatePreview();
  }

  function updatePreview() {
    var box = document.getElementById('cmp-preview');
    if (!box) return;
    var brand = document.getElementById('cmp-brand').value;
    var series = document.getElementById('cmp-series').value;
    var modelSel = document.getElementById('cmp-model');
    var chosen = modelSel.value !== '' ? state.cars[Number(modelSel.value)] : null;
    if (!brand) { box.textContent = '请依次完成三级选择。'; return; }
    if (!series) { box.textContent = '品牌：' + brand + ' · 请继续选择车系。'; return; }
    if (!chosen) { box.textContent = '品牌：' + brand + ' · 车系：' + series + ' · 请继续选择车型全称。'; return; }
    box.textContent = '已选择：' + label(chosen) + '（' + (val(chosen, 'release_date') || '发布时间未知') + '）';
  }

  function rebuildModalBrands(query) {
    var brandSel = document.getElementById('cmp-brand');
    if (!brandSel) return;
    var current = brandSel.value;
    var q = (query || '').trim().toLowerCase();
    var list = state.brandChoices.filter(function (brand) {
      return !q || brand.toLowerCase().indexOf(q) >= 0;
    }).sort(collator.compare);
    if (current && list.indexOf(current) < 0) current = '';
    setOptions(brandSel, list.map(function (b) { return { value: b, text: b }; }), '请选择品牌');
    brandSel.value = current;
    brandSel.disabled = !list.length;
  }

  function openModal() {
    var modal = document.getElementById('cmp-modal');
    if (!modal) return;
    var brands = {};
    state.cars.forEach(function (car) {
      var b = val(car, 'brand');
      if (b) brands[b] = true;
    });
    state.brandChoices = Object.keys(brands);
    var query = document.getElementById('cmp-brand-q');
    if (query) query.value = '';
    rebuildModalBrands('');
    setOptions(document.getElementById('cmp-series'), [], '请先选择品牌');
    setOptions(document.getElementById('cmp-model'), [], '请先选择车系');
    document.getElementById('cmp-add-selected').disabled = true;
    updatePreview();
    modal.hidden = false;
    document.body.classList.add('modal-open');
    (query || document.getElementById('cmp-brand')).focus();
  }

  function closeModal() {
    var modal = document.getElementById('cmp-modal');
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove('modal-open');
  }

  function addSelected() {
    var sel = document.getElementById('cmp-model');
    if (sel.value === '') return;
    var car = state.cars[Number(sel.value)];
    var id = val(car, 'id');
    if (state.selected.indexOf(id) >= 0) return;
    if (state.selected.length >= MAX_CARS) {
      alert('最多同时对比 ' + MAX_CARS + ' 款车型');
      return;
    }
    state.selected.push(id);
    renderChips();
    // 留在弹窗内，便于继续按 品牌→车系→车型 添加下一款
    sel.value = '';
    document.getElementById('cmp-add-selected').disabled = true;
    updatePreview();
  }

  function init(data) {
    state.fields = data.fields || [];
    state.groups = data.groups || [];
    state.cars = data.cars || [];
    state.fields.forEach(function (pair, i) {
      keyIndex[pair[0]] = i;
      keyIndex[pair[0] + '__label'] = pair[1];
    });
    state.cars.forEach(function (car) { state.byId[val(car, 'id')] = car; });

    var brandSel = document.getElementById('cmp-brand');
    var brandQuery = document.getElementById('cmp-brand-q');
    var seriesSel = document.getElementById('cmp-series');
    var modelSel = document.getElementById('cmp-model');
    if (brandQuery) brandQuery.addEventListener('input', function () {
      rebuildModalBrands(brandQuery.value);
    });
    if (brandSel) brandSel.addEventListener('change', refreshSeries);
    if (seriesSel) seriesSel.addEventListener('change', refreshModels);
    if (modelSel) modelSel.addEventListener('change', function () {
      document.getElementById('cmp-add-selected').disabled = (modelSel.value === '');
      updatePreview();
    });

    var add = document.getElementById('cmp-add');
    if (add) add.addEventListener('click', openModal);
    var close = document.getElementById('cmp-modal-close');
    if (close) close.addEventListener('click', closeModal);
    var addSelectedBtn = document.getElementById('cmp-add-selected');
    if (addSelectedBtn) addSelectedBtn.addEventListener('click', addSelected);
    var confirm = document.getElementById('cmp-confirm');
    if (confirm) confirm.addEventListener('click', function () {
      if (state.selected.length < 2) {
        alert('请至少选择 2 款车型后再确认对比');
        return;
      }
      state.committed = state.selected.slice();
      renderTable();
      writeUrl();
      closeModal();
      var table = document.getElementById('compare-table');
      if (table) table.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    var clear = document.getElementById('cmp-clear');
    if (clear) clear.addEventListener('click', function () {
      state.selected = [];
      state.committed = [];
      renderChips();
      renderTable();
      writeUrl();
    });
    var modal = document.getElementById('cmp-modal');
    if (modal) modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeModal();
    });

    var ids = (params.get('ids') || '').split(',').filter(function (id) {
      return id && state.byId[id];
    });
    state.selected = Array.from(new Set(ids)).slice(0, MAX_CARS);
    state.committed = state.selected.slice();
    renderChips();
    renderTable();
  }

  fetch('/data/compare.json')
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(init)
    .catch(function () {
      var box = document.getElementById('cmp-selected');
      if (box) box.textContent = '对比数据加载失败，请稍后刷新重试。';
    });
})();
