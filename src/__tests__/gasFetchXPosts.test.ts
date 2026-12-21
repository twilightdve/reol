import fs from "fs";
import path from "path";

// scripts/gas/fetch-x-posts.gs を、シートと外への取得を代わりの部品にして動かす(plan/86 の E10)
const source = fs.readFileSync(path.join(__dirname, "../../scripts/gas/fetch-x-posts.gs"), "utf8");

const run = (rows: unknown[][], onFetch?: (rowIndex: number) => void) => {
  const writes: [number, number, string][] = [];
  const fetched: string[] = [];
  const sheet = {
    getLastRow: () => rows.length + 1,
    getRange: (r: number, c: number, n?: number, w?: number) => ({
      getValues: () => (n ? rows.slice(r - 2, r - 2 + n).map((x) => x.slice(0, w)) : [rows[r - 2]]),
      setValues: () => {
        throw new Error("列全体は書かない");
      },
      setValue: (v: string) => writes.push([r, c, v]),
    }),
  };
  const ctx = {
    SpreadsheetApp: { getActive: () => ({ getSheetByName: () => sheet }) },
    Logger: { log: () => undefined },
    UrlFetchApp: {
      fetch: (u: string) => {
        const id = decodeURIComponent(u.split("url=")[1]).split("/").pop()!;
        fetched.push(id);
        onFetch?.(fetched.length - 1);
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ html: `<blockquote>${id}</blockquote>` }) };
      },
    },
  };
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const fn = new Function(...Object.keys(ctx), `${source}; return fetchPostsIntoSheet_;`)(...Object.values(ctx));
  const summary = fn("live_item_post", 7) as string;
  return { summary, writes, fetched };
};

it("Instagram の行は X に送らず書かない。取得できた X の行のセルだけ書く", () => {
  const { writes, fetched, summary } = run([
    ["1200000000000000001", ""],
    ["ig:Demo_Ab-123", ""],
    ["ig:Demo_Xy-456", '{"broken"'],
    ["1200000000000000002", "<blockquote>done</blockquote>"],
    ["", ""],
  ]);
  expect(fetched).toEqual(["1200000000000000001"]);
  expect(writes).toEqual([[2, 8, "<blockquote>1200000000000000001</blockquote>"]]);
  expect(summary).toContain("X 以外=2");
});

it("取得の途中で行が変わった時は書かない", () => {
  const rows: unknown[][] = [["1200000000000000001", ""]];
  const { writes, summary } = run(rows, () => {
    rows[0] = ["1200000000000000001", "<blockquote>someone else</blockquote>"];
  });
  expect(writes).toEqual([]);
  expect(summary).toContain("途中で変わった行=1");
});
