/* app.js – loads the data files, renders every section from them, wires navigation, filters, search, downloads and the lightbox. */
(function () {
  'use strict';
  const GIS = (window.GIS = window.GIS || {});
  GIS.errors = [];
  window.addEventListener('error', (e) => GIS.errors.push(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => GIS.errors.push('promise: ' + String(e.reason)));

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const BADGE = { report: ['REPORT', 'b-report'], calculated: ['CALCULATED', 'b-calc'], metadata_csv: ['METADATA CSV', 'b-meta'], analyst: ['ANALYST NOTE', 'b-ana'], unavailable: ['UNAVAILABLE', 'b-na'] };
  let D = null; const rendered = {};

  const badge = (p) => { const b = BADGE[p] || BADGE.report; const t = D && D.report.provenance[p] ? ` title="${esc(D.report.provenance[p])}"` : ''; return `<span class="badge ${b[1]}"${t}>${b[0]}</span>`; };
  const n0 = (v) => Number(v).toLocaleString('en-US');

  // ------------------------------------------------------------------ data loading
  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('cannot load ' + src)); document.head.appendChild(s); }); }
  async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' → HTTP ' + r.status); return r.json(); }
  async function loadData() {
    try {
      const [report, geojson, grid, spectral] = await Promise.all([getJSON('data/report_data.json'), getJSON('data/spatial_data.geojson'), getJSON('data/raster_grid.json'), getJSON('data/spectral_data.json')]);
      const r = await fetch('data/statistics.csv'); if (!r.ok) throw new Error('statistics.csv → HTTP ' + r.status);
      return { report, geojson, grid, spectral, statisticsCsv: await r.text(), via: 'fetch (http)' };
    } catch (err) {
      // opened from file:// – browsers block fetch there, so use the generated copy of the same data files
      await loadScript('data/data_bundle.js');
      const b = window.DASHBOARD_DATA; if (!b) throw err;
      return { report: b.report, geojson: b.geojson, grid: b.grid, spectral: b.spectral, statisticsCsv: b.statistics_csv, via: 'data_bundle.js (file://)' };
    }
  }
  function parseCsv(text) {
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (c !== '\r') cur += c;
    }
    if (cur.length || row.length) { row.push(cur); rows.push(row); }
    const head = rows.shift(); return rows.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
  }
  const toCsv = (rows, cols) => [cols.join(',')].concat(rows.map((r) => cols.map((c) => { const v = String(r[c] ?? ''); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','))).join('\n') + '\n';
  function download(name, text, mime) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime || 'text/csv' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }

  function table(el, cols, rows, opt) {
    opt = opt || {};
    el.innerHTML = '<thead><tr>' + cols.map((c) => `<th class="${c.num ? 'num' : ''}">${esc(c.label)}</th>`).join('') + '</tr></thead><tbody>' +
      rows.map((r) => `<tr class="${opt.rowClass ? opt.rowClass(r) : ''}">` + cols.map((c) => `<td class="${c.num ? 'num' : ''}">${c.html ? c.html(r) : esc(r[c.key] ?? '')}</td>`).join('') + '</tr>').join('') + '</tbody>';
  }

  // ------------------------------------------------------------------ A. overview
  function renderOverview() {
    const R = D.report, m = R.meta, o = R.overview;
    $('#heroTitle').textContent = m.title; $('#heroSub').textContent = m.subtitle; $('#heroDoc').textContent = m.document_title;
    $('#heroMeta').innerHTML = [m.author, m.programme, m.institute, 'Submitted to ' + m.submitted_to].map((t) => `<span class="pill">${esc(t)}</span>`).join('');
    $('#kpiGrid').innerHTML = o.kpis.map((k) => `<div class="kpi ${k.accent}" data-search><div class="lbl">${esc(k.label)}</div><div class="val">${esc(k.value)}</div><div class="sub">${esc(k.sub)}</div>${badge(k.p)}</div>`).join('');
    $('#descText').innerHTML = o.description.map((p) => `<p>${esc(p)}</p>`).join('') + badge('report');
    $('#studyFacts').innerHTML = o.study_area.map((f) => `<dt>${esc(f.k)}</dt><dd>${esc(f.v)} ${badge(f.p)}</dd>`).join('');
    $('#objectives').innerHTML = o.objectives.map((x) => `<li>${esc(x.text)} ${badge(x.p)}</li>`).join('');
    const f1 = R.figures.find((f) => f.id === 'fig1'); $('#fig1img').src = f1.file; $('#fig1cap').innerHTML = esc(f1.caption) + ' ' + badge(f1.p);
    const tags = ['All'].concat(Array.from(new Set(o.findings.map((f) => f.tag))));
    $('#findingChips').innerHTML = tags.map((t, i) => `<button class="chip${i ? '' : ' active'}" data-tag="${t}">${t}</button>`).join('');
    $('#findings').innerHTML = o.findings.map((f) => `<article class="card finding" data-search data-tag="${f.tag}"><div class="card-head"><h3>${esc(f.title)}</h3>${badge(f.p)}</div><p><span class="pill">${esc(f.tag)}</span></p><p class="prose">${esc(f.text)}</p></article>`).join('');
    $$('#findingChips .chip').forEach((c) => c.addEventListener('click', () => {
      $$('#findingChips .chip').forEach((x) => x.classList.toggle('active', x === c));
      $$('#findings .finding').forEach((card) => card.classList.toggle('f-chip', c.dataset.tag !== 'All' && card.dataset.tag !== c.dataset.tag)); runSearch();
    }));
  }

  // ------------------------------------------------------------------ C. methodology
  function renderMethodology() {
    const M = D.report.methodology;
    $('#sensorCards').innerHTML = M.sensor_cards.map((c) => `<div class="info-card" data-search><div class="k">${esc(c.k)}</div><div class="v">${esc(c.v)}</div>${badge(c.p)}</div>`).join('');
    $('#workflow').innerHTML = M.workflow.map((s) => `<li data-search><h4>${esc(s.title)}</h4><p>${esc(s.text)}</p>${badge(s.p)}</li>`).join('');
    $('#formulas').innerHTML = M.formulas.map((f) => `<div class="formula"><span class="idx">${esc(f.index)}</span>${badge(f.p)}<code>${esc(f.formula)}</code><p>${esc(f.detail)}</p></div>`).join('');
    table($('#bandRefTable'), [{ key: 'index', label: 'Index' }, { key: 'band', label: 'Band' }, { key: 'wavelength_nm', label: 'λ centre (nm)', num: true, html: (r) => r.wavelength_nm.toFixed(2) },
      { key: 'fwhm_nm', label: 'FWHM (nm)', num: true, html: (r) => r.fwhm_nm.toFixed(2) }, { key: 'region', label: 'Region' }, { key: 'scale', label: 'Scale' }, { key: 'role', label: 'Role' }], M.band_table);
    $('#qaMethods').innerHTML = M.qa_methods.map((t) => `<li>${esc(t)} ${badge('report')}</li>`).join('');
    table($('#scenesTable'), [{ key: 'date', label: 'Date (UTC)' }, { key: 'scene_id', label: 'Scene ID' }, { key: 'product_type', label: 'Product' },
      { key: 'sun_elevation_deg', label: 'Sun elev. (°)', num: true }, { key: 'look_angle_deg', label: 'Look (°)', num: true }], M.scenes);
  }

  // ------------------------------------------------------------------ D. results
  function renderResults() {
    const R = D.report, res = R.results, C = GIS.charts;
    C.stats(R); C.range(R); C.corr(R); C.compare(R); updateIndexCharts();
    const t5 = $('#t5Table'); table(t5, [{ key: 'check', label: 'Check' }, { key: 'NDRE', label: 'NDRE', num: true }, { key: 'MSI', label: 'MSI', num: true }], res.table5);
    const rows = res.table6_labels.map(([k, label, unit]) => ({ label: label + (unit ? ` (${unit})` : ''), NDRE: res.table6.NDRE[k], MSI: res.table6.MSI[k], k }));
    const fmtVal = (k, v) => (['valid_pixel_count', 'masked_pixel_count'].includes(k) ? n0(v) : k === 'valid_area_ha' ? Number(v).toLocaleString('en-US', { minimumFractionDigits: 1 }) : k === 'valid_area_km2' ? Number(v).toFixed(2) : k === 'mean_pixel_area_m2' ? Number(v).toFixed(1) : Number(v).toFixed(4));
    table($('#t6Table'), [{ key: 'label', label: 'Statistic' }, { key: 'NDRE', label: 'NDRE', num: true, html: (r) => fmtVal(r.k, r.NDRE) }, { key: 'MSI', label: 'MSI', num: true, html: (r) => fmtVal(r.k, r.MSI) }], rows);
    $('#dataNotes').innerHTML = res.data_notes.map((n) => `<li>${badge(n.p)} ${esc(n.text)}</li>`).join('');
    // provenance chips
    $('#provChips').innerHTML = [['all', 'All'], ['report', 'Reported'], ['calculated', 'Calculated']].map(([v, l], i) => `<button class="chip${i ? '' : ' active'}" data-prov="${v}">${l}</button>`).join('');
    $$('#provChips .chip').forEach((c) => c.addEventListener('click', () => {
      $$('#provChips .chip').forEach((x) => x.classList.toggle('active', x === c));
      $$('#view-results [data-prov]').forEach((card) => { if (card.classList.contains('chip')) return; card.classList.toggle('f-prov', c.dataset.prov !== 'all' && card.dataset.prov !== c.dataset.prov); }); runSearch();
    }));
    $('#indexSelect').addEventListener('change', updateIndexCharts);
    // statistics.csv table
    GIS.stats = parseCsv(D.statisticsCsv); renderStatTable();
    ['statProv', 'statIdx', 'statSearch'].forEach((id) => $('#' + id).addEventListener('input', renderStatTable));
    $('#dlStats').addEventListener('click', () => download('statistics_filtered.csv', toCsv(GIS.statsView, ['section', 'index', 'statistic', 'value', 'unit', 'provenance'])));
    $$('[data-dl-chart]').forEach((b) => b.addEventListener('click', () => C.downloadChart(b.dataset.dlChart)));
  }
  function updateIndexCharts() {
    const idx = $('#indexSelect').value, C = GIS.charts, R = D.report, cl = R.results.calculated.classes[idx];
    C.hist(R, idx); C.cdf(R, idx); C.share(R, idx); C.area(R, idx);
    $('#histTitle').textContent = `${idx} histogram`; $('#cdfTitle').textContent = `${idx} cumulative distribution`; $('#shareTitle').textContent = `${idx} class share`; $('#areaTitle').textContent = `${idx} class area`; $('#classTblTitle').textContent = `${idx} class-wise statistics`;
    table($('#classTable'), [{ key: 'class', label: 'Class' }, { key: 'label', label: 'Range (report legend)', html: (r) => `<span class="swatch" style="background:${r.color}"></span>${esc(r.label)}` },
      { key: 'pixels', label: 'Pixels', num: true, html: (r) => `≈ ${n0(r.pixels)}` }, { key: 'share_pct', label: 'Share (%)', num: true }, { key: 'area_km2', label: 'Area (km²)', num: true, html: (r) => r.area_km2.toFixed(3) }, { key: 'mean', label: 'Mean', num: true, html: (r) => r.mean.toFixed(4) }], cl);
    const maxu = Math.max(...cl.map((c) => c.pixels_uncertainty));
    $('#classNote').textContent = `Calculated from the supplied raster using the class ranges printed on the report ${idx} map. Legend values are rounded to 3 decimals, so pixel counts are approximate (up to ±${n0(maxu)} pixels for a class). Areas use ellipsoidal pixel areas.`;
  }
  function renderStatTable() {
    const prov = $('#statProv').value, idx = $('#statIdx').value, q = $('#statSearch').value.trim().toLowerCase();
    GIS.statsView = GIS.stats.filter((r) => (!prov || r.provenance === prov) && (!idx || r.index === idx) && (!q || Object.values(r).join(' ').toLowerCase().includes(q)));
    table($('#statTable'), [{ key: 'section', label: 'Section' }, { key: 'index', label: 'Index' }, { key: 'statistic', label: 'Statistic' }, { key: 'value', label: 'Value', num: true }, { key: 'unit', label: 'Unit' }, { key: 'provenance', label: 'Source', html: (r) => badge(r.provenance) }], GIS.statsView);
    $('#statCount').textContent = `${GIS.statsView.length} of ${GIS.stats.length} rows shown`;
  }

  // ------------------------------------------------------------------ E. spectral
  function renderSpectral() {
    const R = D.report, S = R.spectral, sp = D.spectral;
    $('#spectralNotes').innerHTML = '<ul class="note-list">' + S.notes.map((n) => `<li data-search>${badge(n.p)} ${esc(n.text)}</li>`).join('') + '</ul>';
    drawSpectrum(); drawClasses(); GIS.charts.density($('#plotDensity'), R);
    $('#densityCap').textContent = `Pearson r between NDRE and MSI = ${R.results.calculated.corr.ndre_vs_msi} (calculated; not reported in the PDF). 40 × 40 bins over all valid pixels.`;
    ['spRegion', 'spRibbon', 'spKey', 'spFeat'].forEach((id) => $('#' + id).addEventListener('input', drawSpectrum));
    $('#spClassIdx').addEventListener('input', drawClasses);
    // band table
    const keyBands = new Set(S.key_bands.map((k) => k.band));
    const draw = () => {
      const reg = $('#bandRegion').value, q = $('#bandSearch').value.trim().toLowerCase();
      GIS.bandsView = sp.bands.filter((b) => (!reg || b.region === reg) && (!q || `${b.band} ${b.wavelength_nm} ${b.region}`.toLowerCase().includes(q)));
      table($('#bandTable'), [{ key: 'band', label: 'Band', html: (b) => esc(b.band) + (keyBands.has(b.band) ? ' <span class="badge b-meta">INDEX BAND</span>' : '') }, { key: 'region', label: 'Region' },
        { key: 'wavelength_nm', label: 'λ (nm)', num: true, html: (b) => b.wavelength_nm.toFixed(2) + (b.wavelength_exact ? '' : '*') }, { key: 'scale_divisor', label: 'Scale ÷', num: true },
        { key: 'median', label: 'Median', num: true, html: (b) => b.median.toFixed(3) }, { key: 'p10', label: 'P10', num: true, html: (b) => b.p10.toFixed(3) }, { key: 'p90', label: 'P90', num: true, html: (b) => b.p90.toFixed(3) }],
        GIS.bandsView, { rowClass: (b) => (keyBands.has(b.band) ? 'key' : '') });
      $('#bandCount').textContent = `${GIS.bandsView.length} of ${sp.bands.length} bands shown. Radiance in W m⁻² sr⁻¹ µm⁻¹. * wavelength from a linear fit to catalogue values (exact for the index and feature bands).`;
    };
    draw(); ['bandRegion', 'bandSearch'].forEach((id) => $('#' + id).addEventListener('input', draw));
    $('#dlBands').addEventListener('click', () => download('band_radiance_statistics.csv', toCsv(GIS.bandsView, ['band', 'region', 'wavelength_nm', 'wavelength_exact', 'scale_divisor', 'median', 'p10', 'p90'])));
    // index cards
    const T6 = R.results.table6, L = R.results.legends, leg = (k) => L[k].lower.map((lo, i) => `<div class="row"><span class="swatch" style="background:${L[k].colors[i]}"></span>${lo.toFixed(3)} – ${L[k].upper[i].toFixed(3)}</div>`).join('');
    const mf = (k) => R.methodology.formulas.find((f) => f.index === k);
    const ic = (k, extra) => `<article class="card" data-search><div class="card-head"><h3>${k}</h3>${badge(mf(k).p)}</div><code class="code">${esc(mf(k).formula)}</code>${extra}</article>`;
    $('#indexCards').innerHTML = ic('NDRE', `<p class="small">Range ${T6.NDRE.min.toFixed(4)}–${T6.NDRE.max.toFixed(4)}; median ${T6.NDRE.median.toFixed(4)}; mean ${T6.NDRE.mean.toFixed(4)} ${badge('report')}</p><p class="small prose">${esc(R.results.map_notes.NDRE)}</p><div class="legend-list">${leg('NDRE')}</div>`)
      + ic('MSI', `<p class="small">Range ${T6.MSI.min.toFixed(4)}–${T6.MSI.max.toFixed(4)}; median ${T6.MSI.median.toFixed(4)}; mean ${T6.MSI.mean.toFixed(4)} ${badge('report')}</p><p class="small prose">${esc(R.results.map_notes.MSI)}</p><div class="legend-list">${leg('MSI')}</div>`)
      + ic('NDWI', `<p class="small">Legend range ${L.NDWI.lower[0].toFixed(3)}–${L.NDWI.upper[4].toFixed(3)} ${badge('report')}</p><p class="small prose">${esc(R.results.map_notes.NDWI)}</p><div class="legend-list">${leg('NDWI')}</div><p class="small">Statistics, histogram and rasters for NDWI: ${badge('unavailable')}</p>`);
    $('#unavailCards').innerHTML = S.unavailable.map((u) => `<article class="card" data-search><div class="card-head"><h3>${esc(u.title)}</h3>${badge('unavailable')}</div><p class="muted">${esc(u.text)}</p></article>`).join('');
    $('#figGallery').innerHTML = R.figures.map((f) => `<article class="card" data-search><figure class="fig"><img src="${f.file}" alt="${esc(f.title)}" data-lightbox><figcaption>${esc(f.caption)} ${badge(f.p)}</figcaption></figure></article>`).join('');
  }
  function drawSpectrum() { GIS.charts.spectrum($('#plotSpectrum'), D.spectral, D.report, { region: $('#spRegion').value, ribbon: $('#spRibbon').checked, key: $('#spKey').checked, feat: $('#spFeat').checked }); }
  function drawClasses() { GIS.charts.classSpectra($('#plotClasses'), D.spectral, $('#spClassIdx').value, D.report); }

  // ------------------------------------------------------------------ B. map section content
  function renderMapSection() {
    const R = D.report, o = R.overview;
    $('#mapFacts').innerHTML = o.study_area.slice(0, 4).map((f) => `<dt>${esc(f.k)}</dt><dd>${esc(f.v)}</dd>`).join('');
    $('#layoutTabs').innerHTML = R.layouts.map((l, i) => `<button class="chip${i ? '' : ' active'}" data-layout="${l.id}" role="tab">${l.id.toUpperCase()}</button>`).join('');
    const show = (id) => {
      const l = R.layouts.find((x) => x.id === id), L = R.results.legends[id.toUpperCase()];
      $$('#layoutTabs .chip').forEach((c) => c.classList.toggle('active', c.dataset.layout === id));
      const img = $('#layoutImg'); img.src = l.file; img.alt = l.title; $('#layoutCap').innerHTML = esc(l.caption) + ' ' + badge(l.p);
      $('#layoutTitle').textContent = l.title; $('#layoutNote').textContent = l.note;
      $('#layoutLegend').innerHTML = `<h4>Legend ranges (report)</h4>` + L.lower.map((lo, i) => `<div><span class="swatch" style="background:${L.colors[i]}"></span>${lo.toFixed(3)} – ${L.upper[i].toFixed(3)}</div>`).join('');
      $('#layoutText').textContent = R.results.map_notes[id.toUpperCase()];
    };
    $$('#layoutTabs .chip').forEach((c) => c.addEventListener('click', () => show(c.dataset.layout))); show('ndre');
  }

  // ------------------------------------------------------------------ F. conclusion
  function renderConclusion() {
    const C = D.report.conclusion;
    $('#concMain').innerHTML = C.main.map((p) => `<p>${esc(p)}</p>`).join('') + badge('report');
    const li = (x) => `<li>${badge(x.p)} ${esc(x.text)}</li>`;
    $('#concImpl').innerHTML = C.implications.map(li).join(''); $('#concLimits').innerHTML = C.limitations.map(li).join(''); $('#concRecs').innerHTML = C.recommendations.map(li).join('');
  }

  // ------------------------------------------------------------------ navigation, search, lightbox
  const VIEWS = ['overview', 'map', 'methodology', 'results', 'spectral', 'conclusion'];
  function show(view) {
    if (!VIEWS.includes(view)) view = 'overview';
    VIEWS.forEach((v) => $('#view-' + v).classList.toggle('active', v === view));
    $$('.nav-link').forEach((a) => a.classList.toggle('active', a.dataset.view === view));
    $('#crumb').textContent = $('#view-' + view).dataset.title; document.title = $('#view-' + view).dataset.title + ' – Hyperion NDRE & MSI Dashboard';
    $('#globalSearch').value = ''; runSearch(); $('#sidebar').classList.remove('open'); window.scrollTo(0, 0);
    if (view === 'map') setTimeout(() => GIS.map.invalidate(), 60);
    if (view === 'results') setTimeout(() => Object.values(GIS.charts.registry).forEach((c) => c.resize()), 60);
    if (view === 'spectral') setTimeout(() => { GIS.charts.resizeAll(); }, 80);
    GIS.state = { view };
  }
  function runSearch() {
    const q = $('#globalSearch').value.trim().toLowerCase(), act = $('.view.active'); if (!act) return;
    const items = $$('[data-search]', act); let shown = 0;
    items.forEach((el) => { const hit = !q || el.textContent.toLowerCase().includes(q); el.classList.toggle('f-search', !hit); });
    items.forEach((el) => { if (!el.classList.contains('f-search') && !el.classList.contains('f-prov') && !el.classList.contains('f-chip')) shown++; });
    $('#searchCount').textContent = q ? `${shown} of ${items.length}` : '';
  }
  function setupLightbox() {
    const lb = $('#lightbox'), img = $('img', lb), cap = $('p', lb);
    document.addEventListener('click', (e) => { const t = e.target.closest('img[data-lightbox]'); if (!t) return; img.src = t.src; img.alt = t.alt; cap.textContent = t.alt; lb.hidden = false; });
    lb.addEventListener('click', (e) => { if (e.target === lb || e.target.classList.contains('lb-close')) lb.hidden = true; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') lb.hidden = true; });
  }

  async function start() {
    try {
      D = await loadData(); GIS.data = D;
      $('#loadVia').textContent = D.via; const st = $('#loadState'); st.textContent = 'data loaded'; st.classList.add('ok');
      $('#footMeta').textContent = `${D.report.meta.title} · ${D.report.meta.author} · ${D.report.meta.institute}`;
      renderOverview(); renderMethodology(); renderMapSection(); renderResults(); renderSpectral(); renderConclusion(); GIS.map.init(D);
      setupLightbox();
      $('#menuBtn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
      $('#globalSearch').addEventListener('input', runSearch);
      window.addEventListener('hashchange', () => show(location.hash.slice(1)));
      show(location.hash.slice(1) || 'overview');
      document.body.dataset.ready = 'true';
    } catch (err) {
      GIS.errors.push(String(err)); const f = $('#fatal'); f.hidden = false;
      f.innerHTML = `<b>The dashboard could not load its data.</b><br>${esc(err.message || err)}<br>Open the folder through a local server (<code>python -m http.server 8000</code>) or check that the <code>data/</code> folder is next to index.html.`;
      const st = $('#loadState'); st.textContent = 'load failed'; st.classList.add('err'); document.body.dataset.ready = 'error';
    }
  }
  GIS.show = show; GIS.runSearch = runSearch;
  document.addEventListener('DOMContentLoaded', start);
})();
