import { Link } from 'react-router-dom'
import { Button, LanguageSwitch, Logo, LogoMark } from '../../components'
import { lang, LANGS, setLang } from '../../lib/i18n'

export function PublicHeader() {
  return (
    <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
      <Link to="/" aria-label="Accueil Tamweel+" className="shrink-0">
        <LogoMark className="size-10 sm:hidden" />
        <Logo className="hidden sm:flex" />
      </Link>
      <nav className="flex items-center gap-1.5 sm:gap-2">
        <LanguageSwitch compact value={lang} options={LANGS} onChange={setLang} />
        <Button as={Link} to="/login" variant="ghost" size="sm">Se connecter</Button>
        <Button as={Link} to="/register" size="sm">Créer un compte</Button>
      </nav>
    </header>
  )
}
