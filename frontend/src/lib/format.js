const NBSP = ' '

/** 25000 → "25 000 TND" with non-breaking spaces so amounts never wrap. */
export const formatTND = (n) => `${Number(n ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 }).replace(/[ \s]/g, NBSP)}${NBSP}TND`

export const formatDate = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '')

export const formatPhone = (p = '') => p.replace(/(\d{2})(\d{3})(\d{3})/, '$1 $2 $3')
