import { HighlightRect, MERGE_HIGHLIGHT_RECTS_SOURCE } from "./highlightRects";
import { buildPdfViewerHtml } from "./pdfViewerHtml";

// Evaluate the exact source that ships into the WebView.
// eslint-disable-next-line @typescript-eslint/no-implied-eval, no-new-func
const merge = new Function(
  "input",
  `return (${MERGE_HIGHLIGHT_RECTS_SOURCE})(input);`,
) as (input: HighlightRect[]) => HighlightRect[];

const area = (rs: HighlightRect[]) =>
  rs.reduce((s, r) => s + r.width * r.height, 0);

function overlaps(a: HighlightRect, b: HighlightRect) {
  return (
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1e-9 &&
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1e-9
  );
}

describe("mergeHighlightRects", () => {
  it("drops duplicate and contained boxes", () => {
    const line = { x: 0.1, y: 0.2, width: 0.5, height: 0.02 };
    const out = merge([line, { ...line }, { x: 0.2, y: 0.2, width: 0.1, height: 0.02 }]);
    expect(out).toHaveLength(1);
    expect(out[0].x).toBeCloseTo(line.x);
    expect(out[0].y).toBeCloseTo(line.y);
    expect(out[0].width).toBeCloseTo(line.width);
    expect(out[0].height).toBeCloseTo(line.height);
  });

  it("joins overlapping and adjacent spans on one line", () => {
    const out = merge([
      { x: 0.1, y: 0.2, width: 0.2, height: 0.02 },
      { x: 0.25, y: 0.201, width: 0.2, height: 0.019 },
      { x: 0.452, y: 0.2, width: 0.1, height: 0.02 },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].x).toBeCloseTo(0.1);
    expect(out[0].x + out[0].width).toBeCloseTo(0.552);
  });

  it("keeps one box per line and no two boxes overlap", () => {
    const rects: HighlightRect[] = [];
    for (let i = 0; i < 4; i++) {
      const y = 0.1 + i * 0.018; // lines 0.02 tall, so neighbours overlap
      rects.push({ x: 0.1, y, width: 0.8, height: 0.02 });
      rects.push({ x: 0.1, y, width: 0.4, height: 0.02 });
      rects.push({ x: 0.45, y, width: 0.45, height: 0.02 });
    }
    const out = merge(rects);
    expect(out).toHaveLength(4);
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++)
        expect(overlaps(out[i], out[j])).toBe(false);
    expect(area(out)).toBeCloseTo(0.8 * (0.018 * 3 + 0.02));
  });

  it("ignores empty and invalid boxes", () => {
    expect(merge([{ x: 0, y: 0, width: 0, height: 0.02 }])).toEqual([]);
    expect(merge(undefined as unknown as HighlightRect[])).toEqual([]);
  });
});

describe("viewer highlight colour parsing", () => {
  it("keeps the rgba regex escaped in the generated HTML", () => {
    const html = buildPdfViewerHtml({
      pdfLibSource: "",
      pdfWorkerSource: "",
      pdfUrl: "x.pdf",
      initialPage: 1,
    });
    expect(html).toContain("/^rgba?\\(\\s*([\\d.]+)");
  });
});
