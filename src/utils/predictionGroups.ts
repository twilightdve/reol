import { COVER_FORMAT } from './songMatcher'

export interface DiscographyGroup {
  discographyUuid: string
  title: string
  format?: string | null
  songs: { songUuid: string; songName: string }[]
  themeColorPrimary?: string | null
  themeColorSecondary?: string | null
  releaseDate?: string | null
  songMeta?: { songUuid: string; songName: string; songNo: number }[]
}

/** セトリ予想の一覧。アルバムごとに曲をまとめる（重複許容） */
export const getPredictionGroups = (discographies: any[]): DiscographyGroup[] => {
  const groups: DiscographyGroup[] = []

  // リリース日の降順でソート（新しい順）
  const sortedDiscographies = [...discographies].sort((a: any, b: any) => {
    const dateA = new Date(a.releaseDate || '1970-01-01')
    const dateB = new Date(b.releaseDate || '1970-01-01')
    return dateB.getTime() - dateA.getTime()
  })

  sortedDiscographies.forEach((disc: any) => {
    // DVD/BD、LP、MVを除外
    if (disc.format === 'DVD/BD' || disc.format === 'LP' || disc.format === 'MV') {
      return
    }

    const albumSongs: { songUuid: string; songName: string }[] = []
    const songMeta: { songUuid: string; songName: string; songNo: number }[] = []

    if (disc.format === COVER_FORMAT) {
      // 歌ってみたの投票は、曲データの有無にかかわらず作品の UUID で数える。曲データを後から足しても、
      // それまでの票が別の曲の票にならない
      const songName = disc.songs?.[0]?.songName || disc.title
      albumSongs.push({ songUuid: disc.discographyUuid, songName })
      songMeta.push({ songUuid: disc.discographyUuid, songName, songNo: 1 })
    } else if (disc.songs && disc.songs.length > 0) {
      const sortedSongs = [...disc.songs].sort((a: any, b: any) => {
        return (a.songNo || 0) - (b.songNo || 0)
      })

      sortedSongs.forEach((song: any) => {
        if (
          song.songName &&
          !song.songName.toLowerCase().includes('instrumental')
        ) {
          albumSongs.push({ songUuid: song.songUuid, songName: song.songName })
          songMeta.push({ songUuid: song.songUuid, songName: song.songName, songNo: song.songNo || 0 })
        }
      })
    }

    if (albumSongs.length > 0) {
      groups.push({
        discographyUuid: disc.discographyUuid,
        title: disc.title,
        format: disc.format,
        songs: albumSongs,
        themeColorPrimary: disc.themeColorPrimary,
        themeColorSecondary: disc.themeColorSecondary,
        releaseDate: disc.releaseDate,
        songMeta: songMeta.length > 0 ? songMeta : undefined
      })
    }
  })

  return groups
}
