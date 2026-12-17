/* ============================================================
   EcoGuard — map.js
   Leaflet map factory + GIS widgets (layers, scale, coords, fullscreen).
   ============================================================ */
window.EG = window.EG || {};

const BASEMAPS = {
  'Street': {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors'
  },
  'Satellite': {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri'
  }
};

/* Order in which basemaps are tried if the tiles of the current one cannot be loaded. */
const BASEMAP_ORDER = ['Street', 'Satellite'];

function tile(key) {
  const b = BASEMAPS[key] || BASEMAPS.Street;
  return L.tileLayer(b.url, { maxZoom: 19, attribution: b.attribution });
}

/* Coordinate readout control */
function coordControl(map) {
  const C = L.Control.extend({
    options: { position: 'bottomright' },
    onAdd() {
      this._div = L.DomUtil.create('div', 'coord-readout');
      this._div.innerHTML = '—';
      map.on('mousemove', e => {
        this._div.innerHTML = e.latlng.lat.toFixed(4) + ', ' + e.latlng.lng.toFixed(4);
      });
      map.on('mouseout', () => { this._div.innerHTML = '—'; });
      return this._div;
    }
  });
  return new C();
}

/* Fullscreen toggle control */
function fullscreenControl(map, elId) {
  const C = L.Control.extend({
    options: { position: 'topright' },
    onAdd() {
      const btn = L.DomUtil.create('div', 'fs-btn');
      btn.innerHTML = '⛶';
      btn.title = 'Toggle fullscreen';
      btn.onclick = () => {
        const el = document.getElementById(elId);
        if (!document.fullscreenElement) {
          (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
        } else {
          document.exitFullscreen();
        }
      };
      L.DomEvent.disableClickPropagation(btn);
      return btn;
    }
  });
  return new C();
}

EG.map = {
  /* Create (or reuse) a Leaflet map bound to an element id. */
  create(key, elId, opts = {}) {
    if (EG.state._maps[key]) {
      setTimeout(() => EG.state._maps[key].invalidateSize(), 60);
      return EG.state._maps[key];
    }
    const map = L.map(elId, {
      center: opts.center || [22.5, 82], zoom: opts.zoom || 5, scrollWheelZoom: true
    });

    const base = {};
    BASEMAP_ORDER.forEach(k => { base[k] = tile(k); });
    base.Street.addTo(map);

    /* If a basemap cannot load (blocked network / no internet), switch to the next one.
       The region markers keep working even if no tiles load. */
    const failed = new Set();
    const note = L.control({ position: 'bottomleft' });
    note.onAdd = () => {
      const d = L.DomUtil.create('div', 'coord-readout');
      d.textContent = 'Map tiles could not be loaded. Check the internet connection.';
      return d;
    };
    BASEMAP_ORDER.forEach(k => base[k].on('tileerror', () => {
      if (failed.has(k) || !map.hasLayer(base[k])) return;
      failed.add(k);
      const next = BASEMAP_ORDER.find(n => !failed.has(n));
      if (next) { map.removeLayer(base[k]); base[next].addTo(map); }
      else note.addTo(map);
    }));

    if (opts.dashboard) {
      L.control.layers(base, null, { position: 'topright', collapsed: true }).addTo(map);
      L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map);
      map.addControl(coordControl(map));
      map.addControl(fullscreenControl(map, elId));
    }

    EG.state._maps[key] = map;
    setTimeout(() => map.invalidateSize(), 80);
    return map;
  },

  /* Fit a map to a list of regions. */
  fit(map, regions) {
    if (!regions || !regions.length) return;
    const b = L.latLngBounds(regions.map(r => [r.lat, r.lon]));
    map.fitBounds(b.pad(0.35));
  },

  /* Colour for a region by risk (default) or zone. */
  color(region, by = 'risk') {
    return by === 'zone'
      ? (EG.ZONE_COLORS[region.zone] || '#35b06a')
      : (EG.RISK_COLORS[region.risk] || '#35b06a');
  },

  /* Radius in pixels scaled to an area value against a max. */
  markerRadius(value, max, min = 7, span = 15) {
    return min + (max > 0 ? Math.min(1, value / max) : 0) * span;
  }
};