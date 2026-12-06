import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button } from '../../components'

/** Garants, group and the garant label are sections of « Mon profil »: their pages lead back to it. */
export function BackToProfile({ section }) {
  const navigate = useNavigate()
  return (
    <Button variant="ghost" size="sm" leftIcon={ArrowLeft} className="self-start" onClick={() => navigate(`/app/profile${section ? `#${section}` : ''}`)}>
      Mon profil
    </Button>
  )
}
