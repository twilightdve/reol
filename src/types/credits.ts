// クレジット(参加アーティスト・スタッフ)の型(plan/84)。
// 正本はスプレッドシートの person・credit タブ。掲載承認を通った行だけがシートに入り、ビルドで読む。

/** クレジットを付ける先。曲は収録行(song)、LIVE は公演全体(live)か開催回(live_item) */
export type CreditTargetKind = "song" | "live" | "live_item";

/**
 * どの媒体・場面での担当か。同じ人でも、音源と MV、本人の出演と映像での出演を分けるための区別。
 * 調査台帳(reol_editorial の credits/)の scope と同じ値
 */
export const CREDIT_SCOPES = [
  "audio",
  "vocal",
  "band",
  "mv",
  "artwork",
  "guest",
  "dance",
  "stage",
  "staff",
  "live_video",
  "other",
] as const;
export type CreditScope = (typeof CREDIT_SCOPES)[number];

export const PERSON_TYPES = ["person", "group", "team", "virtual"] as const;
export type PersonType = (typeof PERSON_TYPES)[number];

export type CreditLink = { label: string; url: string };

export type Person = {
  uuid: string;
  slug: string;
  name: string;
  type: PersonType;
  aliases: string[];
  headline: string | null;
  summary: string | null;
  /** 確認済みの公式サイト・SNS */
  links: CreditLink[];
  sources: CreditLink[];
};

export type Credit = {
  uuid: string;
  personUuid: string;
  targetKind: CreditTargetKind;
  targetUuid: string;
  /** 開催回の中の特定の演目だけへの参加(live_item_song の uuid) */
  itemSongUuid: string | null;
  /** 担当(原典の表記を正規化したもの。例: 作曲、ベース、ダンサー) */
  role: string;
  scope: CreditScope;
  /** 当時の活動名義(人物の表示名と違う時だけ) */
  creditedAs: string | null;
  detail: string | null;
  /** 開催中のツアーではネタバレになる担当(演目ごとの客演など) */
  spoiler: boolean;
  sources: CreditLink[];
  /** シートの行順。同じ対象の中の並び */
  order: number;
};
