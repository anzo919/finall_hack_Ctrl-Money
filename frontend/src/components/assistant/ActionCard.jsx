import { useState } from 'react'
import { Check, Circle, MousePointerClick, Pencil, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Select, Textarea } from '../ui/Fields'
import { Alert } from '../ui/Feedback'

const fmt = (n) => Number(n).toLocaleString('fr-FR')

function FieldInput({ field, value, onChange, tr }) {
  const error = field.error ? tr(field.error) : undefined
  if (field.type === 'choice' && field.options.length <= 5) {
    return (
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-ink-700">{tr(field.label)}</legend>
        <div className="space-y-1.5">
          {field.options.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => onChange(o.value)}
              aria-pressed={value === o.value}
              className={cn(
                'w-full cursor-pointer rounded-xl border px-3 py-2 text-start text-sm transition',
                value === o.value ? 'border-forest-600 bg-leaf-50 ring-2 ring-forest-600/20' : 'border-ink-200 bg-white hover:bg-cream-50',
              )}
            >
              <span className="block font-semibold text-ink-900">{tr(o.label)}</span>
              {o.hint && <span className="block text-xs text-ink-500">{tr(o.hint)}</span>}
            </button>
          ))}
        </div>
        {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      </fieldset>
    )
  }
  if (field.type === 'choice') {
    return <Select label={tr(field.label)} options={field.options.map((o) => ({ ...o, label: tr(o.label) }))} placeholder={tr('Choisir…')} value={value ?? ''} error={error}
      onChange={(e) => onChange(e.target.value)} />
  }
  if (field.type === 'text') {
    return <Textarea label={tr(field.label)} rows={2} value={value ?? ''} error={error} onChange={(e) => onChange(e.target.value)} />
  }
  const hint = field.type === 'number' ? tr(`Entre ${fmt(field.min)} et ${fmt(field.max)}.`) : undefined
  return (
    <Input showLabel label={tr(field.label)} value={value ?? ''} error={error} hint={hint}
      type={field.type === 'phone' ? 'tel' : 'text'} inputMode={field.type === 'phone' ? 'tel' : 'decimal'}
      onChange={(e) => onChange(e.target.value)} />
  )
}

function FormRow({ field, current, tr }) {
  const filled = field.shown !== ''
  return (
    <div className={cn('flex items-start justify-between gap-3 rounded-lg px-2 py-1.5', current && 'bg-sun-100')}>
      <dt className={cn('flex items-center gap-1.5', filled ? 'text-ink-500' : 'text-ink-400')}>
        {filled ? <Check className="size-3.5 shrink-0 text-forest-600" aria-hidden /> : <Circle className="size-3.5 shrink-0" aria-hidden />}
        {tr(field.label)}
      </dt>
      <dd className={cn('text-end', filled ? 'font-semibold text-ink-900' : 'text-xs text-ink-400 italic')}>
        {filled ? tr(field.shown) : tr(current ? 'question en cours' : 'à venir')}
      </dd>
    </div>
  )
}

/**
 * The form the assistant fills from the conversation. It asks one question at a time in the chat;
 * the card shows what is filled, then the recap to confirm. Nothing is sent before `onConfirm`.
 * `tr` puts its words in the conversation's language (French when not given); the page translation
 * then leaves the card alone.
 */
export function ActionCard({ action, busy, error, onAnswer, onConfirm, onGuide, onCancel, tr: translateText }) {
  const tr = translateText ?? ((s) => s)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({})
  const ready = action.status === 'ready'

  const submit = async (e) => {
    e.preventDefault()
    const values = Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== ''))
    if (!Object.keys(values).length) return setEditing(false)
    if (await onAnswer(values)) {
      setDraft({})
      setEditing(false)
    }
  }

  return (
    <div className="rounded-2xl border border-sun-300 bg-sun-50 p-4" translate={translateText ? 'no' : undefined} dir="auto">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold tracking-wide text-sun-700 uppercase">{tr(ready ? 'À confirmer' : 'Formulaire en cours')}</p>
        <button type="button" onClick={onCancel} disabled={busy} aria-label={tr('Annuler la démarche')}
          className="grid size-7 cursor-pointer place-items-center rounded-full text-ink-500 hover:bg-white">
          <X className="size-4" />
        </button>
      </div>
      <p className="mt-0.5 font-bold text-ink-900">{tr(action.label)}</p>

      {editing ? (
        <form onSubmit={submit} className="mt-3 space-y-3">
          {action.fields.map((f) => (
            <FieldInput key={f.name} field={f} value={draft[f.name] ?? f.value ?? ''}
              onChange={(v) => setDraft((d) => ({ ...d, [f.name]: v }))} tr={tr} />
          ))}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" type="submit" disabled={busy}>{tr('Enregistrer')}</Button>
            <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setDraft({}) }}>{tr('Retour')}</Button>
          </div>
        </form>
      ) : (
        <>
          <dl className="mt-3 space-y-0.5 rounded-xl bg-white p-2 text-sm">
            {action.fields.map((f) => <FormRow key={f.name} field={f} current={!ready && f.name === action.asking} tr={tr} />)}
          </dl>
          {error && <Alert tone="error" className="mt-3">{tr(error)}</Alert>}
          {ready && action.consent && <p className="mt-3 text-xs text-ink-500">{tr(action.consent)}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {ready && <Button size="sm" leftIcon={Check} onClick={onConfirm} disabled={busy}>{tr('Confirmer')}</Button>}
            {ready && onGuide && action.steps?.length > 0 && (
              <Button size="sm" variant="soft" leftIcon={MousePointerClick} onClick={() => onGuide(action.steps)} disabled={busy}>
                {tr('Le faire avec moi dans la page')}
              </Button>
            )}
            <Button size="sm" variant={ready ? 'outline' : 'ghost'} leftIcon={Pencil} onClick={() => setEditing(true)} disabled={busy}>
              {tr('Modifier')}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
