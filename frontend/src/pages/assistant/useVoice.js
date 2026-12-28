import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../../lib/api'

/** Speech recognition languages: French, English, Tunisian Arabic. */
export const VOICE_LANGS = [
  { id: 'fr', label: 'FR', name: 'Français', bcp: 'fr-FR' },
  { id: 'en', label: 'EN', name: 'English', bcp: 'en-US' },
  { id: 'tn', label: 'تونسي', name: 'Tounsi', bcp: 'ar-TN' },
]

const ERRORS = {
  'not-allowed': 'Autorisez le micro dans votre navigateur pour parler à l’assistant.',
  'audio-capture': 'Aucun micro détecté.',
  insecure: 'Le micro ne marche que sur une adresse sécurisée (https ou localhost).',
  failed: 'La dictée s’est arrêtée. Réessayez.',
}

const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null
const canRecord = typeof window !== 'undefined' && Boolean(window.MediaRecorder && navigator.mediaDevices?.getUserMedia)
const hasTts = typeof window !== 'undefined' && 'speechSynthesis' in window
const arabic = /[؀-ۿ]/
/** The browser's dictation service refused: we record instead and the server transcribes. */
const SERVICE_ERRORS = new Set(['network', 'service-not-allowed', 'language-not-supported', 'bad-grammar'])
const ENGINE_KEY = 'tamweel.voiceEngine'
/**
 * Browsers that show the Web Speech API but have no dictation service behind it (no Google key):
 * Opera, Brave, Avast, Vivaldi. They record straight away; the server transcribes.
 */
const NO_DICTATION = typeof navigator !== 'undefined'
  && (/OPR\/|Opera|Avast|Vivaldi|YaBrowser/i.test(navigator.userAgent) || Boolean(navigator.brave))

/** The best installed voice: Tunisian, else any Arabic voice, for Arabic script; English or French otherwise. */
function voiceFor(text, lang) {
  const voices = window.speechSynthesis.getVoices()
  if (arabic.test(text)) {
    return voices.find((v) => v.lang === 'ar-TN') ?? voices.find((v) => v.lang?.startsWith('ar')) ?? null
  }
  const code = lang === 'en' ? 'en' : 'fr'
  const main = code === 'en' ? 'en-US' : 'fr-FR'
  return voices.find((v) => v.lang === main && /natural|google/i.test(v.name)) ?? voices.find((v) => v.lang === main)
    ?? voices.find((v) => v.lang?.startsWith(code)) ?? null
}

function utterance(text, lang) {
  const u = new SpeechSynthesisUtterance(text)
  const voice = voiceFor(text, lang)
  if (voice) u.voice = voice
  u.lang = voice?.lang ?? (arabic.test(text) ? 'ar-TN' : lang === 'en' ? 'en-US' : 'fr-FR')
  return u
}

/**
 * Chrome on Windows clips the first words of an utterance when the sound card wakes up, and when
 * speak() follows cancel() at once. A silent tone keeps the output awake while the assistant talks,
 * and a short gap separates a cut sentence from the next one.
 */
let silence = null
function keepAudioAwake(on) {
  try {
    if (on && !silence) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return
      const ctx = new AC()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      gain.gain.value = 0.0001
      osc.connect(gain).connect(ctx.destination)
      osc.start()
      ctx.resume().catch(() => {})
      silence = ctx
    } else if (!on && silence) {
      silence.close().catch(() => {})
      silence = null
    }
  } catch { /* no audio context: speech still works */ }
}

let queued = null
function startSpeaking(u) {
  const synth = window.speechSynthesis
  keepAudioAwake(true)
  clearTimeout(queued)
  const busy = synth.speaking || synth.pending
  if (busy) synth.cancel()
  queued = setTimeout(() => synth.speak(u), busy ? 150 : silence?.state === 'running' ? 60 : 250)
}

/**
 * Tunisian is read by Gemini on the server (assistant/speech.py): browsers have no Tunisian voice.
 * One request per text, cached here and on the server; the WAV plays in an <audio>.
 */
const remoteAudio = new Map() // text → Promise<object URL>
function fetchSpeech(text) {
  if (!remoteAudio.has(text)) {
    const job = (async () => {
      const { data } = await api.post('/assistant/speech/', { text })
      const until = Date.now() + 30000
      let state = data.state
      while (state !== 'SUCCEEDED') {
        if (state === 'FAILED' || state === 'NONE' || Date.now() > until) throw new Error('speech unavailable')
        await new Promise((resolve) => setTimeout(resolve, 600))
        state = (await api.get(`/assistant/speech/${data.key}/status/`)).data.state
      }
      const res = await api.get(`/assistant/speech/${data.key}/audio/`, { responseType: 'blob' })
      return URL.createObjectURL(res.data)
    })()
    job.catch(() => remoteAudio.delete(text))
    remoteAudio.set(text, job)
  }
  return remoteAudio.get(text)
}

