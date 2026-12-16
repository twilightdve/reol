import React from 'react'
import { graphql, HeadFC } from 'gatsby'
import { LanguageProvider } from '../../i18n/LanguageContext'
import { useTranslation } from 'react-i18next'
import { Toaster } from 'react-hot-toast'
import { SetlistPrediction } from '../../components/setlist/SetlistPrediction'
import { Link } from 'gatsby'
import { ArrowLeft } from 'lucide-react'
import LanguageSwitch from '../../components/reolmap/layout/LanguageSwitch'
import SEO from '../../components/SEO'
import { getPredictionGroups } from '../../utils/predictionGroups'

const SetlistPredictionContent = ({ discographyGroups }: any) => {
  const { t } = useTranslation('common')

  return (
    <div 
      className="min-h-screen relative"
      style={{
        backgroundImage: `url(${require('../../images/washi-background.png').default})`,
        backgroundRepeat: 'repeat',
        backgroundColor: '#f9fafb',
      }}
    >
      {/* ヘッダー */}
      <header className="bg-white shadow-sm border-b border-gray-200 relative z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <Link
            to="/bijigaku-navi/"
            className="inline-flex items-center gap-2 text-purple-600 hover:text-purple-700 font-medium"
          >
            <ArrowLeft className="h-5 w-5" />
            {t('setlist.backToNavi')}
          </Link>
          <LanguageSwitch variant="light" />
        </div>
      </header>

      {/* メインコンテンツ */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative z-10">
        <SetlistPrediction discographyGroups={discographyGroups} />
      </main>
    </div>
  )
}

const SetlistPredictionPage = ({ data }: any) => {
  const discographies = data.discography.discographyWithSongs

  const discographyGroups = getPredictionGroups(discographies)

  return (
    <LanguageProvider>
      <Toaster position="top-center" />
      <SetlistPredictionContent discographyGroups={discographyGroups} />
    </LanguageProvider>
  )
}

export const query = graphql`
  query SetlistQuery {
    discography {
      discographyWithSongs {
        discographyUuid
        title
        releaseDate
        format
        themeColorPrimary
        themeColorSecondary
        songs {
          songUuid
          songNo
          songName
        }
      }
    }
  }
`

export default SetlistPredictionPage

export const Head: HeadFC = () => (
  <SEO
    title="セットリスト予想(美辞学ナビ)"
    description="Reol美辞学ツアーのセットリストをみんなで予想しよう"
    path="/bijigaku-navi/setlist-prediction/"
  />
)
