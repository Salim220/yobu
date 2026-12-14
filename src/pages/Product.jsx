import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BadgeCheck,
  MapPin,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  Truck,
} from 'lucide-react'
import ProductCard from '../components/ProductCard'
import WhatsAppIcon from '../components/WhatsAppIcon'
import { api } from '../lib/api'
import { STORES } from '../lib/constants'
import { formatPrice, orderLink, whatsappLink } from '../lib/format'
import { trackOrder } from '../lib/orders'

export default function Product() {
  const { slug } = useParams()
  const [product, setProduct] = useState(null)
  const [related, setRelated] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setProduct(null)
    api
      .product(slug)
      .then((item) => {
        if (!active) return
        setProduct(item)
        return api.products({ category: item.category }).then((list) => {
          if (active) setRelated(list.filter((entry) => entry.id !== item.id).slice(0, 4))
        })
      })
      .catch((err) => {
        if (active) setError(err.message || 'Produit introuvable.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [slug])

  if (loading) {
    return (
      <div className="container page">
        <div className="product-detail product-detail--loading">
          <div className="detail-media skeleton" />
          <div className="detail-info">
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line skeleton-line--lg" />
            <div className="skeleton skeleton-line" />
          </div>
        </div>
      </div>
    )
  }

  if (error || !product) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h1>Article introuvable</h1>
          <p>{error || 'Ce produit n’est plus au catalogue.'}</p>
          <Link to="/catalogue" className="btn btn--primary">
            Retour au catalogue
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="container">
        <nav className="breadcrumb" aria-label="Fil d’Ariane">
          <Link to="/">Accueil</Link> <span aria-hidden="true">/</span>
          <Link to="/catalogue">Catalogue</Link> <span aria-hidden="true">/</span>
          <Link to={`/catalogue?categorie=${encodeURIComponent(product.category)}`}>
            {product.category}
          </Link>{' '}
          <span aria-hidden="true">/</span> <strong>{product.name}</strong>
        </nav>

        <div className="product-detail">
          <div className="detail-media">
            {product.image ? (
              <img src={product.image} alt={product.name} />
            ) : (
              <span className="detail-media__empty">Photo à venir</span>
            )}
            <div className="detail-badges">
              {product.badge ? <span className="badge badge--accent">{product.badge}</span> : null}
              {product.oldPrice ? <span className="badge badge--sale">Promo</span> : null}
            </div>
          </div>

          <div className="detail-info">
            <span className="product-category">{product.category}</span>
            <h1>{product.name}</h1>

            <div className="detail-price">
              <strong>{formatPrice(product.price)}</strong>
              {product.oldPrice ? <s>{formatPrice(product.oldPrice)}</s> : null}
            </div>

            <div className="detail-stock">
              {product.inStock === false ? (
                <span className="stock stock--out">Momentanément indisponible</span>
              ) : (
                <span className="stock stock--in">
                  <PackageCheck size={16} /> Disponibilité à confirmer sur WhatsApp
                </span>
              )}
            </div>

            <p className="detail-description">
              {product.description || 'Un article sélectionné par Yobu. Contactez-nous pour plus de détails.'}
            </p>

            <div className="detail-actions">
              <a
                className="btn btn--wa btn--lg btn--block"
                href={orderLink(product)}
                target="_blank"
                rel="noreferrer"
                onClick={() => trackOrder(product, 'product')}
              >
                <WhatsAppIcon size={20} />
                Commander sur WhatsApp
              </a>
              <a
                className="btn btn--ghost btn--lg btn--block"
                href={whatsappLink(`Bonjour Yobu 👋 Je souhaite plus d’informations sur : ${product.name} (${formatPrice(product.price)}).`)}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={18} />
                Poser une question
              </a>
            </div>

            <ul className="detail-assurance">
              <li>
                <ShieldCheck size={17} /> Prix affiché en FCFA, confirmé par message
              </li>
              <li>
                <Truck size={17} /> Livraison à Cotonou, Abomey Calavi, Parakou, Djougou
                et Natitingou
              </li>
              <li>
                <BadgeCheck size={17} /> Retrait en boutique · Ouvert 24h/24
              </li>
            </ul>

            <div className="detail-stores">
              <h3>
                <MapPin size={17} /> Retrait possible dans nos boutiques
              </h3>
              <div className="detail-stores__list">
                {STORES.map((store) => (
                  <span key={store.id}>
                    <strong>{store.city}</strong>
                    <small>{store.area}</small>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {related.length ? (
          <section className="section section--related">
            <div className="section-head">
              <div>
                <span className="eyebrow eyebrow--plain">Dans le même rayon</span>
                <h2>Vous aimerez aussi</h2>
              </div>
              <Link to={`/catalogue?categorie=${encodeURIComponent(product.category)}`} className="text-link">
                <ArrowLeft size={16} /> Tout le rayon
              </Link>
            </div>
            <div className="product-grid">
              {related.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}
