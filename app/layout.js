import './globals.css'
import localFont from 'next/font/local'
import { TableNavigationProvider } from './_features/matches/lobby/TableNavigation'
import { MatchOpeningProvider } from './_features/matches/room/MatchOpeningProvider'
import { LobbyDepartureBanner } from './_features/matches/lobby/LobbyDepartureBanner'
import { GlobalReconnectBanner } from './_features/matches/session/GlobalReconnectBanner'
import { MatchAlertProvider } from './_features/matches/alerts/MatchAlertProvider'
import { SITE_METADATA } from './metadata.js'
import { FocusModality } from './ui/FocusModality'

const outfit = localFont({
  src: './fonts/Outfit-Variable.woff2',
  weight: '100 900',
  variable: '--font-outfit',
  display: 'swap',
  // Avoid the generated Arial fallback taking precedence over the system's rounded face.
  adjustFontFallback: false,
  fallback: ['ui-rounded', 'system-ui', 'sans-serif'],
})

export const metadata = SITE_METADATA

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={outfit.variable}>
      <body className={outfit.className}>
        <FocusModality />
        <div className="settlehex-ui-root">
          <MatchAlertProvider>
            <MatchOpeningProvider>
              <TableNavigationProvider>{children}</TableNavigationProvider>
            </MatchOpeningProvider>
            <GlobalReconnectBanner />
            <LobbyDepartureBanner />
          </MatchAlertProvider>
        </div>
      </body>
    </html>
  )
}
