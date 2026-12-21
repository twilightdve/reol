import { panelAfterIndex } from "../useGridColumns";

describe("panelAfterIndex", () => {
  it("押した升の段のいちばん右の後ろに開く", () => {
    // 4 列・10 升: 0〜3 は 3 の後ろ、4〜7 は 7 の後ろ
    expect(panelAfterIndex(0, 4, 10)).toBe(3);
    expect(panelAfterIndex(3, 4, 10)).toBe(3);
    expect(panelAfterIndex(5, 4, 10)).toBe(7);
  });

  it("最後の段が埋まっていない時は、最後の升の後ろに開く", () => {
    expect(panelAfterIndex(8, 4, 10)).toBe(9);
    expect(panelAfterIndex(1, 2, 2)).toBe(1);
    expect(panelAfterIndex(0, 3, 1)).toBe(0);
  });
});
