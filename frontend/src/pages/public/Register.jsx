import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { SignUpForm } from '../../components'
import { useAuth } from '../../context/AuthContext'
import { apiError, fieldErrors } from '../../lib/api'
import { PublicHeader } from './PublicHeader'


export function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [state, setState] = useState({ loading: false, errors: {}, error: '' })

  const submit = async (values) => {
    setState({ loading: true, errors: {}, error: '' })
    try {
      await register(values)
      navigate('/connect/kashy', { replace: true }) // every account starts by creating or linking its Kashy wallet
    } catch (err) {
      const errors = fieldErrors(err)
      setState({ loading: false, errors, error: errors.detail || (!Object.keys(errors).length ? apiError(err) : 'Vérifiez les champs en rouge.') })
    }
  }

  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main className="mx-auto max-w-lg px-4 pb-10 sm:px-6">
        <SignUpForm
          onSubmit={submit}
          loading={state.loading}
          errors={state.errors}
          error={state.error}
          footer={<>Déjà inscrit ? <Link to="/login" className="font-semibold text-forest-700 hover:underline">Se connecter</Link></>}
        />
      </main>
    </div>
  )
}
