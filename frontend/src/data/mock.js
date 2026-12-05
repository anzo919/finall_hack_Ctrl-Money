/*
 * Demo data matching the hackathon story (see Solution Concept, "Hackathon demo scope").
 * Replace with API calls when the backend is ready.
 */

export const borrower = {
  firstName: 'Sarah',
  name: 'Sarah Ben Salah',
  activity: 'Artisane tisserande',
  region: 'Kairouan',
  score: 86,
  completion: 95,
}

export const nextSteps = [
  { label: 'Connecter votre compte bancaire', done: true },
  { label: 'Ajouter une facture récente', done: true },
  { label: 'Demander un garant', done: false },
  { label: 'Rejoindre un Groupe de Garantie', done: false },
]

export const scoreAxes = [
  { label: 'Stabilité revenus', value: 82 },
  { label: 'Activité', value: 74 },
  { label: 'Garanties', value: 68 },
  { label: 'Documents', value: 90 },
  { label: 'Remboursement', value: 70 },
]

export const scoreSources = [
  { id: 'kashy', label: 'Portefeuille Kashy', points: 24, max: 30 },
  { id: 'bank', label: 'Vérification bancaire', points: 15, max: 20 },
  { id: 'docs', label: 'Analyse IA des documents', points: 18, max: 20 },
  { id: 'profile', label: 'Profil complet', points: 10, max: 10 },
  { id: 'social', label: 'Confiance sociale', points: 12, max: 15 },
  { id: 'repay', label: 'Historique de remboursement', points: 7, max: 10 },
]

export const strengths = ['Bonne stabilité des revenus', 'Activité professionnelle régulière', 'Garanties familiales disponibles']

export const offers = [
  {
    id: 'enda',
    institution: 'Enda Tamweel',
    initials: 'ET',
    product: 'Microcrédit professionnel',
    maxAmount: 50000,
    duration: '6 à 46 mois',
    rate: 'Selon profil',
    fees: 'Selon barème',
    recommended: true,
  },
  {
    id: 'taysir',
    institution: 'Taysir Microfinance',
    initials: 'TM',
    product: 'Financement projet',
    maxAmount: 30000,
    duration: '6 à 36 mois',
    rate: 'Selon profil',
    fees: 'Selon barème',
  },
  {
    id: 'advans',
    institution: 'Advans Tunisie',
    initials: 'AT',
    product: 'Crédit développement',
    maxAmount: 70000,
    duration: '12 à 60 mois',
    rate: 'Selon profil',
    fees: 'Selon barème',
  },
]

export const requestSteps = [
  { title: 'Demande soumise', subtitle: 'Le 02/12/2026', status: 'done' },
  { title: "En cours d'évaluation", subtitle: "Par l'institution", status: 'current' },
  { title: 'Décision finale', status: 'pending' },
  { title: 'Versement des fonds', status: 'pending' },
]

export const garant = {
  name: 'Ahmed Ben Ali',
  role: 'Salarié Titulaire',
  company: 'Société Tunisienne des Télécommunications',
  email: 'ahmed.benali@email.tn',
  phone: '+216 98 765 432',
  address: 'Tunis, Tunisie',
  documents: [
    { id: 'pay', title: '3 Fiches de Paie', verifiedAt: '02/12/2026', status: 'valid' },
    { id: 'bank', title: 'Extraits Bancaires (6 mois)', verifiedAt: '02/12/2026', status: 'valid' },
    { id: 'job', title: "Attestation d'Emploi", verifiedAt: '02/12/2026', status: 'valid' },
  ],
  finance: [
    { id: 'income', label: 'Revenu Mensuel Estimé', value: '3 500 DT' },
    { id: 'stability', label: 'Stabilité de Revenus', value: 'Élevée', highlight: true },
    { id: 'commitments', label: 'Engagements Financiers', value: 'Aucun' },
    { id: 'capacity', label: 'Capacité de Garantie', value: "Jusqu'à 40 000 DT" },
  ],
  history: [
    { title: 'Profil créé', subtitle: '28/11/2026 • 14:30', status: 'done' },
    { title: 'Documents soumis', subtitle: '28/11/2026 • 15:10', status: 'done' },
    { title: 'Validation du profil', subtitle: '02/12/2026 • 09:20', status: 'done' },
  ],
}

export const guaranteeRequest = {
  from: 'Sarah Ben Salah',
  activity: 'Artisane tisserande · Kairouan',
  amount: 8000,
  duration: '24 mois',
  institution: 'Enda Tamweel',
  score: 86,
  message: 'Ahmed, je demande un crédit pour acheter un deuxième métier à tisser. Merci de me soutenir !',
}

export const guaranteeGroup = {
  name: 'Coopérative des Tisserandes de Kairouan',
  combinedScore: 81,
  maxCredit: 25000,
  members: [
    { name: 'Sarah Ben Salah', score: 86, role: 'Membre' },
    { name: 'Amel Trabelsi', score: 79, role: 'Coordinatrice' },
    { name: 'Nour Gharbi', score: 74, role: 'Membre' },
    { name: 'Hela Mansouri', score: 83, role: 'Membre' },
  ],
}

