import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Mic, RotateCcw, SendHorizontal, Sparkles, Square, Volume2, VolumeX, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { Alert } from '../ui/Feedback'
import { ActionCard } from './ActionCard'

function Bubble({ m, onLink, choices, onChoose, busy, replyText }) {
  const mine = m.role === 'user'
  const own = mine || Boolean(replyText) // text already in the chosen language: the page translation leaves it alone
  return (
    <div className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
      <div translate={own ? 'no' : undefined} dir="auto" className={cn(
        'max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-line',
        mine ? 'rounded-ee-md bg-forest-700 text-white' : 'rounded-es-md border border-ink-200 bg-white text-ink-900',
        m.status === 'failed' && 'opacity-60',
      )}>
        {/* a tapped answer (« Fonds solidaire · Tunis ») is shown in the language of the conversation too;
            typed words are unknown to the dictionary and stay as written */}
        {!replyText || (mine && !m.lang) ? m.text : replyText(m.text, m.lang)}
      </div>
      {choices?.length > 0 && (
        <div className="mt-2 flex max-w-[92%] flex-wrap gap-1.5" translate={replyText ? 'no' : undefined} dir="auto">
          {choices.map((c) => (
            <button key={c.value} type="button" disabled={busy} onClick={() => onChoose(c.value)} title={c.hint}
              className="cursor-pointer rounded-full border border-forest-700/25 bg-white px-3 py-1.5 text-start text-xs font-semibold text-forest-800 hover:bg-leaf-50 disabled:opacity-50">
              {replyText ? replyText(c.label, m.lang) : c.label}
            </button>
          ))}
        </div>
      )}
      {m.link && (
        <button type="button" onClick={() => onLink(m.link.to)} translate={replyText ? 'no' : undefined}
          className="mt-1.5 inline-flex cursor-pointer items-center gap-1 rounded-full bg-leaf-100 px-3 py-1 text-xs font-semibold text-forest-800 hover:bg-leaf-200">
          {replyText ? replyText(m.link.label, m.lang) : m.link.label} <ArrowRight className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  )
}

/** Microphone, dictation language and read-aloud switch. `voice` comes from the page (useVoice). */
function VoiceBar({ voice, thinking }) {
  return (
    <div className="flex items-center gap-2 px-3 pt-2.5 text-xs">
      <div role="group" aria-label="Langue de la dictée" translate="no" className="inline-flex rounded-full border border-ink-200 bg-cream-50 p-0.5">
        {voice.langs.map((l) => (
          <button key={l.id} type="button" onClick={() => voice.setLang(l.id)} aria-pressed={voice.lang === l.id} title={l.name}
            lang={l.bcp} disabled={voice.listening}
            className={cn('cursor-pointer rounded-full px-2.5 py-0.5 font-semibold disabled:cursor-default',
              voice.lang === l.id ? 'bg-forest-700 text-white' : 'text-ink-600 hover:bg-white')}>
            {l.label}
          </button>
        ))}
      </div>
      <span className={cn('min-w-0 flex-1 truncate', voice.error ? 'text-red-600' : 'text-ink-500')} role="status">
        {voice.error || (voice.listening ? 'Je vous écoute…' : voice.speaking ? 'L’assistant parle…' : thinking ? '' : 'Appuyez sur le micro pour parler')}
      </span>
    </div>
  )
}

/**
 * Slide-over conversation with the assistant: messages, suggestion chips, the action card and the composer.
 * Data and network calls stay with the caller. Pass `voice` (useVoice) to talk with it, and
 * `replyText(text, lang)` to show the assistant's words in the person's language (each message has its `lang`).
 */
export function AssistantPanel({
  open, onClose, title = 'Assistant Tamweel+', welcome, messages = [], suggestions = [], action, thinking, busy, error,
  actionError, onSend, onAnswer, onConfirm, onGuide, onCancel, onReset, onLink, voice, replyText,
}) {
  const [text, setText] = useState('')
  const end = useRef(null)
  const input = useRef(null)
  // The card speaks the conversation's language, like the replies: the last reply's, else the panel's
  const cardLang = messages.findLast?.((m) => m.role === 'assistant')?.lang ?? voice?.lang
  const cardText = replyText ? (s) => replyText(s, cardLang) : undefined

  useEffect(() => {
    if (open) end.current?.scrollIntoView({ block: 'end' })
  }, [open, messages.length, thinking, action?.status, voice?.interim])

  useEffect(() => {
    if (!open) return undefined
    input.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const send = (value) => {
    const v = value.trim()
    if (!v || thinking) return
    onSend(v)
    setText('')
  }

  return (
    <>
      <div className={cn('fixed inset-0 z-50 bg-forest-950/30 transition-opacity sm:hidden', open ? 'opacity-100' : 'pointer-events-none opacity-0')}
        onClick={onClose} aria-hidden />
      <aside
        role="dialog"
        aria-label={title}
        aria-hidden={!open}
        className={cn(
          'fixed inset-y-0 end-0 z-50 flex w-full flex-col bg-cream-50 shadow-lift transition-transform duration-300 sm:w-[420px] sm:border-s sm:border-ink-200',
          open ? 'translate-x-0' : 'pointer-events-none translate-x-full rtl:-translate-x-full',
        )}
      >
        <header className="flex items-center gap-3 border-b border-ink-200 bg-white px-4 py-3">
          <span className="grid size-9 place-items-center rounded-full bg-sun-400 text-forest-900"><Sparkles className="size-5" aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-ink-900">{title}</p>
            <p className="text-xs text-ink-500">Rien n’est envoyé sans votre confirmation</p>
          </div>
          {voice?.canSpeak && (
            <button type="button" onClick={voice.toggleMute} aria-pressed={!voice.muted}
              aria-label={voice.muted ? 'Activer la voix de l’assistant' : 'Couper la voix de l’assistant'}
              title={voice.muted ? 'Activer la voix de l’assistant' : 'Couper la voix de l’assistant'}
              className="grid size-9 cursor-pointer place-items-center rounded-full text-ink-500 hover:bg-cream-100">
              {voice.muted ? <VolumeX className="size-4" /> : <Volume2 className={cn('size-4', voice.speaking && 'text-forest-700')} />}
            </button>
          )}
          <button type="button" onClick={onReset} disabled={busy || thinking} aria-label="Nouvelle conversation" title="Nouvelle conversation"
            className="grid size-9 cursor-pointer place-items-center rounded-full text-ink-500 hover:bg-cream-100 disabled:opacity-40">
            <RotateCcw className="size-4" />
          </button>
          <button type="button" onClick={onClose} aria-label="Fermer l’assistant"
            className="grid size-9 cursor-pointer place-items-center rounded-full text-ink-500 hover:bg-cream-100">
            <X className="size-5" />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
          <Bubble m={{ role: 'assistant', text: welcome }} onLink={onLink} replyText={replyText} />
          {messages.length === 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {suggestions.map((s) => (
                <button key={s.id} type="button" onClick={() => send(s.text)}
                  className="cursor-pointer rounded-full border border-forest-700/20 bg-white px-3 py-1.5 text-xs font-semibold text-forest-800 hover:bg-leaf-50">
                  {s.label}
                </button>
              ))}
            </div>
          )}
          {messages.map((m, i) => {
            // Answer buttons only on the latest question, while the form still waits for it
            const live = i === messages.length - 1 && action && !thinking && m.field && m.field === action.asking
            return <Bubble key={m.id} m={m} onLink={onLink} busy={busy} replyText={replyText} choices={live ? m.choices : null}
              onChoose={(value) => onAnswer({ [m.field]: value })} />
          })}
          {voice?.listening && voice.interim && (
            <div className="flex justify-end" translate="no">
              <div className="max-w-[88%] rounded-2xl rounded-ee-md bg-forest-700/60 px-3.5 py-2.5 text-sm text-white italic">{voice.interim}…</div>
            </div>
          )}
          {thinking && (
            <div className="flex items-center gap-1.5 px-1 text-xs text-ink-500" role="status">
              <span className="flex gap-1">
                {[0, 150, 300].map((d) => <span key={d} className="size-1.5 animate-bounce rounded-full bg-forest-500" style={{ animationDelay: `${d}ms` }} />)}
              </span>
              L’assistant prépare sa réponse…
            </div>
          )}
          {action && !thinking && (
            <ActionCard key={`${action.id}-${action.status}`} action={action} busy={busy} error={actionError} tr={cardText}
              onAnswer={onAnswer} onConfirm={onConfirm} onGuide={onGuide} onCancel={onCancel} />
          )}
          {error && <Alert tone="error">{error}</Alert>}
          <div ref={end} />
        </div>

        <div className="border-t border-ink-200 bg-white">
        {voice?.supported && <VoiceBar voice={voice} thinking={thinking} />}
        <form className="flex items-end gap-2 p-3" onSubmit={(e) => { e.preventDefault(); send(text) }}>
          <label htmlFor="assistant-input" className="sr-only">Votre message</label>
          <textarea
            id="assistant-input"
            ref={input}
            rows={1}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send(text)
              }
            }}
            placeholder={action?.asking && action.status !== 'ready' ? 'Votre réponse…' : 'Ex. : un crédit de 3 000 TND'}
            className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-sun-400 focus:ring-4 focus:ring-sun-100 focus:outline-none"
          />
          {voice?.supported && (
            <button type="button" onClick={voice.listening ? voice.finish : voice.conversation ? voice.stopAll : voice.listen} disabled={thinking && !voice.conversation}
              aria-label={voice.listening ? 'Terminer et envoyer' : 'Parler à l’assistant'} aria-pressed={voice.listening}
              className={cn('relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full disabled:opacity-40',
                voice.listening ? 'bg-red-600 text-white' : 'bg-forest-700 text-white hover:bg-forest-600')}>
              {voice.listening && <span className="absolute inset-0 animate-ping rounded-full bg-red-500/40" aria-hidden />}
              {voice.listening ? <Square className="relative size-4 fill-current" /> : <Mic className="size-5" />}
            </button>
          )}
          <button type="submit" disabled={!text.trim() || thinking} aria-label="Envoyer"
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-sun-400 text-forest-900 hover:bg-sun-300 disabled:opacity-40">
            <SendHorizontal className="size-5" />
          </button>
        </form>
        </div>
      </aside>
    </>
  )
}
