import { Link } from 'react-router-dom'
import { AlertTriangle, Clock, MapPin, MessageCircle, Phone, Truck } from 'lucide-react'
import WhatsAppIcon from '../components/WhatsAppIcon'
import {
  CONTACT_LINES,
  DELIVERY_CITIES,
  DELIVERY_LABEL,
  OPENING_LABEL,
} from '../lib/constants'
import { whatsappLink, whatsappLinkTo } from '../lib/format'

export default function Contact() {
  return (
    <div className="page">
      <div className="container">
        <nav className="breadcrumb" aria-label="Fil d’Ariane">
          <Link to="/">Accueil</Link> <span aria-hidden="true">/</span> <strong>Contact</strong>
        </nav>

        <header className="page-head">
          <div>
            <span className="eyebrow eyebrow--plain">Contact</span>
            <h1>Parlons de votre commande</h1>
            <p>
              WhatsApp est notre canal principal. Écrivez-nous avec le nom de
              l’article : nous vous confirmons le prix, la disponibilité et la
              livraison ou le retrait en boutique.
            </p>
          </div>
        </header>

        <div className="contact-layout">
          <div className="contact-list">
            {CONTACT_LINES.map((contact) => (
              <article key={contact.tel} className="contact-card">
                <div className="contact-card__head">
                  <span className="contact-icon">
                    <Phone size={19} />
                  </span>
                  <div>
                    <h2>{contact.label}</h2>
                    <a href={`tel:${contact.tel}`} className="contact-number">
                      {contact.number}
                    </a>
                  </div>
                </div>
                <p>{contact.note}</p>
                <div className="contact-card__actions">
                  <a
                    className="btn btn--wa btn--sm"
                    href={whatsappLinkTo(contact.wa, 'Bonjour Yobu 👋 Je vous contacte au sujet d’une commande.')}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <WhatsAppIcon size={16} /> WhatsApp
                  </a>
                  <a className="btn btn--ghost btn--sm" href={`tel:${contact.tel}`}>
                    Appeler
                  </a>
                </div>
              </article>
            ))}
          </div>

          <aside className="contact-aside">
            <div className="contact-channel">
              <span className="contact-icon contact-icon--dark">
                <MessageCircle size={19} />
              </span>
              <h2>Commandez sur WhatsApp</h2>
              <p>
                Une question sur un prix, une disponibilité ou une commande ? Écrivez-nous
                directement : l’équipe Yobu vous répond et confirme les détails.
              </p>
              <a
                className="btn btn--primary btn--block"
                href={whatsappLink('Bonjour Yobu 👋 Je souhaite avoir des informations sur vos articles.')}
                target="_blank"
                rel="noreferrer"
              >
                <WhatsAppIcon size={18} /> Ouvrir WhatsApp
              </a>
            </div>

            <div className="contact-quick contact-quick--delivery">
              <h3>
                <Truck size={18} /> Livraison
              </h3>
              <p>
                Nous livrons à <strong>{DELIVERY_LABEL}</strong>.
              </p>
              <ul>
                {DELIVERY_CITIES.map((city) => (
                  <li key={city}>{city}</li>
                ))}
              </ul>
              <p className="contact-hours">
                <Clock size={16} /> <strong>{OPENING_LABEL}</strong> — écrivez-nous sur
                WhatsApp, nous confirmons les délais.
              </p>
            </div>

            <div className="contact-quick">
              <h3>
                <MapPin size={18} /> Retrait en boutique
              </h3>
              <p>Indiquez-nous dans votre message :</p>
              <ul>
                <li>le nom de l’article ;</li>
                <li>la quantité souhaitée ;</li>
                <li>la boutique de retrait ou la ville de livraison.</li>
              </ul>
            </div>

            <div className="contact-warning">
              <AlertTriangle size={20} />
              <div>
                <h3>Restez vigilant</h3>
                <p>
                  Le paiement Mobile Money n’est pas proposé actuellement. Les faux
                  comptes existent : vérifiez toujours le numéro officiel avant
                  d’envoyer quoi que ce soit.
                </p>
              </div>
            </div>
          </aside>
        </div>

        <div className="page-cta">
          <div>
            <h2>Un article vous intéresse ?</h2>
            <p>Le catalogue affiche les prix ; WhatsApp confirme la disponibilité.</p>
          </div>
          <div className="page-cta__actions">
            <Link to="/catalogue" className="btn btn--ink btn--lg">
              Parcourir le catalogue
            </Link>
            <a
              className="btn btn--wa btn--lg"
              href={whatsappLink('Bonjour Yobu 👋 Je souhaite commander un article du catalogue.')}
              target="_blank"
              rel="noreferrer"
            >
              <WhatsAppIcon size={19} /> Écrire maintenant
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
