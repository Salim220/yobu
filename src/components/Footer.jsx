import { Link } from 'react-router-dom'
import { MapPin, Phone } from 'lucide-react'
import Logo from './Logo'
import WhatsAppIcon from './WhatsAppIcon'
import { CONTACT_LINES, DELIVERY_LABEL, OPENING_LABEL, STORES } from '../lib/constants'
import { whatsappLink } from '../lib/format'

const YEAR = new Date().getFullYear()

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <Logo />
          <p>
            Audio, ventilation solaire, électroménager et articles pour la maison.
            Trois boutiques au Bénin, une commande simple sur WhatsApp.
          </p>
          <a
            className="footer-wa"
            href={whatsappLink('Bonjour Yobu 👋 Je souhaite des informations sur vos articles.')}
            target="_blank"
            rel="noreferrer"
          >
            <WhatsAppIcon size={18} />
            Écrire sur WhatsApp
          </a>
        </div>

        <div className="footer-col">
          <h4>Découvrir</h4>
          <Link to="/catalogue">Tout le catalogue</Link>
          <Link to="/boutiques">Nos boutiques</Link>
          <Link to="/contact">Nous contacter</Link>
          <Link to="/admin">Espace gestion</Link>
        </div>

        <div className="footer-col">
          <h4>Boutiques</h4>
          {STORES.map((store) => (
            <span key={store.id} className="footer-store">
              <MapPin size={15} />
              <span>
                <strong>{store.city}</strong> — {store.area}
              </span>
            </span>
          ))}
        </div>

        <div className="footer-col">
          <h4>Contact</h4>
          {CONTACT_LINES.map((line, index) => (
            <a key={line.tel} href={`tel:${line.tel}`}>
              <Phone size={15} /> {line.number}
              {index === 0 ? ' (principal)' : ''}
            </a>
          ))}
          <p className="footer-note">
            Livraison à {DELIVERY_LABEL}. {OPENING_LABEL}. Paiement Mobile Money non
            proposé actuellement. Méfiez-vous des faux comptes.
          </p>
        </div>
      </div>

      <div className="container footer-bottom">
        <span>© {YEAR} Yobu — Bénin</span>
        <span>Cotonou · Calavi · Porto-Novo · Livraison 5 villes · {OPENING_LABEL}</span>
      </div>
    </footer>
  )
}
