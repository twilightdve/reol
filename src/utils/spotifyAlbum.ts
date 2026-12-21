/**
 * 正本の discography タブの「Spotify の作品」の欄を、作品(アルバム・シングル・EP)の ID にする。
 * 欄には作品の URL(open.spotify.com/album/…、/intl-ja/ が入っていても、? 以降があってもよい)か、
 * ID そのものを入れる。曲(/track/)やプレイリストの URL は、作品の画像にならないので使わない。
 */
const ID = /^[0-9A-Za-z]{22}$/;

export const spotifyAlbumIdOf = (value: unknown): string | null => {
  const s = value == null ? "" : String(value).trim();
  if (!s) return null;
  if (ID.test(s)) return s;
  const m = s.match(/^(?:https?:\/\/)?open\.spotify\.com\/(?:intl-[\w-]+\/)?album\/([0-9A-Za-z]{22})(?:[/?#]|$)/);
  if (m) return m[1];
  const uri = s.match(/^spotify:album:([0-9A-Za-z]{22})$/);
  return uri ? uri[1] : null;
};
