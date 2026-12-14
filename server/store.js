import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const ROOT_DIR = path.resolve(__dirname, '..')
// En production, ces chemins peuvent pointer vers un disque persistant hors du dépôt
// (voir deploy/oracle/) pour ne jamais écraser les données modifiées dans l'admin.
const runtimeDir = (name, fallback) => (process.env[name] ? path.resolve(process.env[name]) : fallback)
export const DATA_DIR = runtimeDir('YOBU_DATA_DIR', path.join(__dirname, 'data'))
export const UPLOAD_DIR = runtimeDir('YOBU_UPLOAD_DIR', path.join(__dirname, 'uploads'))
export const PUBLIC_DIR = path.join(ROOT_DIR, 'public')
export const PRODUCT_IMAGES_DIR = runtimeDir(
  'YOBU_PRODUCT_IMAGES_DIR',
  path.join(PUBLIC_DIR, 'images', 'products'),
)
export const DATA_FILE = path.join(DATA_DIR, 'products.json')
export const SEED_FILE = path.join(DATA_DIR, 'seed-products.json')
export const SYNC_STATE_FILE = path.join(DATA_DIR, 'sync-state.json')

export const CATEGORIES = [
  'Audio & Karaoké',
  'Ventilation & Solaire',
  'Électroménager',
  'Maison & Rangement',
  'Beauté & Soins',
  'Accessoires & Gadgets',
]

for (const dir of [DATA_DIR, UPLOAD_DIR, PRODUCT_IMAGES_DIR]) {
  fs.mkdirSync(dir, { recursive: true })
}

if (!fs.existsSync(DATA_FILE)) {
  fs.copyFileSync(SEED_FILE, DATA_FILE)
}

export function readProducts() {
  try {
    const list = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function writeProducts(list) {
  const tmp = `${DATA_FILE}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2), 'utf8')
  fs.renameSync(tmp, DATA_FILE)
}

export function readSyncState() {
  try {
    return JSON.parse(fs.readFileSync(SYNC_STATE_FILE, 'utf8'))
  } catch {
    return { lastRun: null, oldestSourceId: null, lastResult: null }
  }
}

export function writeSyncState(state) {
  const tmp = `${SYNC_STATE_FILE}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8')
  fs.renameSync(tmp, SYNC_STATE_FILE)
}

export function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70)
}

export function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function uniqueSlug(base, list, ignoreId = null) {
  const clean = slugify(base) || 'produit'
  let slug = clean
  let n = 2
  const taken = new Set(list.filter((p) => p.id !== ignoreId).map((p) => p.slug))
  while (taken.has(slug)) {
    slug = `${clean}-${n}`
    n += 1
  }
  return slug
}

export function normalizeProduct(body, existing = {}) {
  const name = String(body.name ?? existing.name ?? '').trim().slice(0, 120)
  const category = CATEGORIES.includes(body.category) ? body.category : existing.category || 'Maison & Rangement'
  const price = Math.max(0, Math.round(Number(body.price ?? existing.price ?? 0)) || 0)
  const rawOldPrice = body.oldPrice === undefined ? existing.oldPrice : body.oldPrice
  const oldPrice = Number(rawOldPrice) > Number(price) ? Math.round(Number(rawOldPrice)) : null
  const description = String(body.description ?? existing.description ?? '').trim().slice(0, 700)
  const image = String(body.image ?? existing.image ?? '').trim()
  const badge = String(body.badge ?? existing.badge ?? '').trim().slice(0, 40) || null
  return {
    name,
    category,
    price,
    oldPrice,
    description,
    image,
    badge,
    featured: Boolean(body.featured ?? existing.featured ?? false),
    inStock: Boolean(body.inStock ?? existing.inStock ?? true),
  }
}

export function createProduct(body, list) {
  const now = new Date().toISOString()
  const data = normalizeProduct(body)
  if (!data.name) throw new Error('Le nom du produit est obligatoire')
  if (!data.price) throw new Error('Le prix doit être supérieur à 0')
  const product = {
    id: crypto.randomUUID(),
    slug: uniqueSlug(data.name, list),
    ...data,
    imageOriginal: body.imageOriginal || '',
    status: 'approved',
    source: body.source || 'admin',
    sourceId: body.sourceId || null,
    createdAt: now,
    updatedAt: now,
  }
  list.push(product)
  return product
}

export function updateProduct(id, body, list) {
  const index = list.findIndex((p) => p.id === id)
  if (index === -1) return null
  const existing = list[index]
  const data = normalizeProduct(body, existing)
  if (!data.name) throw new Error('Le nom du produit est obligatoire')
  if (!data.price) throw new Error('Le prix doit être supérieur à 0')
  const updated = {
    ...existing,
    ...data,
    image: data.image,
    slug: existing.slug || uniqueSlug(data.name, list, existing.id),
    updatedAt: new Date().toISOString(),
  }
  list[index] = updated
  return updated
}

export function modelCodes(value) {
  return [...String(value || '').toUpperCase().matchAll(/\b([A-Z]{1,5})[\s\-:]*(\d{3,5})\b/g)]
    .map((m) => `${m[1]}${m[2]}`)
    .filter((code) => !/^20\d{2}$/.test(code))
}