export const solidarityPool = {
  region: 'Kairouan',
  month: 'Décembre 2026',
  collected: 42500,
  goal: 60000,
  donors: 138,
  daysLeft: 26,
  candidates: [
    { name: 'Mohamed K.', project: 'Atelier de poterie', amount: 4500, impact: 'Élevé', urgency: 'Haute' },
    { name: 'Fatma B.', project: "Élevage d'abeilles", amount: 3000, impact: 'Élevé', urgency: 'Moyenne' },
    { name: 'Youssef H.', project: 'Réparation de vélos', amount: 2200, impact: 'Moyen', urgency: 'Haute' },
  ],
}

const gnode = (id, pillar, label, value, evidence, status = 'confirmed', extra = {}) => ({
  id, pillar, label, value, evidence, status, sources: [], detail: [], calc: null, links: [], fact_id: null,
  evidence_label: { proven: 'Prouvé par document', estimated: 'Estimé', declared: 'Déclaré', verified: 'Vérifié' }[evidence], ...extra,
})

/** Same shape as GET /api/profile/ → activity_map (backend documents/graph.py). */
export const activityGraph = {
  version: 2,
  center: { label: 'Tissage de tapis', subtitle: 'Sarah Ben Salah, Kairouan' },
  metrics: {
    sales_month: { value: 9542, evidence: 'estimated' },
    stock_month: { value: 1650, evidence: 'estimated' },
    fixed_month: { value: 36, evidence: 'proven' },
    net_month: { value: 7856, evidence: 'estimated' },
  },
  pending: 1,
  has_evidence: true,
  documents: {},
  links: [{ id: 'link:margin', kind: 'margin', label: 'Marge ≈ 26 %', anchor: 'sales:margin', nodes: ['sup:laine', 'sales:margin'], description: 'La laine teinte apparaît sur une facture d’achat et dans le cahier de ventes.' }],
  pillars: [
    { id: 'identity', label: 'Identité & Confiance', tone: 'forest', summary: '3 preuves de confiance', pending: 0, empty: '',
      nodes: [gnode('kyc:identity', 'identity', 'Identité', 'CIN vérifiée (recto et verso)', 'verified', 'verified'), gnode('kyc:patente', 'identity', 'Patente', '6 ans d’ancienneté', 'proven')] },
    { id: 'suppliers', label: 'Fournisseurs de stock', tone: 'sun', summary: '≈ 1 650 DT / mois', pending: 0, empty: '',
      nodes: [gnode('sup:monthly', 'suppliers', 'Achats de stock', '≈ 1 650 DT / mois', 'estimated'), gnode('sup:laine', 'suppliers', 'Laine — Souk El Blaghjia', '2 factures · 1 080 DT', 'proven', 'confirmed', { links: ['link:margin'] })] },
    { id: 'sales', label: 'Ventes & Revenus', tone: 'leaf', summary: '1 450 – 2 650 DT / mois', pending: 1, empty: '',
      nodes: [
        gnode('sales:monthly', 'sales', 'Ventes estimées', '1 450 – 2 650 DT / mois', 'estimated', 'proposed'),
        gnode('sales:observed', 'sales', 'Ventes justifiées', '79 DT sur 1 jour de ventes fourni', 'proven', 'confirmed', { links: ['link:margin'] }),
        gnode('cus:walkin', 'sales', 'Clientèle', 'Clients de passage (vente au détail)', 'proven'),
        gnode('sales:margin', 'sales', 'Marge brute observée', '≈ 12 % sur 5 articles recoupés', 'proven', 'confirmed', { links: ['link:margin'] }),
      ] },
    { id: 'fixed', label: 'Charges fixes', tone: 'cream', summary: '≈ 36 DT / mois', pending: 0, empty: '',
      nodes: [gnode('fixed:steg', 'fixed', 'Électricité (STEG)', '≈ 36 DT / mois', 'proven'), gnode('fixed:discipline', 'fixed', 'Discipline de paiement', 'Aucun impayé sur 1 facture', 'proven')] },
    { id: 'credit', label: 'Projet de crédit', tone: 'sun', summary: null, pending: 0, nodes: [],
      empty: 'Expliquez votre projet en une note vocale ou une phrase : ce que vous achèteriez et ce que cela va changer.' },
  ],
}

export const defaultScoreActions = [
  {
    id: 'bank',
    icon: 'bank',
    title: 'Vérifiez votre compte bancaire',
    description: 'Nous contactons votre banque pour vous',
    points: 8,
    done: true,
  },
  { id: 'docs', icon: 'docs', title: 'Ajoutez 3 mois de factures', description: 'Photo ou PDF, l’IA les classe', points: 6, done: false },
  {
    id: 'garant',
    icon: 'garant',
    title: 'Demandez un garant',
    description: 'Une personne de confiance se porte garante',
    points: 7,
    done: false,
  },
  {
    id: 'group',
    icon: 'group',
    title: 'Rejoignez un Groupe de Garantie',
    description: 'Mutualisez la confiance avec vos proches',
    points: 5,
    done: false,
  },
]

export { formatTND } from '../lib/format'
