import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import Logo from '../components/Logo'
import WhatsAppIcon from '../components/WhatsAppIcon'
import { api, getToken, setToken } from '../lib/api'
import { CATEGORIES } from '../lib/constants'
import { formatDate, formatPrice, relativeDate } from '../lib/format'
import AdminOrders from './AdminOrders'
import './admin.css'

const EMPTY_FORM = {
  name: '',
  category: CATEGORIES[0],
  price: '',
  oldPrice: '',
  badge: '',
  description: '',
  image: '',
  featured: false,
  inStock: true,
}

const statusOf = (product) => product.status || 'approved'

const STATUS_LABELS = {
  pending: 'À valider',
  approved: 'Publié',
  rejected: 'Retiré',
}

export default function Admin() {
  const [token, setTokenState] = useState(() => getToken())
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [loggingIn, setLoggingIn] = useState(false)

  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(false)
  const [listError, setListError] = useState('')
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('Tous')
  const [statusFilter, setStatusFilter] = useState('Tous')
  const [approving, setApproving] = useState(false)
  const [view, setView] = useState('catalogue')

  const [orders, setOrders] = useState([])
  const [ordersLoading, setOrdersLoading] = useState(false)

  const [syncInfo, setSyncInfo] = useState(null)
  const [syncing, setSyncing] = useState(false)
  const [syncFeedback, setSyncFeedback] = useState(null)
  const syncAvailable = syncInfo?.available !== false

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [formError, setFormError] = useState('')
  const [toast, setToast] = useState('')
  const fileRef = useRef(null)

  const logout = useCallback(() => {
    setToken('')
    setTokenState('')
    setProducts([])
    setOrders([])
    setSyncInfo(null)
  }, [])

  const loadProducts = useCallback(async (sessionToken = token) => {
    if (!sessionToken) return
    setLoading(true)
    setListError('')
    try {
      const list = await api.adminProducts(sessionToken)
      setProducts(list)
    } catch (error) {
      if (error.status === 401) logout()
      setListError(error.message || 'Impossible de charger les produits.')
    } finally {
      setLoading(false)
    }
  }, [logout, token])

  const loadSync = useCallback(
    async (sessionToken) => {
      try {
        const info = await api.syncStatus(sessionToken)
        setSyncInfo(info)
      } catch (error) {
        if (error.status === 401) logout()
      }
    },
    [logout],
  )

  const loadOrders = useCallback(
    async (sessionToken = token) => {
      if (!sessionToken) return
      setOrdersLoading(true)
      try {
        const list = await api.adminOrders(sessionToken)
        setOrders(list)
      } catch (error) {
        if (error.status === 401) logout()
        else setToast(error.message || 'Impossible de charger les commandes.')
      } finally {
        setOrdersLoading(false)
      }
    },
    [logout, token],
  )

  useEffect(() => {
    if (!token) return
    loadProducts()
    loadSync(token)
    loadOrders(token)
  }, [token, loadProducts, loadSync, loadOrders])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(''), 3500)
    return () => clearTimeout(timer)
  }, [toast])

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase()
    return products.filter((product) => {
      if (categoryFilter !== 'Tous' && product.category !== categoryFilter) return false
      if (statusFilter !== 'Tous' && statusOf(product) !== statusFilter) return false
      if (!search) return true
      return `${product.name} ${product.category} ${product.description}`.toLowerCase().includes(search)
    })
  }, [products, query, categoryFilter, statusFilter])

  const pendingCount = useMemo(
    () => products.filter((product) => statusOf(product) === 'pending').length,
    [products],
  )

  const stats = useMemo(
    () => ({
      total: products.length,
      pending: pendingCount,
      featured: products.filter((product) => product.featured).length,
      synced: products.filter((product) => product.source === 'whatsapp-channel').length,
    }),
    [products, pendingCount],
  )

  const newOrders = useMemo(
    () => orders.filter((order) => order.status === 'new').length,
    [orders],
  )

  async function handleLogin(event) {
    event.preventDefault()
    setLoginError('')
    setLoggingIn(true)
    try {
      const result = await api.login(password)
      setToken(result.token)
      setTokenState(result.token)
      setPassword('')
      setToast('Connexion réussie.')
    } catch (error) {
      setLoginError(error.message || 'Connexion impossible.')
    } finally {
      setLoggingIn(false)
    }
  }

  function openCreate() {
    setEditing(null)
    setForm(EMPTY_FORM)
    setFormError('')
    setFormOpen(true)
  }

  function openEdit(product) {
    setEditing(product)
    setForm({
      name: product.name || '',
      category: product.category || CATEGORIES[0],
      price: product.price ?? '',
      oldPrice: product.oldPrice ?? '',
      badge: product.badge || '',
      description: product.description || '',
      image: product.image || '',
      featured: Boolean(product.featured),
      inStock: product.inStock !== false,
    })
    setFormError('')
    setFormOpen(true)
  }

  function closeForm() {
    if (saving) return
    setFormOpen(false)
    setEditing(null)
    setFormError('')
  }

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function handleUpload(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setUploading(true)
    setFormError('')
    try {
      const result = await api.uploadImage(file, token)
      updateField('image', result.url)
      setToast('Image importée.')
    } catch (error) {
      if (error.status === 401) logout()
      setFormError(error.message || 'Import de l’image impossible.')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function handleSave(event) {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    const payload = {
      ...form,
      price: Number(form.price),
      oldPrice: form.oldPrice === '' ? null : Number(form.oldPrice),
    }
    try {
      if (editing) await api.updateProduct(editing.id, payload, token)
      else await api.createProduct(payload, token)
      setToast(editing ? 'Produit mis à jour.' : 'Produit ajouté.')
      setFormOpen(false)
      setEditing(null)
      await loadProducts()
    } catch (error) {
      if (error.status === 401) logout()
      setFormError(error.message || 'Enregistrement impossible.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(product) {
    const confirmed = window.confirm(`Supprimer définitivement « ${product.name} » ?`)
    if (!confirmed) return
    try {
      await api.deleteProduct(product.id, token)
      setToast('Produit supprimé.')
      await loadProducts()
    } catch (error) {
      if (error.status === 401) logout()
      window.alert(error.message || 'Suppression impossible.')
    }
  }

  async function runSync(full = false) {
    if (full && !window.confirm('Relire tout l’historique des chaînes et réimporter les annonces existantes ? Les doublons sont fusionnés par code modèle.')) {
      return
    }
    setSyncing(true)
    setSyncFeedback(null)
    try {
      const result = await api.sync(token, full)
      setSyncFeedback({ type: result.partial ? 'warning' : 'success', result })
      setToast(result.partial ? 'Synchronisation partielle.' : 'Synchronisation terminée.')
      await loadProducts()
      await loadSync(token)
    } catch (error) {
      if (error.status === 401) logout()
      setSyncFeedback({ type: 'error', message: error.message || 'Synchronisation impossible.' })
    } finally {
      setSyncing(false)
    }
  }

  async function handleStatus(product, status) {
    const labels = { approved: 'Publier', rejected: 'Retirer', pending: 'Remettre à valider' }
    if (
      status === 'rejected' &&
      !window.confirm(`Retirer « ${product.name} » de la vue des visiteurs ? Il restera dans l’admin.`)
    ) {
      return
    }
    try {
      await api.setProductStatus(product.id, status, token)
      setToast(`${labels[status] || 'Statut mis à jour'} : ${product.name}.`)
      await loadProducts()
    } catch (error) {
      if (error.status === 401) logout()
      window.alert(error.message || 'Mise à jour impossible.')
    }
  }

  async function handleApproveAll() {
    if (!window.confirm(`Publier les ${pendingCount} article(s) en attente de validation ?`)) return
    setApproving(true)
    try {
      const result = await api.approveAll(token)
      setToast(`${result.approved} article(s) publié(s).`)
      await loadProducts()
    } catch (error) {
      if (error.status === 401) logout()
      window.alert(error.message || 'Validation impossible.')
    } finally {
      setApproving(false)
    }
  }

  async function handleReset() {
    if (!window.confirm('Restaurer le catalogue de départ ? Les modifications et ajouts seront remplacés.')) return
    try {
      await api.reset(token)
      setToast('Catalogue de départ restauré.')
      await loadProducts()
    } catch (error) {
      if (error.status === 401) logout()
      window.alert(error.message || 'Restauration impossible.')
    }
  }

  if (!token) {
    return (
      <div className="admin-login">
        <div className="admin-login__card">
          <Logo />
          <span className="admin-badge">Espace gestion</span>
          <h1>Connexion</h1>
          <p>Accès réservé à l’équipe Yobu pour gérer le catalogue.</p>
          <form onSubmit={handleLogin}>
            <label htmlFor="admin-password">Mot de passe</label>
            <div className="password-field">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {loginError ? <p className="admin-error">{loginError}</p> : null}
            <button type="submit" className="btn btn--primary btn--block btn--lg" disabled={loggingIn}>
              {loggingIn ? <Loader2 size={18} className="spin" /> : null}
              {loggingIn ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>
          <Link to="/" className="admin-back">
            <ArrowLeft size={16} /> Retour à la boutique
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="admin">
      <header className="admin-header">
        <div className="admin-header__inner">
          <div className="admin-header__brand">
            <Logo compact />
            <span className="admin-badge">Espace gestion</span>
          </div>
          <nav className="admin-tabs" aria-label="Sections de gestion">
            <button
              type="button"
              className={view === 'catalogue' ? 'is-active' : undefined}
              onClick={() => setView('catalogue')}
            >
              Catalogue
            </button>
            <button
              type="button"
              className={view === 'orders' ? 'is-active' : undefined}
              onClick={() => {
                setView('orders')
                loadOrders()
              }}
            >
              Commandes
              {newOrders ? <span className="admin-tab-badge">{newOrders}</span> : null}
            </button>
          </nav>
          <div className="admin-header__actions">
            <Link to="/" className="btn btn--ghost btn--sm">
              Voir la boutique
            </Link>
            <button type="button" className="btn btn--ghost btn--sm" onClick={logout}>
              <LogOut size={16} /> Déconnexion
            </button>
          </div>
        </div>
      </header>

      <main className="admin-main">
        {view === 'orders' ? (
          <AdminOrders
            token={token}
            orders={orders}
            loading={ordersLoading}
            onReload={() => loadOrders()}
            onUnauthorized={logout}
            onToast={setToast}
          />
        ) : (
          <>
        <section className="admin-hero">
          <div>
            <span className="eyebrow eyebrow--plain">Tableau de bord</span>
            <h1>Vos produits</h1>
            <p>
              Ajoutez, modifiez ou retirez un article. Les nouveautés importées des
              chaînes WhatsApp attendent votre validation avant d’apparaître sur le site.
            </p>
          </div>
          <div className="admin-hero__actions">
            <button type="button" className="btn btn--primary" onClick={openCreate}>
              <Plus size={17} /> Nouveau produit
            </button>
          </div>
        </section>

        <section className="admin-stats">
          <div className="admin-stat">
            <strong>{stats.total}</strong>
            <span>produits</span>
          </div>
          <div className="admin-stat">
            <strong>{stats.pending}</strong>
            <span>à valider</span>
          </div>
          <div className="admin-stat">
            <strong>{stats.featured}</strong>
            <span>en avant</span>
          </div>
          <div className="admin-stat">
            <strong>{stats.synced}</strong>
            <span>issus des chaînes</span>
          </div>
        </section>

        {pendingCount > 0 ? (
          <section className="admin-pending">
            <div>
              <strong>
                <ShieldCheck size={17} /> {pendingCount} article(s) en attente de validation
              </strong>
              <p>
                Les nouveaux imports WhatsApp restent invisibles sur le site tant qu’un
                membre de l’équipe ne les a pas publiés.
              </p>
            </div>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={handleApproveAll}
              disabled={approving}
            >
              {approving ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
              Tout publier
            </button>
          </section>
        ) : null}

        <section className="sync-panel">
          <div className="sync-panel__copy">
            <span className="sync-panel__title">
              <WhatsAppIcon size={18} /> Synchronisation des chaînes
            </span>
            <p>
              Dernière synchronisation : <strong>{relativeDate(syncInfo?.state?.lastRun)}</strong>
              {syncInfo?.state?.lastRun ? ` (${formatDate(syncInfo.state.lastRun)})` : ''}.
              {syncAvailable
                ? ' L’automatisation s’exécute tous les 3 jours lorsque WhatsApp Desktop est ouvert sur ce PC.'
                : ' La lecture des chaînes se fait depuis le PC où WhatsApp Desktop est connecté, puis le catalogue est transféré vers ce serveur.'}
            </p>
            {syncInfo?.channels?.length ? (
              <p className="sync-channels">
                Chaînes suivies : {syncInfo.channels.join(' · ')}
              </p>
            ) : null}
            {syncInfo?.state?.lastResult?.summary ? (
              <p className="sync-last">
                Dernier import : {syncInfo.state.lastResult.summary.created} ajout(s),{' '}
                {syncInfo.state.lastResult.summary.updated} mise(s) à jour.
              </p>
            ) : null}
            {syncInfo?.state?.lastError ? (
              <p className="admin-error">
                <AlertTriangle size={15} /> {syncInfo.state.lastError}
              </p>
            ) : null}
          </div>
          <div className="sync-panel__actions">
            {syncAvailable ? (
              <>
                <button type="button" className="btn btn--wa" onClick={() => runSync(false)} disabled={syncing}>
                  {syncing ? <Loader2 size={17} className="spin" /> : <RefreshCw size={17} />}
                  {syncing ? 'Synchronisation…' : 'Synchroniser'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => runSync(true)}
                  disabled={syncing}
                >
                  Tout relire
                </button>
              </>
            ) : (
              <span className="sync-panel__note">
                Synchro à lancer depuis le PC
              </span>
            )}
          </div>
        </section>

        {syncFeedback ? (
          <div className={`admin-feedback admin-feedback--${syncFeedback.type}`}>
            {syncFeedback.type === 'error' ? (
              <div>
                <strong>
                  <AlertTriangle size={16} /> Échec de la synchronisation
                </strong>
                <p>{syncFeedback.message}</p>
              </div>
            ) : (
              <div>
                <strong>
                  {syncFeedback.type === 'warning' ? (
                    <AlertTriangle size={16} />
                  ) : (
                    <Check size={16} />
                  )}{' '}
                  {syncFeedback.type === 'warning' ? 'Import partiel' : 'Import terminé'}
                </strong>
                <p>
                  {syncFeedback.result.summary.created} ajout(s),{' '}
                  {syncFeedback.result.summary.updated} mise(s) à jour,{' '}
                  {syncFeedback.result.summary.skipped} ignoré(s) —{' '}
                  {syncFeedback.result.details.imagesCaptured} image(s) récupérée(s).
                  {syncFeedback.result.summary.created > 0
                    ? ` Les ${syncFeedback.result.summary.created} nouvel(nouveaux) article(s) attend(ent) votre validation.`
                    : ''}
                </p>
                {syncFeedback.result.details.channels?.length ? (
                  <ul className="sync-report">
                    {syncFeedback.result.details.channels.map((channel) => (
                      <li key={channel.name}>
                        <strong>{channel.name}</strong> : {channel.messagesScanned} message(s),{' '}
                        {channel.candidates} annonce(s), {channel.imagesCaptured} photo(s).
                      </li>
                    ))}
                  </ul>
                ) : null}
                {syncFeedback.result.errors?.length ? (
                  <ul className="sync-report sync-report--error">
                    {syncFeedback.result.errors.map((error) => (
                      <li key={error.channel}>
                        <strong>{error.channel}</strong> : {error.message}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            )}
            <button type="button" onClick={() => setSyncFeedback(null)} aria-label="Fermer">
              <X size={16} />
            </button>
          </div>
        ) : null}

        <section className="admin-list">
          <div className="admin-list__toolbar">
            <div className="search-field">
              <Search size={17} />
              <input
                type="search"
                placeholder="Rechercher un produit…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="Tous">Toutes les visibilités</option>
              <option value="pending">À valider</option>
              <option value="approved">Publiés</option>
              <option value="rejected">Retirés</option>
            </select>
            <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
              <option value="Tous">Toutes les catégories</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn--ghost btn--sm" onClick={loadProducts} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'spin' : undefined} /> Actualiser
            </button>
          </div>

          {listError ? (
            <div className="admin-feedback admin-feedback--error">
              <div>
                <strong>Erreur</strong>
                <p>{listError}</p>
              </div>
            </div>
          ) : null}

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Produit</th>
                  <th>Catégorie</th>
                  <th>Prix</th>
                  <th>État</th>
                  <th>Source</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((product) => (
                  <tr key={product.id} className={statusOf(product) === 'pending' ? 'admin-row--pending' : undefined}>
                    <td>
                      <div className="admin-product">
                        <span className="admin-thumb">
                          {product.image ? <img src={product.image} alt="" loading="lazy" /> : null}
                        </span>
                        <span>
                          <strong>{product.name}</strong>
                          <small>{product.slug}</small>
                        </span>
                      </div>
                    </td>
                    <td>{product.category}</td>
                    <td className="admin-price">
                      {formatPrice(product.price)}
                      {product.oldPrice ? <s>{formatPrice(product.oldPrice)}</s> : null}
                    </td>
                    <td>
                      <span className={`admin-pill${product.inStock === false ? ' admin-pill--out' : ''}`}>
                        {product.inStock === false ? 'Rupture' : 'En stock'}
                      </span>
                      <span
                        className={`admin-pill admin-pill--${statusOf(product)}`}
                        title={
                          statusOf(product) === 'pending'
                            ? 'Invisible pour les visiteurs'
                            : statusOf(product) === 'rejected'
                              ? 'Retiré de la vue des visiteurs'
                              : 'Visible sur le site'
                        }
                      >
                        {STATUS_LABELS[statusOf(product)]}
                      </span>
                      {product.featured ? <span className="admin-pill admin-pill--star">En avant</span> : null}
                    </td>
                    <td>
                      <span className="admin-source">
                        {product.source === 'whatsapp-channel' ? 'Chaîne' : 'Manuel'}
                      </span>
                    </td>
                    <td>
                      <div className="admin-row-actions">
                        {statusOf(product) === 'approved' ? (
                          <a
                            className="icon-btn"
                            href={`/produit/${product.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Voir ${product.name}`}
                          >
                            <Eye size={16} />
                          </a>
                        ) : null}
                        {statusOf(product) !== 'approved' ? (
                          <button
                            type="button"
                            className="icon-btn icon-btn--ok"
                            onClick={() => handleStatus(product, 'approved')}
                            aria-label={`Publier ${product.name}`}
                            title="Publier sur le site"
                          >
                            <Check size={16} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => handleStatus(product, 'rejected')}
                            aria-label={`Retirer ${product.name}`}
                            title="Retirer de la vue des visiteurs"
                          >
                            <EyeOff size={16} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => openEdit(product)}
                          aria-label={`Modifier ${product.name}`}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn--danger"
                          onClick={() => handleDelete(product)}
                          aria-label={`Supprimer ${product.name}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {!loading && filtered.length === 0 ? (
              <div className="admin-empty">Aucun produit ne correspond à cette recherche.</div>
            ) : null}
            {loading && filtered.length === 0 ? (
              <div className="admin-empty">
                <Loader2 size={18} className="spin" /> Chargement…
              </div>
            ) : null}
          </div>

          <div className="admin-footer-note">
            <button type="button" className="text-link text-link--muted" onClick={handleReset}>
              <RotateCcw size={14} /> Restaurer le catalogue de départ
            </button>
            <span>{filtered.length} produit(s) affiché(s) sur {products.length}</span>
          </div>
        </section>
          </>
        )}
      </main>

      {formOpen ? (
        <div className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-form-title">
          <div className="admin-modal__backdrop" onClick={closeForm} />
          <form className="admin-modal__panel" onSubmit={handleSave}>
            <header className="admin-modal__head">
              <div>
                <span className="eyebrow eyebrow--plain">{editing ? 'Modifier' : 'Ajouter'}</span>
                <h2 id="admin-form-title">{editing ? editing.name : 'Nouveau produit'}</h2>
              </div>
              <button type="button" className="icon-btn" onClick={closeForm} aria-label="Fermer">
                <X size={18} />
              </button>
            </header>

            <div className="admin-form-grid">
              <div className="field field--full">
                <label htmlFor="product-name">Nom du produit *</label>
                <input
                  id="product-name"
                  value={form.name}
                  onChange={(event) => updateField('name', event.target.value)}
                  required
                  maxLength={120}
                />
              </div>

              <div className="field">
                <label htmlFor="product-category">Catégorie</label>
                <select
                  id="product-category"
                  value={form.category}
                  onChange={(event) => updateField('category', event.target.value)}
                >
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="product-badge">Badge (optionnel)</label>
                <input
                  id="product-badge"
                  value={form.badge}
                  onChange={(event) => updateField('badge', event.target.value)}
                  maxLength={40}
                  placeholder="Nouveau, Promo…"
                />
              </div>

              <div className="field">
                <label htmlFor="product-price">Prix (FCFA) *</label>
                <input
                  id="product-price"
                  type="number"
                  min="0"
                  step="50"
                  value={form.price}
                  onChange={(event) => updateField('price', event.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="product-old-price">Ancien prix (optionnel)</label>
                <input
                  id="product-old-price"
                  type="number"
                  min="0"
                  step="50"
                  value={form.oldPrice}
                  onChange={(event) => updateField('oldPrice', event.target.value)}
                />
              </div>

              <div className="field field--full">
                <label htmlFor="product-description">Description</label>
                <textarea
                  id="product-description"
                  rows={4}
                  value={form.description}
                  onChange={(event) => updateField('description', event.target.value)}
                  maxLength={700}
                />
                <small>{form.description.length}/700</small>
              </div>

              <div className="field field--full">
                <label htmlFor="product-image">Image (URL ou import)</label>
                <div className="image-field">
                  <span className="image-preview">
                    {form.image ? <img src={form.image} alt="" /> : <ImagePlus size={22} />}
                  </span>
                  <div className="image-field__inputs">
                    <input
                      id="product-image"
                      value={form.image}
                      onChange={(event) => updateField('image', event.target.value)}
                      placeholder="/images/products/… ou https://…"
                    />
                    <div className="image-field__upload">
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        onChange={handleUpload}
                        hidden
                        id="product-image-file"
                      />
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => fileRef.current?.click()}
                        disabled={uploading}
                      >
                        {uploading ? <Loader2 size={15} className="spin" /> : <ImagePlus size={15} />}
                        {uploading ? 'Import…' : 'Importer une image'}
                      </button>
                      <small>JPEG, PNG ou WebP — 6 Mo maximum.</small>
                    </div>
                  </div>
                </div>
                {editing?.imageOriginal && editing.imageOriginal !== form.image ? (
                  <small className="image-original">
                    Visuel publicitaire généré depuis la photo de la chaîne.{' '}
                    <a href={editing.imageOriginal} target="_blank" rel="noreferrer">
                      Comparer avec la photo d’origine
                    </a>
                  </small>
                ) : null}
              </div>

              <div className="field field--check field--full">
                <label>
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(event) => updateField('featured', event.target.checked)}
                  />
                  Mettre en avant sur l’accueil
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={form.inStock}
                    onChange={(event) => updateField('inStock', event.target.checked)}
                  />
                  Article disponible
                </label>
              </div>
            </div>

            {formError ? <p className="admin-error">{formError}</p> : null}

            <footer className="admin-modal__foot">
              <button type="button" className="btn btn--ghost" onClick={closeForm} disabled={saving}>
                Annuler
              </button>
              <button type="submit" className="btn btn--primary" disabled={saving || uploading}>
                {saving ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </footer>
          </form>
        </div>
      ) : null}

      {toast ? <div className="admin-toast">{toast}</div> : null}
    </div>
  )
}
