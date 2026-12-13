import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Header from './Header'
import Footer from './Footer'
import WhatsAppIcon from './WhatsAppIcon'
import { whatsappLink } from '../lib/format'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [pathname])
  return null
}

export default function Layout() {
  return (
    <div className="app-shell">
      <ScrollToTop />
      <Header />
      <main id="contenu">
        <Outlet />
      </main>
      <Footer />
      <a
        className="wa-float"
        href={whatsappLink('Bonjour Yobu 👋 Je souhaite avoir des informations sur vos articles.')}
        target="_blank"
        rel="noreferrer"
        aria-label="Discuter avec Yobu sur WhatsApp"
      >
        <WhatsAppIcon size={26} />
        <span>Commander</span>
      </a>
    </div>
  )
}