/** The pieces read one after the other (same split as assistant/speech.py `sentences`). */
const sentencesOf = (text) => text.split(/(?<=[.!?؟…:])\s+/).map((p) => p.trim()).filter(Boolean)

let player = null
let playToken = 0
/**
 * Plays Gemini's reading of `text`, sentence by sentence: all are asked at once, the first plays as
 * soon as it is ready (cached sentences at once) while the next ones are prepared.
 * `fallback()` runs instead if the first sentence can't be had.
 */
function playRemote(text, { onStart, onEnd, fallback }) {
  const token = ++playToken
  const parts = sentencesOf(text)
  const audios = parts.map((p) => fetchSpeech(p))
  audios.forEach((a) => a.catch(() => {}))
  const playOne = (url) => new Promise((resolve) => {
    player = new Audio(url)
    player.onplay = onStart
    player.onended = resolve
    player.onerror = resolve
    player.play().catch(resolve)
  })
  ;(async () => {
    for (let i = 0; i < audios.length; i += 1) {
      let url
      try {
        url = await audios[i]
      } catch {
        if (token !== playToken) return
        if (i === 0) {
          fallback()
          return
        }
        continue // a later sentence missing: skip it
      }
      if (token !== playToken) return
      await playOne(url)
      if (token !== playToken) return
    }
    onEnd()
  })()
}

function cancelSpeech() {
  clearTimeout(queued)
  playToken += 1
  player?.pause()
  player = null
  window.speechSynthesis.cancel()
}

