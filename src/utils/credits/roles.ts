// 担当のまとまり(見出し)と、担当名の訳(plan/84)。
// シートの担当は日本語の正規化した表記(例: 作曲、ベース、ダンサー)。訳の無い担当はそのまま出す。

import type { SiteLang } from "../../i18n/site/langs";
import type { CreditScope, CreditTargetKind } from "../../types/credits";

/** 曲ページの見出し。音源の制作と MV の担当は分ける */
export const SONG_GROUPS = ["writing", "vocal", "performance", "engineering", "mv", "artwork", "other"] as const;
/** LIVE ページの見出し */
export const LIVE_GROUPS = ["cast", "band", "dance", "music", "stage", "video", "staff", "other"] as const;
export type CreditGroup = (typeof SONG_GROUPS)[number] | (typeof LIVE_GROUPS)[number];

const VOCAL_ROLES = new Set(["歌唱", "客演", "コーラス", "追加コーラス", "デュエット", "ラップ", "ボーカル"]);
const PERFORMANCE_ROLES = new Set([
  "ギター",
  "ベース",
  "ドラム",
  "キーボード",
  "ピアノ",
  "ストリングス",
  "パーカッション",
  "マニピュレーター",
  "DJ",
]);
const ENGINEERING_ROLES = new Set([
  "レコーディング",
  "レコーディングエンジニア",
  "ミックス",
  "ミキシングエンジニア",
  "マスタリング",
  "マスタリングエンジニア",
  "エンジニア",
  "ボーカルディレクション",
]);

/** LIVE の演出・舞台の担当。範囲(scope)が staff でも、見出しは「演出・舞台」にする */
const STAGE_ROLES = new Set(["演出", "舞台監督", "舞台美術", "照明", "音響", "映像演出", "特効", "ライブ演出"]);
/** 振付は、範囲が staff でもダンスの見出しにまとめる */
const DANCE_ROLES = new Set(["振付", "ダンサー", "ダンス"]);

/** 1 件の担当が、どの見出しに入るか */
export const creditGroup = (kind: CreditTargetKind, scope: CreditScope, role: string): CreditGroup => {
  if (kind === "song") {
    if (scope === "mv") return "mv";
    if (scope === "artwork") return "artwork";
    if (scope === "vocal" || scope === "guest") return "vocal";
    if (scope === "band") return "performance";
    if (scope === "audio") {
      if (ENGINEERING_ROLES.has(role)) return "engineering";
      if (PERFORMANCE_ROLES.has(role)) return "performance";
      if (VOCAL_ROLES.has(role)) return "vocal";
      return "writing";
    }
    return "other";
  }
  if (STAGE_ROLES.has(role)) return "stage";
  if (DANCE_ROLES.has(role)) return "dance";
  switch (scope) {
    // stage はステージでの出演(本人の登壇を含む)。映像での出演(live_video)とは分ける
    case "guest":
    case "vocal":
    case "stage":
      return "cast";
    case "band":
      return "band";
    case "dance":
      return "dance";
    case "audio":
      return "music";
    case "live_video":
    case "mv":
      return "video";
    case "staff":
    case "artwork":
      return "staff";
    default:
      return "other";
  }
};

type Labels = Record<Exclude<SiteLang, "ja">, string>;

