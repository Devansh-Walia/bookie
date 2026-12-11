/**
 * Collapses the rectangles a text selection produces into one box per line.
 *
 * `Range.getClientRects()` over the PDF.js text layer returns overlapping
 * boxes: a fully selected span yields a box for the element *and* one for its
 * text, neighbouring spans on the same line overlap, and line boxes can
 * overlap the line above. Drawn as semi-transparent fills, every overlap
 * darkens, so the middle lines of a multi-line highlight came out two or
 * three times as dark as the rest.
 *
 * Like pdfRenderScale.ts, this is authored as a source string so the exact
 * same text is injected into the WebView and evaluated in unit tests (under
 * Hermes `Function.prototype.toString()` would not give the source back).
 * It must stay self-contained plain JavaScript.
 *
 * Input and output rects are `{ x, y, width, height }` in page-relative units.
 */
export interface HighlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const MERGE_HIGHLIGHT_RECTS_SOURCE = `function mergeHighlightRects(input) {
  var EPS = 0.0005;
  var GAP = 0.004;
  var rects = [];
  var i, j;
  for (i = 0; i < (input || []).length; i++) {
    var r = input[i];
    if (!r || !(r.width > 0) || !(r.height > 0)) continue;
    rects.push({ x: r.x, y: r.y, width: r.width, height: r.height });
  }

  // Drop boxes that sit entirely inside another (element + text duplicates).
  var kept = [];
  for (i = 0; i < rects.length; i++) {
    var a = rects[i];
    var inside = false;
    for (j = 0; j < rects.length && !inside; j++) {
      if (i === j) continue;
      var b = rects[j];
      var contains =
        b.x <= a.x + EPS && b.y <= a.y + EPS &&
        b.x + b.width >= a.x + a.width - EPS &&
        b.y + b.height >= a.y + a.height - EPS;
      if (!contains) continue;
      var identical =
        Math.abs(a.x - b.x) <= EPS && Math.abs(a.y - b.y) <= EPS &&
        Math.abs(a.width - b.width) <= EPS && Math.abs(a.height - b.height) <= EPS;
      // Of two identical boxes keep the first one only.
      inside = identical ? j < i : true;
    }
    if (!inside) kept.push(a);
  }

  // Group into lines: boxes whose vertical extents mostly overlap.
  kept.sort(function (p, q) { return (p.y + p.height / 2) - (q.y + q.height / 2); });
  var lines = [];
  for (i = 0; i < kept.length; i++) {
    var k = kept[i];
    var line = lines.length ? lines[lines.length - 1] : null;
    if (line) {
      var overlap = Math.min(line.bottom, k.y + k.height) - Math.max(line.top, k.y);
      var minH = Math.min(line.bottom - line.top, k.height);
      if (overlap >= minH * 0.5) {
        line.items.push(k);
        line.top = Math.min(line.top, k.y);
        line.bottom = Math.max(line.bottom, k.y + k.height);
        continue;
      }
    }
    lines.push({ top: k.y, bottom: k.y + k.height, items: [k] });
  }

  // Within a line, join boxes that touch or nearly touch.
  var out = [];
  for (i = 0; i < lines.length; i++) {
    var items = lines[i].items.slice().sort(function (p, q) { return p.x - q.x; });
    var cur = null;
    for (j = 0; j < items.length; j++) {
      var it = items[j];
      if (cur && it.x <= cur.right + GAP) {
        cur.right = Math.max(cur.right, it.x + it.width);
        cur.top = Math.min(cur.top, it.y);
        cur.bottom = Math.max(cur.bottom, it.y + it.height);
      } else {
        if (cur) out.push(cur);
        cur = { left: it.x, right: it.x + it.width, top: it.y, bottom: it.y + it.height };
      }
    }
    if (cur) out.push(cur);
  }

  // Lines that still overlap the line above are trimmed so no area is
  // covered twice.
  var result = [];
  for (i = 0; i < out.length; i++) {
    var o = out[i];
    var top = o.top;
    for (j = 0; j < result.length; j++) {
      var p = result[j];
      var horiz = Math.min(p.x + p.width, o.right) - Math.max(p.x, o.left);
      var pBottom = p.y + p.height;
      if (horiz > 0 && pBottom > top && p.y < top) top = pBottom;
    }
    if (o.bottom - top <= EPS) continue;
    result.push({ x: o.left, y: top, width: o.right - o.left, height: o.bottom - top });
  }
  return result;
}`;