const stored = (key, fallback, store = 'localStorage') => {
  try {
    return window[store].getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

async function micGranted() {
  try {
    return (await navigator.permissions.query({ name: 'microphone' })).state === 'granted'
  } catch {
    return false
  }
}

const RECORD_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']

/**
 * Talking with the assistant, in French, English or Tunisian, and the replies read aloud.
 *
 * Dictation uses the browser's Web Speech API when it works (Chrome, Edge). When it is missing or its
 * service refuses (Firefox, Brave, some networks), we record the voice and `onAudio` sends the
 * recording, which the server transcribes. Recording stops by itself after a short silence.
 * In a voice conversation the microphone opens again after each spoken reply, until the person
 * stops it, says nothing, or the card waits for their click.
 */
export function useVoice({ defaultLang = 'fr', onHeard, onAudio }) {
  const [lang, setLangState] = useState(() => stored('tamweel.voiceLang', defaultLang))
  const [muted, setMuted] = useState(() => stored('tamweel.voiceMuted', '0') === '1')
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [conversation, setConversation] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const [arabicVoice, setArabicVoice] = useState(false)
  const rec = useRef(null) // { stop(): send what was said, abort(): drop it }
  const engine = useRef(Recognition && !NO_DICTATION && stored(ENGINE_KEY, '', 'sessionStorage') !== 'record' ? 'speech' : 'record')
  const heard = useRef(onHeard)
  const audio = useRef(onAudio)

  useEffect(() => {
    heard.current = onHeard
    audio.current = onAudio
  }, [onHeard, onAudio])

  /** Records until a short silence (or the person presses stop), then hands the recording over. */
  const record = useCallback(async () => {
    if (!canRecord) return
    const spokenLang = lang
    setError('')
    setInterim('')
    setListening(true)
    setConversation(true)
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    } catch (e) {
      setListening(false)
      setConversation(false)
      setError(e?.name === 'NotFoundError' ? ERRORS['audio-capture'] : ERRORS['not-allowed'])
      return
    }
    const type = RECORD_TYPES.find((t) => window.MediaRecorder.isTypeSupported?.(t))
    const mr = new window.MediaRecorder(stream, type ? { mimeType: type } : undefined)
    const chunks = []
    let cancelled = false
    let spoke = false
    let timer = null
    const handle = {
      stop: () => mr.state !== 'inactive' && mr.stop(),
      abort: () => {
        cancelled = true
        if (mr.state !== 'inactive') mr.stop()
      },
    }

    // Voice activity: stop 1.6 s after the person stops talking, after 8 s of nothing, or at 20 s.
    const AC = window.AudioContext || window.webkitAudioContext
    const ctx = AC ? new AC() : null
    if (ctx) {
      await ctx.resume().catch(() => {})
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 1024
      ctx.createMediaStreamSource(stream).connect(analyser)
      const buf = new Uint8Array(analyser.fftSize)
      const t0 = Date.now()
      let loud = t0
      const measured = ctx.state === 'running'
      if (!measured) spoke = true // no level to read: the person presses stop, or 15 s
      timer = setInterval(() => {
        const now = Date.now()
        if (measured) {
          analyser.getByteTimeDomainData(buf)
          let sum = 0
          for (const v of buf) sum += ((v - 128) / 128) ** 2
          if (Math.sqrt(sum / buf.length) > 0.035) {
            spoke = true
            loud = now
          }
          if ((spoke && now - loud > 1600) || (!spoke && now - t0 > 8000) || now - t0 > 20000) handle.stop()
        } else if (now - t0 > 15000) handle.stop()
      }, 100)
    } else spoke = true

    const cleanup = () => {
      clearInterval(timer)
      stream.getTracks().forEach((t) => t.stop())
      ctx?.close().catch(() => {})
    }
    mr.ondataavailable = (e) => e.data?.size && chunks.push(e.data)
    mr.onstop = () => {
      cleanup()
      if (rec.current === handle) rec.current = null
      setListening(false)
      if (cancelled) return
      const blob = new Blob(chunks, { type: mr.mimeType || type || 'audio/webm' })
      if (!spoke || blob.size < 1200) {
        setConversation(false)
        return
      }
      audio.current?.(blob, spokenLang)
    }
    rec.current = handle
    mr.start(250)
  }, [lang])

  /** Next clicks go straight to recording: this browser's dictation service doesn't answer. */
  const preferRecording = () => {
    engine.current = 'record'
    try {
      sessionStorage.setItem(ENGINE_KEY, 'record')
    } catch { /* private mode */ }
  }

  /**
   * Dictation by the browser, with a recording kept alongside. Some browsers (Edge, Brave, Avast,
   * Chrome behind an antivirus that filters HTTPS) refuse with « network », or hear the speech and
   * return no words: then the recording goes to the server instead, without asking to repeat.
   */
  const dictate = useCallback(() => {
    const r = new Recognition()
    r.lang = VOICE_LANGS.find((l) => l.id === lang)?.bcp ?? 'fr-FR'
    r.interimResults = true
    r.continuous = false
    r.maxAlternatives = 1
    let final = ''
    let heardSpeech = false
    let over = false
    const started = Date.now()
    const spokenLang = lang
    const handle = { stop: () => r.stop(), abort: () => r.abort() }

    // The backup recording: chunks of what the microphone heard while the browser listened
    let backup = null
    if (canRecord) {
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then((stream) => {
        if (over) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        const type = RECORD_TYPES.find((t) => window.MediaRecorder.isTypeSupported?.(t))
        const mr = new window.MediaRecorder(stream, type ? { mimeType: type } : undefined)
        const chunks = []
        mr.ondataavailable = (e) => e.data?.size && chunks.push(e.data)
        const close = () => stream.getTracks().forEach((t) => t.stop())
        backup = {
          cancel: () => {
            if (mr.state !== 'inactive') mr.stop()
            close()
          },
          finish: () => new Promise((resolve) => {
            mr.onstop = () => {
              close()
              resolve(new Blob(chunks, { type: mr.mimeType || type || 'audio/webm' }))
            }
            if (mr.state !== 'inactive') mr.stop()
            else mr.onstop()
          }),
        }
        mr.start(250)
      }).catch(() => {})
    }
    const dropBackup = () => {
      over = true
      backup?.cancel()
    }
    const sendBackup = async () => {
      over = true
      const blob = backup ? await backup.finish() : null
      if (blob && blob.size > 1200) {
        preferRecording()
        audio.current?.(blob, spokenLang)
      } else setConversation(false)
    }

    r.onspeechstart = () => {
      heardSpeech = true
    }
    r.onresult = (e) => {
      let live = ''
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        if (e.results[i].isFinal) final += e.results[i][0].transcript
        else live += e.results[i][0].transcript
      }
      setInterim(final + live)
    }
    r.onerror = async (e) => {
      if (rec.current === handle) rec.current = null // the end of this recognition is handled here
      setListening(false)
      setInterim('')
      if (e.error === 'no-speech' || e.error === 'aborted') {
        dropBackup()
        setConversation(false)
        return
      }
      if (canRecord && (SERVICE_ERRORS.has(e.error) || (e.error === 'not-allowed' && (await micGranted())))) {
        // Refused at once, usually before the person spoke: listen again by recording
        dropBackup()
        preferRecording()
        record()
        return
      }
      dropBackup()
      setError(ERRORS[e.error] ?? (window.isSecureContext ? ERRORS.failed : ERRORS.insecure))
      setConversation(false)
    }
    r.onend = () => {
      if (rec.current !== handle) return
      rec.current = null
      setListening(false)
      setInterim('')
      const text = final.trim()
      if (text) {
        dropBackup()
        heard.current?.(text, spokenLang)
      } else if (heardSpeech) sendBackup() // it heard someone but gave no words
      else if (canRecord && Date.now() - started < 1500) {
        // Ended at once without a word or an error: no service behind the API. Record instead.
        dropBackup()
        preferRecording()
        record()
      } else {
        dropBackup()
        setConversation(false)
      }
    }
    rec.current = handle
    setError('')
    setListening(true)
    setConversation(true)
    try {
      r.start()
    } catch {
      rec.current = null
      dropBackup()
      record()
    }
  }, [lang, record])

  const listen = useCallback(() => {
    if (hasTts) cancelSpeech()
    setSpeaking(false)
    rec.current?.abort()
    rec.current = null
    if (!window.isSecureContext) {
      setError(ERRORS.insecure)
      return
    }
    if (engine.current === 'speech' && Recognition) dictate()
    else record()
  }, [dictate, record])

  /** Stops listening and sends what was said. */
  const finish = useCallback(() => rec.current?.stop(), [])

  /**
   * Reads a text aloud in `lang`. Tunisian goes to Gemini's voice; if that fails, an installed Arabic
   * voice reads it, else `fallback` (the French text) is read. `then` runs when the voice is done.
   */
  const speak = useCallback((text, then, lang = 'fr', fallback = '') => {
    if (!hasTts || muted || !text) {
      then?.()
      return
    }
    const local = (t) => {
      const u = utterance(t.replace(/\s*[•·]\s*/g, '. '), lang)
      u.rate = 1.02
      u.onstart = () => setSpeaking(true)
      u.onend = () => {
        setSpeaking(false)
        then?.()
      }
      u.onerror = () => setSpeaking(false)
      startSpeaking(u)
    }
    if (lang === 'tn' && arabic.test(text)) {
      cancelSpeech()
      setSpeaking(true) // Gemini prepares the voice
      playRemote(text, {
        onStart: () => setSpeaking(true),
        onEnd: () => {
          setSpeaking(false)
          then?.()
        },
        fallback: () => local(arabicVoice || !fallback ? text : fallback),
      })
    } else local(text)
  }, [muted, arabicVoice])

  /** Reads a text aloud and resolves when it is said (or cut, or muted): the robot's narration. */
  const say = useCallback((text, lang = 'fr', fallback = '') => new Promise((resolve) => {
    if (!hasTts || muted || !text) {
      resolve()
      return
    }
    let finished = false
    const done = () => {
      if (finished) return
      finished = true
      setSpeaking(false)
      resolve()
    }
    const local = (t) => {
      const u = utterance(t, lang)
      u.rate = 1.08
      u.onstart = () => setSpeaking(true)
      u.onend = done
      u.onerror = done
      startSpeaking(u)
      setTimeout(done, 1500 + t.length * 90) // Chrome sometimes never fires onend
    }
    if (lang === 'tn' && arabic.test(text)) {
      cancelSpeech()
      playRemote(text, { onStart: () => setSpeaking(true), onEnd: done, fallback: () => local(arabicVoice || !fallback ? text : fallback) })
      setTimeout(done, 20000)
    } else local(text)
  }), [muted, arabicVoice])

  /** Asks Gemini ahead for sentences that will be read in Tunisian (the robot's steps). */
  const prefetch = useCallback((texts) => {
    if (muted) return
    texts.filter((t) => t && arabic.test(t)).flatMap(sentencesOf).forEach((t) => fetchSpeech(t).catch(() => {}))
  }, [muted])

  const stopAll = useCallback(() => {
    setConversation(false)
    rec.current?.abort()
    rec.current = null
    setListening(false)
    setInterim('')
    if (hasTts) cancelSpeech()
    keepAudioAwake(false)
    setSpeaking(false)
  }, [])

  useEffect(() => () => {
    rec.current?.abort()
    if (hasTts) cancelSpeech()
    keepAudioAwake(false)
  }, [])

  // Voices load asynchronously in Chrome. Tunisian is read aloud only with an Arabic voice installed
  // (Edge has one for Tunisia); without it the French text is read, so the person still hears it.
  useEffect(() => {
    if (!hasTts) return undefined
    const check = () => setArabicVoice(window.speechSynthesis.getVoices().some((v) => v.lang?.startsWith('ar')))
    check()
    window.speechSynthesis.addEventListener?.('voiceschanged', check)
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', check)
  }, [])

  return {
    supported: Boolean(Recognition) || canRecord,
    canSpeak: hasTts,
    arabicVoice,
    lang,
    langs: VOICE_LANGS,
    setLang: (id) => {
      setLangState(id)
      try {
        localStorage.setItem('tamweel.voiceLang', id)
      } catch { /* private mode */ }
    },
    muted,
    toggleMute: () => {
      const next = !muted
      setMuted(next)
      if (next && hasTts) cancelSpeech()
      try {
        localStorage.setItem('tamweel.voiceMuted', next ? '1' : '0')
      } catch { /* private mode */ }
    },
    listening,
    speaking,
    conversation,
    endConversation: () => setConversation(false),
    interim,
    error,
    listen,
    finish,
    stopAll,
    speak,
    say,
    prefetch,
  }
}
