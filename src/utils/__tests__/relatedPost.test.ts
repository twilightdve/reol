import {
  classifyInstagramHandle,
  normalizeInstagramUrl,
  parseRelatedPost,
  validRelatedPosts,
} from "../relatedPost";

// 編集基盤との共通の決まり(plan/86)の架空の試験値だけを使う
const A_JSON = '{"handle":"demo.artist","mode":"embed","postedAt":"2026-11-29","url":"https://www.instagram.com/reel/Demo_Ab-123/","v":1}';
const B_JSON = '{"handle":"demo.artist","mode":"link","postedAt":null,"url":"https://www.instagram.com/p/Demo_Xy-456/","v":1}';
const ROW_A = { rowUuid: "01900000-0000-7000-8000-000000000301", id: "ig:Demo_Ab-123", html: A_JSON };

describe("normalizeInstagramUrl", () => {
  const ok = (input: string) => {
    const r = normalizeInstagramUrl(input);
    return r.ok ? r.value.url : `NG:${r.reason}`;
  };
  it("共通の試験表どおりに正規形にする", () => {
    expect(ok("https://instagram.com/demo.artist/reel/Demo_Ab-123?igsh=test#top")).toBe("https://www.instagram.com/reel/Demo_Ab-123/");
    expect(ok("https://www.instagram.com/p/Demo_Ab-123/?img_index=3")).toBe("https://www.instagram.com/p/Demo_Ab-123/");
    expect(ok("https://www.instagram.com/p/Demo_Ab-123")).toBe("https://www.instagram.com/p/Demo_Ab-123/");
  });
  it("大文字小文字を保つ(別の投稿として扱う)", () => {
    expect(ok("https://www.instagram.com/p/demo_Ab-123/")).toBe("https://www.instagram.com/p/demo_Ab-123/");
  });
  it("ホストの偽装・対象外のパス・危ない形は受けない", () => {
    expect(ok("https://www.instagram.com.example.org/p/Demo_Ab-123/")).toMatch(/^NG:url-host/);
    expect(ok("https://www.instagram.com/stories/demo.artist/123/")).toMatch(/^NG:/);
    expect(ok("https://www.instagram.com/demo.artist/")).toMatch(/^NG:/);
    expect(ok("https://www.instagram.com/share/abc/")).toMatch(/^NG:/);
    expect(ok("http://www.instagram.com/p/Demo_Ab-123/")).toBe("NG:url-not-https");
    expect(ok("https://user:pw@www.instagram.com/p/Demo_Ab-123/")).toBe("NG:url-credentials");
    expect(ok("https://www.instagram.com:8443/p/Demo_Ab-123/")).toBe("NG:url-port");
    expect(ok("https://www.instagram.com/x/../p/Demo_Ab-123/")).toBe("NG:url-path");
    expect(ok("https://www.instagram.com/p%2fDemo_Ab-123/")).toMatch(/^NG:/);
    expect(ok("https://www.instagram.com/p/Demo\\Ab/")).toBe("NG:url-invalid");
    expect(ok("https://www.instagram.com/p/Demo%41b/")).toBe("NG:url-code");
    expect(ok(`https://www.instagram.com/p/${"a".repeat(65)}/`)).toBe("NG:url-code");
  });
});

