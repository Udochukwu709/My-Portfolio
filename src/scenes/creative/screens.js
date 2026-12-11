// Screen contents for Creative Technology, redrawn from the original artwork:
//   laptop — dark display with the white "< >" code mark;
//   tablet — white canvas with the electric-lime pen-tool Bézier path
//            (three anchors, one pair of handles, and the "+" add-point mark
//            where the stylus touches).
// The tablet path is drawn progressively: drawTablet() takes how far along
// the path the stylus has travelled, so the line appears behind the tip.

const LIME = '#c6ff1a';
const LIME_CORE = '#7ed000';   // readable on the white screen; lime halo around it
const LIME_GLOW = 'rgba(198,255,26,0.9)';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// ---- Laptop ---------------------------------------------------------------
export function createLaptopScreen(W = 1600) {
  const H = Math.round(W * 0.625);
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  let last = '';
  /** reveal: chevrons drawn 0 → 1. pulse: lime tint 0 → 1 (keystrokes). */
  function draw(reveal = 1, pulse = 0) {
    const key = `${reveal.toFixed(3)}|${pulse.toFixed(3)}`;
    if (key === last) return false;
    last = key;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#141518');
    g.addColorStop(1, '#060607');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // faint glass sheen
    const s = ctx.createLinearGradient(0, 0, W * 0.6, H);
    s.addColorStop(0, 'rgba(255,255,255,0.05)');
    s.addColorStop(0.5, 'rgba(255,255,255,0)');
    ctx.fillStyle = s;
    ctx.fillRect(0, 0, W, H);

    // "< >" — two chevrons, thin white strokes (as in the artwork)
    const cx = W * 0.5, cy = H * 0.42, h = H * 0.2, w = h * 0.5, gap = h * 0.42;
    const chev = [
      [[cx - gap, cy - h / 2], [cx - gap - w, cy], [cx - gap, cy + h / 2]],
      [[cx + gap, cy - h / 2], [cx + gap + w, cy], [cx + gap, cy + h / 2]],
    ];
    ctx.lineWidth = W * 0.0065;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const r = Math.round(243 + (198 - 243) * pulse), gC = Math.round(241 + (255 - 241) * pulse), b = Math.round(234 + (26 - 234) * pulse);
    ctx.strokeStyle = `rgb(${r},${gC},${b})`;
    if (pulse > 0) { ctx.shadowColor = LIME_GLOW; ctx.shadowBlur = W * 0.012 * pulse; }
    for (const pts of chev) {
      // each chevron is two strokes of equal length; draw by fraction
      const segs = [[pts[0], pts[1]], [pts[1], pts[2]]];
      segs.forEach(([a, z], k) => {
        const t = Math.min(1, Math.max(0, reveal * 2 - k));
        if (t <= 0) return;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t);
        ctx.stroke();
      });
    }
    ctx.shadowBlur = 0;
    return true;
  }
  draw(0, 0);
  return { canvas: c, draw };
}

// ---- Tablet ---------------------------------------------------------------
// Path in normalised screen coordinates (u right, v down), from the artwork.
export const PATH = {
  P0: [0.172, 0.074],
  H1a: [0.047, 0.152],   // P1's in-handle (sits at the tablet's left edge, by the laptop)
  P1: [0.357, 0.418],
  H1b: [0.66, 0.663],    // P1's out-handle
  P2: [0.816, 0.572],    // the "+" add-point
};

function cubic(p0, p1, p2, p3, t) {
  const m = 1 - t;
  return [
    m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0],
    m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1],
  ];
}

/**
 * Sampled path (in screen pixels for an aspect), with cumulative length,
 * so a fraction of the drawing maps to a point and a partial stroke.
 */
export function samplePath(aspect, n = 90) {
  const { P0, H1a, P1, H1b, P2 } = PATH;
  // pen-tool segments: P0 (no handle) → P1 (in-handle H1a); P1 (out-handle H1b) → P2
  const toXY = ([u, v]) => [u * aspect, v]; // isotropic space (height = 1)
  const segs = [[P0, P0, H1a, P1], [P1, H1b, P2, P2]].map((s) => s.map(toXY));
  const pts = [];
  segs.forEach((s, k) => {
    for (let i = k === 0 ? 0 : 1; i <= n; i++) pts.push(cubic(...s, i / n));
  });
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = len[len.length - 1];
  const s1 = len[n] / total; // where P1 falls along the path (0 … 1)
  const back = (p) => [p[0] / aspect, p[1]];
  function at(s) {
    const d = Math.min(1, Math.max(0, s)) * total;
    let i = 1;
    while (i < len.length - 1 && len[i] < d) i++;
    const t = (d - len[i - 1]) / Math.max(1e-9, len[i] - len[i - 1]);
    return back([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]);
  }
  return { at, s1, uv: pts.map(back), len, total };
}

