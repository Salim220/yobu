import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

/**
 * Visuel publicitaire généré localement, sans IA générative : le produit reste
 * strictement celui de la photo d’origine (aucune retouche de forme, de couleur,
 * de logo ni de détail). On améliore seulement la lumière et la netteté, puis on
 * compose une mise en scène sobre :
 *   - fond : la même photo, agrandie, floutée et assombrie (décor d’ambiance) ;
 *   - produit : photo nette au centre, coins arrondis, ombre portée réaliste ;
 *   - zones libres en haut et en bas pour un futur titre, un prix ou un bouton ;
 *   - accents orange/anthracite de la charte Yobu, sans texte ni logo ajouté.
 *
 * Format : 1080 × 1080 px (carré, prêt pour les réseaux sociaux et les fiches).
 */

export const AD_SIZE = 1080
const PRODUCT_BOX = 800
const PRODUCT_CENTER_Y = 552

function roundedMask(width, height, radius) {
  return Buffer.from(
    `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">` +
      `<rect x="0" y="0" width="${width}" height="${height}" rx="${radius}" ry="${radius}" fill="#ffffff"/>` +
      `</svg>`,
  )
}

function backdropOverlay() {
  return Buffer.from(
    `<svg width="${AD_SIZE}" height="${AD_SIZE}" xmlns="http://www.w3.org/2000/svg">` +
      `<defs>` +
      `<linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="#111116" stop-opacity="0.82"/>` +
      `<stop offset="0.28" stop-color="#111116" stop-opacity="0.18"/>` +
      `<stop offset="0.62" stop-color="#111116" stop-opacity="0.12"/>` +
      `<stop offset="1" stop-color="#111116" stop-opacity="0.9"/>` +
      `</linearGradient>` +
      `<radialGradient id="glow" cx="0.18" cy="0.05" r="0.7">` +
      `<stop offset="0" stop-color="#f25c05" stop-opacity="0.3"/>` +
      `<stop offset="1" stop-color="#f25c05" stop-opacity="0"/>` +
      `</radialGradient>` +
      `<radialGradient id="light" cx="0.78" cy="0.22" r="0.55">` +
      `<stop offset="0" stop-color="#ffffff" stop-opacity="0.14"/>` +
      `<stop offset="1" stop-color="#ffffff" stop-opacity="0"/>` +
      `</radialGradient>` +
      `</defs>` +
      `<rect width="${AD_SIZE}" height="${AD_SIZE}" fill="url(#shade)"/>` +
      `<rect width="${AD_SIZE}" height="${AD_SIZE}" fill="url(#glow)"/>` +
      `<rect width="${AD_SIZE}" height="${AD_SIZE}" fill="url(#light)"/>` +
      `</svg>`,
  )
}

function shadowLayer(left, top, width, height) {
  const cx = Math.round(left + width / 2)
  const cy = Math.round(top + height - 10)
  const rx = Math.round(width * 0.42)
  return Buffer.from(
    `<svg width="${AD_SIZE}" height="${AD_SIZE}" xmlns="http://www.w3.org/2000/svg">` +
      `<defs><filter id="blur" x="-60%" y="-60%" width="220%" height="220%">` +
      `<feGaussianBlur stdDeviation="20"/></filter></defs>` +
      `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="30" fill="#000000" opacity="0.55" filter="url(#blur)"/>` +
      `</svg>`,
  )
}

function borderLayer(left, top, width, height, radius) {
  return Buffer.from(
    `<svg width="${AD_SIZE}" height="${AD_SIZE}" xmlns="http://www.w3.org/2000/svg">` +
      `<rect x="${left}" y="${top}" width="${width}" height="${height}" rx="${radius}" ry="${radius}" ` +
      `fill="none" stroke="#ffffff" stroke-opacity="0.32" stroke-width="2"/>` +
      `</svg>`,
  )
}

async function prepareImage(inputPath) {
  return sharp(inputPath)
    .rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    // amélioration mesurée : plus lumineux et plus net, sans toucher aux teintes
    .modulate({ brightness: 1.04 })
    .sharpen({ sigma: 0.7, m1: 0.9, m2: 0.45 })
    .toColourspace('srgb')
    .jpeg({ quality: 93 })
    .toBuffer()
}

export async function buildAdVisual(inputPath, outputPath) {
  const meta = await sharp(inputPath).metadata()
  if (!meta.width || !meta.height) throw new Error('Image source illisible.')
  const prepared = await prepareImage(inputPath)

  const background = await sharp(prepared)
    .resize(AD_SIZE, AD_SIZE, { fit: 'cover', position: 'centre' })
    .blur(28)
    .modulate({ brightness: 0.52, saturation: 0.85 })
    .toBuffer()

  const productBuffer = await sharp(prepared)
    .resize({ width: PRODUCT_BOX, height: PRODUCT_BOX, fit: 'inside', withoutEnlargement: false })
    .toBuffer()
  const productMeta = await sharp(productBuffer).metadata()
  const width = productMeta.width
  const height = productMeta.height
  const radius = 28
  const left = Math.round((AD_SIZE - width) / 2)
  const top = Math.round(PRODUCT_CENTER_Y - height / 2)

  const product = await sharp(productBuffer)
    .ensureAlpha()
    .composite([{ input: roundedMask(width, height, radius), blend: 'dest-in' }])
    .png()
    .toBuffer()

  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  const tmp = `${outputPath}.tmp`
  await sharp(background)
    .composite([
      { input: backdropOverlay(), top: 0, left: 0 },
      { input: shadowLayer(left, top, width, height), top: 0, left: 0 },
      { input: product, top, left },
      { input: borderLayer(left, top, width, height, radius), top: 0, left: 0 },
    ])
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(tmp)
  fs.renameSync(tmp, outputPath)

  return { width: AD_SIZE, height: AD_SIZE, product: { width, height, left, top } }
}

export function adFileName(sourceFileName) {
  const ext = path.extname(sourceFileName) || '.jpg'
  const base = path.basename(sourceFileName, ext)
  return `ad-${base}.jpg`
}
