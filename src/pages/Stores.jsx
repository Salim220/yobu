import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Clock, MapPin, Phone, Truck } from 'lucide-react'
import WhatsAppIcon from '../components/WhatsAppIcon'
import {
  CONTACT_LINES,
  DELIVERY_LABEL,
  OPENING_LABEL,
  STORES,
  WHATSAPP_DISPLAY,
} from '../lib/constants'
import { whatsappLink } from '../lib/format'

export default function Stores() {
  const mainLine = CONTACT_LINES[0]
  return (
    <div className="page">
      <div className="container">
        <nav className="breadcrumb" aria-label="Fil d’Ariane">
          <Link to="/">Accueil</Link> <span aria-hidden="true">/</span> <strong>Boutiques</strong>
        </nav>

        <header className="page-head">
          <div>
            <span className="eyebrow eyebrow--plain">Présence au Bénin</span>
            <h1>Trois boutiques, une même équipe</h1>
            <p>
              Retrouvez Yobu à Cotonou, Calavi et Porto-Novo, avec livraison à{' '}
              {DELIVERY_LABEL}. Les articles du catalogue sont présentés en
              boutique — confirmez toujours la disponibilité avant de vous déplacer.
            </p>
          </div>
        </header>

        <div className="stores-grid">
          {STORES.map((store, index) => (
            <article className="store-card" key={store.id}>
              <span className="store-card__index">0{index + 1}</span>
              <h2>{store.city}</h2>
              <span className="store-area">
                <MapPin size={16} /> {store.area}
              </span>
              <p>{store.address}</p>
              <p className="store-note-line">{store.note}</p>
              <div className="store-card__actions">
                <a
                  className="btn btn--wa btn--sm"
                  href={whatsappLink(`Bonjour Yobu 👋 Je souhaite passer à la boutique de ${store.city}. Est-elle ouverte et l’article est-il disponible ?`)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <WhatsAppIcon size={16} />
                  Confirmer un passage
                </a>
                <a className="btn btn--ghost btn--sm" href={`tel:${mainLine.tel}`}>
                  <Phone size={15} /> Appeler
                </a>
              </div>
            </article>
          ))}
        </div>

        <section className="info-band">
          <div className="info-band__item">
            <Truck size={20} />
            <div>
              <h3>Livraison</h3>
              <p>
                Disponible à <strong>{DELIVERY_LABEL}</strong>. Précisez votre ville
                dans le message WhatsApp.
              </p>
            </div>
          </div>
          <div className="info-band__item">
            <Clock size={20} />
            <div>
              <h3>Horaires</h3>
              <p>
                <strong>{OPENING_LABEL}</strong> — écrivez-nous sur WhatsApp, nous
                confirmons la disponibilité et le délai.
              </p>
            </div>
          </div>
          <div className="info-band__item">
            <Phone size={20} />
            <div>
              <h3>Nous joindre</h3>
              <p>
                Ligne principale : {WHATSAPP_DISPLAY}. Retrouvez les autres lignes
                sur la page <Link to="/contact">Contact</Link>.
              </p>
            </div>
          </div>
          <div className="info-band__item">
            <AlertTriangle size={20} />
            <div>
              <h3>Vigilance</h3>
              <p>
                Yobu ne propose pas de paiement Mobile Money. Méfiez-vous des faux
                comptes.
              </p>
            </div>
          </div>
        </section>

        <div className="page-cta">
          <div>
            <h2>Vous ne savez pas quelle boutique choisir ?</h2>
            <p>Dites-nous ce que vous cherchez, nous vous orientons.</p>
          </div>
          <a
            className="btn btn--primary btn--lg"
            href={whatsappLink('Bonjour Yobu 👋 Pouvez-vous m’indiquer la boutique la plus proche pour l’article que je cherche ?')}
            target="_blank"
            rel="noreferrer"
          >
            <WhatsAppIcon size={19} />
            Demander conseil
            <ArrowRight size={17} />
          </a>
        </div>
      </div>
    </div>
  )
}
