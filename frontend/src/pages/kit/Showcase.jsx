import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LayoutGrid, ShieldCheck } from 'lucide-react'
import {
  Hero,
  SignUpForm,
  IdentityVerification,
  DashboardOverview,
  ConnectAccounts,
  DocumentUpload,
  AnalysisProgress,
  FinancialProfile,
  Recommendations,
  OfferDetail,
  RequestTracker,
  FundingSuccess,
  ActivityGraph,
  ScoreChecklist,
  GuaranteeRequestCard,
  GuaranteeGroupCard,
  SolidarityPoolCard,
  ValueFooter,
  Button,
  Logo,
} from '../../components'
import {
  borrower,
  nextSteps,
  scoreAxes,
  scoreSources,
  strengths,
  offers,
  requestSteps,
  activityGraph,
  guaranteeRequest,
  guaranteeGroup,
  solidarityPool,
  defaultScoreActions,
} from '../../data/mock'

function Section({ id, title, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="space-y-4">
      <h2 id={`${id}-title`} className="flex items-center gap-3 text-sm font-bold tracking-wider text-forest-700 uppercase">
        <span className="h-px w-6 bg-sun-400" />
        {title}
      </h2>
      {children}
    </section>
  )
}

/** Live animated value for the analysis demo. */
function useAnalysisDemo() {
  const [p, setP] = useState(12)
  useEffect(() => {
    const t = setInterval(() => setP((v) => (v >= 100 ? 12 : Math.min(100, v + 4))), 450)
    return () => clearInterval(t)
  }, [])
  return p
}

/** Gallery of every component, laid out like the brand board. */
export function Showcase() {
  const navigate = useNavigate()
  const onOpenGarant = () => navigate('/kit/garant')
  const progress = useAnalysisDemo()
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-cream-200 bg-cream-100/85 backdrop-blur">
        <div className="mx-auto flex max-w-[90rem] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Logo size="sm" showTagline={false} />
          <nav className="flex items-center gap-2" aria-label="Pages de démonstration">
            <Button size="sm" variant="soft" leftIcon={LayoutGrid} aria-current="page">
              <span className="hidden sm:inline">Composants</span>
            </Button>
            <Button size="sm" variant="secondary" leftIcon={ShieldCheck} onClick={onOpenGarant}>
              <span className="hidden sm:inline">Page Garant</span>
            </Button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[90rem] space-y-10 px-4 py-6 sm:px-6 sm:py-8">
        <Section id="onboarding" title="Accueil & inscription">
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-12">
            <div className="md:col-span-2 xl:col-span-6">
              <Hero />
            </div>
            <div className="xl:col-span-3">
              <SignUpForm onSubmit={(v) => console.log('signup', v)} />
            </div>
            <div className="xl:col-span-3">
              <IdentityVerification />
            </div>
          </div>
        </Section>

        <Section id="profile" title="Profil & score de confiance">
          <div className="grid gap-5 lg:grid-cols-2">
            <DashboardOverview user={borrower} steps={nextSteps} />
            <FinancialProfile score={borrower.score} strengths={strengths} axes={scoreAxes} sources={scoreSources} actions={defaultScoreActions} />
          </div>
        </Section>

        <Section id="sources" title="Sources de l’historique">
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <ConnectAccounts kashyConnected />
            <DocumentUpload onSubmit={(d) => console.log('docs', d)} />
            <AnalysisProgress progress={progress} />
          </div>
          <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
            <ActivityGraph data={activityGraph} />
            <ScoreChecklist items={defaultScoreActions} />
          </div>
        </Section>

        <Section id="financing" title="Financement">
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-12">
            <div className="xl:col-span-4">
              <Recommendations offers={offers} />
            </div>
            <div className="md:col-span-2 xl:col-span-8">
              <OfferDetail offer={offers[0]} score={borrower.score} activity={borrower.activity} />
            </div>
            <div className="xl:col-span-6">
              <RequestTracker steps={requestSteps} />
            </div>
            <div className="xl:col-span-6">
              <FundingSuccess amount={8000} />
            </div>
          </div>
        </Section>

        <Section id="trust" title="Confiance partagée & solidarité">
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <GuaranteeRequestCard request={guaranteeRequest} />
            <GuaranteeGroupCard group={guaranteeGroup} />
            <div className="md:col-span-2 xl:col-span-1">
              <SolidarityPoolCard pool={solidarityPool} />
            </div>
          </div>
        </Section>

        <ValueFooter />
      </main>
    </div>
  )
}
