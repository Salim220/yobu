import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import ProductCard from '../components/ProductCard'
import { api } from '../lib/api'
import { CATEGORIES } from '../lib/constants'
import { formatPrice } from '../lib/format'

const SORTS = [
  { value: 'recent', label: 'Plus récents' },
  { value: 'price-asc', label: 'Prix croissant' },
  { value: 'price-desc', label: 'Prix décroissant' },
  { value: 'name', label: 'Nom (A-Z)' },
]

export default function Catalogue() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const category = params.get('categorie') || 'Tous'
  const sort = params.get('tri') || 'recent'

  const [draft, setDraft] = useState(q)
  const [maxPrice, setMaxPrice] = useState(null)
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setDraft(q)
  }, [q])

  useEffect(() => {
    if (draft === q) return undefined
    const timer = setTimeout(() => {
      const next = new URLSearchParams(params)
      if (draft) next.set('q', draft)
      else next.delete('q')
      setParams(next, { replace: true })
    }, 350)
    return () => clearTimeout(timer)
  }, [draft, q, params, setParams])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api
      .products({ q, category, sort })
      .then((list) => {
        if (active) setProducts(list)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Catalogue indisponible.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [q, category, sort])

  const priceCeiling = useMemo(() => {
    const top = products.reduce((max, product) => Math.max(max, Number(product.price) || 0), 60000)
    return Math.max(60000, Math.ceil(top / 5000) * 5000)
  }, [products])

  const effectiveMax = maxPrice ?? priceCeiling

  const visible = useMemo(
    () => products.filter((product) => Number(product.price) <= effectiveMax),
    [products, effectiveMax],
  )

  function update(key, value) {
    const next = new URLSearchParams(params)
    if (value && value !== 'Tous' && value !== 'recent') next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  function reset() {
    setDraft('')
    setMaxPrice(null)
    setParams(new URLSearchParams(), { replace: true })
  }

  const hasFilters = Boolean(q) || category !== 'Tous' || sort !== 'recent' || maxPrice !== null

  return (
    <div className="page">
      <div className="container">
        <nav className="breadcrumb" aria-label="Fil d’Ariane">
          <span>Accueil</span> <span aria-hidden="true">/</span> <strong>Catalogue</strong>
        </nav>

        <header className="page-head">
          <div>
            <span className="eyebrow eyebrow--plain">Catalogue Yobu</span>
            <h1>Tous nos articles</h1>
            <p>
              Prix affichés en francs CFA. La disponibilité est confirmée sur WhatsApp
              avant toute commande, livraison ou retrait en boutique.
            </p>
          </div>
          <div className="page-head__stat">
            <strong>{visible.length}</strong>
            <span>article{visible.length > 1 ? 's' : ''} affiché{visible.length > 1 ? 's' : ''}</span>
          </div>
        </header>

        <div className="catalogue-layout">
          <aside className="filters" aria-label="Filtres">
            <div className="filter-block">
              <label className="filter-label" htmlFor="catalogue-search">
                Rechercher
              </label>
              <div className="search-field">
                <Search size={18} />
                <input
                  id="catalogue-search"
                  type="search"
                  placeholder="Enceinte, power bank, glacière…"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
                {draft ? (
                  <button type="button" onClick={() => setDraft('')} aria-label="Effacer la recherche">
                    <X size={16} />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="filter-block">
              <span className="filter-label">Catégories</span>
              <div className="filter-chips">
                <button
                  type="button"
                  className={`chip${category === 'Tous' ? ' is-active' : ''}`}
                  onClick={() => update('categorie', 'Tous')}
                >
                  Tous
                </button>
                {CATEGORIES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`chip${category === item ? ' is-active' : ''}`}
                    onClick={() => update('categorie', item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-block">
              <span className="filter-label">
                Budget maximum <strong>{maxPrice === null ? 'Tous budgets' : formatPrice(maxPrice)}</strong>
              </span>
              <input
                type="range"
                min="500"
                max={priceCeiling}
                step="500"
                value={effectiveMax}
                onChange={(event) => setMaxPrice(Number(event.target.value))}
                className="range"
                aria-label="Budget maximum"
              />
              <div className="range-scale">
                <span>500 F</span>
                <span>{formatPrice(priceCeiling)}</span>
              </div>
            </div>

            <button type="button" className="btn btn--ghost btn--block" onClick={reset} disabled={!hasFilters}>
              <SlidersHorizontal size={16} /> Réinitialiser
            </button>
          </aside>

          <section className="catalogue-main" aria-live="polite">
            <div className="catalogue-toolbar">
              <span className="catalogue-toolbar__count">
                {loading ? 'Chargement…' : `${visible.length} résultat${visible.length > 1 ? 's' : ''}`}
              </span>
              <label className="sort-field">
                Trier par
                <select value={sort} onChange={(event) => update('tri', event.target.value)}>
                  {SORTS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {error ? (
              <div className="empty-state">
                <h3>Catalogue momentanément indisponible</h3>
                <p>{error}</p>
                <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
                  Réessayer
                </button>
              </div>
            ) : loading ? (
              <div className="product-grid product-grid--catalogue">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="product-card skeleton" />
                ))}
              </div>
            ) : visible.length === 0 ? (
              <div className="empty-state">
                <h3>Aucun article ne correspond</h3>
                <p>Essayez un autre mot-clé, une autre catégorie ou augmentez le budget maximum.</p>
                <button type="button" className="btn btn--primary" onClick={reset}>
                  Voir tout le catalogue
                </button>
              </div>
            ) : (
              <div className="product-grid product-grid--catalogue">
                {visible.map((product, index) => (
                  <ProductCard key={product.id} product={product} eager={index < 4} />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
