/* ============================================================
   EcoGuard — ai.js  (#/ai)
   Gemini auto-insight + chat, with a rule-based fallback.
   ============================================================ */
window.EG = window.EG || {};
EG.modules = EG.modules || {};

(function () {
  const IUCN_LABEL = { 5: 'CR', 4: 'EN', 3: 'VU', 2: 'NT', 1: 'LC' };

  /* Rule-based fallback insight (mirrors the original insights.py). */
  function localInsight(r) {
    const what = r.module === 'water' ? 'water body' : 'forest';
    const dir = r.change_pct < 0 ? 'decreased' : 'increased';
    const lines = [
      `Between ${r.year_before} and ${r.year_after}, the ${what} area in ${r.name} ${dir} by ` +
      `${Math.abs(r.change_pct).toFixed(2)}% (${Math.abs(r.change_km2).toFixed(2)} km²), from ` +
      `${r.area_before} km² to ${r.area_after} km². This is classified as ${r.risk} risk.`
    ];
    const sp = r.species || [];
    if (sp.length) {
      const top = Math.max(...sp.map(s => s.weight));
      const topNames = sp.filter(s => s.weight === top).map(s => s.name).join(', ');
      const threatened = sp.filter(s => s.weight >= 3).length;
      lines.push(
        `${threatened} of ${sp.length} listed species are threatened (CR/EN/VU). ` +
        `Most threatened: ${topNames} (${IUCN_LABEL[top] || '?'}).`
      );
    }
    lines.push(`Priority zone: ${r.zone} (rank ${r.overall_rank}). Recommended action: ${r.recommended_action}.`);
    return lines.join(' ');
  }

  function summaryForChat() {
    return EG.state.regions.map(r => ({
      name: r.name, module: r.module, change_pct: r.change_pct, risk: r.risk,
      score: r.composite_risk_score, zone: r.zone,
      species: (r.species || []).map(s => `${s.name}(${s.iucn})`)
    }));
  }

  /* Very small rule-based answer when no AI key is present. */
  function localChat(question) {
    const q = question.toLowerCase();
    const region = EG.state.regions.find(r => q.includes(r.name.toLowerCase()));

    if (q.includes('priority') || q.includes('highest') || q.includes('top') || q.includes('worst') || q.includes('rank')) {
      const top = [...EG.state.regions].sort((a, b) => b.composite_risk_score - a.composite_risk_score)[0];
      return `Highest conservation priority is ${top.name} (${top.module}) with risk score ${top.composite_risk_score} → ${top.zone} zone. ` +
             `Recommended action: ${top.recommended_action}.`;
    }
    if (region) {
      return `${region.name} (${region.module}): area ${region.area_before}→${region.area_after} km² ` +
             `(${EG.signed(region.change_pct, 2)}%), risk ${region.risk}, zone ${region.zone}. ` +
             `Species at risk: ${(region.species || []).map(s => s.name + ' (' + s.iucn + ')').join(', ')}.`;
    }
    if (q.includes('water')) return 'Water bodies monitored: ' +
      EG.byModule('water').map(r => r.name).join(', ') + '.';
    if (q.includes('forest') || q.includes('deforest')) return 'Forests monitored: ' +
      EG.byModule('forest').map(r => r.name).join(', ') + '.';

    return 'I can answer about region change, species risk and priority zones. Try: ' +
      '"Which region is highest priority?" or "Tell me about Talabira".';
  }

  async function getAnswer(question) {
    try {
      const data = await EG.api.chat(question, summaryForChat());
      if (data && data.text) return data.text;
      return localChat(question); // AI unavailable → fallback
    } catch (e) {
      return localChat(question);
    }
  }

  function addMsg(text, who) {
    const box = document.getElementById('chatBox');
    const div = document.createElement('div');
    div.className = 'chat-msg ' + who;
    div.textContent = text;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  async function generateInsight(r) {
    const box = document.getElementById('insightBox');
    box.textContent = 'Generating…';
    let text = '';
    try {
      const data = await EG.api.insight(r.name, {
        module: r.module, period: `${r.year_before}-${r.year_after}`,
        area_before: r.area_before, area_after: r.area_after,
        change_pct: r.change_pct, risk: r.risk,
        score: r.composite_risk_score, zone: r.zone,
        species: (r.species || []).map(s => `${s.name}(${s.iucn})`)
      });
      text = (data && data.text) ? data.text : '';
    } catch (e) { /* ignore */ }
    if (!text) text = localInsight(r) + '\n\n(offline rule-based insight — set GEMINI_API_KEY for AI)';
    box.textContent = text;
  }

  EG.modules.ai = {
    init() {
      const sel = document.getElementById('aiRegion');
      EG.fillSelect(sel);
      const first = EG.state.regions[0];
      if (first) sel.value = String(first.id);

      document.getElementById('insightBtn').addEventListener('click', () => {
        const r = EG.byId(+sel.value) || EG.state.regions[0];
        if (r) generateInsight(r);
      });

      document.getElementById('chatForm').addEventListener('submit', async e => {
        e.preventDefault();
        const input = document.getElementById('chatInput');
        const q = input.value.trim();
        if (!q) return;
        addMsg(q, 'user');
        input.value = '';
        const ans = await getAnswer(q);
        addMsg(ans, 'bot');
      });
    }
  };
})();