import { useState } from 'react'
import { Button, Card, CardHeader } from '../ui'
import { DocumentsIllustration } from '../illustrations'
import { FileDropzone } from './FileDropzone'
import { VoiceNoteRecorder } from './VoiceNoteRecorder'

/** Invoices / bilans / receipts + optional voice context → AI analysis. */
export function DocumentUpload({ onSubmit, loading = false, children }) {
  const [files, setFiles] = useState([])
  const [voice, setVoice] = useState(null)

  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Importez vos documents"
        subtitle="Factures, bilans, reçus… Ajoutez vos pièces pour renforcer votre profil"
        aside={<DocumentsIllustration className="w-16 sm:w-20" />}
      />
      {children}
      <FileDropzone files={files} onChange={setFiles} />
      <p className="mt-5 mb-2 text-sm font-semibold text-ink-900">
        Ajoutez un commentaire vocal <span className="font-normal text-ink-500">(optionnel)</span>
      </p>
      <VoiceNoteRecorder onChange={setVoice} />
      <div className="mt-auto flex justify-end pt-5">
        <Button variant="secondary" size="sm" className="px-6" disabled={!files.length || loading} onClick={async () => {
          // onSubmit may resolve to a truthy value once sent: the list is then cleared for the next pieces.
          if (await onSubmit?.({ files, voice })) setFiles([])
        }}>
          {loading ? 'Envoi…' : 'Lancer l’analyse'}
        </Button>
      </div>
    </Card>
  )
}
