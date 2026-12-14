import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import express from 'express'
import cors from 'cors'
import multer from 'multer'
import {
  CATEGORIES,
  DATA_FILE,
  PRODUCT_IMAGES_DIR,
  UPLOAD_DIR,
  createProduct,
  isPublished,
  publicProduct,
  readProducts,
  readSyncState,
  updateProduct,
  writeProducts,
} from './store.js'
import { ORDER_STATUSES, deleteOrder, listOrders, recordOrderClick, updateOrder } from './orders.js'
import { runWhatsAppSync, syncStatus } from './sync.js'

const PORT = Number(process.env.PORT) || 3001
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'yobu2026'
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12
const SECRET = process.env.ADMIN_SECRET || crypto.createHash('sha256').update(`yobu::${ADMIN_PASSWORD}`).digest('hex')
const DIST_DIR = path.resolve(import.meta.dirname, '..', 'dist')

const app = express()
app.disable('x-powered-by')
app.use(cors())
app.use(express.json({ limit: '2mb' }))

/* ------------------------------------------------------------------ auth */

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url')
  return `${body}.${sig}`
}

function verify(token) {
  if (!token || !token.includes('.')) return null
  const [body, sig] = token.split('.')
  const expected = crypto.createHmac('sha256', SECRET).update(body).digest('base64url')
  if (sig.length !== expected.length) return null
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    if (!payload.exp || payload.exp < Date.now()) return null
    return payload
  } catch {
    return null
  }
}

function auth(req, res, next) {
  const header = req.get('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!verify(token)) {
    return res.status(401).json({ error: 'Session expirée. Reconnectez-vous.' })
  }
  next()
}

// petite protection contre les essais répétés (mémoire du processus)
const attempts = new Map()
function loginLimiter(req, res, next) {
  const key = req.ip || 'unknown'
  const now = Date.now()
  const entry = attempts.get(key) || { count: 0, first: now }
  if (now - entry.first > 10 * 60 * 1000) {
    entry.count = 0
    entry.first = now
  }
  if (entry.count >= 10) {
    return res.status(429).json({ error: 'Trop de tentatives. Réessayez dans quelques minutes.' })
  }
  entry.count += 1
  attempts.set(key, entry)
  next()
}

app.post('/api/login', loginLimiter, (req, res) => {
  const password = String(req.body?.password || '')
  const a = Buffer.from(password)
  const b = Buffer.from(ADMIN_PASSWORD)
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b)
  if (!ok) return res.status(401).json({ error: 'Mot de passe incorrect.' })
  res.json({ token: sign({ exp: Date.now() + TOKEN_TTL_MS }), expiresIn: TOKEN_TTL_MS })
})

// Les demandes sont publiques : on limite les abus sans bloquer un visiteur
// qui hésite et reclique sur plusieurs articles.
const orderHits = new Map()
function orderLimiter(req, res, next) {
  const key = req.ip || 'unknown'
  const now = Date.now()
  const entry = orderHits.get(key) || { count: 0, first: now }
  if (now - entry.first > 10 * 60 * 1000) {
    entry.count = 0
    entry.first = now
  }
  if (entry.count >= 120) {
    return res.status(429).json({ error: 'Trop de demandes. Réessayez plus tard.' })
  }
  entry.count += 1
  orderHits.set(key, entry)
  next()
}

/* -------------------------------------------------------------- products */

app.get('/api/categories', (_req, res) => {
  res.json(CATEGORIES)
})

app.get('/api/products', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase()
  const category = String(req.query.category || '').trim()
  const featured = req.query.featured === '1'
  // Seuls les articles validés par l’admin sont visibles par les visiteurs.
  let list = readProducts().filter(isPublished)

  if (category && category !== 'Tous') list = list.filter((p) => p.category === category)
  if (featured) list = list.filter((p) => p.featured)
  if (q) {
    list = list.filter((p) =>
      `${p.name} ${p.description} ${p.category}`.toLowerCase().includes(q),
    )
  }

  const sort = String(req.query.sort || 'recent')
  list.sort((a, b) => {
    if (sort === 'price-asc') return (Number(a.price) || 0) - (Number(b.price) || 0)
    if (sort === 'price-desc') return (Number(b.price) || 0) - (Number(a.price) || 0)
    if (sort === 'name') return String(a.name).localeCompare(String(b.name), 'fr')
    return new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  })

  res.json(list.map(publicProduct))
})

