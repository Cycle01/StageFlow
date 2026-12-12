// Map labels for the 3D view, shared by sceneEngine.ts (web) and webviewHtml.ts (phones).
// Kept as one plain-JS source string because the phone engine runs inside a WebView: the web engine
// evaluates it once with `new Function`, the WebView page inlines it. One design, one place to change it.
//
// Design (Night Poster layout in the app's colours): sharp 4 px corners, opaque near-black cards, a solid
// colour block for the number that matters (queue minutes), white text, a pointer tip that sits exactly on
// the place. No glow. Each vendor has a full card and a compact minutes chip; sfDeclutter picks per frame.
export const LABEL_JS = String.raw`
var SF_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
var SF_INK = '#110A10', SF_TEXT = '#FFF4FA', SF_ACCENT = '#FF9ACB';
var SF_LEVEL = { short: 'SHORT QUEUE', moderate: 'BUSY', surge: 'SURGE', unknown: 'NO DATA' };
function sfShort(name, max) {
  var c = name.replace(/\s*\([^)]*\)/g, '').trim();
  return c.length > max ? c.slice(0, max - 1) + '…' : c;
}
function sfBox(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r); ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r); ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
}
/** Canvas for a card body w x h with a pointer tip of height t under its centre (context translated to the card). */
function sfCanvas(w, h, t, S) {
  var c = document.createElement('canvas'); c.width = Math.ceil(w + 6 * S); c.height = Math.ceil(h + t + 6 * S);
  var ctx = c.getContext('2d'); ctx.translate(3 * S, 3 * S); return { c: c, ctx: ctx };
}
function sfTip(ctx, w, h, t, fill) {
  ctx.beginPath(); ctx.moveTo(w / 2 - t * 0.8, h - 1); ctx.lineTo(w / 2, h + t); ctx.lineTo(w / 2 + t * 0.8, h - 1); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
}
/** kind: 'vendor' | 'chip' | 'stage' | 'poi' | 'here' | 'exit'. Returns { canvas, aspect }. */
function sfLabel(kind, o) {
  var S = 2, R = 4 * S, T = 7 * S, k, ctx;
  if (kind === 'vendor') {
    var name = sfShort(o.name, 22);
    var m = document.createElement('canvas').getContext('2d'); m.font = '700 ' + (14 * S) + 'px ' + SF_FONT;
    var block = 46 * S, h = 40 * S, w = block + Math.max(m.measureText(name).width, 70 * S) + 22 * S;
    k = sfCanvas(w, h, T, S); ctx = k.ctx;
    sfBox(ctx, 0, 0, w, h, R); ctx.fillStyle = SF_INK; ctx.fill();
    if (o.selected) { ctx.lineWidth = 2.5 * S; ctx.strokeStyle = '#FFFFFF'; ctx.stroke(); }
    ctx.save(); sfBox(ctx, 0, 0, w, h, R); ctx.clip(); ctx.fillStyle = o.tint; ctx.fillRect(0, 0, block, h); ctx.restore();
    ctx.fillStyle = SF_INK; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    var num = String(o.minutes).replace(/m$/, '');
    ctx.font = '900 ' + (19 * S) + 'px ' + SF_FONT; ctx.fillText(num, block / 2, 23 * S);
    ctx.font = '800 ' + (8.5 * S) + 'px ' + SF_FONT; ctx.fillText(num === '?' ? '' : 'MIN', block / 2, 33 * S);
    ctx.textAlign = 'left'; ctx.fillStyle = SF_TEXT; ctx.font = '700 ' + (14 * S) + 'px ' + SF_FONT; ctx.fillText(name, block + 10 * S, 18 * S);
    ctx.fillStyle = o.offer ? '#FFC266' : o.tint; ctx.font = '800 ' + (8.5 * S) + 'px ' + SF_FONT;
    ctx.fillText(o.offer ? 'FLASH OFFER · ' + (SF_LEVEL[o.level] || '') : (SF_LEVEL[o.level] || ''), block + 10 * S, 32 * S);
    sfTip(ctx, w, h, T, o.selected ? '#FFFFFF' : SF_INK);
    return { canvas: k.c, aspect: k.c.width / k.c.height };
  }
  if (kind === 'chip') {
    var txt = String(o.minutes); var cw = (txt.length > 2 ? 40 : 34) * S, ch = 24 * S;
    k = sfCanvas(cw, ch, T * 0.8, S); ctx = k.ctx;
    sfBox(ctx, 0, 0, cw, ch, R); ctx.fillStyle = o.tint; ctx.fill(); ctx.lineWidth = 2 * S; ctx.strokeStyle = SF_INK; ctx.stroke();
    ctx.fillStyle = SF_INK; ctx.font = '900 ' + (12.5 * S) + 'px ' + SF_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, cw / 2, ch / 2 + 1 * S); sfTip(ctx, cw, ch, T * 0.8, SF_INK);
    return { canvas: k.c, aspect: k.c.width / k.c.height };
  }
  if (kind === 'stage' || kind === 'here' || kind === 'exit') {
    var text = kind === 'stage' ? sfShort(o.name, 26).toUpperCase() : kind === 'here' ? 'YOU' : 'EXIT · ' + sfShort(o.name.replace(/\s*\(.*$/, ''), 18).toUpperCase();
    var mm = document.createElement('canvas').getContext('2d'); mm.font = '900 ' + (14 * S) + 'px ' + SF_FONT;
    var lead = kind === 'here' ? 0 : 26 * S, H = 32 * S, W = mm.measureText(text).width + lead + 22 * S;
    k = sfCanvas(W, H, T, S); ctx = k.ctx;
    var fill = kind === 'here' ? '#2F5BFF' : kind === 'exit' ? '#00A85A' : (o.highlighted ? SF_ACCENT : SF_INK);
    sfBox(ctx, 0, 0, W, H, R); ctx.fillStyle = fill; ctx.fill();
    if (kind === 'stage') { ctx.fillStyle = SF_ACCENT; ctx.fillRect(0, H - 3 * S, W, 3 * S); }
    ctx.fillStyle = kind === 'stage' && o.highlighted ? SF_INK : '#FFFFFF'; ctx.textBaseline = 'middle';
    if (kind === 'stage') { ctx.font = '900 ' + (15 * S) + 'px ' + SF_FONT; ctx.textAlign = 'center'; ctx.fillText('♫', 15 * S, H / 2); }
    if (kind === 'exit') { ctx.font = '900 ' + (15 * S) + 'px ' + SF_FONT; ctx.textAlign = 'center'; ctx.fillText('➜', 15 * S, H / 2); }
    ctx.font = '900 ' + (14 * S) + 'px ' + SF_FONT; ctx.textAlign = 'left'; ctx.fillText(text, lead + 11 * S, H / 2 + 1 * S);
    sfTip(ctx, W, H, T, fill);
    return { canvas: k.c, aspect: k.c.width / k.c.height };
  }
  // poi / staff glyph: square badge, white for facilities, solid colour for help staff
  var G = { first_aid: ['+', '#E5243B'], security: ['!', '#E5243B'], water: ['H2O', '#0E7490'], toilets: ['WC', '#0E7490'],
    shuttle_stop: ['BUS', '#0E7490'], rideshare: ['CAR', '#0E7490'], medic: ['+', '#E5243B'], police: ['P', '#3D6FE8'],
    fire: ['F', '#F2711C'], steward: ['S', '#C79A00'], help_desk: ['i', '#1593B5'] }[o.category] || ['•', '#0E7490'];
  var B = 34 * S;
  k = sfCanvas(B, B, 0, S); ctx = k.ctx;
  sfBox(ctx, 0, 0, B, B, 6 * S); ctx.fillStyle = o.staff ? G[1] : '#FFFFFF'; ctx.fill();
  ctx.lineWidth = 3 * S; ctx.strokeStyle = o.staff ? '#FFFFFF' : G[1]; ctx.stroke();
  ctx.fillStyle = o.staff ? '#FFFFFF' : G[1]; ctx.font = '900 ' + ((G[0].length > 1 ? 11 : 19) * S) + 'px ' + SF_FONT;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(G[0], B / 2, B / 2 + 1 * S);
  return { canvas: k.c, aspect: 1 };
}

/**
 * Hide labels that would overlap on screen. entries are sorted by priority (highest first) and look like
 * { full: Sprite, compact?: Sprite, pinned?: bool }. Sprites use sizeAttenuation false. far = camera zoomed
 * out: vendors start as compact chips. Sets userData.targetOpacity; sfFade eases opacity there.
 */
function sfDeclutter(entries, camera, W, H, THREE, far) {
  var v = sfDeclutter.v || (sfDeclutter.v = new THREE.Vector3());
  var P = camera.projectionMatrix.elements, placed = [], pad = 3;
  function rectOf(sprite) {
    sprite.getWorldPosition(v); v.project(camera);
    if (v.z > 1 || v.x < -1.3 || v.x > 1.3 || v.y < -1.3 || v.y > 1.3) return null;
    var w = P[0] * sprite.scale.x * 0.5 * W, h = P[5] * sprite.scale.y * 0.5 * H;
    var x = (v.x + 1) / 2 * W - w * sprite.center.x, y = (1 - v.y) / 2 * H - h * (1 - sprite.center.y);
    return [x - pad, y - pad, x + w + pad, y + h + pad];
  }
  function free(r) {
    for (var i = 0; i < placed.length; i++) { var p = placed[i]; if (r[0] < p[2] && r[2] > p[0] && r[1] < p[3] && r[3] > p[1]) return false; }
    return true;
  }
  for (var i = 0; i < entries.length; i++) {
    var e = entries[i], showFull = false, showCompact = false;
    var rf = (!e.compact || !far || e.pinned) ? rectOf(e.full) : null;
    if (rf && (e.pinned || free(rf))) { placed.push(rf); showFull = true; }
    else if (e.compact) { var rc = rectOf(e.compact); if (rc && free(rc)) { placed.push(rc); showCompact = true; } }
    e.full.userData.targetOpacity = showFull ? 1 : 0;
    if (e.compact) e.compact.userData.targetOpacity = showCompact ? 1 : 0;
  }
}
function sfFade(entries, dt) {
  var k = Math.min(1, dt * 10);
  for (var i = 0; i < entries.length; i++) {
    var list = entries[i].compact ? [entries[i].full, entries[i].compact] : [entries[i].full];
    for (var j = 0; j < list.length; j++) {
      var s = list[j], m = s.material, u = s.userData;
      var target = (u.targetOpacity == null ? 1 : u.targetOpacity) * (u.baseOpacity == null ? 1 : u.baseOpacity);
      m.opacity += (target - m.opacity) * k; s.visible = m.opacity > 0.03;
    }
  }
}
`;

/** Height of a label on screen, as a fraction of the viewport height (sprites use sizeAttenuation: false). */
export const LABEL_SCREEN_HEIGHT = { vendor: 0.068, chip: 0.044, stage: 0.054, here: 0.05, exit: 0.056, poi: 0.04 } as const;
