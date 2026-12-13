import { Link } from 'react-router-dom'
import { AlertTriangle, MessageCircle, Phone } from 'lucide-react'
import WhatsAppIcon from '../components/WhatsAppIcon'
import { WHATSAPP_DISPLAY } from '../lib/constants'
import { whatsappLink } from '../lib/format'

const contacts = [
  {
    label: 'Ligne principale',
    number: WHATSAPP_DISPLAY,
    tel: '+2290151221222',
    wa: '2290151221222',
    note: 'Commandes, disponibilités et informations générales.',
  },
  {
    label: 'Boutique Calavi',
    number: '+229 01 90 10 53 78',
    tel: '+2290190105378',
    wa: '2290190105378',
    note: 'Informations sur la boutique de Bidossessi.',
  },
  {
    label: 'Boutique Porto-Novo',
    number: '+229 01 97 66 98 61',
    tel: '+2290197669861',
    wa: '2290197669861',
    note: 'Informations sur la boutique de Gbodje / Octogone.',
  },
]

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
              l’article : nous vous confirmons le prix et la boutique de retrait.
            </p>
          </div>
        </header>

        <div className="contact-layout">
          <div className="contact-list">
            {contacts.map((contact) => (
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
                    href={whatsappLink(`Bonjour Yobu 👋 Je vous contacte au sujet d’une commande.`).replace(
                      '2290151221222',
                      contact.wa,
                    )}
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

            <div className="contact-warning">
              <AlertTriangle size={20} />
              <div>
                <h3>Restez vigilant</h3>
                <p>
                  Aucun paiement Mobile Money ni livraison à domicile n’est proposé
                  actuellement. Les faux comptes existent : vérifiez toujours le
                  numéro officiel avant d’envoyer quoi que ce soit.
                </p>
              </div>
            </div>

            <div className="contact-quick">
              <h3>Pour aller plus vite</h3>
              <p>Indiquez-nous dans votre message :</p>
              <ul>
                <li>le nom de l’article ;</li>
                <li>la quantité souhaitée ;</li>
                <li>la boutique de retrait (Cotonou, Calavi ou Porto-Novo).</li>
              </ul>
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
