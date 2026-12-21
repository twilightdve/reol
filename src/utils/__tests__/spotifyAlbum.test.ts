import { spotifyAlbumIdOf } from "../spotifyAlbum";

describe("spotifyAlbumIdOf", () => {
  const id = "5xU2auiRThiL630ZNmAr2J";
  it("作品の URL・ID・URI から ID を取る", () => {
    expect(spotifyAlbumIdOf(id)).toBe(id);
    expect(spotifyAlbumIdOf(` https://open.spotify.com/album/${id} `)).toBe(id);
    expect(spotifyAlbumIdOf(`https://open.spotify.com/intl-ja/album/${id}?si=abc`)).toBe(id);
    expect(spotifyAlbumIdOf(`spotify:album:${id}`)).toBe(id);
  });
  it("空欄・曲やプレイリストの URL・形の違うものは使わない", () => {
    expect(spotifyAlbumIdOf("")).toBeNull();
    expect(spotifyAlbumIdOf(undefined)).toBeNull();
    expect(spotifyAlbumIdOf(`https://open.spotify.com/track/${id}`)).toBeNull();
    expect(spotifyAlbumIdOf(`https://open.spotify.com/playlist/${id}`)).toBeNull();
    expect(spotifyAlbumIdOf(`https://open.spotify.com/album/${id}x`)).toBeNull();
    expect(spotifyAlbumIdOf("abc")).toBeNull();
  });
});
