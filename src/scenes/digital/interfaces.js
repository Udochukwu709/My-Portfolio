// Device interfaces and floating cards, redrawn as crisp canvas textures.
// Content follows the original artwork (UP.png): the "CADD" landing page on
// the laptop, the interiors shop on the phone, and the three cards. The
// card titles are kept; their garbled body text is replaced by one clean
// line each (approved by the user on 2026-12-08).

const GROTESK = "'Space Grotesk', 'Helvetica Neue', Arial, sans-serif";

export const CARD_COPY = {
  order: { title: 'New Order', line: 'Website package · starts Monday' },
  message: { title: 'Client Message', line: '“The new homepage looks amazing.”' },
  sales: { title: 'Sales', value: '+120%', line: 'Conversions after the redesign' },
};

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function font(weight, px, family = GROTESK) {
  return `${weight} ${px}px ${family}`;
}

/** Laptop screen, 16:10. */
export function drawLaptopScreen(W = 2048) {
  const H = Math.round(W * 0.625);
  const [c, ctx] = canvas(W, H);
  const s = W / 2048;

  ctx.fillStyle = '#fbfbfa';
  ctx.fillRect(0, 0, W, H);
  // soft light falloff, like a real panel
  const g = ctx.createRadialGradient(W * 0.55, H * 0.45, 0, W * 0.55, H * 0.45, W * 0.75);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(225,226,230,.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // nav
  ctx.fillStyle = '#121212';
  ctx.font = font(700, 62 * s);
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = `${-1.5 * s}px`;
  ctx.fillText('CADD', 110 * s, 120 * s);
  ctx.font = font(500, 42 * s);
  ctx.fillStyle = '#2a2a2a';
  const nav = ['Tour', 'Features', 'Pricing', 'Contact'];
  let x = 860 * s;
  for (const item of nav) {
    ctx.fillText(item, x, 122 * s);
    x += ctx.measureText(item).width + 64 * s;
  }
  rr(ctx, x - 12 * s, 86 * s, 190 * s, 70 * s, 35 * s);
  ctx.strokeStyle = '#7d8de8';
  ctx.lineWidth = 3 * s;
  ctx.stroke();
  ctx.fillStyle = '#4a63e6';
  ctx.font = font(700, 36 * s);
  ctx.textAlign = 'center';
  ctx.fillText('Sign up', x + 83 * s, 123 * s);

  // headline
  ctx.fillStyle = '#0c0c0c';
  ctx.font = font(700, 200 * s);
  ctx.letterSpacing = `${-8 * s}px`; // tight tracking on the bold headline
  const lines = ['Get Your', 'Professional', 'Website', 'Today!'];
  lines.forEach((t, i) => ctx.fillText(t, W * 0.52, (350 + i * 182) * s));

  // CTA
  const bw = 500 * s, bh = 136 * s, bx = W * 0.52 - bw / 2, by = 1050 * s;
  ctx.shadowColor = 'rgba(60,90,240,.35)';
  ctx.shadowBlur = 40 * s;
  ctx.shadowOffsetY = 12 * s;
  rr(ctx, bx, by, bw, bh, bh / 2);
  const bg = ctx.createLinearGradient(bx, by, bx, by + bh);
  bg.addColorStop(0, '#5b7cff');
  bg.addColorStop(1, '#3f60f0');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#ffffff';
  ctx.font = font(700, 54 * s);
  ctx.letterSpacing = `${-1 * s}px`;
  ctx.fillText('ORDER NOW', W * 0.52, by + bh / 2 + 2 * s);
  ctx.textAlign = 'left';
  ctx.letterSpacing = '0px';
  return c;
}

/** Interiors shop on the phone (portrait ~ 1:2.16). */
export function drawPhoneScreen(W = 900) {
  const H = Math.round(W * 2.16);
  const [c, ctx] = canvas(W, H);
  const s = W / 900;
  ctx.fillStyle = '#fafaf9';
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'middle';

  // status bar
  ctx.fillStyle = '#111';
  ctx.font = font(700, 34 * s);
  ctx.fillText('9:41', 70 * s, 64 * s);
  rr(ctx, W - 150 * s, 50 * s, 64 * s, 28 * s, 8 * s);
  ctx.fill();

  ctx.font = font(700, 54 * s);
  ctx.fillText('Interiors · Home', 64 * s, 186 * s);
  ctx.fillStyle = '#9a9a96';
  ctx.font = font(500, 36 * s);
  ctx.fillText('New collection', 66 * s, 244 * s);

  // hero photo: warm interior (drawn, no photo asset)
  const px = 50 * s, py = 290 * s, pw = W - 100 * s, ph = 560 * s;
  ctx.save();
  rr(ctx, px, py, pw, ph, 34 * s);
  ctx.clip();
  let g = ctx.createLinearGradient(px, py, px + pw, py + ph);
  g.addColorStop(0, '#8a6f58');
  g.addColorStop(1, '#3f3027');
  ctx.fillStyle = g;
  ctx.fillRect(px, py, pw, ph);
  ctx.fillStyle = 'rgba(255,235,210,.18)'; // window light
  ctx.fillRect(px + pw * 0.6, py + 40 * s, pw * 0.28, ph * 0.5);
  ctx.fillStyle = '#2c221c'; // sofa
  rr(ctx, px + 40 * s, py + ph * 0.62, pw * 0.7, ph * 0.26, 24 * s);
  ctx.fill();
  ctx.fillStyle = '#4c3b30';
  rr(ctx, px + 60 * s, py + ph * 0.55, pw * 0.3, ph * 0.13, 18 * s);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = font(700, 54 * s);
  ctx.fillText('Calm Living', px + 40 * s, py + 76 * s);
  ctx.font = font(500, 36 * s);
  ctx.fillText('Shop the room', px + 40 * s, py + 130 * s);

  // pills
  const pill = (label, x, y, w) => {
    rr(ctx, x, y, w, 84 * s, 42 * s);
    ctx.strokeStyle = '#d4d4d0';
    ctx.lineWidth = 3 * s;
    ctx.stroke();
    ctx.fillStyle = '#3a3a38';
    ctx.font = font(500, 34 * s);
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + 43 * s);
    ctx.textAlign = 'left';
  };
  pill('Explore rooms', 70 * s, 900 * s, 330 * s);
  pill('Bookmark', 430 * s, 900 * s, 230 * s);

  // two product tiles
  const ty = 1030 * s, tw = (W - 130 * s) / 2, th = 420 * s;
  [[50 * s, '#e9e6e1', 'chair'], [80 * s + tw, '#d9d4cc', 'vase']].forEach(([tx, col, kind]) => {
    ctx.save();
    rr(ctx, tx, ty, tw, th, 28 * s);
    ctx.clip();
    ctx.fillStyle = col;
    ctx.fillRect(tx, ty, tw, th);
    if (kind === 'chair') {
      g = ctx.createRadialGradient(tx + tw * 0.42, ty + th * 0.4, 10 * s, tx + tw * 0.5, ty + th * 0.55, tw * 0.45);
      g.addColorStop(0, '#5a6068');
      g.addColorStop(1, '#1d2126');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(tx + tw * 0.5, ty + th * 0.55, tw * 0.3, th * 0.3, -0.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#b8ad9e';
      rr(ctx, tx + tw * 0.35, ty + th * 0.35, tw * 0.3, th * 0.45, 30 * s);
      ctx.fill();
      ctx.fillStyle = '#8f8576';
      ctx.fillRect(tx + tw * 0.46, ty + th * 0.2, tw * 0.08, th * 0.18);
    }
    ctx.restore();
  });
  ctx.fillStyle = '#1a1a1a';
  ctx.font = font(700, 42 * s);
  ctx.fillText('Studio Chair', 60 * s, 1500 * s);
  ctx.fillStyle = '#8a8a86';
  ctx.font = font(500, 34 * s);
  ctx.fillText('Oak & linen', 60 * s, 1552 * s);

  pill('Essential furniture', 60 * s, 1630 * s, 420 * s);
  pill('Contact', 500 * s, 1630 * s, 220 * s);

  // tab bar
  ctx.fillStyle = '#f0efec';
  ctx.fillRect(0, H - 200 * s, W, 200 * s);
  ['#2b2b2b', '#4a63e6', '#2b2b2b', '#2b2b2b'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(W * (0.18 + i * 0.213), H - 120 * s, 22 * s, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = '#111';
  rr(ctx, W / 2 - 140 * s, H - 36 * s, 280 * s, 10 * s, 5 * s);
  ctx.fill();
  return c;
}

/** Word-wrapped text; returns the y after the last line. */
function wrapText(ctx, text, x, y, maxW, lineH) {
  let line = '';
  for (const word of text.split(' ')) {
    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > maxW) {
      ctx.fillText(line, x, y);
      line = word;
      y += lineH;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, y);
  return y + lineH;
}

/** Small "reply" glyph tile used on two of the cards. */
function iconTile(ctx, x, y, size, dark) {
  rr(ctx, x, y, size, size, size * 0.22);
  ctx.fillStyle = dark ? 'rgba(20,20,22,.22)' : 'rgba(255,255,255,.22)';
  ctx.fill();
  ctx.strokeStyle = dark ? 'rgba(20,20,22,.3)' : 'rgba(255,255,255,.35)';
  ctx.lineWidth = size * 0.03;
  ctx.stroke();
  ctx.strokeStyle = dark ? '#121214' : '#f5f5f5';
  ctx.lineWidth = size * 0.07;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + size * 0.6, y + size * 0.28);
  ctx.lineTo(x + size * 0.6, y + size * 0.58);
  ctx.quadraticCurveTo(x + size * 0.6, y + size * 0.72, x + size * 0.45, y + size * 0.72);
  ctx.lineTo(x + size * 0.36, y + size * 0.72);
  ctx.stroke();
}

/**
 * Card faces. Each returns { canvas, aspect } where aspect = width/height.
 * Frosted look is painted in (soft blurred light), not a glass shader.
 */
export function drawCard(kind, W = 1024) {
  const aspect = kind === 'sales' ? 1.38 : kind === 'message' ? 2.05 : 1.95;
  const H = Math.round(W / aspect);
  const [c, ctx] = canvas(W, H);
  const s = W / 1024;
  ctx.textBaseline = 'alphabetic';

  // base gradient per card, sampled from the artwork
  const g = ctx.createLinearGradient(0, 0, W, H);
  if (kind === 'order') {
    g.addColorStop(0, '#5f5246');
    g.addColorStop(0.55, '#a39686');
    g.addColorStop(1, '#d9d5cf');
  } else if (kind === 'message') {
    g.addColorStop(0, '#6b6f86');
    g.addColorStop(0.6, '#4f5682');
    g.addColorStop(1, '#3d436c');
  } else {
    g.addColorStop(0, '#f1f1f0');
    g.addColorStop(0.5, '#cfcfd0');
    g.addColorStop(1, '#38383b');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // frosted bloom: soft white light diffusing through the card
  const bloom = (x, y, r, a) => {
    const b = ctx.createRadialGradient(x, y, 0, x, y, r);
    b.addColorStop(0, `rgba(255,255,255,${a})`);
    b.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = b;
    ctx.fillRect(0, 0, W, H);
  };
  if (kind === 'order') bloom(W * 0.85, H * 0.55, W * 0.35, 0.55);
  if (kind === 'message') bloom(W * 0.3, H * 0.95, W * 0.45, 0.75);
  if (kind === 'sales') bloom(W * 0.2, H * 0.3, W * 0.5, 0.5);
  // faint film grain so gradients don't band
  const img = ctx.getImageData(0, 0, W, H);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 6;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);

  const ink = kind === 'message' ? '#0d0d10' : '#0f0f10';
  const copy = CARD_COPY[kind];
  ctx.fillStyle = ink;
  const body = (text, x, y, maxW) => {
    ctx.font = font(500, 54 * s);
    ctx.fillStyle = 'rgba(12,12,14,.86)';
    wrapText(ctx, text, x, y, maxW, 66 * s);
  };
  if (kind === 'sales') {
    ctx.font = font(500, 100 * s);
    ctx.fillText(copy.title, 96 * s, 230 * s);
    ctx.font = font(700, 196 * s);
    ctx.fillText(copy.value, 80 * s, 420 * s);
    body(copy.line, 90 * s, 540 * s, W - 200 * s);
    iconTile(ctx, W - 230 * s, 90 * s, 140 * s, false);
  } else {
    ctx.font = font(700, kind === 'message' ? 96 * s : 110 * s);
    ctx.fillText(copy.title, 80 * s, 175 * s);
    body(copy.line, 84 * s, 290 * s, W - 180 * s);
    if (kind === 'message') iconTile(ctx, W - 190 * s, 70 * s, 130 * s, true);
  }
  return { canvas: c, aspect };
}