app.get('/api/products/:idOrSlug', (req, res) => {
  const key = req.params.idOrSlug
  const list = readProducts()
  const product = list.find((p) => p.id === key || p.slug === key)
  if (!product || !isPublished(product)) return res.status(404).json({ error: 'Produit introuvable.' })
  res.json(publicProduct(product))
})

/* --------------------------------------------------------------- commandes */

app.post('/api/orders', orderLimiter, (req, res) => {
  const productId = String(req.body?.productId || '')
  const visitorId = String(req.body?.visitorId || '').slice(0, 80)
  const source = ['product', 'card', 'home'].includes(req.body?.source) ? req.body.source : 'site'
  const product = readProducts().find((entry) => entry.id === productId)
  if (!product || !isPublished(product)) {
    return res.status(404).json({ error: 'Produit introuvable.' })
  }
  const result = recordOrderClick({
    product,
    visitorId,
    source,
    ip: req.ip,
    userAgent: req.get('user-agent') || '',
  })
  res.status(result.merged ? 200 : 201).json({ ok: true, id: result.order.id, merged: result.merged })
})

app.get('/api/admin/orders', auth, (_req, res) => {
  res.json(listOrders())
})

app.patch('/api/admin/orders/:id', auth, (req, res) => {
  const status = String(req.body?.status || '')
  if (!ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Statut de commande inconnu.' })
  }
  const order = updateOrder(req.params.id, { status, note: req.body?.note })
  if (!order) return res.status(404).json({ error: 'Demande introuvable.' })
  res.json(order)
})

app.delete('/api/admin/orders/:id', auth, (req, res) => {
  const removed = deleteOrder(req.params.id)
  if (!removed) return res.status(404).json({ error: 'Demande introuvable.' })
  res.json({ ok: true, removed: { id: removed.id, productName: removed.productName } })
})

app.get('/api/admin/products', auth, (_req, res) => {
  res.json(readProducts().map(publicProduct))
})

app.post('/api/products/approve-all', auth, (_req, res) => {
  const list = readProducts()
  const now = new Date().toISOString()
  let approved = 0
  for (const product of list) {
    if (!isPublished(product)) {
      product.status = 'approved'
      product.approvedAt = now
      product.updatedAt = now
      approved += 1
    }
  }
  if (approved) writeProducts(list)
  res.json({ ok: true, approved })
})

app.post('/api/products/:id/status', auth, (req, res) => {
  const status = String(req.body?.status || '')
  if (!['pending', 'approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Statut inconnu.' })
  }
  const list = readProducts()
  const product = list.find((p) => p.id === req.params.id)
  if (!product) return res.status(404).json({ error: 'Produit introuvable.' })
  product.status = status
  product.updatedAt = new Date().toISOString()
  if (status === 'approved') product.approvedAt = product.updatedAt
  writeProducts(list)
  res.json(publicProduct(product))
})

app.post('/api/products', auth, (req, res) => {
  try {
    const list = readProducts()
    const product = createProduct(req.body || {}, list)
    writeProducts(list)
    res.status(201).json(publicProduct(product))
  } catch (error) {
    res.status(400).json({ error: error.message })
  }
})

app.put('/api/products/:id', auth, (req, res) => {
  try {
    const list = readProducts()
    const product = updateProduct(req.params.id, req.body || {}, list)
    if (!product) return res.status(404).json({ error: 'Produit introuvable.' })
    writeProducts(list)
    res.json(publicProduct(product))
  } catch (error) {
    res.status(400).json({ error: error.message })
  }
})

app.delete('/api/products/:id', auth, (req, res) => {
  const list = readProducts()
  const index = list.findIndex((p) => p.id === req.params.id)
  if (index === -1) return res.status(404).json({ error: 'Produit introuvable.' })
  const [removed] = list.splice(index, 1)
  writeProducts(list)
  res.json({ ok: true, removed: { id: removed.id, name: removed.name } })
})

app.post('/api/products/reset', auth, (_req, res) => {
  const seed = JSON.parse(fs.readFileSync(new URL('./data/seed-products.json', import.meta.url), 'utf8'))
  writeProducts(seed)
  res.json({ ok: true, count: seed.length })
})

