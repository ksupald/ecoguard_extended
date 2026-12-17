/* ============================================================
   EcoGuard — change.js  (#/change)
   Dataset toggle (forest/water) · animated year slider · before/after swipe
   ============================================================ */
window.EG = window.EG || {};
EG.modules = EG.modules || {};

(function () {
  let playTimer = null;

  function currentList() { return EG.byModule(EG.state.module); }

  function areaFor(r) {
    return EG.state.year === 2019 ? r.area_before : r.area_after;
  }

  function render() {
    const list = currentList();
    const map = EG.map.create('change', 'changeMap', { center: [22.5, 82], zoom: 5 });

    // clear existing markers
    map.eachLayer(l => { if (l instanceof L.CircleMarker) map.removeLayer(l); });

    const maxArea = Math.max(0.001, ...list.map(r => Math.max(r.area_before, r.area_after)));
    list.forEach(r => {
      const color = EG.RISK_COLORS[r.risk] || '#35b06a';
      const marker = L.circleMarker([r.lat, r.lon], {
        radius: EG.map.markerRadius(areaFor(r), maxArea, 8, 22),
        color: '#fff', weight: 2, fillColor: color, fillOpacity: .9
      }).addTo(map);
      marker.bindPopup(
        `<b>${r.name}</b><br>${EG.state.year}: <strong>${EG.fmt(areaFor(r))} km²</strong><br>` +
        `Change: ${EG.signed(r.change_pct, 2)}% · Risk: ${r.risk}`
      );
      if (EG.state.selectedId === r.id) marker.openPopup();
    });

    // year label + play button
    document.getElementById('yearLabel').textContent = EG.state.year;
    document.getElementById('yearSlider').value = EG.state.year === 2019 ? 0 : 1;

    renderDetail();
    renderSwipe();
  }

  function renderDetail() {
    const box = document.getElementById('regionDetail');
    const r = EG.byId(EG.state.selectedId) || currentList()[0];
    if (!r) { box.innerHTML = '<p class="text-muted mb-0">No region.</p>'; return; }
    EG.state.selectedId = r.id;
    const sel = document.getElementById('regionSelect');
    if (sel) sel.value = String(r.id);

    const badge = `<span class="badge ${EG.zoneBadgeClass(r.zone)}">${r.zone}</span>`;
    box.innerHTML = `
      <h6 class="mb-1">${r.name} ${badge}</h6>
      <div class="small text-muted mb-2">${r.module === 'water' ? 'Water body' : 'Forest'} · ${r.year_before}→${r.year_after}</div>
      <div class="d-flex justify-content-between mb-1"><span>Area ${r.year_before}</span><strong>${EG.fmt(r.area_before)} km²</strong></div>
      <div class="d-flex justify-content-between mb-1"><span>Area ${r.year_after}</span><strong>${EG.fmt(r.area_after)} km²</strong></div>
      <div class="d-flex justify-content-between mb-1"><span>Change</span><strong>${EG.signed(r.change_km2)} km² (${EG.signed(r.change_pct, 2)}%)</strong></div>
      <div class="d-flex justify-content-between mb-2"><span>Risk</span><strong>${r.risk}</strong></div>
      <img src="assets/${r.image}" class="img-fluid rounded" alt="${r.name} change map"
           onerror="this.style.display='none'">`;
  }

  function renderSwipe() {
    const r = EG.byId(EG.state.selectedId) || currentList()[0];
    const nameEl = document.getElementById('baRegionName');
    const before = document.getElementById('baBefore');
    const after = document.getElementById('baAfter');
    const img = document.getElementById('changeImage');
    if (!r) { if (nameEl) nameEl.textContent = ''; return; }

    nameEl.textContent = '· ' + r.name;
    before.innerHTML =
      `<div class="ba-year">${r.year_before}</div>` +
      `<div class="ba-area">${EG.fmt(r.area_before)}</div>` +
      `<div class="ba-unit">km² area</div>`;
    after.innerHTML =
      `<div class="ba-year">${r.year_after}</div>` +
      `<div class="ba-area">${EG.fmt(r.area_after)}</div>` +
      `<div class="ba-unit">km² area</div>`;

    if (img) {
      img.src = 'assets/' + r.image;
      img.classList.remove('d-none');
      img.onerror = () => img.classList.add('d-none');
    }
  }

  function setSplit(pct) {
    pct = Math.max(0, Math.min(100, pct));
    const after = document.getElementById('baAfter');
    const handle = document.getElementById('baHandle');
    if (after) after.style.clipPath = `inset(0 0 0 ${pct}%)`;
    if (handle) handle.style.left = pct + '%';
  }

  function wireSwipe() {
    const box = document.getElementById('baCompare');
    const handle = document.getElementById('baHandle');
    if (!box) return;
    let dragging = false;

    const move = clientX => {
      const rect = box.getBoundingClientRect();
      setSplit(((clientX - rect.left) / rect.width) * 100);
    };

    handle.addEventListener('pointerdown', e => { dragging = true; handle.setPointerCapture(e.pointerId); });
    box.addEventListener('pointerdown', e => { if (e.target === box) { dragging = true; move(e.clientX); } });
    window.addEventListener('pointermove', e => { if (dragging) move(e.clientX); });
    window.addEventListener('pointerup', () => { dragging = false; });
    setSplit(50);
  }

  function setModule(mod) {
    EG.state.module = mod;
    document.querySelectorAll('#moduleToggle .btn').forEach(b =>
      b.classList.toggle('active', b.dataset.module === mod));
    // reset selection to first region of this module
    const first = currentList()[0];
    EG.state.selectedId = first ? first.id : null;
    const sel = document.getElementById('regionSelect');
    if (sel) {
      sel.innerHTML = currentList().map(r => `<option value="${r.id}">${r.name}</option>`).join('');
      if (first) sel.value = String(first.id);
    }
    render();
    EG.map.fit(EG.map.create('change', 'changeMap'), currentList());
  }

  function togglePlay() {
    const btn = document.getElementById('playBtn');
    if (playTimer) {
      clearInterval(playTimer); playTimer = null; btn.textContent = 'Play'; return;
    }
    btn.textContent = 'Pause';
    playTimer = setInterval(() => {
      EG.state.year = EG.state.year === 2019 ? 2024 : 2019;
      render();
    }, 1100);
  }

  EG.modules.change = {
    init() {
      const first = currentList()[0];
      EG.state.selectedId = first ? first.id : null;

      const sel = document.getElementById('regionSelect');
      if (sel) {
        sel.innerHTML = currentList().map(r => `<option value="${r.id}">${r.name}</option>`).join('');
        if (first) sel.value = String(first.id);
        sel.addEventListener('change', () => {
          EG.state.selectedId = +sel.value;
          render();
        });
      }

      document.querySelectorAll('#moduleToggle .btn').forEach(b =>
        b.addEventListener('click', () => setModule(b.dataset.module)));

      document.getElementById('yearSlider').addEventListener('input', e => {
        EG.state.year = +e.target.value === 0 ? 2019 : 2024;
        render();
      });
      document.getElementById('playBtn').addEventListener('click', togglePlay);

      wireSwipe();
      render();
      EG.map.fit(EG.map.create('change', 'changeMap'), currentList());
    }
  };
})();