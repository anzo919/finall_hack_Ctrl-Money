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

/** Stages where the client can still take the request back: anything before the contract. */
export const WITHDRAWABLE = ['SUBMITTED', 'INSTRUCTION', 'PRE_COMMITTEE', 'POSTPONED', 'OFFER']

/** Statuses where the IMF is studying the file and the client has nothing to do. */
export const UNDER_REVIEW = ['SUBMITTED', 'INSTRUCTION', 'PRE_COMMITTEE']

/** Whether "Mes demandes" shows an action card next to the tracker for this request. */
export const hasStageCard = (r) => !UNDER_REVIEW.includes(r.status) || (r.social && r.status === 'SUBMITTED')
