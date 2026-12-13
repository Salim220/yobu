import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Clock, MapPin, Phone } from 'lucide-react'
import WhatsAppIcon from '../components/WhatsAppIcon'
import { STORES, WHATSAPP_DISPLAY } from '../lib/constants'
import { whatsappLink } from '../lib/format'

export default function Stores() {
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
              Retrouvez Yobu à Cotonou, Calavi et Porto-Novo. Les articles du
              catalogue sont présentés en boutique — confirmez toujours la disponibilité
              avant de vous déplacer.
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
                <a className="btn btn--ghost btn--sm" href={`tel:+${store.phone}`}>
                  <Phone size={15} /> Appeler
                </a>
              </div>
            </article>
          ))}
        </div>

        <section className="info-band">
          <div className="info-band__item">
            <Clock size={20} />
            <div>
              <h3>Avant de vous déplacer</h3>
              <p>
                Envoyez un message WhatsApp pour vérifier que l’article souhaité est
                bien disponible dans la boutique choisie.
              </p>
            </div>
          </div>
          <div className="info-band__item">
            <AlertTriangle size={20} />
            <div>
              <h3>Vigilance</h3>
              <p>
                Yobu ne propose pas de paiement Mobile Money ni de livraison à
                domicile pour le moment. Méfiez-vous des faux comptes.
              </p>
            </div>
          </div>
          <div className="info-band__item">
            <Phone size={20} />
            <div>
              <h3>Nous joindre</h3>
              <p>
                Numéro principal : {WHATSAPP_DISPLAY}. Vous pouvez aussi appeler
                directement la boutique de votre choix.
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
