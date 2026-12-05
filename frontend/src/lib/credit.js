/** Credit request stages, shared by the client, garant and institution pages. */

export const ACTIVE = ['SUBMITTED', 'INSTRUCTION', 'PRE_COMMITTEE', 'POSTPONED', 'OFFER', 'CONTRACT', 'PAYMENT']

export const STATUS_BADGE = {
  SUBMITTED: 'sun',
  INSTRUCTION: 'sun',
  PRE_COMMITTEE: 'sun',
  POSTPONED: 'danger',
  OFFER: 'success',
  CONTRACT: 'success',
  PAYMENT: 'success',
  DISBURSED: 'successSolid',
  CLOSED: 'successSolid',
  REJECTED: 'danger',
  WITHDRAWN: 'neutral',
}

/** The request the client is following: in progress, or funded and being repaid. */
export const currentRequest = (requests) => requests?.find((r) => ACTIVE.includes(r.status) || r.status === 'DISBURSED')