describe("parseRelatedPost", () => {
  it("例A・例Bを読める", () => {
    const a = parseRelatedPost(ROW_A);
    expect(a).toEqual({
      ok: true,
      post: {
        platform: "instagram",
        rowUuid: ROW_A.rowUuid,
        id: "ig:Demo_Ab-123",
        url: "https://www.instagram.com/reel/Demo_Ab-123/",
        handle: "demo.artist",
        postedAt: "2026-11-29",
        mode: "embed",
      },
    });
    const b = parseRelatedPost({ rowUuid: "r-b", id: "ig:Demo_Xy-456", html: B_JSON });
    expect(b.ok && b.post.platform === "instagram" && b.post.postedAt === null && b.post.mode === "link").toBe(true);
  });

  it("X の行は中身を変えずに通す", () => {
    const html = '<blockquote class="twitter-tweet"><p>x</p></blockquote>';
    expect(parseRelatedPost({ rowUuid: "r1", id: "1200000000000000001", html })).toEqual({
      ok: true,
      post: { platform: "x", rowUuid: "r1", id: "1200000000000000001", html },
    });
  });

  const bad = (html: string, id = "ig:Demo_Ab-123") => {
    const r = parseRelatedPost({ rowUuid: "r", id, html });
    return r.ok ? "OK" : r.reason;
  };
  it("決まりに合わない Instagram の行は理由つきで外す", () => {
    expect(bad("not json")).toBe("json-invalid");
    expect(bad('<blockquote class="twitter-tweet"></blockquote>')).toBe("json-invalid");
    expect(bad("")).toBe("json-invalid");
    expect(bad(A_JSON.replace('"v":1', '"v":2'))).toBe("version");
    expect(bad(A_JSON.replace("}", ',"html":"<p>x</p>"}'))).toBe("json-keys");
    expect(bad(A_JSON.replace('"mode":"embed",', ""))).toBe("json-keys");
    expect(bad(A_JSON, "ig:Demo_Zz-999")).toBe("url-id-mismatch");
    expect(bad(A_JSON, "ig:demo_ab-123")).toBe("url-id-mismatch");
    expect(bad(A_JSON.replace("https://www.instagram.com/reel/Demo_Ab-123/", "https://www.instagram.com.example.org/reel/Demo_Ab-123/"))).toBe("url-host");
    expect(bad(A_JSON.replace("https://www.instagram.com/reel/Demo_Ab-123/", "https://instagram.com/reel/Demo_Ab-123/?igsh=x"))).toBe("url-not-canonical");
    expect(bad(A_JSON.replace("2026-11-29", "2026-02-30"))).toBe("date-invalid");
    expect(bad(A_JSON.replace("2026-11-29", "2026-11-29T10:00"))).toBe("date-invalid");
    expect(bad(A_JSON.replace("demo.artist", "Demo.Artist"))).toBe("handle-invalid");
    expect(bad(A_JSON.replace("demo.artist", "@demo.artist"))).toBe("handle-invalid");
    expect(bad(A_JSON.replace('"embed"', '"iframe"'))).toBe("mode-invalid");
    expect(bad(A_JSON, "ig:")).toBe("id-invalid");
    expect(bad(A_JSON, "IG:Demo_Ab-123")).toBe("id-invalid");
  });

  it("有効な行だけを残す", () => {
    const rows = [
      { rowUuid: "1", id: "1200000000000000001", html: "<blockquote></blockquote>" },
      ROW_A,
      { rowUuid: "3", id: "ig:Demo_Ab-123", html: "broken" },
    ];
    expect(validRelatedPosts(rows).map((p) => p.rowUuid)).toEqual(["1", ROW_A.rowUuid]);
  });
});

describe("classifyInstagramHandle", () => {
  it("確かめた 2 つのアカウントだけを分ける", () => {
    expect(classifyInstagramHandle("rrreol999")).toBe("本人");
    expect(classifyInstagramHandle("rrreol_official")).toBe("公式");
    // X の本人のハンドルを Instagram に流用しない
    expect(classifyInstagramHandle("rrreol")).toBe("その他");
    expect(classifyInstagramHandle("demo.artist")).toBe("その他");
    expect(classifyInstagramHandle(null)).toBe("その他");
  });
});

describe("mergeSingleLivePosts", () => {
  const { mergeSingleLivePosts } = jest.requireActual("../relatedPost") as typeof import("../relatedPost");
  const X1 = { rowUuid: "0100", id: "1200000000000000001", html: "<blockquote></blockquote>" };
  const B = { rowUuid: "0300", id: "ig:Demo_Xy-456", html: B_JSON };
  it("例B: 公演の行が 0 件でも、LIVE に結んだ Instagram を出す", () => {
    expect(mergeSingleLivePosts([], [B])).toEqual([B]);
  });
  it("LIVE 側が無ければ、公演の行をそのまま返す", () => {
    const child = [X1];
    expect(mergeSingleLivePosts(child, [])).toBe(child);
  });
  it("同じ Instagram は LIVE 側を残して 1 件。並びは行 UUID の順。LIVE の X は足さない", () => {
    const childDup = { ...B, rowUuid: "0050" };
    const parentX = { rowUuid: "0000", id: "1200000000000000009", html: "<blockquote></blockquote>" };
    expect(mergeSingleLivePosts([X1, childDup], [parentX, B]).map((p) => p.rowUuid)).toEqual(["0100", "0300"]);
  });
});
