/* charts.js – Chart.js statistical charts and Plotly spectral plots. All values come from the data files (no numbers are typed here). */
(function () {
  'use strict';
  const GIS = (window.GIS = window.GIS || {});
  const COL = { cyan: '#22d3ee', blue: '#4f8cff', purple: '#a78bfa', green: '#34d399', amber: '#fbbf24', text: '#b9c6e4', grid: 'rgba(143,160,200,0.14)' };
  const IDX = { NDRE: COL.green, MSI: COL.purple };
  const registry = {};

  if (window.Chart) {
    Chart.defaults.color = '#9fb0cc';
    Chart.defaults.font.family = '"Inter","Segoe UI",system-ui,sans-serif';
    Chart.defaults.borderColor = COL.grid;
    Chart.defaults.maintainAspectRatio = false;
    Chart.defaults.plugins.legend.labels.boxWidth = 12;
  }
  const f4 = (v) => Number(v).toFixed(4);
  const f3 = (v) => Number(v).toFixed(3);

  // draws vertical reference lines on bar charts whose x axis is a category axis of histogram bins
  const verticalLines = {
    id: 'verticalLines',
    afterDatasetsDraw(chart, _a, opts) {
      if (!opts || !opts.lines) return;
      const { ctx, chartArea, scales } = chart; const x = scales.x;
      opts.lines.forEach((l) => {
        const px = x.getPixelForValue(l.pos);
        if (!isFinite(px) || px < chartArea.left || px > chartArea.right) return;
        ctx.save(); ctx.strokeStyle = l.color || '#fff'; ctx.lineWidth = 1.5; ctx.setLineDash(l.dash || []);
        ctx.beginPath(); ctx.moveTo(px, chartArea.top); ctx.lineTo(px, chartArea.bottom); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = l.color || '#fff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left'; ctx.fillText(l.label, px + 4, chartArea.top + 12 + (l.row || 0) * 13); ctx.restore();
      });
    }
  };
  if (window.Chart) Chart.register(verticalLines);

  function make(id, cfg) {
    if (registry[id]) registry[id].destroy();
    const cv = document.getElementById(id);
    if (!cv || !window.Chart) return null;
    registry[id] = new Chart(cv, cfg);
    return registry[id];
  }
  const scaleOpts = (title, extra) => Object.assign({ grid: { color: COL.grid }, ticks: { color: '#9fb0cc' }, title: title ? { display: true, text: title, color: '#9fb0cc' } : { display: false } }, extra || {});

  // ---- Table 6 comparison (report values)
  function stats(report) {
    const t = report.results.table6;
    const keys = [['min', 'Minimum'], ['p02', '2nd pct'], ['median', 'Median'], ['mean', 'Mean'], ['p98', '98th pct'], ['max', 'Maximum']];
    return make('chStats', { type: 'bar',
      data: { labels: keys.map((k) => k[1]), datasets: ['NDRE', 'MSI'].map((i) => ({ label: i, data: keys.map((k) => t[i][k[0]]), backgroundColor: IDX[i], borderRadius: 4 })) },
      options: { scales: { x: scaleOpts(), y: scaleOpts('Index value (unitless)', { beginAtZero: true }) },
        plugins: { tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${f4(c.parsed.y)}` } } } } });
  }

  // ---- value range per index (floating bars)
  function range(report) {
    const t = report.results.table6;
    return make('chRange', { type: 'bar',
      data: { labels: ['NDRE', 'MSI'], datasets: [
        { label: 'Minimum to maximum', data: ['NDRE', 'MSI'].map((i) => [t[i].min, t[i].max]), backgroundColor: 'rgba(143,160,200,0.30)', barPercentage: 0.9, grouped: false, order: 2 },
        { label: '2nd to 98th percentile', data: ['NDRE', 'MSI'].map((i) => [t[i].p02, t[i].p98]), backgroundColor: ['rgba(52,211,153,0.9)', 'rgba(167,139,250,0.9)'], barPercentage: 0.45, grouped: false, order: 1 }] },
      options: { indexAxis: 'y', scales: { x: scaleOpts('Index value (unitless)', { beginAtZero: true }), y: scaleOpts() },
        plugins: { tooltip: { callbacks: {
          label: (c) => `${c.dataset.label}: ${f4(c.raw[0])} to ${f4(c.raw[1])}`,
          afterBody: (items) => { const i = items[0].label; return [`Median ${f4(t[i].median)}`, `Mean ${f4(t[i].mean)}`]; } } } } } });
  }

  // ---- correlation (report Table 5)
  function corr(report) {
    const r = report.results.corr_report;
    return make('chCorr', { type: 'bar',
      data: { labels: ['NDRE', 'MSI'], datasets: [{ label: 'Pearson r with mean visible radiance', data: [r.NDRE, r.MSI], backgroundColor: [IDX.NDRE, IDX.MSI], borderRadius: 4 }] },
      options: { indexAxis: 'y', scales: { x: scaleOpts('Pearson r', { min: -1, max: 1 }), y: scaleOpts() }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `r = ${f3(c.parsed.x)}` } } } } });
  }

  // ---- histogram of an index (calculated)
  function hist(report, idx) {
    const h = report.results.calculated.hist[idx]; const t = report.results.table6[idx];
    const e = h.edges, n = h.counts.length, w = (e[n] - e[0]) / n;
    const pos = (v) => (v - e[0]) / w - 0.5;
    return make('chHist', { type: 'bar',
      data: { labels: h.counts.map((_, i) => f3((e[i] + e[i + 1]) / 2)), datasets: [{ label: `${idx} pixels per bin`, data: h.counts, backgroundColor: IDX[idx], barPercentage: 1, categoryPercentage: 1 }] },
      options: { scales: { x: scaleOpts(`${idx} (unitless)`, { ticks: { maxTicksLimit: 10, color: '#9fb0cc' } }), y: scaleOpts('Pixels', { beginAtZero: true }) },
        plugins: { legend: { display: false }, tooltip: { callbacks: { title: (it) => `${idx} ${e[it[0].dataIndex].toFixed(4)} to ${e[it[0].dataIndex + 1].toFixed(4)}`, label: (c) => `${c.parsed.y.toLocaleString()} pixels` } },
          verticalLines: { lines: [
            { pos: pos(t.p02), color: COL.amber, dash: [4, 4], label: 'P2 ' + f4(t.p02), row: 0 },
            { pos: pos(t.median), color: '#ffffff', label: 'median ' + f4(t.median), row: 1 },
            { pos: pos(t.p98), color: COL.amber, dash: [4, 4], label: 'P98 ' + f4(t.p98), row: 0 }] } } } });
  }

  // ---- cumulative distribution (line, calculated from the histogram)
  function cdf(report, idx) {
    const h = report.results.calculated.hist[idx]; const total = h.counts.reduce((a, b) => a + b, 0);
    let run = 0; const pts = h.counts.map((c, i) => { run += c; return { x: h.edges[i + 1], y: (100 * run) / total }; });
    return make('chCdf', { type: 'line',
      data: { datasets: [{ label: `${idx} cumulative share`, data: pts, borderColor: IDX[idx], backgroundColor: IDX[idx] + '33', fill: true, pointRadius: 0, tension: 0.25 }] },
      options: { parsing: false, scales: { x: scaleOpts(`${idx} (unitless)`, { type: 'linear' }), y: scaleOpts('Pixels at or below (%)', { min: 0, max: 100 }) },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.parsed.y.toFixed(1)}% of pixels ≤ ${f4(c.parsed.x)}` } } } } });
  }

  // ---- class share / area (calculated using the report legend ranges)
  function share(report, idx) {
    const cl = report.results.calculated.classes[idx];
    return make('chShare', { type: 'doughnut',
      data: { labels: cl.map((c) => c.label), datasets: [{ data: cl.map((c) => c.pixels), backgroundColor: cl.map((c) => c.color), borderColor: '#0a1328', borderWidth: 2 }] },
      options: { cutout: '58%', plugins: { legend: { position: 'right', labels: { boxWidth: 12, font: { size: 11 } } },
        tooltip: { callbacks: { label: (c) => `${c.label}: ${c.raw.toLocaleString()} px (${cl[c.dataIndex].share_pct}%)` } } } } });
  }
  function area(report, idx) {
    const cl = report.results.calculated.classes[idx];
    return make('chArea', { type: 'bar',
      data: { labels: cl.map((c) => 'C' + c.class), datasets: [{ label: 'Area (km²)', data: cl.map((c) => c.area_km2), backgroundColor: cl.map((c) => c.color), borderRadius: 4 }] },
      options: { scales: { x: scaleOpts(), y: scaleOpts('Area (km²)', { beginAtZero: true }) }, plugins: { legend: { display: false },
        tooltip: { callbacks: { title: (it) => cl[it[0].dataIndex].label, label: (c) => `${c.parsed.y.toFixed(3)} km² (ellipsoidal pixel areas)` } } } } });
  }
  function compare(report) {
    const c = report.results.calculated.classes;
    return make('chCompare', { type: 'bar',
      data: { labels: ['Class 1 (low)', 'Class 2', 'Class 3', 'Class 4', 'Class 5 (high)'], datasets: ['NDRE', 'MSI'].map((i) => ({ label: i, data: c[i].map((x) => x.share_pct), backgroundColor: IDX[i], borderRadius: 4 })) },
      options: { scales: { x: scaleOpts(), y: scaleOpts('Share of pixels (%)', { beginAtZero: true }) }, plugins: { tooltip: { callbacks: { label: (it) => `${it.dataset.label}: ${it.parsed.y}% (${c[it.dataset.label][it.dataIndex].label})` } } } } });
  }

  function downloadChart(id) {
    const ch = registry[id]; if (!ch) return;
    const src = ch.canvas, cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
    const g = cv.getContext('2d'); g.fillStyle = '#0a1328'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(src, 0, 0);
    const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = id + '.png'; document.body.appendChild(a); a.click(); a.remove();
  }

  // =========================================================== Plotly
  const cfg = { responsive: true, displaylogo: false, toImageButtonOptions: { format: 'png', scale: 2 } };
  const baseLayout = (xt, yt) => ({ paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: { color: COL.text, family: '"Inter","Segoe UI",sans-serif', size: 12 },
    margin: { l: 62, r: 22, t: 28, b: 52 }, xaxis: { title: { text: xt }, gridcolor: COL.grid, zerolinecolor: COL.grid }, yaxis: { title: { text: yt }, gridcolor: COL.grid, zerolinecolor: COL.grid },
    legend: { orientation: 'h', y: 1.14, x: 0 }, hoverlabel: { bgcolor: '#0f1a33', bordercolor: '#2a3e6e', font: { color: '#e8eefc' } } });

  function nearestBand(spec, nm) { return spec.bands.reduce((b, x) => (Math.abs(x.wavelength_nm - nm) < Math.abs(b.wavelength_nm - nm) ? x : b)); }

  function spectrum(div, spec, report, opt) {
    if (!window.Plotly) return;
    const regs = opt.region === 'all' ? ['VNIR', 'SWIR'] : [opt.region]; const traces = [];
    regs.forEach((reg) => {
      const b = spec.bands.filter((x) => x.region === reg).sort((a, c) => a.wavelength_nm - c.wavelength_nm); const x = b.map((v) => v.wavelength_nm);
      const col = reg === 'VNIR' ? COL.cyan : COL.amber, fill = reg === 'VNIR' ? 'rgba(34,211,238,0.16)' : 'rgba(251,191,36,0.16)';
      if (opt.ribbon) {
        traces.push({ x, y: b.map((v) => v.p90), mode: 'lines', line: { width: 0 }, hoverinfo: 'skip', showlegend: false });
        traces.push({ x, y: b.map((v) => v.p10), mode: 'lines', line: { width: 0 }, fill: 'tonexty', fillcolor: fill, hoverinfo: 'skip', name: reg + ' P10–P90' });
      }
      traces.push({ x, y: b.map((v) => v.median), mode: 'lines+markers', marker: { size: 3 }, line: { color: col, width: 2 }, name: reg + ' median (÷' + b[0].scale_divisor + ')',
        text: b.map((v) => v.band + (v.wavelength_exact ? '' : ' (λ approx.)') + `<br>P10 ${v.p10.toFixed(2)} · P90 ${v.p90.toFixed(2)}`),
        hovertemplate: '%{text}<br>%{x:.2f} nm<br>median %{y:.2f} W m⁻² sr⁻¹ µm⁻¹<extra>' + reg + '</extra>' });
    });
    const shapes = [], ann = [];
    if (opt.key) report.spectral.key_bands.forEach((k, i) => {
      if (opt.region !== 'all' && ((opt.region === 'VNIR') !== (k.nm < 1000))) return;
      shapes.push({ type: 'line', x0: k.nm, x1: k.nm, y0: 0, y1: 1, yref: 'paper', line: { color: 'rgba(255,255,255,0.45)', width: 1, dash: 'dot' } });
      ann.push({ x: k.nm, y: 1, yref: 'paper', text: `${k.band} (${k.index})`, textangle: -90, showarrow: false, xanchor: i % 2 ? 'left' : 'right', xshift: i % 2 ? 3 : -3, yanchor: 'top', font: { size: 10, color: '#e8eefc' } });
    });
    if (opt.feat) report.spectral.features.forEach((f) => {
      if (opt.region !== 'all' && ((opt.region === 'VNIR') !== (f.nm < 1000))) return;
      const b = nearestBand(spec, f.nm);
      ann.push({ x: b.wavelength_nm, y: b.median, text: f.label, showarrow: true, arrowhead: 2, arrowcolor: '#9fb0cc', ax: 0, ay: 46, font: { size: 10, color: '#cbd7f1' } });
    });
    const layout = Object.assign(baseLayout('Wavelength (nm)', 'Radiance (W m⁻² sr⁻¹ µm⁻¹)'), { shapes, annotations: ann });
    Plotly.react(div, traces, layout, cfg);
  }

  function classSpectra(div, spec, idx, report) {
    if (!window.Plotly) return;
    const order = spec.bands; const traces = [];
    spec.class_spectra[idx].forEach((c) => {
      ['VNIR', 'SWIR'].forEach((reg) => {
        const sel = order.map((b, i) => ({ b, v: c.median_radiance[i] })).filter((o) => o.b.region === reg && o.v !== null).sort((a, b) => a.b.wavelength_nm - b.b.wavelength_nm);
        traces.push({ x: sel.map((o) => o.b.wavelength_nm), y: sel.map((o) => o.v), mode: 'lines', line: { color: c.color, width: 2 }, legendgroup: 'c' + c.class, showlegend: reg === 'VNIR',
          name: `Class ${c.class} (${c.label}), n=${c.pixels.toLocaleString()}`, text: sel.map((o) => o.b.band),
          hovertemplate: `Class ${c.class} · %{text}<br>%{x:.2f} nm<br>%{y:.2f} W m⁻² sr⁻¹ µm⁻¹<extra>${reg}</extra>` });
      });
    });
    const layout = Object.assign(baseLayout('Wavelength (nm)', 'Median radiance (W m⁻² sr⁻¹ µm⁻¹)'), { legend: { orientation: 'h', y: 1.22, x: 0, font: { size: 10 } }, margin: { l: 62, r: 22, t: 60, b: 52 } });
    Plotly.react(div, traces, layout, cfg);
  }

  function density(div, report) {
    if (!window.Plotly) return;
    const h = report.results.calculated.hist2d; const mid = (e) => e.slice(0, -1).map((v, i) => (v + e[i + 1]) / 2);
    const x = mid(h.x_edges), y = mid(h.y_edges); const z = y.map((_, j) => x.map((__, i) => h.counts[i][j]));
    const layout = Object.assign(baseLayout('NDRE (unitless)', 'MSI (unitless radiance ratio)'), { margin: { l: 62, r: 10, t: 14, b: 52 } });
    Plotly.react(div, [{ type: 'heatmap', x, y, z, colorscale: 'Viridis', colorbar: { title: { text: 'pixels' }, thickness: 12, tickfont: { color: COL.text } }, hovertemplate: 'NDRE %{x:.3f}<br>MSI %{y:.3f}<br>%{z} pixels<extra></extra>' }], layout, cfg);
  }

  function resizeAll() { if (window.Plotly) document.querySelectorAll('.plot').forEach((d) => { try { Plotly.Plots.resize(d); } catch (e) { /* not drawn yet */ } }); }

  GIS.charts = { stats, range, corr, hist, cdf, share, area, compare, downloadChart, spectrum, classSpectra, density, resizeAll, registry };
})();
