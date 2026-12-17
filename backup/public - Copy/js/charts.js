/* ============================================================
   EcoGuard — charts.js
   Chart.js builders (cached per key), professional styling.
   ============================================================ */
window.EG = window.EG || {};

if (window.Chart) {
  Chart.defaults.font.family = '"Inter", system-ui, sans-serif';
  Chart.defaults.font.size = 12;
  Chart.defaults.color = '#94a3b8';
  Chart.defaults.animation.duration = 600;
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.boxWidth = 8;
  Chart.defaults.plugins.legend.labels.color = '#94a3b8';
  Chart.defaults.plugins.tooltip.backgroundColor = 'rgba(10,17,32,.95)';
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 6;
  Chart.defaults.plugins.tooltip.titleFont = { weight: '600' };
}

const GRID = 'rgba(148,163,184,0.25)';
const TICK = '#94a3b8';
const PANEL = 'rgba(255,255,255,0.85)';

EG.charts = {
  /* Vertical bar: labels -> single-colour or per-bar colours. */
  bar(key, canvasId, labels, data, colors, opts = {}) {
    const el = document.getElementById(canvasId);
    if (!el || !window.Chart) return;
    if (EG.state._charts[key]) EG.state._charts[key].destroy();
    EG.state._charts[key] = new Chart(el, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: opts.label || '',
          data,
          backgroundColor: colors || '#0f766e',
          borderRadius: 4,
          borderSkipped: false,
          maxBarThickness: 46
        }]
      },
      options: {
        indexAxis: opts.horizontal ? 'y' : 'x',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: GRID, drawBorder: false }, border: { display: false }, ticks: { color: TICK } },
          y: { grid: { color: GRID, drawBorder: false }, border: { display: false }, ticks: { color: TICK }, beginAtZero: true }
        }
      }
    });
  },

  /* Grouped bar: before vs after. */
  grouped(key, canvasId, labels, before, after) {
    const el = document.getElementById(canvasId);
    if (!el || !window.Chart) return;
    if (EG.state._charts[key]) EG.state._charts[key].destroy();
    EG.state._charts[key] = new Chart(el, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Before', data: before, backgroundColor: '#3a4a63', borderRadius: 3, maxBarThickness: 34 },
          { label: 'After', data: after, backgroundColor: '#22d3ee', borderRadius: 3, maxBarThickness: 34 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top' } },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: TICK } },
          y: { beginAtZero: true, grid: { color: GRID, drawBorder: false }, border: { display: false }, ticks: { color: TICK } }
        }
      }
    });
  },

  /* Doughnut: risk / zone distribution. */
  doughnut(key, canvasId, labels, data, colors) {
    const el = document.getElementById(canvasId);
    if (!el || !window.Chart) return;
    if (EG.state._charts[key]) EG.state._charts[key].destroy();
    EG.state._charts[key] = new Chart(el, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors || ['#e2564d', '#f0a531', '#35b06a'],
          borderColor: PANEL,
          borderWidth: 2,
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: { position: 'bottom', labels: { padding: 14 } },
          tooltip: { callbacks: { label: c => `${c.label}: ${c.raw}` } }
        }
      }
    });
  }
};