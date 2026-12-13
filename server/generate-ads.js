import fs from 'node:fs'
import path from 'node:path'
import { PRODUCT_IMAGES_DIR, readProducts, writeProducts } from './store.js'
import { adFileName, buildAdVisual } from './ad-image.js'

/**
 * Génère les visuels publicitaires des produits déjà synchronisés avant la
 * mise en place du traitement automatique (ou régénère tout avec --force).
 *
 *   npm run ads           → crée les visuels manquants
 *   npm run ads -- --force → régénère tous les visuels
 *
 * Les photos d’origine sont conservées dans `imageOriginal`.
 */

const force = process.argv.includes('--force')
const list = readProducts()
let generated = 0
let skipped = 0
let failed = 0

for (const product of list) {
  if (product.source !== 'whatsapp-channel') continue
  const image = String(product.image || '')
  if (!image.startsWith('/images/products/')) continue

  const original = String(product.imageOriginal || image)
  const originalName = path.basename(original)
  const adName = adFileName(originalName)
  const adUrl = `/images/products/${adName}`
  const sourcePath = path.join(PRODUCT_IMAGES_DIR, originalName)
  const adPath = path.join(PRODUCT_IMAGES_DIR, adName)

  if (!fs.existsSync(sourcePath)) {
    failed += 1
    console.warn(`[ads] photo absente pour « ${product.name} » : ${originalName}`)
    continue
  }
  if (!force && product.image === adUrl && fs.existsSync(adPath)) {
    skipped += 1
    continue
  }

  try {
    await buildAdVisual(sourcePath, adPath)
    product.imageOriginal = original
    product.image = adUrl
    product.updatedAt = new Date().toISOString()
    generated += 1
    console.log(`[ads] ${product.name}`)
  } catch (error) {
    failed += 1
    console.warn(`[ads] échec pour « ${product.name} » : ${error.message}`)
  }
}

if (generated) writeProducts(list)
console.log(`\nVisuels créés : ${generated} · déjà à jour : ${skipped} · échecs : ${failed}`)