/* ---------------------------------------------------------------- upload */

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg'
    cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`)
  },
})

const upload = multer({
  storage,
  limits: { fileSize: 6 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|avif|gif)$/.test(file.mimetype)) return cb(null, true)
    cb(new Error('Format d’image non pris en charge (JPEG, PNG ou WebP).'))
  },
})

app.post('/api/upload', auth, (req, res) => {
  upload.single('image')(req, res, (error) => {
    if (error) return res.status(400).json({ error: error.message })
    if (!req.file) return res.status(400).json({ error: 'Aucune image reçue.' })
    res.status(201).json({ url: `/uploads/${req.file.filename}` })
  })
})

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }))
// les photos synchronisées depuis WhatsApp sont écrites dans le dossier des visuels
// après le build : on les sert directement pour qu’elles restent visibles.
app.use('/images', express.static(path.dirname(PRODUCT_IMAGES_DIR), { maxAge: '7d' }))

/* ------------------------------------------------------------------ sync */

app.get('/api/sync/status', auth, (_req, res) => {
  res.json({ ...syncStatus(), state: readSyncState() })
})

let runningSync = null
app.post('/api/sync', auth, async (req, res) => {
  if (process.env.WA_SYNC_AVAILABLE === '0') {
    return res.status(503).json({
      error:
        'Synchronisation indisponible sur ce serveur : lancez-la depuis le PC où WhatsApp Desktop est connecté, puis transférez le catalogue.',
    })
  }
  if (runningSync) {
    return res.status(409).json({ error: 'Une synchronisation est déjà en cours.' })
  }
  try {
    runningSync = runWhatsAppSync({ full: Boolean(req.body?.full) })
    const result = await runningSync
    res.json(result)
  } catch (error) {
    res.status(502).json({ error: error.message || 'Synchronisation impossible.' })
  } finally {
    runningSync = null
  }
})

/* ------------------------------------------------------------ SPA + infos */

app.get('/api/health', (_req, res) => {
  const list = readProducts()
  res.json({
    ok: true,
    products: list.filter(isPublished).length,
    pending: list.filter((product) => !isPublished(product)).length,
    newOrders: listOrders().filter((order) => order.status === 'new').length,
  })
})

app.use(express.static(DIST_DIR))
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/')) return next()
  const indexFile = path.join(DIST_DIR, 'index.html')
  if (!fs.existsSync(indexFile)) {
    return res
      .status(503)
      .type('html')
      .send('<h1>Yobu</h1><p>Interface non compilée. Lancez <code>npm run dev</code> ou <code>npm run build</code>.</p>')
  }
  res.sendFile(indexFile)
})

app.use((error, _req, res, _next) => {
  const status = Number(error.status || error.statusCode) || 500
  if (status >= 500) console.error(error)
  res.status(status).json({
    error:
      status >= 500
        ? 'Erreur interne du serveur.'
        : error.message || 'Requête invalide.',
  })
})

/* ------------------------------------------------------------- scheduler */

const SYNC_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000
const SYNC_CHECK_MS = 60 * 60 * 1000
const AUTO_SYNC = process.env.AUTO_SYNC !== '0'

async function scheduledSync() {
  if (!AUTO_SYNC || runningSync) return
  const state = readSyncState()
  const last = state.lastRun ? new Date(state.lastRun).getTime() : 0
  if (Date.now() - last < SYNC_INTERVAL_MS) return
  console.log('[sync] synchronisation automatique de la chaîne WhatsApp…')
  try {
    runningSync = runWhatsAppSync()
    const result = await runningSync
    console.log('[sync]', JSON.stringify(result.summary))
  } catch (error) {
    console.warn('[sync] échec automatique :', error.message)
  } finally {
    runningSync = null
  }
}

app.listen(PORT, () => {
  console.log(`Yobu API prête sur http://localhost:${PORT}`)
  console.log(`Produits en base : ${readProducts().length}`)
  console.log(AUTO_SYNC ? 'Synchronisation auto : tous les 3 jours (WhatsApp Desktop requis)' : 'Synchronisation auto : désactivée')
  if (ADMIN_PASSWORD === 'yobu2026') {
    console.log('⚠ Mot de passe admin par défaut : définissez ADMIN_PASSWORD avant la mise en ligne.')
  }
  setTimeout(scheduledSync, 45 * 1000)
  setInterval(scheduledSync, SYNC_CHECK_MS).unref()
})

export { app, DATA_FILE }
