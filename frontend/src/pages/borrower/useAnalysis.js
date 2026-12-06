import { useCallback, useState } from 'react'
import api, { apiError } from '../../lib/api'
import { useApi } from '../../hooks/useApi'
import { useJobPoll } from '../../hooks/useJobPoll'

/**
 * Upload documents + voice note, poll the analysis job, then refresh facts and profile.
 * Shared by the onboarding wizard and the documents page.
 */
export function useAnalysis({ onAnalysed } = {}) {
  const docs = useApi('/documents/')
  const facts = useApi('/profile/facts/')
  const profile = useApi('/profile/')
  const [batchId, setBatchId] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const reloadDocs = docs.reload

  const latest = docs.data?.latest_batch
  const activeId = batchId ?? (latest && ['QUEUED', 'RUNNING'].includes(latest.job?.state) ? latest.id : null)

  const job = useJobPoll(activeId ? `/documents/batches/${activeId}/status/` : null, {
    interval: 700,
    onDone: async (j) => {
      await Promise.all([docs.reload(), facts.reload(), profile.reload()])
      if (j.state === 'SUCCEEDED') onAnalysed?.()
    },
  })

  const upload = useCallback(async ({ files, voice }, projectDescription) => {
    setUploading(true)
    setError('')
    try {
      if (projectDescription != null) await api.patch('/profile/', { project_description: projectDescription })
      const form = new FormData()
      files.forEach((f) => form.append('files', f))
      if (voice) form.append('voice', new File([voice], 'note-vocale.webm', { type: voice.type || 'audio/webm' }))
      const { data } = await api.post('/documents/batches/', form)
      setBatchId(data.id)
      reloadDocs() // the new batch becomes `latest` at once, so no page shows "no documents" while it is analysed
      return data
    } catch (e) {
      setError(apiError(e))
      return null
    } finally {
      setUploading(false)
    }
  }, [reloadDocs])

  const retry = useCallback(async () => {
    if (!activeId && !latest) return
    const id = activeId ?? latest.id
    await api.post(`/documents/batches/${id}/retry/`)
    setBatchId(null)
    setTimeout(() => setBatchId(id), 0)
  }, [activeId, latest])

  const decide = useCallback(
    async (id, decision) => {
      await api.post(`/profile/facts/${id === 'all' ? 'all' : id}/${decision}/`)
      await Promise.all([facts.reload(), profile.reload()])
    },
    [facts, profile],
  )

  const currentJob = job ?? latest?.job ?? null
  const analysing = Boolean(activeId) && !['SUCCEEDED', 'FAILED'].includes(currentJob?.state)
  // `started`: a batch exists, even if the documents list has not caught up with it yet.
  return { docs, facts, profile, upload, uploading, error, job: currentJob, analysing, started: Boolean(activeId || latest), retry, decide, latest }
}
