/**
 * Flows the robot can run from its menu. The same `AgentStep` lists come from the server for an
 * action prepared in the conversation (assistant/tools.py `agent_steps`). Send buttons are marked
 * `data-agent-final`: the robot stops on them and the person clicks.
 */

/** @returns {import('../../context/AgentContext').AgentStep[]} */
export const tour = (desktop) => [
  { action: 'navigate', path: '/app', label: 'Bienvenue ! Je vous fais visiter.' },
  { action: 'highlight', target: 'dashboard-score', label: 'Votre score de confiance : il monte à chaque preuve ajoutée.', ms: 2600 },
  { action: 'highlight', target: 'dashboard-wallet', label: 'Votre portefeuille Kashy : crédits, remboursements et dons passent par lui.', ms: 2600 },
  ...(desktop ? [{ action: 'highlight', target: 'nav-profile', label: 'Mon profil : chaque section fait monter le score.', ms: 2000 }] : []),
  { action: 'navigate', path: '/app/profile', label: 'Voici votre profil.' },
  { action: 'highlight', target: 'profile-bank', label: 'Liez votre banque : c’est l’un des gros gains de points.', ms: 2400 },
  { action: 'highlight', target: 'profile-project', label: 'Décrivez votre projet : il accompagne vos demandes.', ms: 2400 },
  { action: 'navigate', path: '/app/documents', label: 'Et vos documents…' },
  { action: 'highlight', target: 'documents-upload', label: 'Ajoutez factures et cahier de ventes quand vous voulez.', ms: 2600 },
]

export const demoCredit = [
  { action: 'navigate', path: '/app/requests', label: 'J’ouvre vos demandes de crédit' },
  { action: 'click', target: 'request-solidarity', label: 'J’ouvre la demande au fonds solidaire' },
  { action: 'type', target: 'credit-amount', value: '3000', label: 'Je saisis le montant' },
  { action: 'type', target: 'credit-duration', value: '12', label: 'Je choisis la durée' },
  { action: 'type', target: 'credit-purpose', value: 'Acheter un métier à tisser et du fil pour livrer deux boutiques.', label: 'J’écris l’objet du crédit' },
  { action: 'highlight', target: 'credit-consent', label: 'Lisez et cochez votre accord', ms: 2200 },
  { action: 'click', target: 'credit-submit', label: 'À vous : cochez l’accord puis envoyez' },
]

export const demoGarant = [
  { action: 'navigate', path: '/app/garants', label: 'J’ouvre vos garants' },
  { action: 'type', target: 'garant-phone', value: '98765432', label: 'Je saisis le numéro du garant' },
  { action: 'click', target: 'garant-search', label: 'Je le recherche' },
  { action: 'type', target: 'garant-amount', value: '3000', label: 'Je saisis le montant' },
  { action: 'type', target: 'garant-duration', value: '24', label: 'Je choisis la durée' },
  { action: 'type', target: 'garant-message', value: 'Bonjour, accepteriez-vous d’être mon garant pour mon atelier ?', label: 'J’écris un message' },
  { action: 'click', target: 'garant-submit', label: 'À vous : envoyez la demande' },
]

export const demoBank = [
  { action: 'navigate', path: '/app/profile', label: 'J’ouvre votre profil' },
  { action: 'scroll', target: 'profile-bank', label: 'Section banque' },
  { action: 'type', target: 'bank-select', value: 'BIAT', label: 'Je choisis votre banque' },
  { action: 'click', target: 'bank-verify', label: 'À vous : autorisez la vérification' },
]
