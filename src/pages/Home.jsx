import { useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, MapPin, MessageCircle, ShieldCheck, Store, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import CategoryIcon from '../components/CategoryIcon'
import WhatsAppIcon from '../components/WhatsAppIcon'
import { api } from '../lib/api'
import { CATEGORIES, CATEGORY_META, OPENING_LABEL, STORES } from '../lib/constants'
import { whatsappLink } from '../lib/format'

export default function Home() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    api
      .products()
      .then((list) => {
        if (active) setProducts(list)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const featured = products.filter((product) => product.featured).slice(0, 8)
  const showcase = featured.length ? featured : products.slice(0, 8)
  const counts = products.reduce((acc, product) => {
    acc[product.category] = (acc[product.category] || 0) + 1
    return acc
  }, {})

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-copy">
            <span className="eyebrow">
              <span className="dot" />
              Livraison 5 villes · {OPENING_LABEL}
            </span>
            <h1>
              L’équipement qui fait <em>tourner la maison</em>.
            </h1>
            <p>
              Bienvenue sur Yobu ! 
              Découvrez une sélection de produits pour tous les goûts et tous les besoins. 
              Trouvez facilement vos coups de cœur, profitez d’un shopping simple et faites-vous plaisir en quelques clics.
              Votre prochaine bonne trouvaille est ici !
            </p>
            <div className="hero-actions">
              <Link to="/catalogue" className="btn btn--primary btn--lg">
                Explorer le catalogue
                <ArrowRight size={18} />
              </Link>
              <a
                className="btn btn--wa btn--lg"
                href={whatsappLink('Bonjour Yobu 👋 Je viens du site et je souhaite commander.')}
                target="_blank"
                rel="noreferrer"
              >
                <WhatsAppIcon size={20} />
                Commander sur WhatsApp
              </a>
            </div>
            <ul className="hero-points">
              <li>
                <Store size={17} /> 3 boutiques au Bénin
              </li>
              <li>
                <ShieldCheck size={17} /> Prix affichés en FCFA
              </li>
              <li>
                <Truck size={17} /> Livraison dans 5 villes
              </li>
              <li>
                <MessageCircle size={17} /> {OPENING_LABEL} sur WhatsApp
              </li>
            </ul>
          </div>

          <div className="hero-visual">
            <div className="hero-card hero-card--main">
              <img src="/images/products/ad-enceinte-bts-1978.jpg" alt="Enceinte karaoké Yobu" />
              <span className="hero-tag">Coup de cœur</span>
            </div>
            <div className="hero-card hero-card--small hero-card--top">
              <img src="/images/products/ad-ventilateur-solaire-20000.jpg" alt="Ventilateur solaire rechargeable" />
            </div>
            <div className="hero-card hero-card--small hero-card--bottom">
              <img src="/images/products/ad-powerbank-s88-50000.jpg" alt="Power bank grande capacité" />
            </div>
            <div className="hero-bubble">
              <strong>11 000 F</strong>
              <span>Power bank S-88</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow eyebrow--plain">Rayons</span>
              <h2>Trouvez votre rayon</h2>
            </div>
            <Link to="/catalogue" className="text-link">
              Tout voir <ArrowRight size={16} />
            </Link>
          </div>
          <div className="category-grid">
            {CATEGORIES.map((category) => (
              <Link
                key={category}
                to={`/catalogue?categorie=${encodeURIComponent(category)}`}
                className="category-tile"
              >
                <span className="category-icon">
                  <CategoryIcon name={CATEGORY_META[category].icon} />
                </span>
                <span className="category-text">
                  <strong>{category}</strong>
                  <small>{CATEGORY_META[category].blurb}</small>
                </span>
                <span className="category-count">{counts[category] || 0}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--paper">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow eyebrow--plain">Sélection</span>
              <h2>Les articles du moment</h2>
              <p className="section-sub">
                Une sélection issue de nos arrivages et des demandes de la communauté.
              </p>
            </div>
            <Link to="/catalogue" className="text-link">
              Voir tout le catalogue <ArrowRight size={16} />
            </Link>
          </div>

          {loading ? (
            <div className="product-grid">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="product-card skeleton" />
              ))}
            </div>
          ) : (
            <div className="product-grid">
              {showcase.map((product, index) => (
                <ProductCard key={product.id} product={product} eager={index < 4} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <div className="container split-band">
          <div className="split-copy">
            <span className="eyebrow eyebrow--plain">Commande</span>
            <h2>Simple comme un message</h2>
            <ol className="steps">
              <li>
                <span>1</span>
                <div>
                  <strong>Choisissez votre article</strong>
                  <p>Parcourez le catalogue et vérifiez le prix affiché.</p>
                </div>
              </li>
              <li>
                <span>2</span>
                <div>
                  <strong>Envoyez le message pré-rempli</strong>
                  <p>Le bouton « Commander » ouvre WhatsApp avec le produit déjà rédigé.</p>
                </div>
              </li>
              <li>
                <span>3</span>
                <div>
                  <strong>Choisissez livraison ou retrait</strong>
                  <p>
                    Notre équipe confirme la disponibilité, le délai et le mode de
                    réception.
                  </p>
                </div>
              </li>
            </ol>
            <p className="fine-print">
              Livraison disponible à Cotonou, Abomey Calavi, Parakou, Djougou et
              Natitingou. {OPENING_LABEL}. Aucun paiement Mobile Money n’est proposé
              actuellement — méfiez-vous des faux comptes.
            </p>
          </div>

          <div className="store-stack">
            {STORES.map((store) => (
              <Link to="/boutiques" key={store.id} className="store-mini">
                <span className="store-mini__icon">
                  <MapPin size={20} />
                </span>
                <span>
                  <strong>{store.city}</strong>
                  <small>{store.area}</small>
                </span>
                <ArrowRight size={18} />
              </Link>
            ))}
            <div className="store-note">
              <Truck size={18} />
              <p>
                Livraison à Cotonou, Abomey Calavi, Parakou, Djougou et Natitingou.
                Confirmez toujours votre commande avec un message.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--flush">
        <div className="container">
          <div className="cta-band">
            <div>
              <h2>Une question sur un article ?</h2>
              <p>Écrivez-nous : l’équipe répond directement sur WhatsApp.</p>
            </div>
            <div className="cta-band__actions">
              <a
                className="btn btn--ink btn--lg"
                href={whatsappLink('Bonjour Yobu 👋 J’ai une question sur un article du site.')}
                target="_blank"
                rel="noreferrer"
              >
                <WhatsAppIcon size={20} />
                Discuter maintenant
              </a>
              <span className="cta-band__hint">
                <CheckCircle2 size={16} /> Prix et disponibilités confirmés par message
              </span>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
