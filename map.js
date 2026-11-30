/* map.js – Leaflet map: basemaps, raster overlays generated from the supplied GeoTIFF, GeoJSON layers, legend, pixel inspector. */
(function () {
  'use strict';
  const GIS = (window.GIS = window.GIS || {});
  let fitted = false, map = null, data = null, rasters = {}, vectors = {}, legendCtl = null, activeRaster = null, bounds = null, opacity = 0.85, tileErrors = 0;

  const RASTERS = [
    { id: 'ndre_classified', name: 'NDRE – report classes', file: 'assets/maps/overlays/ndre_classified.png', kind: 'classified', index: 'NDRE' },
    { id: 'msi_classified', name: 'MSI – report classes', file: 'assets/maps/overlays/msi_classified.png', kind: 'classified', index: 'MSI' },
    { id: 'ndre_continuous', name: 'NDRE – continuous (P2–P98)', file: 'assets/maps/overlays/ndre_continuous.png', kind: 'continuous', index: 'NDRE' },
    { id: 'msi_continuous', name: 'MSI – continuous (P2–P98)', file: 'assets/maps/overlays/msi_continuous.png', kind: 'continuous', index: 'MSI' },
    { id: 'true_colour', name: 'True colour (radiance B031/B021/B011)', file: 'assets/maps/overlays/true_colour.png', kind: 'rgb', index: null }];

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const classOf = (v, upper) => { let c = 0; for (const u of upper) if (v > u) c++; return c; };

  function lookup(lat, lng) {
    const g = data.grid, col = Math.floor((lng - g.bounds.west) / g.res_deg), row = Math.floor((g.bounds.north - lat) / g.res_deg);
    if (row < 0 || col < 0 || row >= g.nrows || col >= g.ncols) return null;
    const out = { row, col };
    ['NDRE', 'MSI'].forEach((k) => { const v = g[k][row][col], L = g.legend[k]; const c = classOf(v, L.upper); out[k] = { v, c: c + 1, label: L.labels[c], color: L.colors[c] }; });
    return out;
  }

  function popupHtml(lat, lng, p) {
    if (!p) return `<b>Outside the study area</b><br>${lat.toFixed(5)}°N, ${Math.abs(lng).toFixed(5)}°W<br><span style="color:#8c9bbb">No raster value here.</span>`;
    const row = (k) => `<tr><td>${k}</td><td><b>${p[k].v.toFixed(4)}</b></td><td><span class="swatch" style="background:${p[k].color}"></span>class ${p[k].c} (${p[k].label})</td></tr>`;
    return `<b>Pixel row ${p.row}, column ${p.col}</b><br>${lat.toFixed(5)}°N, ${Math.abs(lng).toFixed(5)}°W<table>${row('NDRE')}${row('MSI')}</table><span style="color:#8c9bbb;font-size:.75rem">CALCULATED from the supplied GeoTIFF; class ranges from the report map legends.</span>`;
  }

  function updateLegend() {
    const el = legendCtl && legendCtl.getContainer(); if (!el) return;
    const r = RASTERS.find((x) => x.id === activeRaster);
    if (!r) { el.style.display = 'none'; return; }
    el.style.display = '';
    let html = `<h5>${esc(r.name)}</h5>`;
    if (r.kind === 'classified') {
      const L = data.grid.legend[r.index];
      L.labels.forEach((lab, i) => { html += `<div class="row"><span class="swatch" style="background:${L.colors[i]}"></span>${lab}</div>`; });
      html += `<div class="src">Class ranges as printed on the report ${r.index} map legend.</div>`;
    } else if (r.kind === 'continuous') {
      const rp = data.report.map.ramps[r.index];
      html += `<div class="ramp" style="background:linear-gradient(90deg,${rp.stops.join(',')})"></div><div class="rl"><span>${rp.min.toFixed(4)}</span><span>${rp.max.toFixed(4)}</span></div><div class="src">${rp.name} ramp stretched between the 2nd and 98th percentile (report Table 6).</div>`;
    } else {
      html += `<div class="src">Hyperion radiance bands B031 (R), B021 (G), B011 (B); common 1–99% stretch, gamma 1/1.6. Haze is visible.</div>`;
    }
    el.innerHTML = html;
  }

  function setActive(id) {
    activeRaster = id;
    Object.keys(rasters).forEach((k) => { if (k !== id && map.hasLayer(rasters[k])) map.removeLayer(rasters[k]); });
    updateLegend();
    document.querySelectorAll('#layerList li').forEach((li) => li.classList.toggle('on', li.dataset.id === id));
  }

  function init(d) {
    if (map || !window.L) return;
    data = d; const b = d.report.map.bounds; bounds = L.latLngBounds([b[0], b[1]], [b[2], b[3]]);
    map = L.map('leafletMap', { zoomControl: true, minZoom: 5, maxZoom: 19, zoomSnap: 0.25 }).fitBounds(bounds.pad(0.25));
    const tileOpts = (extra) => Object.assign({ maxZoom: 19, crossOrigin: false }, extra);
    const bases = {
      'Esri World Street Map (as in report layouts)': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', tileOpts({ attribution: 'Tiles &copy; Esri' })),
      'CARTO Dark': L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', tileOpts({ subdomains: 'abcd', attribution: '&copy; OpenStreetMap contributors &copy; CARTO' })),
      'OpenStreetMap': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', tileOpts({ attribution: '&copy; OpenStreetMap contributors' })),
      'Esri World Imagery': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', tileOpts({ attribution: 'Tiles &copy; Esri' })),
      'No basemap (offline)': L.layerGroup() };
    Object.values(bases).forEach((l) => { if (l.on) l.on('tileerror', () => { tileErrors++; const n = document.getElementById('mapNote'); if (n && tileErrors > 3) n.hidden = false; }); });
    bases['CARTO Dark'].addTo(map);

    // vector layers from spatial_data.geojson
    const byLayer = (name) => ({ type: 'FeatureCollection', features: d.geojson.features.filter((f) => f.properties.layer === name) });
    const fp = (f, layer) => { const p = f.properties; const rows = Object.entries(p).filter(([k]) => k !== 'layer').map(([k, v]) => `<tr><td style="color:#8c9bbb">${esc(k.replace(/_/g, ' '))}</td><td>${esc(v)}</td></tr>`).join(''); layer.bindPopup(`<b>${esc(p.name)}</b><table>${rows}</table>`, { maxWidth: 340 }); };
    vectors['Study-area boundary'] = L.geoJSON(byLayer('study_area'), { style: { color: '#22d3ee', weight: 3, fill: false }, onEachFeature: fp });
    vectors['Study-area centre'] = L.geoJSON(byLayer('centre'), { pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 5, color: '#fff', weight: 2, fillColor: '#22d3ee', fillOpacity: 1 }), onEachFeature: fp });
    vectors['Champaign County'] = L.geoJSON(byLayer('county'), { style: { color: '#a78bfa', weight: 2, fillColor: '#a78bfa', fillOpacity: 0.06 }, onEachFeature: fp });
    vectors['Illinois'] = L.geoJSON(byLayer('state'), { style: { color: '#34d399', weight: 2, dashArray: '6 5', fillOpacity: 0 }, onEachFeature: fp });
    vectors['Study-area boundary'].addTo(map); vectors['Champaign County'].addTo(map); vectors['Study-area centre'].addTo(map);

    // raster overlays (PNG with transparency, georeferenced by the raster bounds)
    const overlays = {};
    RASTERS.forEach((r) => { rasters[r.id] = L.imageOverlay(r.file, bounds, { opacity, interactive: false, alt: r.name }); overlays[r.name] = rasters[r.id]; });
    Object.entries(vectors).forEach(([k, v]) => { overlays[k] = v; });
    L.control.layers(bases, overlays, { collapsed: true, position: 'topright' }).addTo(map);
    L.control.scale({ metric: true, imperial: false, position: 'bottomleft' }).addTo(map);

    legendCtl = L.control({ position: 'bottomright' });
    legendCtl.onAdd = () => { const div = L.DomUtil.create('div', 'map-legend'); L.DomEvent.disableClickPropagation(div); return div; };
    legendCtl.addTo(map);

    const coords = L.control({ position: 'bottomleft' });
    coords.onAdd = () => { const div = L.DomUtil.create('div', 'map-coords'); div.textContent = 'move the pointer over the map'; return div; };
    coords.addTo(map);
    map.on('mousemove', (e) => { coords.getContainer().textContent = `${e.latlng.lat.toFixed(5)}°N  ${Math.abs(e.latlng.lng).toFixed(5)}°W`; });

    // exclusive raster selection + legend
    map.on('overlayadd', (e) => { const id = Object.keys(rasters).find((k) => rasters[k] === e.layer); if (id) setActive(id); });
    map.on('overlayremove', (e) => { const id = Object.keys(rasters).find((k) => rasters[k] === e.layer); if (id && id === activeRaster) { activeRaster = null; updateLegend(); document.querySelectorAll('#layerList li').forEach((li) => li.classList.remove('on')); } });
    rasters['ndre_classified'].addTo(map);   // fires overlayadd -> setActive

    // pixel inspector + popup on click
    map.on('click', (e) => {
      const p = lookup(e.latlng.lat, e.latlng.lng);
      L.popup({ maxWidth: 360 }).setLatLng(e.latlng).setContent(popupHtml(e.latlng.lat, e.latlng.lng, p)).openOn(map);
      const ins = document.getElementById('inspector');
      if (ins) ins.innerHTML = p ? `<table><tr><td>Location</td><td>${e.latlng.lat.toFixed(5)}°N, ${Math.abs(e.latlng.lng).toFixed(5)}°W</td></tr><tr><td>Pixel (row, col)</td><td>${p.row}, ${p.col}</td></tr>`
        + ['NDRE', 'MSI'].map((k) => `<tr><td>${k}</td><td><span class="swatch" style="background:${p[k].color}"></span>${p[k].v.toFixed(4)} · class ${p[k].c}</td></tr>`).join('') + `</table><p class="caption">CALCULATED from the supplied GeoTIFF; classes use the report legend ranges.</p>`
        : '<p class="muted">The clicked location is outside the study area.</p>';
    });

    // side panel: layer list (mirrors the Leaflet control and lets the raster be picked directly)
    const ll = document.getElementById('layerList');
    if (ll) { ll.innerHTML = ''; RASTERS.forEach((r) => { const li = document.createElement('li'); li.dataset.id = r.id; li.innerHTML = `<input type="radio" name="rl" id="rl_${r.id}"><label for="rl_${r.id}">${esc(r.name)}</label><span class="badge b-calc">CALCULATED</span>`;
      li.querySelector('input').addEventListener('change', () => { rasters[r.id].addTo(map); }); ll.appendChild(li); });
      const sync = () => ll.querySelectorAll('li').forEach((li) => { li.querySelector('input').checked = li.dataset.id === activeRaster; }); map.on('overlayadd overlayremove', sync); sync(); }

    // toolbar
    document.querySelectorAll('#zoomBtns [data-zoom]').forEach((btn) => btn.addEventListener('click', () => {
      const t = btn.dataset.zoom; const lay = t === 'study' ? vectors['Study-area boundary'] : t === 'county' ? vectors['Champaign County'] : vectors['Illinois'];
      if (!map.hasLayer(lay)) lay.addTo(map); map.fitBounds(lay.getBounds().pad(t === 'study' ? 0.25 : 0.05)); }));
    const op = document.getElementById('opacity'), out = document.getElementById('opacityOut');
    if (op) op.addEventListener('input', () => { opacity = op.value / 100; out.textContent = op.value + '%'; Object.values(rasters).forEach((r) => r.setOpacity(opacity)); });
    updateLegend();
  }

  GIS.map = { init, invalidate() { if (!map) return; map.invalidateSize(); if (!fitted) { map.fitBounds(bounds.pad(0.25)); fitted = true; } }, get instance() { return map; }, get activeRaster() { return activeRaster; }, rasterIds: RASTERS.map((r) => r.id), setActive(id) { if (map && rasters[id]) rasters[id].addTo(map); } };
})();
