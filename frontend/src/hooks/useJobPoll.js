import { useEffect, useRef, useState } from 'react'
import api from '../lib/api'

/**
 * Poll a thin job status endpoint until it succeeds or fails
 * (Optiflows pattern: poll the light status, fetch the full result once).
 */
export function useJobPoll(statusUrl, { interval = 1200, onDone } = {}) {
  const [job, setJob] = useState(null)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  }, [onDone])

  useEffect(() => {
    if (!statusUrl) return undefined
    let stop = false
    let timer
    const tick = async () => {
      try {
        const { data } = await api.get(statusUrl)
        if (stop) return
        setJob(data)
        if (data.state === 'SUCCEEDED' || data.state === 'FAILED') {
          done.current?.(data)
          return
        }
      } catch {
        /* keep polling through a blip */
      }
      if (!stop) timer = setTimeout(tick, interval)
    }
    tick()
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [statusUrl, interval])

  return job
}