const NAME_STOP_WORDS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'un', 'une', 'avec', 'pour', 'et', 'en', 'sur', 'au', 'aux'])

function nameTokens(value) {
  return normalizeText(value)
    .split(' ')
    .filter((token) => token && !NAME_STOP_WORDS.has(token))
}

function findFuzzyProduct(item, list) {
  const tokens = nameTokens(item.name)
  if (tokens.length < 2) return null
  const head = tokens[0]
  let best = null
  let bestScore = 0
  for (const product of list) {
    if (product.category !== item.category) continue
    const productTokens = nameTokens(product.name)
    if (productTokens[0] !== head) continue
    const productSet = new Set(productTokens)
    if (!tokens.every((token) => productSet.has(token))) continue
    // un nom très générique ne doit pas écraser une fiche plus précise
    if (tokens.length <= 2 && productTokens.some((token) => /^\d+$/.test(token))) continue
    const score = tokens.length / Math.max(productTokens.length, 1)
    if (score > bestScore) {
      best = product
      bestScore = score
    }
  }
  return bestScore > 0 ? best : null
}

/**
 * Fusionne les produits détectés sur la chaîne WhatsApp.
 * - matching par sourceId (id du message) puis par nom normalisé
 * - matching par code modèle (BTS-1978, S-88, XJF-307…)
 * - met à jour prix / description / image au lieu de dupliquer
 */
export function upsertWhatsAppProducts(items) {
  const list = readProducts()
  const bySourceId = new Map(list.filter((p) => p.sourceId).map((p) => [p.sourceId, p]))
  const byName = new Map(list.map((p) => [normalizeText(p.name), p]))
  const byCode = new Map()
  for (const p of list) {
    for (const code of modelCodes(`${p.name} ${p.description}`)) {
      if (!byCode.has(code)) byCode.set(code, p)
    }
  }
  const summary = { created: 0, updated: 0, skipped: 0, products: [] }
  let changed = false

  for (const item of items) {
    if (!item.name || !item.price) {
      summary.skipped += 1
      continue
    }
    let product = item.sourceId ? bySourceId.get(item.sourceId) : null
    if (!product) product = byName.get(normalizeText(item.name))
    if (!product) {
      for (const code of modelCodes(item.name)) {
        if (byCode.has(code)) {
          product = byCode.get(code)
          break
        }
      }
    }
    let fuzzy = false
    if (!product) {
      product = findFuzzyProduct(item, list)
      fuzzy = Boolean(product)
    }

    if (product) {
      // un rapprochement approximatif ne doit pas réécrire un prix :
      // on ne fait confiance au prix que pour un code modèle ou un nom exact.
      const price = fuzzy ? product.price : Math.round(Number(item.price)) || product.price
      // on conserve la fiche déjà en place (nom, photo, description éditorialisés)
      // et on ne met à jour que le prix ; les champs vides sont complétés.
      const image = product.image || item.image
      const imageOriginal = product.imageOriginal || item.imageOriginal || ''
      const description = product.description || item.description
      if (
        price !== product.price ||
        image !== product.image ||
        description !== product.description ||
        imageOriginal !== (product.imageOriginal || '')
      ) {
        Object.assign(product, {
          price,
          image,
          imageOriginal,
          description,
          updatedAt: new Date().toISOString(),
        })
        changed = true
        summary.updated += 1
        summary.products.push({ name: product.name, price: product.price, action: 'updated' })
      } else {
        summary.skipped += 1
      }
      if (item.sourceId && !product.sourceId) product.sourceId = item.sourceId
      if (item.sourceChannel && !product.sourceChannel) product.sourceChannel = item.sourceChannel
    } else {
      const now = new Date().toISOString()
      const product = {
        id: crypto.randomUUID(),
        slug: uniqueSlug(item.name, list),
        name: item.name,
        category: item.category || 'Maison & Rangement',
        price: Math.round(Number(item.price)) || 0,
        oldPrice: null,
        description: item.description || '',
        image: item.image || '',
        imageOriginal: item.imageOriginal || '',
        badge: null,
        featured: false,
        inStock: true,
        // un import WhatsApp reste invisible tant que l’admin ne l’a pas validé
        status: 'pending',
        source: 'whatsapp-channel',
        sourceId: item.sourceId || null,
        sourceChannel: item.sourceChannel || null,
        createdAt: now,
        updatedAt: now,
      }
      list.push(product)
      byName.set(normalizeText(product.name), product)
      if (product.sourceId) bySourceId.set(product.sourceId, product)
      for (const code of modelCodes(`${product.name} ${product.description}`)) {
        if (!byCode.has(code)) byCode.set(code, product)
      }
      summary.created += 1
      summary.products.push({ name: product.name, price: product.price, action: 'created' })
      changed = true
    }
  }

  if (changed) writeProducts(list)
  return summary
}

export function publicProduct(p) {
  return {
    ...p,
    status: p.status || 'approved',
    price: Number(p.price) || 0,
    oldPrice: p.oldPrice ? Number(p.oldPrice) : null,
  }
}

export function isPublished(product) {
  return (product.status || 'approved') === 'approved'
}
