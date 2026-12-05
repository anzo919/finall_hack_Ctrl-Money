# Tamweel+ UI kit

React 19 + Vite + Tailwind CSS v4 component library for the FinanceForAll hackathon app.
All components are responsive (mobile-first, checked at 375 px, 768 px and 1440 px).

```bash
npm install
npm run dev      # http://localhost:5173
```

- `#/` shows a gallery of every component, laid out like the brand board
- `#/garant` shows the **Profil de Garant** page, built from the shared components inside the app shell

## Design tokens — `src/index.css`

| Token | Use |
| --- | --- |
| `forest-*` | sidebar, dark buttons, headings, progress |
| `sun-*` | primary CTA, active nav item, highlights |
| `leaf-*` | success badges, soft panels |
| `cream-*` | page background, secondary surfaces |
| `ink-*` | text and borders |
| `font-sans` / `font-script` | Plus Jakarta Sans / Caveat (footer slogan) |

Use them like any Tailwind colour: `bg-forest-800`, `text-sun-500`, `border-cream-200`.

## Components — `src/components`

Import everything from one place: `import { Button, Card, AppShell } from './components'`.

| Folder | Components |
| --- | --- |
| `ui/` | `Button`, `Card` / `CardHeader`, `Input`, `Checkbox`, `Badge`, `ProgressBar`, `ScoreRing`, `Tabs`, `Avatar`, `CheckItem`, `Timeline`, `RadarChart`, `IconTile` |
| `layout/` | `AppShell` (sidebar + top bar, drawer below `lg`), `Sidebar`, `Topbar`, `PageBanner`, `HelpCard` |
| `onboarding/` | `Hero`, `SignUpForm`, `IdentityVerification` (opens the camera on mobile), `ConnectAccounts` (bank + Kashy) |
| `documents/` | `DocumentUpload`, `FileDropzone` (drag & drop), `VoiceNoteRecorder` (real mic via MediaRecorder), `AnalysisProgress`, `ActivityMindMap`, `VerifiedDocuments` |
| `profile/` | `DashboardOverview`, `FinancialProfile` (tabs: summary / details / score), `ScoreBreakdown`, `ScoreChecklist` |
| `financing/` | `Recommendations`, `OfferDetail`, `RequestTracker`, `FundingSuccess` |
| `garant/` | `GarantProfileCard`, `FinancialInfoCard`, `ActivityHistory`, `GuaranteeRequestCard` (accept / decline) |
| `community/` | `GuaranteeGroupCard`, `SolidarityPoolCard` |
| `marketing/` | `ValueFooter` |
| `illustrations/` | `Logo`, `TunisiaScene`, `GarantIllustration`, `GrowthIllustration` and other inline SVGs |

Components take their data as props, and the demo data lives in `src/data/mock.js`.
Callbacks (`onSubmit`, `onAccept`, `onApply`, `onNavigate`, …) are where the API calls go.

## Next steps
- Replace the hash routing in `App.jsx` with `react-router` once there are more pages.
- Swap the initials avatars and the offer placeholder for real photos (`src` / `image` props).
