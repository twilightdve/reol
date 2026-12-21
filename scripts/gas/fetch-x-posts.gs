/**
 * Reol サイト用：X(Twitter) のポスト本文 (blockquote) を取得して
 * スプレッドシートに書き込む GAS スクリプト。
 *
 * 各シートには「ポストID 列」と、その右隣に「blockquote HTML 列」がある前提。
 *   discography_post : D=ID, E=HTML
 *   live_post        : E=ID, F=HTML
 *   live_item_post   : G=ID, H=HTML
 *
 * 既に HTML が入っている行はスキップ（取得済みを尊重）。
 * publish.twitter.com の oembed API で取得し、widgets.js の <script> を除去して保存する。
 *
 * 同じタブに Instagram の行(ID が ig: で始まり、隣の列に小さな JSON が入る。plan/86)がある。
 * X に送るのは数字だけの ID の行に限る。Instagram の行は、内容が空でも壊れていても X に送らず、セルにも書かない。
 * 書き込みは、取得に成功した X の行のセルだけ。書く直前にその行の ID と内容をもう一度読み、
 * ID が同じで内容がまだ空の時だけ書く(読んだ後にほかの人が直した行を、古い値で戻さないため)。
 *
 * 使い方:
 *   メニュー [X ポスト取得] → [全ポストを取得] など
 *
 * メニュー（UI）は menu.gs に一本化している。このファイルは処理関数のみ提供する。
 */

// =====================================================
// 取得対象シート定義（1-index の列番号）
// =====================================================
// idColumn: ポストID が入っている列。HTML はその右隣 (idColumn + 1) に書き込む。
var POST_TARGETS = [
  { sheetName: 'discography_post', idColumn: 4 }, // D=ID, E=HTML
  { sheetName: 'live_post', idColumn: 5 },        // E=ID, F=HTML
  { sheetName: 'live_item_post', idColumn: 7 },   // G=ID, H=HTML
];

// =====================================================
// エントリポイント
// =====================================================
function getPosts() {
  var summary = POST_TARGETS.map(function (t) {
    return fetchPostsIntoSheet_(t.sheetName, t.idColumn);
  });
  SpreadsheetApp.getUi().alert(
    'X ポスト取得 完了\n\n' + summary.join('\n')
  );
}

function getDiscographyPosts() {
  alertResult_(fetchPostsIntoSheet_('discography_post', 4));
}

function getLivePosts() {
  alertResult_(fetchPostsIntoSheet_('live_post', 5));
}

function getLiveItemPosts() {
  alertResult_(fetchPostsIntoSheet_('live_item_post', 7));
}

function alertResult_(line) {
  SpreadsheetApp.getUi().alert('X ポスト取得 完了\n\n' + line);
}

// =====================================================
// 共通処理
// =====================================================
/**
 * 指定シートの idColumn からポストID を読み、HTML 列 (idColumn+1) を埋める。
 *   - X の ID(数字だけ)の行だけを対象にする。Instagram(ig:)などほかの行は送らず、書かない
 *   - HTML が既に入っている行はスキップ（取得済みを尊重）
 *   - ID が空の行は空のまま
 *   - 取得失敗時はその行に書かず、ログに残して処理は継続する
 *   - 書く直前に、その行の ID と HTML をもう一度読み、変わっていなければその 1 セルだけ書く
 * @return {string} 結果サマリ
 */
function fetchPostsIntoSheet_(sheetName, idColumn) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(sheetName);
  if (!sheet) {
    Logger.log('sheet not found: ' + sheetName);
    return '[' + sheetName + '] シートが見つかりません';
  }

  var startRow = 2;
  var lastRow = sheet.getLastRow();
  var numRows = lastRow - startRow + 1;
  if (numRows < 1) {
    return '[' + sheetName + '] データ行なし';
  }

  // ID 列と HTML 列をまとめて読む
  var values = sheet.getRange(startRow, idColumn, numRows, 2).getValues();

  var fetched = 0;
  var skipped = 0;
  var failed = 0;
  var notX = 0;
  var changed = 0;
  values.forEach(function (row, i) {
    var id = normId_(row[0]);
    var existingHtml = String(row[1] == null ? '' : row[1]).trim();

    // ID なし → 空のまま
    if (id === '') return;
    // X 以外(Instagram の ig: など) → 送らない・書かない
    if (!isXPostId_(id)) {
      notX += 1;
      return;
    }
    // 取得済み → 尊重
    if (existingHtml.length > 0) {
      skipped += 1;
      return;
    }

    var html = fetchPostHtml_(id);
    if (html === null) {
      failed += 1;
      Logger.log('[' + sheetName + '] row ' + (startRow + i) + ': fetch failed (id=' + id + ')');
      return;
    }

    // 書く直前に、その行をもう一度読む
    var rowNumber = startRow + i;
    var now = sheet.getRange(rowNumber, idColumn, 1, 2).getValues()[0];
    var nowId = normId_(now[0]);
    var nowHtml = String(now[1] == null ? '' : now[1]).trim();
    if (nowId !== id || nowHtml.length > 0) {
      changed += 1;
      Logger.log('[' + sheetName + '] row ' + rowNumber + ': changed while fetching, not written (id=' + id + ')');
      return;
    }
    sheet.getRange(rowNumber, idColumn + 1).setValue(html);
    fetched += 1;
  });

  var line =
    '[' + sheetName + '] 取得=' + fetched +
    ', スキップ=' + skipped +
    ', 失敗=' + failed +
    ', X 以外=' + notX +
    ', 途中で変わった行=' + changed;
  Logger.log(line);
  return line;
}

/** X のポストID か(数字だけ)。Instagram の ig: やほかの形は false */
function isXPostId_(id) {
  return /^[0-9]+$/.test(id);
}

/**
 * ポストID 1 件分の blockquote HTML を取得する。
 * @return {string|null} 成功時は HTML、失敗時は null
 */
function fetchPostHtml_(id) {
  var url =
    'https://publish.twitter.com/oembed?url=' +
    encodeURIComponent('https://twitter.com/RRReol/status/' + id);
  try {
    var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) {
      Logger.log('oembed HTTP ' + res.getResponseCode() + ' for id=' + id);
      return null;
    }
    var content = JSON.parse(res.getContentText('UTF-8'));
    if (!content || !content.html) return null;
    return content.html
      .replace(
        '<script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>',
        ''
      )
      .trim();
  } catch (e) {
    Logger.log('fetch error for id=' + id + ': ' + e);
    return null;
  }
}

/** セル値をポストID 文字列に正規化（数値ID でも安全に扱う） */
function normId_(v) {
  if (v == null) return '';
  // 数値で読み込まれた場合の指数表記/小数点を避けるため、整数なら桁を保持
  if (typeof v === 'number') {
    return Math.trunc(v).toFixed(0);
  }
  return String(v).trim();
}