export function createTabletScreen(W = 1100, aspect = 0.776) {
  const H = Math.round(W / aspect);
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const path = samplePath(aspect);
  const px = ([u, v]) => [u * W, v * H];
  let last = '';

  function ring(x, y, r, lw, fill = null) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.lineWidth = lw;
    ctx.stroke();
  }

  /**
   * state: {
   *   s: path drawn 0 → 1 (the stylus tip is at path.at(s)),
   *   handles: 0 → 1 (P1's handles pulled out),
   *   flash: [p0, p1, p2] brief brightening of each anchor (0 → 1),
   *   plus: 0 → 1 ("+" mark),
   *   contact: 0 → 1 (tip pressing: soft mark under it),
   *   tip: [u, v] or null,
   * }
   */
  function draw(st) {
    const key = JSON.stringify([st.s, st.handles, st.flash, st.plus, st.contact, st.tip].map((v) => (Array.isArray(v) ? v.map((x) => +(+x).toFixed(4)) : v == null ? null : +(+v).toFixed(4))));
    if (key === last) return false;
    last = key;

    ctx.fillStyle = '#f3f3f0';
    ctx.fillRect(0, 0, W, H);
    const lw = W * 0.0062;
    const rA = W * 0.026;           // anchor circle radius
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const glowOn = (k = 1) => { ctx.shadowColor = LIME_GLOW; ctx.shadowBlur = W * 0.014 * k; };
    const glowOff = () => { ctx.shadowBlur = 0; };

    // handles of P1 (straight line through P1, drawn out from it)
    if (st.handles > 0) {
      const p1 = px(PATH.P1);
      ctx.strokeStyle = LIME_CORE;
      ctx.lineWidth = lw * 0.8;
      glowOn(0.7);
      for (const h of [PATH.H1a, PATH.H1b]) {
        const e = px(h);
        const t = st.handles;
        const x = p1[0] + (e[0] - p1[0]) * t, y = p1[1] + (e[1] - p1[1]) * t;
        ctx.beginPath();
        ctx.moveTo(p1[0], p1[1]);
        ctx.lineTo(x, y);
        ctx.stroke();
        if (t > 0.92) { ctx.fillStyle = 'rgba(243,243,240,1)'; ring(e[0], e[1], rA * (t - 0.92) / 0.08, lw * 0.85, '#f3f3f0'); }
      }
      glowOff();
    }

    // the drawn path, up to the stylus
    if (st.s > 0) {
      const d = st.s * path.total;
      ctx.strokeStyle = LIME_CORE;
      ctx.lineWidth = lw;
      glowOn(1);
      ctx.beginPath();
      const pts = path.uv;
      let [x0, y0] = px(pts[0]);
      ctx.moveTo(x0, y0);
      for (let i = 1; i < pts.length; i++) {
        if (path.len[i] <= d) {
          const [x, y] = px(pts[i]);
          ctx.lineTo(x, y);
        } else {
          const [x, y] = px(path.at(st.s));
          ctx.lineTo(x, y);
          break;
        }
      }
      ctx.stroke();
      glowOff();
    }

    // anchors (circles appear when the stylus reaches them; brief flash)
    const anchors = [[PATH.P0, 0], [PATH.P1, path.s1]];
    anchors.forEach(([p, at], k) => {
      if (st.s < at - 1e-4 && !(k === 0 && st.flash[0] > 0)) return;
      const [x, y] = px(p);
      const f = st.flash[k] || 0;
      ctx.strokeStyle = LIME_CORE;
      glowOn(1 + f * 2.2);
      ring(x, y, rA * (1 + 0.25 * f), lw * (1 + 0.3 * f), f > 0 ? `rgba(198,255,26,${0.55 * f})` : '#f3f3f0');
      glowOff();
    });

    // "+" add-point at the end of the path
    if (st.plus > 0) {
      const [x, y] = px(PATH.P2);
      const f = st.flash[2] || 0;
      const r = rA * 1.45 * Math.min(1, st.plus * 1.4);
      ctx.strokeStyle = LIME_CORE;
      glowOn(1 + f * 2);
      ring(x, y, r, lw * 1.1, f > 0 ? `rgba(198,255,26,${0.5 * f})` : '#f3f3f0');
      const a = r * 0.55 * Math.min(1, Math.max(0, st.plus * 2 - 1));
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x - a, y); ctx.lineTo(x + a, y);
      ctx.moveTo(x, y - a); ctx.lineTo(x, y + a);
      ctx.stroke();
      glowOff();
    }

    // stylus contact: a soft lime mark under the tip while it presses
    if (st.tip && st.contact > 0) {
      const [x, y] = px(st.tip);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rA * 0.9);
      g.addColorStop(0, `rgba(198,255,26,${0.55 * st.contact})`);
      g.addColorStop(1, 'rgba(198,255,26,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rA * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    return true;
  }
  draw({ s: 0, handles: 0, flash: [0, 0, 0], plus: 0, contact: 0, tip: null });
  return { canvas: c, draw, path, aspect };
}

export const COLORS = { LIME, LIME_CORE };
