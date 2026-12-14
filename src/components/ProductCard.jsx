import { Link } from 'react-router-dom'
import { ShoppingBag } from 'lucide-react'
import { formatPrice, orderLink } from '../lib/format'
import { trackOrder } from '../lib/orders'
import WhatsAppIcon from './WhatsAppIcon'

export default function ProductCard({ product, eager = false }) {
  return (
    <article className="product-card">
      <Link to={`/produit/${product.slug}`} className="product-media" aria-label={product.name}>
        {product.image ? (
          <img
            src={product.image}
            alt={product.name}
            loading={eager ? 'eager' : 'lazy'}
            onError={(event) => {
              event.currentTarget.style.display = 'none'
            }}
          />
        ) : (
          <span className="product-media__empty">
            <ShoppingBag size={30} />
          </span>
        )}
        <span className="product-badges">
          {product.badge ? <span className="badge badge--accent">{product.badge}</span> : null}
          {product.inStock === false ? <span className="badge badge--muted">Rupture</span> : null}
          {product.oldPrice ? <span className="badge badge--sale">Promo</span> : null}
        </span>
      </Link>

      <div className="product-body">
        <span className="product-category">{product.category}</span>
        <h3>
          <Link to={`/produit/${product.slug}`}>{product.name}</Link>
        </h3>
        <div className="product-price-row">
          <strong>{formatPrice(product.price)}</strong>
          {product.oldPrice ? <s>{formatPrice(product.oldPrice)}</s> : null}
        </div>
        <div className="product-actions">
          <Link to={`/produit/${product.slug}`} className="btn btn--ghost btn--sm">
            Détails
          </Link>
          <a
            className="btn btn--wa btn--sm"
            href={orderLink(product)}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => {
              event.stopPropagation()
              trackOrder(product, 'card')
            }}
          >
            <WhatsAppIcon size={16} />
            Commander
          </a>
        </div>
      </div>
    </article>
  )
}
