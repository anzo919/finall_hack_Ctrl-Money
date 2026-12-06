import { useCallback, useEffect, useRef, useState } from 'react'

/** Speech recognition languages: French, English, Tunisian Arabic. */
export const VOICE_LANGS = [
  { id: 'fr', label: 'FR', name: 'Français', bcp: 'fr-FR' },
  { id: 'en', label: 'EN', name: 'English', bcp: 'en-US' },
  { id: 'tn', label: 'تونسي', name: 'Tounsi', bcp: 'ar-TN' },
]

const ERRORS = {
  'not-allowed': 'Autorisez le micro dans votre navigateur pour parler à l’assistant.',
  'service-not-allowed': 'Autorisez le micro dans votre navigateur pour parler à l’assistant.',
  'audio-capture': 'Aucun micro détecté.',
  network: 'La dictée vocale a besoin d’une connexion internet.',
  'language-not-supported': 'Cette langue n’est pas disponible pour la dictée sur ce navigateur.',
}

const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null
const hasTts = typeof window !== 'undefined' && 'speechSynthesis' in window
const arabic = /[؀-ۿ]/

/** The best installed voice for a text: Tunisian, else any Arabic voice, for Arabic script; French otherwise. */
function voiceFor(text) {
  const voices = window.speechSynthesis.getVoices()
  if (arabic.test(text)) {
    return voices.find((v) => v.lang === 'ar-TN') ?? voices.find((v) => v.lang?.startsWith('ar')) ?? null
  }
  return voices.find((v) => v.lang === 'fr-FR' && /natural|google/i.test(v.name)) ?? voices.find((v) => v.lang?.startsWith('fr')) ?? null
}

const stored = (key, fallback) => {
  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

/**
 * Talking with the assistant: dictation (Web Speech API) in French, English or Tunisian, and the
 * replies read aloud. In a voice conversation the microphone opens again after each spoken reply,
 * until the person stops it, says nothing, or the card waits for their click.
 */
export function useVoice({ defaultLang = 'fr', onHeard }) {
  const [lang, setLangState] = useState(() => stored('tamweel.voiceLang', defaultLang))
  const [muted, setMuted] = useState(() => stored('tamweel.voiceMuted', '0') === '1')
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [conversation, setConversation] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const rec = useRef(null)
  const heard = useRef(onHeard)

  useEffect(() => {
    heard.current = onHeard
  }, [onHeard])

  const stopListening = useCallback(() => {
    rec.current?.abort()
    rec.current = null
    setListening(false)
    setInterim('')
  }, [])

  const listen = useCallback(() => {
    if (!Recognition) return
    window.speechSynthesis?.cancel()
    rec.current?.abort()
    const r = new Recognition()
    r.lang = VOICE_LANGS.find((l) => l.id === lang)?.bcp ?? 'fr-FR'
    r.interimResults = true
    r.continuous = false
    r.maxAlternatives = 1
    let final = ''
    const spokenLang = lang
    r.onresult = (e) => {
      let live = ''
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        if (e.results[i].isFinal) final += e.results[i][0].transcript
        else live += e.results[i][0].transcript
      }
      setInterim(final + live)
    }
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') setConversation(false)
      else {
        setError(ERRORS[e.error] ?? 'La dictée s’est arrêtée. Réessayez.')
        setConversation(false)
      }
    }
    r.onend = () => {
      if (rec.current !== r) return
      rec.current = null
      setListening(false)
      setInterim('')
      const text = final.trim()
      if (text) heard.current?.(text, spokenLang)
      else setConversation(false)
    }
    rec.current = r
    setError('')
    setListening(true)
    setConversation(true)
    try {
      r.start()
    } catch {
      setListening(false)
    }
  }, [lang])

  /** Reads a reply aloud. `then` runs when the voice is done (to listen again in a conversation). */
  const speak = useCallback((text, then) => {
    if (!hasTts || muted || !text) {
      then?.()
      return
    }
    const synth = window.speechSynthesis
    synth.cancel()
    const u = new SpeechSynthesisUtterance(text.replace(/\s*[•·]\s*/g, '. '))
    const voice = voiceFor(text)
    if (voice) u.voice = voice
    u.lang = voice?.lang ?? (arabic.test(text) ? 'ar-TN' : 'fr-FR')
    u.rate = 1.02
    u.onstart = () => setSpeaking(true)
    u.onend = () => {
      setSpeaking(false)
      then?.()
    }
    u.onerror = () => setSpeaking(false)
    synth.speak(u)
  }, [muted])

  const stopAll = useCallback(() => {
    setConversation(false)
    stopListening()
    if (hasTts) window.speechSynthesis.cancel()
    setSpeaking(false)
  }, [stopListening])

  useEffect(() => () => {
    rec.current?.abort()
    if (hasTts) window.speechSynthesis.cancel()
  }, [])

  // Voices load asynchronously in Chrome: ask once so the first reply has its voice
  useEffect(() => {
    if (hasTts) window.speechSynthesis.getVoices()
  }, [])

  return {
    supported: Boolean(Recognition),
    canSpeak: hasTts,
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
      if (next && hasTts) window.speechSynthesis.cancel()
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
    stopAll,
    speak,
  }
}
