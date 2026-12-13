export const WHATSAPP_NUMBER = '2290156683117'
export const WHATSAPP_DISPLAY = '+229 01 56 68 31 17'

export const CONTACT_LINES = [
  {
    label: 'Ligne principale',
    number: WHATSAPP_DISPLAY,
    tel: '+2290156683117',
    wa: '2290156683117',
    note: 'Commandes, disponibilités et informations générales.',
  },
  {
    label: 'Ligne secondaire',
    number: '+229 01 59 50 57 50',
    tel: '+2290159505750',
    wa: '2290159505750',
    note: 'Contact WhatsApp Yobu.',
  },
  {
    label: 'Ligne secondaire',
    number: '+229 01 92 20 18 70',
    tel: '+2290192201870',
    wa: '2290192201870',
    note: 'Contact WhatsApp Yobu.',
  },
]

export const DELIVERY_CITIES = ['Cotonou', 'Abomey Calavi', 'Parakou', 'Djougou', 'Natitingou']
export const DELIVERY_LABEL = 'Cotonou, Abomey Calavi, Parakou, Djougou et Natitingou'
export const OPENING_LABEL = 'Ouvert 24h/24'

export const STORES = [
  {
    id: 'cotonou',
    city: 'Cotonou',
    area: 'Sikècodji · von Mafri',
    address: 'Boutique Yobu, zone Sikècodji / von Mafri, Cotonou.',
    note: 'Notre boutique historique, au cœur de Cotonou.',
  },
  {
    id: 'calavi',
    city: 'Calavi',
    area: 'Bidossessi',
    address:
      'Carrefour Bidossessi, juste avant l’ex-supermarché Azima, maison des entreprises (portail bleu), en face de la boutique BAJAJ.',
    note: 'En prenant le trafic local, demandez la maison des entreprises à Bidossessi.',
  },
  {
    id: 'porto-novo',
    city: 'Porto-Novo',
    area: 'Gbodje · Octogone',
    address:
      'Carrefour Gbodje, en face de la station Octogone, Porto-Novo.',
    note: 'Boutique réouverte — venez nombreux.',
  },
]

export const CATEGORY_META = {
  'Audio & Karaoké': { icon: 'speaker', blurb: 'Enceintes, karaoké, micros' },
  'Ventilation & Solaire': { icon: 'sun', blurb: 'Ventilateurs, panneaux, lampes' },
  'Électroménager': { icon: 'plug', blurb: 'Cuisine et petit équipement' },
  'Maison & Rangement': { icon: 'home', blurb: 'Ranger, décorer, organiser' },
  'Beauté & Soins': { icon: 'sparkles', blurb: 'Savons, gommages, soins' },
  'Accessoires & Gadgets': { icon: 'smartphone', blurb: 'Power banks, montres, supports' },
}

export const CATEGORIES = Object.keys(CATEGORY_META)