/** 担当名の訳。キーはシートの表記 */
const ROLE_LABELS: Record<string, Labels> = {
  歌唱: { en: "Vocals", ko: "보컬", "zh-hans": "演唱", "zh-hant": "演唱" },
  ボーカル: { en: "Vocals", ko: "보컬", "zh-hans": "主唱", "zh-hant": "主唱" },
  客演: { en: "Featured artist", ko: "피처링", "zh-hans": "客座演出", "zh-hant": "客座演出" },
  コーラス: { en: "Chorus", ko: "코러스", "zh-hans": "和声", "zh-hant": "和聲" },
  追加コーラス: { en: "Additional chorus", ko: "추가 코러스", "zh-hans": "追加和声", "zh-hant": "追加和聲" },
  デュエット: { en: "Duet", ko: "듀엣", "zh-hans": "合唱", "zh-hant": "合唱" },
  ラップ: { en: "Rap", ko: "랩", "zh-hans": "说唱", "zh-hant": "饒舌" },
  作詞: { en: "Lyrics", ko: "작사", "zh-hans": "作词", "zh-hant": "作詞" },
  作曲: { en: "Composition", ko: "작곡", "zh-hans": "作曲", "zh-hant": "作曲" },
  編曲: { en: "Arrangement", ko: "편곡", "zh-hans": "编曲", "zh-hant": "編曲" },
  プロデュース: { en: "Production", ko: "프로듀스", "zh-hans": "制作人", "zh-hant": "製作人" },
  サウンドプロデュース: { en: "Sound production", ko: "사운드 프로듀스", "zh-hans": "音乐制作", "zh-hant": "音樂製作" },
  トラック制作: { en: "Track production", ko: "트랙 제작", "zh-hans": "伴奏制作", "zh-hant": "伴奏製作" },
  リミックス: { en: "Remix", ko: "리믹스", "zh-hans": "混音版制作", "zh-hant": "混音版製作" },
  ギター: { en: "Guitar", ko: "기타", "zh-hans": "吉他", "zh-hant": "吉他" },
  ベース: { en: "Bass", ko: "베이스", "zh-hans": "贝斯", "zh-hant": "貝斯" },
  ドラム: { en: "Drums", ko: "드럼", "zh-hans": "鼓", "zh-hant": "鼓" },
  キーボード: { en: "Keyboards", ko: "키보드", "zh-hans": "键盘", "zh-hant": "鍵盤" },
  ピアノ: { en: "Piano", ko: "피아노", "zh-hans": "钢琴", "zh-hant": "鋼琴" },
  マニピュレーター: { en: "Manipulator", ko: "매니퓰레이터", "zh-hans": "音序编程", "zh-hant": "音序編程" },
  DJ: { en: "DJ", ko: "DJ", "zh-hans": "DJ", "zh-hant": "DJ" },
  レコーディング: { en: "Recording", ko: "레코딩", "zh-hans": "录音", "zh-hant": "錄音" },
  ミックス: { en: "Mixing", ko: "믹스", "zh-hans": "混音", "zh-hant": "混音" },
  マスタリング: { en: "Mastering", ko: "마스터링", "zh-hans": "母带处理", "zh-hant": "母帶處理" },
  監督: { en: "Director", ko: "감독", "zh-hans": "导演", "zh-hant": "導演" },
  MV監督: { en: "MV director", ko: "MV 감독", "zh-hans": "MV导演", "zh-hant": "MV導演" },
  映像制作: { en: "Video production", ko: "영상 제작", "zh-hans": "影像制作", "zh-hant": "影像製作" },
  撮影: { en: "Cinematography", ko: "촬영", "zh-hans": "摄影", "zh-hant": "攝影" },
  編集: { en: "Editing", ko: "편집", "zh-hans": "剪辑", "zh-hant": "剪輯" },
  出演: { en: "Appearance", ko: "출연", "zh-hans": "出演", "zh-hant": "出演" },
  出演アーティスト: { en: "Performing artist", ko: "출연 아티스트", "zh-hans": "出演艺人", "zh-hant": "出演藝人" },
  振付: { en: "Choreography", ko: "안무", "zh-hans": "编舞", "zh-hant": "編舞" },
  ダンサー: { en: "Dancer", ko: "댄서", "zh-hans": "舞者", "zh-hant": "舞者" },
  ダンス: { en: "Dance", ko: "댄스", "zh-hans": "舞蹈", "zh-hant": "舞蹈" },
  衣装: { en: "Costume", ko: "의상", "zh-hans": "服装", "zh-hant": "服裝" },
  スタイリング: { en: "Styling", ko: "스타일링", "zh-hans": "造型", "zh-hant": "造型" },
  ヘアメイク: { en: "Hair & makeup", ko: "헤어 메이크업", "zh-hans": "发型化妆", "zh-hant": "髮型化妝" },
  イラスト: { en: "Illustration", ko: "일러스트", "zh-hans": "插画", "zh-hant": "插畫" },
  デザイン: { en: "Design", ko: "디자인", "zh-hans": "设计", "zh-hant": "設計" },
  写真: { en: "Photography", ko: "사진", "zh-hans": "摄影", "zh-hant": "攝影" },
  写真提供: { en: "Photos", ko: "사진 제공", "zh-hans": "照片提供", "zh-hant": "照片提供" },
  アートワーク: { en: "Artwork", ko: "아트워크", "zh-hans": "美术设计", "zh-hant": "美術設計" },
  アートワークプロデュース: { en: "Artwork production", ko: "아트워크 프로듀스", "zh-hans": "美术制作", "zh-hant": "美術製作" },
  ライブ撮影: { en: "Live photography", ko: "라이브 촬영", "zh-hans": "现场摄影", "zh-hant": "現場攝影" },
  ライヴ映像監督: { en: "Live video director", ko: "라이브 영상 감독", "zh-hans": "现场影像导演", "zh-hant": "現場影像導演" },
  演出: { en: "Stage direction", ko: "연출", "zh-hans": "演出设计", "zh-hant": "演出設計" },
  照明: { en: "Lighting", ko: "조명", "zh-hans": "灯光", "zh-hant": "燈光" },
  音響: { en: "Sound", ko: "음향", "zh-hans": "音响", "zh-hant": "音響" },
  MC: { en: "MC", ko: "MC", "zh-hans": "主持", "zh-hant": "主持" },
  主催: { en: "Organizer", ko: "주최", "zh-hans": "主办", "zh-hant": "主辦" },
  主管: { en: "Management", ko: "주관", "zh-hans": "承办", "zh-hant": "承辦" },
  グッズデザイン: { en: "Merch design", ko: "굿즈 디자인", "zh-hans": "周边设计", "zh-hant": "周邊設計" },
};

/** 担当名を表示の言語にする。訳の無い担当はシートの表記のまま */
export const roleLabel = (role: string, lang: SiteLang): string =>
  lang === "ja" ? role : ROLE_LABELS[role]?.[lang] ?? role;
