import { useMemo, useState } from 'react'
import {
  Check,
  ClipboardList,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Truck,
  Undo2,
  XCircle,
} from 'lucide-react'
import { api } from '../lib/api'
import { formatDate, formatPrice } from '../lib/format'

const STATUS_META = {
  new: { label: 'Nouvelle', className: 'order-pill--new' },
  confirmed: { label: 'Confirmée', className: 'order-pill--confirmed' },
  delivered: { label: 'Livrée', className: 'order-pill--delivered' },
  cancelled: { label: 'Annulée', className: 'order-pill--cancelled' },
}

const PERIODS = [
  { value: 'all', label: 'Toute la période' },
  { value: '1', label: 'Dernières 24 h' },
  { value: '7', label: '7 derniers jours' },
  { value: '30', label: '30 derniers jours' },
]

const ACTION_LABELS = {
  confirmed: 'Demande confirmée',
  delivered: 'Demande livrée',
  cancelled: 'Demande annulée',
  new: 'Demande rouverte',
}

function withinPeriod(order, period) {
  if (period === 'all') return true
  const days = Number(period)
  if (!days) return true
  return Date.now() - new Date(order.createdAt || 0).getTime() <= days * 24 * 60 * 60 * 1000
}

export default function AdminOrders({ token, orders, loading, onReload, onUnauthorized, onToast }) {
  const [statusFilter, setStatusFilter] = useState('all')
  const [period, setPeriod] = useState('all')
  const [query, setQuery] = useState('')
  const [updating, setUpdating] = useState('')

  const periodOrders = useMemo(
    () => orders.filter((order) => withinPeriod(order, period)),
    [orders, period],
  )

  const stats = useMemo(() => {
    const base = {
      total: periodOrders.length,
      new: 0,
      confirmed: 0,
      delivered: 0,
      cancelled: 0,
      confirmedValue: 0,
      deliveredValue: 0,
    }
    for (const order of periodOrders) {
      if (Number.isFinite(base[order.status])) base[order.status] += 1
      if (order.status === 'confirmed') base.confirmedValue += Number(order.price) || 0
      if (order.status === 'delivered') base.deliveredValue += Number(order.price) || 0
    }
    return base
  }, [periodOrders])

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase()
    return periodOrders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false
      if (!search) return true
      return `${order.productName || ''} ${order.productSlug || ''}`.toLowerCase().includes(search)
    })
  }, [periodOrders, statusFilter, query])

  const topProducts = useMemo(() => {
    const map = new Map()
    for (const order of periodOrders) {
      const key = order.productId || order.productName
      const entry = map.get(key) || {
        key,
        name: order.productName || 'Article',
        image: order.productImage || '',
        price: Number(order.price) || 0,
        count: 0,
      }
      entry.count += 1
      map.set(key, entry)
    }
    return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 5)
  }, [periodOrders])

  async function changeStatus(order, status) {
    if (
      status === 'cancelled' &&
      !window.confirm(`Annuler la demande pour « ${order.productName} » ?`)
    ) {
      return
    }
    setUpdating(order.id)
    try {
      await api.setOrderStatus(order.id, status, token)
      onToast(`${ACTION_LABELS[status] || 'Statut mis à jour'} : ${order.productName}.`)
      await onReload()
    } catch (error) {
      if (error.status === 401) onUnauthorized()
      else window.alert(error.message || 'Mise à jour impossible.')
    } finally {
      setUpdating('')
    }
  }

  async function remove(order) {
    if (!window.confirm(`Supprimer définitivement la demande pour « ${order.productName} » ?`)) {
      return
    }
    setUpdating(order.id)
    try {
      await api.deleteOrder(order.id, token)
      onToast('Demande supprimée.')
      await onReload()
    } catch (error) {
      if (error.status === 401) onUnauthorized()
      else window.alert(error.message || 'Suppression impossible.')
    } finally {
      setUpdating('')
    }
  }

  const filters = [
    { value: 'all', label: 'Toutes', count: stats.total },
    { value: 'new', label: 'Nouvelles', count: stats.new },
    { value: 'confirmed', label: 'Confirmées', count: stats.confirmed },
    { value: 'delivered', label: 'Livrées', count: stats.delivered },
    { value: 'cancelled', label: 'Annulées', count: stats.cancelled },
  ]

  return (
    <section className="orders">
      <header className="admin-hero">
        <div>
          <span className="eyebrow eyebrow--plain">Commandes</span>
          <h1>Vue d’ensemble</h1>
          <p>
            Chaque clic sur « Commander » crée une demande ici. Le client confirme ensuite
            sur WhatsApp ; vous suivez l’avancement depuis ce tableau.
          </p>
        </div>
        <div className="admin-hero__actions">
          <button type="button" className="btn btn--ghost" onClick={onReload} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : undefined} /> Actualiser
          </button>
        </div>
      </header>

      <section className="order-stats">
        <div className="admin-stat">
          <strong>{stats.total}</strong>
          <span>demandes</span>
        </div>
        <div className="admin-stat admin-stat--new">
          <strong>{stats.new}</strong>
          <span>à traiter</span>
        </div>
        <div className="admin-stat admin-stat--confirmed">
          <strong>{stats.confirmed}</strong>
          <span>confirmées · {formatPrice(stats.confirmedValue)}</span>
        </div>
        <div className="admin-stat admin-stat--delivered">
          <strong>{stats.delivered}</strong>
          <span>livrées · {formatPrice(stats.deliveredValue)}</span>
        </div>
        <div className="admin-stat admin-stat--cancelled">
          <strong>{stats.cancelled}</strong>
          <span>annulées</span>
        </div>
      </section>

      <div className="orders-layout">
        <section className="admin-list">
          <div className="admin-list__toolbar">
            <div className="search-field">
              <Search size={17} />
              <input
                type="search"
                placeholder="Rechercher un article…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <select value={period} onChange={(event) => setPeriod(event.target.value)}>
              {PERIODS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="order-filters">
            {filters.map((item) => (
              <button
                key={item.value}
                type="button"
                className={`order-filter${statusFilter === item.value ? ' is-active' : ''}`}
                onClick={() => setStatusFilter(item.value)}
              >
                {item.label} <span>{item.count}</span>
              </button>
            ))}
          </div>

          <div className="admin-table-wrap">
            <table className="admin-table order-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Article</th>
                  <th>Prix</th>
                  <th>Statut</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => {
                  const meta = STATUS_META[order.status] || STATUS_META.new
                  const busy = updating === order.id
                  return (
                    <tr key={order.id}>
                      <td>
                        <span className="order-date">{formatDate(order.createdAt)}</span>
                        {Number(order.clicks) > 1 ? (
                          <small className="order-clicks">{order.clicks} clics</small>
                        ) : null}
                      </td>
                      <td>
                        <div className="admin-product">
                          <span className="admin-thumb">
                            {order.productImage ? (
                              <img src={order.productImage} alt="" loading="lazy" />
                            ) : null}
                          </span>
                          <span>
                            <strong>{order.productName}</strong>
                            <small>{order.productSlug || '—'}</small>
                          </span>
                        </div>
                      </td>
                      <td className="admin-price">{formatPrice(order.price)}</td>
                      <td>
                        <span className={`order-pill ${meta.className}`}>{meta.label}</span>
                      </td>
                      <td>
                        <div className="order-row-actions">
                          {order.status === 'new' ? (
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() => changeStatus(order, 'confirmed')}
                              disabled={busy}
                            >
                              {busy ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                              Confirmer
                            </button>
                          ) : null}
                          {order.status === 'confirmed' ? (
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() => changeStatus(order, 'delivered')}
                              disabled={busy}
                            >
                              {busy ? <Loader2 size={14} className="spin" /> : <Truck size={14} />}
                              Livrée
                            </button>
                          ) : null}
                          {order.status === 'delivered' || order.status === 'cancelled' ? (
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => changeStatus(order, 'new')}
                              disabled={busy}
                            >
                              {busy ? <Loader2 size={14} className="spin" /> : <Undo2 size={14} />}
                              Rouvrir
                            </button>
                          ) : null}
                          {order.status === 'new' || order.status === 'confirmed' ? (
                            <button
                              type="button"
                              className="icon-btn icon-btn--danger"
                              title="Annuler la demande"
                              aria-label={`Annuler la demande pour ${order.productName}`}
                              onClick={() => changeStatus(order, 'cancelled')}
                              disabled={busy}
                            >
                              <XCircle size={16} />
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="icon-btn"
                            title="Supprimer la demande"
                            aria-label={`Supprimer la demande pour ${order.productName}`}
                            onClick={() => remove(order)}
                            disabled={busy}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {!loading && filtered.length === 0 ? (
              <div className="admin-empty">
                {orders.length === 0
                  ? 'Aucune demande pour le moment. Les clics sur « Commander » apparaîtront ici.'
                  : 'Aucune demande ne correspond à ce filtre.'}
              </div>
            ) : null}
            {loading && orders.length === 0 ? (
              <div className="admin-empty">
                <Loader2 size={18} className="spin" /> Chargement des demandes…
              </div>
            ) : null}
          </div>

          <div className="admin-footer-note">
            <span>
              {filtered.length} demande(s) affichée(s) sur {orders.length}
            </span>
            <span>Les conversations WhatsApp ne sont pas lues automatiquement.</span>
          </div>
        </section>

        <aside className="orders-side">
          <div className="orders-side-card">
            <h3>
              <ClipboardList size={17} /> Les plus demandés
            </h3>
            {topProducts.length ? (
              <ol className="order-top-list">
                {topProducts.map((item, index) => (
                  <li key={item.key}>
                    <span className="order-top-rank">{index + 1}</span>
                    <span className="admin-thumb order-top-thumb">
                      {item.image ? <img src={item.image} alt="" loading="lazy" /> : null}
                    </span>
                    <span className="order-top-copy">
                      <strong>{item.name}</strong>
                      <small>
                        {item.count} demande(s) · {formatPrice(item.price)}
                      </small>
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="order-side-empty">Aucune demande sur cette période.</p>
            )}
          </div>

          <div className="orders-side-card orders-side-card--info">
            <h3>Comment ça marche</h3>
            <p>
              La plateforme enregistre l’intention de commande, pas la conversation. Le
              client vous écrit sur WhatsApp pour confirmer la disponibilité, la livraison
              et le paiement.
            </p>
            <p>
              Après l’échange, mettez à jour le statut : <strong>Confirmée</strong>,{' '}
              <strong>Livrée</strong> ou <strong>Annulée</strong>. Les demandes restent
              disponibles dans cet historique.
            </p>
          </div>
        </aside>
      </div>
    </section>
  )
}
