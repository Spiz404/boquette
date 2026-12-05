// Bouquet engine: builds a 3D bouquet and draws it as colored text characters on a canvas.
// Stems, leaves, wrap and ribbon are 3D points; flower heads are flat shapes that always face the viewer.
(function (global) {
  'use strict';

  const FLOWERS = [
    { type: 'rose', label: 'Roses' },
    { type: 'garden', label: 'Garden roses' },
    { type: 'peony', label: 'Peonies' },
    { type: 'orchid', label: 'Orchids' },
    { type: 'sunflower', label: 'Sunflowers' },
    { type: 'tulip', label: 'Tulips' },
    { type: 'daisy', label: 'Daisies' },
    { type: 'lily', label: 'Lilies' },
  ];
  const MAX_TYPES = 4, MAX_BLOOMS = 18, MAX_ORCHIDS = 12;

  // Common colors per flower. Any "#rrggbb" color is also accepted.
  const COLORS = {
    rose: { Red: [232, 25, 45], Burgundy: [150, 12, 42], Pink: [245, 110, 150], White: [245, 240, 235], Yellow: [250, 200, 50] },
    garden: { Peach: [250, 165, 120], Blush: [250, 190, 185], Cream: [245, 232, 205], Coral: [250, 120, 100], Yellow: [250, 210, 110] },
    peony: { Pink: [242, 80, 160], Blush: [250, 170, 190], Coral: [250, 120, 100], White: [245, 240, 245] },
    orchid: { White: [250, 250, 252], Purple: [175, 110, 215], Pink: [245, 150, 200] },
    sunflower: { Yellow: [250, 200, 40], Orange: [245, 140, 30] },
    tulip: { Red: [235, 45, 60], Pink: [245, 110, 150], Yellow: [250, 205, 60], Purple: [150, 80, 200], White: [245, 242, 240] },
    daisy: { White: [250, 250, 252], Pink: [250, 170, 200] },
    lily: { Pink: [245, 135, 175], White: [250, 248, 245], Orange: [245, 140, 50] },
    lavender: { Purple: [165, 120, 225], White: [240, 236, 250] },
    cherry: { Pink: [250, 170, 200], White: [252, 245, 248] },
    ribbon: { Pink: [235, 125, 160], Red: [210, 30, 50], White: [235, 235, 235], Gold: [220, 175, 70] },
    wrap: { Cream: [240, 232, 218], Kraft: [205, 165, 120], Black: [90, 90, 96] },
  };
  const HEX = /^#[0-9a-fA-F]{6}$/;
  // Symbols that can follow the recipient's name ('' means none).
  const SYMBOLS = ['\u2665', '\u263A', '\u263B', '\u273F', '\u2740', '\u2605', '\u2726', '\u221E', '\u2661', ''];

  const DEFAULT_CONFIG = {
    to: '',
    message: '',
    from: '',
    flowers: [{ type: 'lily', n: 15, c: 'Pink' }],
    filler: 60,
    ribbon: 'Pink',
    wrap: 'Cream',
    sym: '\u2665',
    seed: 21,
    lavender: { n: 5, c: 'White' },
    cherry: { n: 0, c: 'Pink' },
  };
  const MAX_ACCENT = 14;

  const GRN = [[18, 70, 25], [25, 105, 38], [40, 140, 50], [60, 175, 70], [95, 205, 95], [150, 230, 130]];
  const LIP = [[120, 10, 70], [185, 30, 115], [235, 80, 160], [255, 140, 195]];
  const YEL = [[170, 110, 10], [230, 170, 30], [255, 215, 70]];
  const SH = '.:-=+*%@';
  const PS = ':+*#%@';

  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sc3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const ad3 = (...vs) => vs.reduce((p, c) => [p[0] + c[0], p[1] + c[1], p[2] + c[2]]);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const fr = x => x - Math.floor(x);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ramp = b => [0.3, 0.48, 0.66, 0.82, 1].map(k => b.map(x => Math.round(x * k))).concat([b.map(x => Math.round(x + (255 - x) * 0.4))]);
  const pick = (p, b) => p[clamp(Math.floor(b * p.length), 0, p.length - 1)];
  const LIGHT = norm([-0.45, 0.6, 0.66]);
  const BROWN = ramp([120, 62, 20]), DAISY_C = ramp([250, 205, 60]), ORANGE = ramp([240, 140, 40]);

  const hexToRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const rgbToHex = c => '#' + c.map(x => x.toString(16).padStart(2, '0')).join('');
  const validColor = (group, v) => typeof v === 'string' && (HEX.test(v) || !!COLORS[group][v]);
  function color(group, v) {
    if (typeof v === 'string' && HEX.test(v)) return hexToRgb(v);
    const g = COLORS[group];
    return g[v] || g[Object.keys(g)[0]];
  }
  const firstColor = group => Object.keys(COLORS[group])[0];
  const str = (v, max, d) => (typeof v === 'string' ? v.slice(0, max) : d);
  const int = (v, lo, hi, d) => { v = Math.round(Number(v)); return Number.isFinite(v) ? clamp(v, lo, hi) : d; };

  // Accepts the current format and the original 0.1.0 format (rose/peony/orchid, name/signoff).
  function normalizeConfig(c) {
    c = c && typeof c === 'object' ? c : {};
    const d = DEFAULT_CONFIG;
    let list;
    if (Array.isArray(c.flowers)) list = c.flowers;
    else if (c.rose || c.peony || c.orchid) list = ['rose', 'peony', 'orchid'].filter(t => c[t]).map(t => ({ type: t, n: c[t].n, c: c[t].c }));
    else list = d.flowers;
    const seen = new Set(), flowers = [];
    let total = 0;
    for (const f of list) {
      if (!f || !FLOWERS.some(x => x.type === f.type) || seen.has(f.type)) continue;
      if (flowers.length >= MAX_TYPES) break;
      // Orchids hang below the dome in stems of 3, so they have their own limit.
      const orch = f.type === 'orchid';
      const n = orch ? int(f.n, 0, MAX_ORCHIDS, 0) : Math.min(int(f.n, 0, MAX_BLOOMS, 0), MAX_BLOOMS - total);
      if (n <= 0) continue;
      seen.add(f.type);
      if (!orch) total += n;
      flowers.push({ type: f.type, n, c: validColor(f.type, f.c) ? f.c : firstColor(f.type) });
    }
    const from = c.from !== undefined ? c.from : (typeof c.signoff === 'string' ? c.signoff.replace(/^\s*-\s*/, '') : d.from);
    const rib = c.ribbon && typeof c.ribbon === 'object' ? c.ribbon.c : c.ribbon;
    const wrp = c.wrap && typeof c.wrap === 'object' ? c.wrap.c : c.wrap;
    const fil = c.filler && typeof c.filler === 'object' ? c.filler.n : c.filler;
    return {
      to: str(c.to !== undefined ? c.to : c.name, 40, d.to),
      message: str(c.message, 280, d.message),
      from: str(from, 40, d.from),
      toEs: str(c.toEs, 40, ''), messageEs: str(c.messageEs, 280, ''), fromEs: str(c.fromEs, 40, ''),
      flowers,
      filler: int(fil === undefined ? d.filler : fil, 0, 100, d.filler),
      ribbon: validColor('ribbon', rib) ? rib : d.ribbon,
      wrap: validColor('wrap', wrp) ? wrp : d.wrap,
      sym: SYMBOLS.includes(c.sym) ? c.sym : d.sym,
      seed: int(c.seed, 1, 2147483646, d.seed),
      lavender: accent('lavender', c.lavender),
      cherry: accent('cherry', c.cherry),
    };
    function accent(g, a) {
      a = a && typeof a === 'object' ? a : {};
      return { n: int(a.n, 0, MAX_ACCENT, 0), c: validColor(g, a.c) ? a.c : firstColor(g) };
    }
  }

  function messageLines(cfg) {
    const lines = [];
    const T = (window.I18N ? window.I18N.t : (s => s));
    if (cfg.to) lines.push(T('for') + ' ' + cfg.to + (cfg.sym ? ' ' + cfg.sym : ''));
    if (cfg.message) lines.push(cfg.message);
    if (cfg.from) lines.push('- ' + cfg.from);
    return lines;
  }

  function flowerWords(cfg) {
    const names = { rose: 'roses', garden: 'garden roses', peony: 'peonies', orchid: 'orchids', sunflower: 'sunflowers', tulip: 'tulips', daisy: 'daisies', lily: 'lilies' };
    const T = (window.I18N ? window.I18N.t : (s => s));
    const parts = cfg.flowers.map(f => T(names[f.type]));
    return parts.length ? parts.join(', ') : T('flowers');
  }

  const SIZE = { rose: 0.95, garden: 1, peony: 1, sunflower: 1, tulip: 0.9, daisy: 0.85, lily: 1 };

  function buildScene(cfg) {
    const pts = [], heads = [], babies = [], spark = [];
    let sd = cfg.seed || 21;
    // Seed 21 is the original arrangement; any other seed (from Shuffle) turns things around.
    const off = sd === 21 ? 0 : fr(sd * 0.6180339) * 6.2832;
    const rnd = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    const add = (p, n, pal, t, tone, ch) => pts.push([p[0], p[1], p[2], n[0], n[1], n[2], pal, t, tone, ch]);

    const C = [0, 0.35, 0], NECK = [0, -0.45, 0];
    const dome = cfg.flowers.filter(f => f.type !== 'orchid');
    const orchid = cfg.flowers.find(f => f.type === 'orchid');
    const N = dome.reduce((a, f) => a + f.n, 0), ga = Math.PI * (3 - Math.sqrt(5)), pos = [], dirs = [];
    for (let i = 0; i < N; i++) {
      const el = (88 - 62 * Math.sqrt(N > 1 ? i / (N - 1) : 0)) * Math.PI / 180, az = i * ga + off;
      const d = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
      pos.push(ad3(C, sc3(d, 0.78 * (0.95 + rnd() * 0.1))));
      dirs.push(d);
    }
    // Mix the flower types: each kind (smallest count first) takes the free spots farthest from
    // flowers of its own kind, so no kind clusters. The most common kind fills what's left.
    const kind = new Array(N).fill(null);
    const order = dome.slice().sort((a, b) => a.n - b.n);
    order.forEach((f, oi) => {
      if (oi === order.length - 1) { for (let i = 0; i < N; i++) if (!kind[i]) kind[i] = f; return; }
      const mine = [];
      for (let k = 0; k < f.n; k++) {
        let best = -1, bd = -1;
        for (let i = 0; i < N; i++) {
          if (kind[i]) continue;
          let m = 1e9;
          for (const j of mine) m = Math.min(m, dist(pos[i], pos[j]));
          if (!mine.length) m = (i * 7 + oi * 3 + Math.floor(off * 10)) % N; // spread each kind's first flower around
          if (m > bd) { bd = m; best = i; }
        }
        if (best < 0) break;
        kind[best] = f; mine.push(best);
      }
    });
    const R = clamp(0.3 * Math.sqrt(10 / Math.max(N, 1)), 0.2, 0.33);
    const pals = {};
    for (const f of cfg.flowers) pals[f.type] = ramp(color(f.type, f.c));
    for (let i = 0; i < N; i++) {
      const t = kind[i].type;
      heads.push({ p: pos[i], k: t, R: R * (SIZE[t] || 1), rot: t === 'tulip' ? 0 : rnd() * 6.28, t: 0.45 + i * 0.015, pal: pals[t] });
      for (let s = 0; s <= 1; s += 0.02) add(ad3(sc3(pos[i], 1 - s), sc3(NECK, s)), [dirs[i][0], 0, dirs[i][2]], GRN, 0.4 * s, -0.1);
    }

    // Orchid sprays of up to 3 blooms each, spread evenly around the bouquet.
    if (orchid) {
      const NS = Math.ceil(orchid.n / 3);
      for (let oi = 0; oi < NS; oi++) {
        const cnt = Math.min(3, orchid.n - oi * 3);
        const az = 0.6 + off + oi * 6.283 / NS, out = [Math.cos(az), 0, Math.sin(az)];
        const L = NS <= 2 ? 1 : (oi % 2 ? 0.95 : 1.08);
        const P0 = [out[0] * 0.5, 0.3, out[2] * 0.5], K = [out[0] * 1.15 * L, 0.45, out[2] * 1.15 * L], E = [out[0] * 1.3 * L, -0.35, out[2] * 1.3 * L];
        const bez = s => { const q = 1 - s; return ad3(sc3(P0, q * q), sc3(K, 2 * q * s), sc3(E, s * s)); };
        for (let s = 0; s <= 1; s += 0.012) add(bez(s), [0, 1, 0], GRN, 0.5, 0);
        for (let k = 0; k < cnt; k++) {
          const s = 0.42 + k * 0.58 / 3;
          heads.push({ p: ad3(bez(s), [0, -0.05, 0]), k: 'orchid', R: 0.2 - k * 0.012, rot: 0, t: 0.65 + k * 0.03 + oi * 0.02, pal: pals.orchid });
        }
      }
    }

    // Leaves fanning out of the top of the wrap.
    for (let i = 0; i < 7; i++) {
      const a = (i + 0.4) / 7 * 6.283, c = Math.cos(a), s = Math.sin(a);
      const base = [0.42 * c, 0.22, 0.42 * s], d = norm([c, 0.2, s]), side = [-s, 0, c], n = norm(cross(side, d));
      for (let ti = 0; ti <= 34; ti++) {
        const t = ti / 34;
        for (let wi = -5; wi <= 5; wi++) {
          const w = wi / 5, curl = 0.05 * w * w;
          add([base[0] + d[0] * 0.62 * t + side[0] * 0.15 * Math.sin(Math.PI * t) * w + n[0] * curl,
               base[1] + d[1] * 0.62 * t - 0.22 * t * t + n[1] * curl,
               base[2] + d[2] * 0.62 * t + side[2] * 0.15 * Math.sin(Math.PI * t) * w + n[2] * curl],
              n, GRN, 0.38, wi === 0 ? 0.25 : (Math.abs(w) > 0.8 ? -0.2 : 0));
        }
      }
    }

    // Paper wrap cone.
    const WP = ramp(color('wrap', cfg.wrap)), y0 = -0.5, y1 = 0.25, r0 = 0.1, r1 = 0.75, kk = (r1 - r0) / (y1 - y0);
    for (let i = 0; i < 60; i++) {
      const t = i / 59, r = r0 + (r1 - r0) * t, cnt = Math.max(10, Math.floor(220 * r));
      for (let j = 0; j < cnt; j++) {
        const ph = (j + rnd()) / cnt * 6.283, c = Math.cos(ph), s = Math.sin(ph);
        let y = y0 + (y1 - y0) * t;
        if (t > 0.9) y += 0.04 * Math.sin(9 * ph);
        add([r * c, y, r * s], norm([c, -kk, s]), WP, 0.3, 0.3 * (Math.abs(Math.sin(5 * ph)) - 0.6));
      }
    }
    // Stem ends below the wrap.
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * 6.283, sx = 0.04 * Math.cos(a), sz = 0.04 * Math.sin(a);
      for (let j = 0; j < 40; j++) { const t = j / 39; add([sx * (1 + 1.3 * t), y0 - 0.55 * t, sz * (1 + 1.3 * t)], [Math.cos(a), 0, Math.sin(a)], GRN, 0.15, -0.05); }
    }
    // Ribbon band, bow and tails.
    const RB = ramp(color('ribbon', cfg.ribbon)), by = -0.3, br = r0 + kk * (by - y0) + 0.015;
    for (let j = 0; j < 110; j++) {
      const ph = j / 110 * 6.283;
      for (const dy of [-0.02, 0, 0.02]) add([br * Math.cos(ph), by + dy, br * Math.sin(ph)], [Math.cos(ph), 0, Math.sin(ph)], RB, 0.55, 0);
    }
    const kn = [0, by, br + 0.015];
    [-1, 1].forEach(q => {
      for (let j = 0; j < 80; j++) {
        const a = j / 80 * 6.283, lx = q * (0.11 + 0.11 * Math.cos(a)), ly = 0.065 * Math.sin(a) + 0.03 * (0.11 + 0.11 * Math.cos(a)) / 0.22;
        for (const f of [1, 0.75, 0.5]) add([kn[0] + lx * f, kn[1] + ly * f, kn[2] + 0.01], [q * 0.3, 0.2, 0.93], RB, 0.56, 0.1);
      }
      for (let j = 0; j < 36; j++) { const t = j / 35; add([kn[0] + q * 0.09 * t, kn[1] - 0.25 * t, kn[2] + 0.015], [q * 0.2, 0, 0.98], RB, 0.57, -0.05 + 0.05 * Math.sin(t * 9)); }
    });

    // Lavender sprigs: a stem poking out between the blooms with a spike of buds.
    const LV = ramp(color('lavender', cfg.lavender.c));
    for (let i = 0; i < cfg.lavender.n; i++) {
      const az = i * 2.4 + 0.7, el = 0.25 + ((i * 0.37) % 1) * 1.0;
      const d = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)], b0 = ad3(C, sc3(d, 0.7)), side = norm(cross(d, [0, 1, 0.01]));
      for (let t = 0; t <= 1; t += 0.03) {
        const p = ad3(b0, sc3(d, 0.48 * t));
        if (t < 0.4) add(p, d, GRN, 0.8, 0, '|');
        else for (const sg of [-1, 1]) add(ad3(p, sc3(side, sg * 0.025 * (1.2 - t))), d, LV, 0.8, 0.15, fr(t * 15) < 0.5 ? '@' : 'o');
      }
    }
    // Cherry blossom sprigs: a short twig with three small five-petal blossoms.
    const CB = ramp(color('cherry', cfg.cherry.c)), CBD = ramp([215, 70, 120]), TWIG = [[70, 45, 35], [100, 65, 50], [130, 90, 70]];
    for (let i = 0; i < cfg.cherry.n; i++) {
      const az = i * 2.4 + 2.1, el = 0.2 + ((i * 0.53) % 1) * 1.1;
      const d = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)], b0 = ad3(C, sc3(d, 0.78));
      const side = norm(cross(d, [0, 1, 0.01])), up = norm(cross(side, d));
      for (let t = 0; t <= 1; t += 0.06) add(ad3(b0, sc3(d, 0.3 * t)), d, TWIG, 0.82, 0, '-');
      for (let b = 0; b < 3; b++) {
        const c0 = ad3(b0, sc3(d, 0.12 + b * 0.09), sc3(side, (b % 2 ? 1 : -1) * 0.05));
        add(c0, d, CBD, 0.84, 0.3, '@');
        for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283; add(ad3(c0, sc3(side, Math.cos(a) * 0.035), sc3(up, Math.sin(a) * 0.035)), d, CB, 0.84, 0.35, '*'); }
      }
    }

    // Baby's breath clusters between the blooms.
    for (let i = 0; i < cfg.filler; i++) {
      const a = i * 2.399 + rnd() * 0.4, el = 0.15 + ((i * 0.618) % 1) * 1.3, rr = 0.95 + rnd() * 0.17;
      const cen = [C[0] + rr * Math.cos(a) * Math.cos(el), C[1] + rr * Math.sin(el) * 0.95, C[2] + rr * Math.sin(a) * Math.cos(el)];
      for (let k = 0; k < 4; k++) babies.push([[cen[0] + (rnd() - 0.5) * 0.09, cen[1] + (rnd() - 0.5) * 0.07, cen[2] + (rnd() - 0.5) * 0.09], rnd() * 6.28, 0.85 + rnd() * 0.1]);
    }
    // Sparkles floating around.
    for (let i = 0; i < 40; i++) { const a = rnd() * 6.283, rr = 1.35 + rnd() * 0.35; spark.push([[rr * Math.cos(a), -0.6 + rnd() * 2.1, rr * Math.sin(a)], rnd() * 6.28, 1.5 + rnd() * 2.5]); }

    return { pts, heads, babies, spark };
  }

  // Petal position helper: 0 at the middle of a petal, 1 at the gap between petals.
  const petalDa = (ph, n) => Math.abs(fr(ph * n / 6.2832) - 0.5) * 2;

  // Each flower's flat shape. dx, dy run -1..1 across the flower (dy points down).
  // Returns [palette, brightness 0..1, character or null] or null where there is no flower.
  function shape(h, dx, dy) {
    const s = Math.hypot(dx, dy), ph = Math.atan2(dy, dx) + h.rot;
    switch (h.k) {
      case 'rose': {
        // Five broad outer petals around a tight spiral bud that darkens toward the middle.
        const da = petalDa(ph, 5), reach = 0.82 + 0.18 * Math.pow(1 - da, 0.5);
        if (s > reach) return null;
        if (s < 0.58) {
          const v = fr(ph / 6.2832 + Math.log(s + 0.06) * 0.9), ln = v < 0.24;
          return [h.pal, 0.42 + 0.45 * s - 0.18 * dx - 0.22 * dy + (ln ? -0.32 : 0) + (s < 0.12 ? -0.15 : 0), ln ? (v < 0.12 ? '(' : ')') : (s < 0.12 ? '@' : null)];
        }
        const edge = reach - s < 0.07, seam = da > 0.86;
        return [h.pal, 0.72 - 0.22 * dx - 0.28 * dy + (edge || seam ? -0.38 : 0), edge ? '_' : (seam ? '|' : null)];
      }
      case 'garden': {
        // Flat open face: wavy edge, three rings of petal arcs, and a swirled middle.
        const reach = 0.84 + 0.16 * Math.pow(Math.abs(Math.cos(3.5 * ph)), 0.6);
        if (s > reach) return null;
        if (s < 0.26) { const ln = fr(2 * ph / 6.2832 + s * 3.5) < 0.28; return [h.pal, 0.3 + 0.6 * s + (ln ? -0.2 : 0), ln ? ':' : null]; }
        const ring = s < 0.5 ? 0 : s < 0.72 ? 1 : 2, k = [5, 7, 9][ring], st = [0.26, 0.5, 0.72][ring], sp = [0.24, 0.22, 0.28][ring];
        const local = (s - st) / sp, arc = Math.pow(Math.abs(Math.sin(k * (ph + ring * 0.4) / 2)), 0.7);
        const edge = local > 0.62 + 0.35 * (1 - arc), seam = arc < 0.18;
        return [h.pal, 0.42 + 0.45 * s - 0.06 * dx - 0.08 * dy + (edge || seam ? -0.3 : 0), edge ? '-' : (seam ? ':' : null)];
      }
      case 'peony': {
        if (s > 0.8 + 0.2 * Math.pow(Math.abs(Math.cos(4.5 * ph)), 0.5)) return null;
        const line = fr(s * 3.3 + 0.12 * Math.sin(9 * ph + s * 4)) < 0.18 && s > 0.15;
        return [h.pal, 0.66 - 0.22 * dx - 0.28 * dy + 0.1 * (1 - s) + (line ? -0.36 : 0), line ? ':' : null];
      }
      case 'sunflower': {
        if (s < 0.4) {
          const seed = fr(ph * 30 / 6.2832 + s * 6) < 0.5;
          return [BROWN, 0.55 - 0.25 * dx - 0.3 * dy + (seed ? 0.15 : -0.1) + (s > 0.36 ? -0.25 : 0), s < 0.12 ? '@' : (seed ? 'o' : '.')];
        }
        const da = petalDa(ph, 16), reach = 0.42 + 0.58 * (1 - Math.pow(da, 1.4));
        if (s > reach) return null;
        const edge = reach - s < 0.08 || da > 0.85;
        return [h.pal, 0.68 - 0.18 * dx - 0.25 * dy + (s - 0.4) * 0.2 + (edge ? -0.35 : 0), edge ? ':' : null];
      }
      case 'daisy': {
        if (s < 0.24) return [DAISY_C, 0.7 - 0.3 * dx - 0.35 * dy - (s > 0.19 ? 0.3 : 0), s < 0.1 ? '@' : 'o'];
        const da = petalDa(ph, 18), reach = 0.3 + 0.7 * (1 - Math.pow(da, 0.55));
        if (s > reach) return null;
        const edge = reach - s < 0.07 || da > 0.8;
        return [h.pal, 0.7 - 0.18 * dx - 0.22 * dy + (edge ? -0.4 : 0), edge ? '.' : null];
      }
      case 'lily': {
        const da = petalDa(ph, 6), reach = 0.2 + 0.8 * (1 - Math.pow(da, 1.1));
        if (s > reach && s > 0.12) {
          const sa = fr((ph + 0.52) * 6 / 6.2832);
          if (Math.abs(sa - 0.5) < 0.05 && s < 0.62) return [GRN, 0.6, '|'];
          if (Math.abs(sa - 0.5) < 0.09 && s >= 0.62 && s < 0.72) return [ORANGE, 0.75, '*'];
          return null;
        }
        if (s < 0.1) return [GRN, 0.55, 'o'];
        const mid = da < 0.16, edge = reach - s < 0.07;
        const spk = !mid && da < 0.5 && s > 0.2 && s < 0.55 && fr(Math.sin(ph * 97 + s * 41) * 43758) < 0.15;
        return [h.pal, (spk ? 0.25 : 0.66) - 0.2 * dx - 0.25 * dy + (mid ? -0.18 : 0) + (edge ? -0.35 : 0) + (s < 0.25 ? -0.2 : 0), edge ? ':' : (spk ? '.' : null)];
      }
      case 'tulip': {
        const v = (1 - dy) / 2;
        if (v < 0 || v > 1) return null;
        const hw = 0.62 * Math.sin(Math.PI * 0.5 * clamp(v * 1.45 + 0.08, 0, 1));
        if (hw <= 0 || Math.abs(dx) > hw) return null;
        const xn = dx / hw, top = 0.7 + 0.3 * Math.pow(Math.abs(Math.cos(1.5 * Math.PI * xn)), 0.6);
        if (v > top) return null;
        const seam = Math.abs(Math.abs(xn) - 0.34) < 0.1 && v > 0.28, edge = Math.abs(xn) > 0.88 || top - v < 0.05;
        return [h.pal, 0.62 - 0.32 * xn + 0.12 * v + (seam || edge ? -0.32 : 0), seam ? '|' : (edge ? ':' : null)];
      }
      case 'orchid': {
        const a = Math.atan2(-dy, dx);
        if (s < 0.16) return [YEL, 0.8 - 0.3 * dy, '@'];
        const dl = Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2)));
        if (dl < 0.5 && s < 0.55 * Math.cos(dl / 0.5 * Math.PI / 2) + 0.1) return [LIP, 0.7 - 0.3 * dy, null];
        const P = [[Math.PI / 2, 0.32, 1.0], [Math.PI / 2 + 2.1, 0.3, 0.95], [Math.PI / 2 - 2.1, 0.3, 0.95], [0.25, 0.62, 0.9], [Math.PI - 0.25, 0.62, 0.9]];
        let inside = false, edge = 1;
        for (const q of P) {
          const da = Math.abs(Math.atan2(Math.sin(a - q[0]), Math.cos(a - q[0])));
          if (da < q[1]) {
            const lim = q[2] * Math.pow(Math.cos(da / q[1] * Math.PI / 2), 0.45);
            if (s < lim) { inside = true; edge = Math.min(edge, lim - s, (q[1] - da) * s); }
          }
        }
        if (!inside) return null;
        const ln = edge < 0.06;
        return [h.pal, 0.72 - 0.2 * dx - 0.25 * dy + (ln ? -0.35 : 0), ln ? ':' : null];
      }
    }
    return null;
  }

  // opts: { fontPx: number | (width, height) => number, startBloomed: bool, onBloomed: fn }
  function createBouquet(canvas, config, opts) {
    opts = opts || {};
    const ctx = canvas.getContext('2d');
    let cfg = normalizeConfig(config);
    let scene = buildScene(cfg);
    let W, H, cw, chh, cols, rows;
    let ry = 0, rx = 0.28, zoom = opts.zoom || 1, boost = false, drag = false, lx = 0, ly = 0, tm = 0;
    let prog = opts.startBloomed ? 1 : 0, playing = false, bloomedFired = !!opts.startBloomed;
    const ptrs = new Map();
    let pinch0 = 0, zoom0 = 1, running = true;
    let dz = false, dzY = 0, tapAt = 0, tapX = 0, tapY = 0, downAt = 0, downX = 0, downY = 0;
    // People who ask their device for less motion get a still bouquet (they can still drag it)
    // and a quick bloom instead of the slow one.
    const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let calm = !!(mq && mq.matches);
    if (mq) { const f = e => { calm = e.matches; }; mq.addEventListener ? mq.addEventListener('change', f) : mq.addListener(f); }

    function size() {
      const dpr = window.devicePixelRatio || 1;
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const fp = typeof opts.fontPx === 'function' ? opts.fontPx(W, H) : (opts.fontPx || 11);
      // Small characters look thin and dull on phones: draw them bold and a bit brighter.
      boost = fp <= 8;
      ctx.font = (boost ? 'bold ' : '') + fp + 'px ui-monospace, Menlo, Consolas, monospace';
      cw = ctx.measureText('M').width;
      chh = Math.round(fp * 1.18);
      cols = Math.max(10, Math.floor(W / cw));
      rows = Math.max(10, Math.floor(H / chh));
    }

    function frame() {
      if (!running) return;
      if (!calm) tm += 0.016; // twinkle of the sparkles
      if (!drag && !calm) ry += 0.0028;
      if (playing) {
        prog = Math.min(1, prog + (calm ? 0.04 : 0.005));
        if (prog >= 1) { playing = false; if (!bloomedFired) { bloomedFired = true; opts.onBloomed && opts.onBloomed(); } }
      }
      const n = cols * rows, zb = new Float32Array(n).fill(-1e9), ch = new Array(n), col = new Array(n);
      const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
      // Fit the bouquet (about 2.65 units wide, 2.5 tall) to the canvas, then apply zoom.
      const pxPerUnit = Math.min(W / 2.65, H / 2.5) * 0.95;
      const sc = 5 * pxPerUnit / chh * zoom, asp = chh / cw;
      const P = (x, y, z) => {
        const xr = x * cy + z * sy, zr = -x * sy + z * cy, yp = y - 0.15, yt = yp * cx - zr * sx, zt = yp * sx + zr * cx, f = sc / (5 - zt);
        return [cols / 2 + xr * f * asp, rows / 2 - yt * f, zt, f];
      };
      const plot = (c, r, z, k, cl) => {
        if (c < 0 || c >= cols || r < 0 || r >= rows) return;
        const i = r * cols + c;
        if (z <= zb[i]) return;
        zb[i] = z; ch[i] = k; col[i] = cl;
      };
      for (const p of scene.pts) {
        if (p[7] > prog) continue;
        const q = P(p[0], p[1], p[2]);
        const nx = p[3] * cy + p[5] * sy, nz0 = -p[3] * sy + p[5] * cy, ny = p[4] * cx - nz0 * sx, nz = p[4] * sx + nz0 * cx;
        let d = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
        if (d < 0) d = -d * 0.55;
        const b = Math.min(0.999, Math.max(0, 0.25 + 0.75 * d + p[8]));
        plot(Math.floor(q[0]), Math.floor(q[1]), q[2] + (p[9] ? 0.04 : 0), p[9] || SH[Math.floor(b * SH.length)], pick(p[6], b));
      }
      for (const h of scene.heads) {
        if (h.t > prog) continue;
        const g = Math.min(1, (prog - h.t) / 0.12), q = P(h.p[0], h.p[1], h.p[2]), Rx = h.R * g * q[3] * asp, Ry = h.R * g * q[3];
        if (Ry < 0.5) continue;
        const dim = -0.35 * (1 - Math.min(1, Math.max(0, (q[2] + 0.6) / 1.2)));
        for (let r = Math.floor(q[1] - Ry) - 1; r <= q[1] + Ry + 1; r++) {
          const dy = (r + 0.5 - q[1]) / Ry;
          for (let c = Math.floor(q[0] - Rx) - 1; c <= q[0] + Rx + 1; c++) {
            const dx = (c + 0.5 - q[0]) / Rx, res = shape(h, dx, dy);
            if (!res) continue;
            const b = Math.min(0.999, Math.max(0, res[1] + dim));
            plot(c, r, q[2] + 0.08 * (1 - Math.hypot(dx, dy)), res[2] || PS[Math.floor(b * PS.length)], pick(res[0], b));
          }
        }
      }
      for (const b of scene.babies) {
        if (b[2] > prog) continue;
        const q = P(b[0][0], b[0][1], b[0][2]), tw = Math.sin(tm * 2 + b[1]);
        plot(Math.floor(q[0]), Math.floor(q[1]), q[2] + 0.05, tw > 0.6 ? '*' : '.', q[2] < -0.3 ? [150, 150, 160] : (tw > 0.6 ? [255, 255, 255] : [230, 230, 240]));
      }
      if (prog > 0.3) {
        for (const s of scene.spark) {
          const q = P(s[0][0], s[0][1], s[0][2]), tw = Math.sin(tm * s[2] + s[1]);
          if (tw > 0.85) plot(Math.floor(q[0]), Math.floor(q[1]), q[2], '*', [255, 255, 255]);
          else if (tw > 0.4) plot(Math.floor(q[0]), Math.floor(q[1]), q[2], '+', [255, 200, 225]);
          else if (tw > 0) plot(Math.floor(q[0]), Math.floor(q[1]), q[2], '.', [255, 150, 190]);
        }
      }
      ctx.clearRect(0, 0, W, H);
      ctx.textBaseline = 'top';
      for (let i = 0; i < n; i++) {
        if (!ch[i]) continue;
        const c = col[i];
        ctx.fillStyle = boost
          ? 'rgb(' + Math.min(255, c[0] * 1.12 + 8 | 0) + ',' + Math.min(255, c[1] * 1.12 + 8 | 0) + ',' + Math.min(255, c[2] * 1.12 + 8 | 0) + ')'
          : 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
        ctx.fillText(ch[i], (i % cols) * cw, ((i / cols) | 0) * chh);
      }
      requestAnimationFrame(frame);
    }

    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', e => {
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      dz = false;
      if (ptrs.size === 1) {
        const now = performance.now();
        // Tap, then tap again and hold: dragging down zooms in, up zooms out (like Google Maps).
        if (e.pointerType !== 'mouse' && now - tapAt < 300 && Math.hypot(e.clientX - tapX, e.clientY - tapY) < 40) { dz = true; dzY = e.clientY; zoom0 = zoom; drag = false; tapAt = 0; }
        else { drag = true; lx = e.clientX; ly = e.clientY; }
        downAt = now; downX = e.clientX; downY = e.clientY;
      }
      else if (ptrs.size === 2) { const a = [...ptrs.values()]; pinch0 = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); zoom0 = zoom; }
    });
    canvas.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 2) {
        const a = [...ptrs.values()];
        if (pinch0 > 0) zoom = Math.max(0.6, Math.min(2.5, zoom0 * Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) / pinch0));
        return;
      }
      if (dz) { zoom = Math.max(0.6, Math.min(2.5, zoom0 * Math.exp((e.clientY - dzY) / 180))); return; }
      if (!drag) return;
      ry += (e.clientX - lx) * 0.01;
      rx = Math.max(-0.3, Math.min(0.9, rx + (e.clientY - ly) * 0.005));
      lx = e.clientX; ly = e.clientY;
    });
    const up = e => {
      ptrs.delete(e.pointerId);
      if (ptrs.size === 0 && !dz && e.type === 'pointerup' && performance.now() - downAt < 250 && Math.hypot(e.clientX - downX, e.clientY - downY) < 12) { tapAt = performance.now(); tapX = e.clientX; tapY = e.clientY; }
      if (ptrs.size === 0) dz = false;
      if (ptrs.size === 1) { const a = [...ptrs.values()][0]; lx = a[0]; ly = a[1]; drag = true; }
      if (ptrs.size === 0) drag = false;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(0.6, Math.min(2.5, zoom * (e.deltaY < 0 ? 1.1 : 0.9))); }, { passive: false });
    window.addEventListener('resize', size);
    // Re-measure whenever the canvas changes size (expand, shrink on scroll), so it never looks stretched.
    if (window.ResizeObserver) new ResizeObserver(() => size()).observe(canvas);

    size();
    requestAnimationFrame(frame);

    return {
      setConfig(c) { cfg = normalizeConfig(c); scene = buildScene(cfg); },
      play() { prog = 0; playing = true; bloomedFired = false; },
      clear() { prog = 0; playing = false; bloomedFired = false; },
      setZoom(z) { zoom = Math.max(0.6, Math.min(2.5, z)); },
      resize: size,
      stop() { running = false; },
    };
  }

  global.Bouquet = {
    create: createBouquet, normalizeConfig, messageLines, flowerWords, color, rgbToHex, SYMBOLS,
    COLORS, FLOWERS, DEFAULT_CONFIG, MAX_TYPES, MAX_BLOOMS, MAX_ORCHIDS, MAX_ACCENT,
  };
})(window);
