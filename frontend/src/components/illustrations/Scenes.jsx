/*
 * Lightweight SVG illustrations in the brand palette.
 * They are decorative (aria-hidden) and scale with their container.
 */

const F = {
  forest: '#245a32',
  forestL: '#3d8a4d',
  leaf: '#a9cf8a',
  leafL: '#e4f0d8',
  sun: '#f8c440',
  sunD: '#f2b01e',
  sunL: '#ffe397',
  cream: '#f8eedb',
  stone: '#f4e6c8',
  stoneD: '#e3cfa4',
  ink: '#3a4a3d',
}

function Palm({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0c2-30 4-55 10-80" stroke="#8a6a3a" strokeWidth="5" fill="none" strokeLinecap="round" />
      <g fill={F.forestL}>
        <path d="M10-80c-20-6-38 2-46 14 16-8 32-9 46-14Z" />
        <path d="M10-80c20-8 40-2 48 10-16-6-32-6-48-10Z" />
        <path d="M10-80c-10-14-28-20-40-18 14 4 28 10 40 18Z" />
        <path d="M10-80c8-16 26-24 38-22-14 4-26 12-38 22Z" />
        <path d="M10-80c-4 14-16 26-28 32 10-10 20-20 28-32Z" fill={F.forest} />
        <path d="M10-80c6 14 18 24 30 28-10-8-20-18-30-28Z" fill={F.forest} />
      </g>
    </g>
  )
}

/** Minaret + palms + rolling hills — hero and footer backdrop. */
export function TunisiaScene({ className }) {
  return (
    <svg viewBox="0 0 400 320" className={className} aria-hidden>
      <circle cx="250" cy="120" r="110" fill={F.sunL} opacity=".55" />
      {/* minaret */}
      <g>
        <rect x="190" y="60" width="44" height="200" fill={F.stone} />
        <rect x="190" y="60" width="10" height="200" fill={F.stoneD} />
        <rect x="184" y="52" width="56" height="12" fill={F.stoneD} />
        <rect x="196" y="22" width="32" height="32" fill={F.stone} />
        <path d="M196 22h32l-16-18Z" fill={F.stoneD} />
        <rect x="211" y="-2" width="2" height="10" fill={F.ink} />
        {[90, 130, 170, 210].map((y) => (
          <path key={y} d={`M205 ${y + 20}v-14a7 7 0 0 1 14 0v14Z`} fill={F.ink} opacity=".55" />
        ))}
        <rect x="205" y="30" width="14" height="16" rx="7" fill={F.ink} opacity=".5" />
        {/* building */}
        <rect x="120" y="190" width="200" height="80" fill={F.stone} />
        <rect x="120" y="182" width="200" height="10" fill={F.stoneD} />
        {[140, 175, 245, 280].map((x) => (
          <path key={x} d={`M${x} 250v-30a9 9 0 0 1 18 0v30Z`} fill={F.ink} opacity=".45" />
        ))}
        <path d="M196 270v-42a16 16 0 0 1 32 0v42Z" fill={F.forest} />
      </g>
      <Palm x={100} y={270} s={1.15} />
      <Palm x={340} y={270} s={0.95} />
      <Palm x={60} y={280} s={0.75} />
      {/* hills */}
      <path d="M0 290c80-40 160-40 220-10s120 20 180-20v60H0Z" fill={F.leaf} />
      <path d="M0 300c70-20 150-10 210 6s130 4 190-26v40H0Z" fill={F.forestL} />
      <path d="M-10 320c40-120 180-120 230-40" fill={F.sun} opacity=".9" />
    </svg>
  )
}

export function ShieldIllustration({ className }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <path d="M60 8 100 22v30c0 30-18 50-40 60C38 102 20 82 20 52V22Z" fill={F.forestL} />
      <path d="M60 8 100 22v30c0 30-18 50-40 60Z" fill={F.forest} />
      <path d="M60 18 90 29v23c0 23-13 39-30 47-17-8-30-24-30-47V29Z" fill="none" stroke={F.sunL} strokeWidth="3" />
      <path d="m44 58 11 11 22-24" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Shield with two people — used on the garant banner. */
export function GarantIllustration({ className }) {
  return (
    <svg viewBox="0 0 260 140" className={className} aria-hidden>
      <ellipse cx="130" cy="128" rx="120" ry="10" fill={F.sunL} opacity=".7" />
      <path d="M20 30c10-8 28-6 34 4 10-4 22 2 22 12H14c-2-8 0-14 6-16Z" fill="#fff" opacity=".8" />
      <path d="M190 22c10-8 26-6 32 4 10-3 20 3 20 12h-58c-2-8 0-14 6-16Z" fill="#fff" opacity=".8" />
      <g transform="translate(62 6) scale(1)">
        <path d="M50 2 92 16v34c0 34-20 56-42 66C28 106 8 84 8 50V16Z" fill={F.forestL} />
        <path d="M50 2 92 16v34c0 34-20 56-42 66Z" fill={F.forest} />
        <path d="M50 12 82 23v27c0 26-15 44-32 52-17-8-32-26-32-52V23Z" fill="none" stroke={F.sunL} strokeWidth="3" />
        <path d="m32 56 13 13 25-27" fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {[
        { x: 168, c: F.forestL },
        { x: 204, c: F.forest },
      ].map((p) => (
        <g key={p.x}>
          <circle cx={p.x} cy="74" r="13" fill="#e0b48a" />
          <path d={`M${p.x - 13} 70a13 13 0 0 1 26 0c-6-6-20-6-26 0Z`} fill={F.ink} />
          <path d={`M${p.x - 22} 124c0-22 10-34 22-34s22 12 22 34Z`} fill={p.c} />
        </g>
      ))}
      <g fill={F.forestL}>
        <path d="M244 126c-2-26 4-44 14-56-2 20-6 38-14 56Z" />
        <path d="M244 126c-10-16-24-22-36-22 14 6 26 14 36 22Z" fill={F.forest} />
      </g>
    </svg>
  )
}

export function GrowthIllustration({ className }) {
  return (
    <svg viewBox="0 0 200 140" className={className} aria-hidden>
      {[
        { x: 70, h: 40 },
        { x: 98, h: 62 },
        { x: 126, h: 84 },
        { x: 154, h: 108 },
      ].map((b) => (
        <g key={b.x}>
          <rect x={b.x} y={130 - b.h} width="22" height={b.h} rx="3" fill={F.sun} />
          <rect x={b.x + 14} y={130 - b.h} width="8" height={b.h} rx="2" fill={F.sunD} />
        </g>
      ))}
      <path d="M60 100 100 72l22 10 52-56" fill="none" stroke={F.sunD} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m160 22 18-2-2 18Z" fill={F.sunD} stroke={F.sunD} strokeWidth="4" strokeLinejoin="round" />
      <g>
        <path d="M20 130h30l-4-22H24Z" fill="#c98d4a" />
        <path d="M35 108c0-16 0-28 0-36" stroke={F.forest} strokeWidth="3" />
        <path d="M35 90c-14-2-20-12-20-22 12 2 20 10 20 22Z" fill={F.forestL} />
        <path d="M35 80c12-2 18-12 18-22-12 2-18 10-18 22Z" fill={F.forest} />
      </g>
      <g transform="translate(184 130)">
        <path d="M-10 0h20l-3-14h-14Z" fill="#c98d4a" />
        <path d="M0-14c-8-8-8-20 0-30 8 10 8 22 0 30Z" fill={F.forestL} />
      </g>
    </svg>
  )
}

export function DocumentsIllustration({ className }) {
  return (
    <svg viewBox="0 0 120 100" className={className} aria-hidden>
      <rect x="30" y="14" width="56" height="72" rx="4" fill={F.cream} transform="rotate(-10 58 50)" />
      <rect x="38" y="10" width="56" height="72" rx="4" fill="#fff" stroke={F.stoneD} transform="rotate(6 66 46)" />
      <g transform="rotate(6 66 46)" stroke={F.stoneD} strokeWidth="3" strokeLinecap="round">
        <path d="M48 26h30M48 36h36M48 46h24M48 56h34" />
      </g>
      <path d="M78 66 96 48l8 8-18 18Z" fill={F.sun} />
      <path d="m78 66-4 12 12-4Z" fill={F.ink} />
    </svg>
  )
}

export function RobotIllustration({ className }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <rect x="58" y="6" width="4" height="12" fill={F.ink} />
      <circle cx="60" cy="6" r="5" fill={F.sun} />
      <rect x="26" y="18" width="68" height="52" rx="22" fill="#eef1ee" stroke="#cfd5cf" strokeWidth="2" />
      <rect x="34" y="28" width="52" height="32" rx="14" fill={F.ink} />
      <circle cx="49" cy="44" r="6" fill="#7fd1ff" />
      <circle cx="71" cy="44" r="6" fill="#7fd1ff" />
      <rect x="34" y="72" width="52" height="34" rx="14" fill="#eef1ee" stroke="#cfd5cf" strokeWidth="2" />
      <path d="M40 88h44l8 22H32Z" fill="#9aa59b" />
      <rect x="44" y="82" width="36" height="8" rx="2" fill="#cfd5cf" />
      <circle cx="60" cy="98" r="3" fill="#fff" />
    </svg>
  )
}

export function IdScanIllustration({ className }) {
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden>
      <g fill="none" stroke={F.forestL} strokeWidth="5" strokeLinecap="round">
        <path d="M8 30V8h22M130 8h22v22M152 90v22h-22M30 112H8V90" />
      </g>
      <rect x="28" y="26" width="104" height="68" rx="8" fill="#e8f1f6" stroke="#cbdbe6" strokeWidth="2" />
      <circle cx="56" cy="52" r="10" fill="#9fb8c9" />
      <path d="M40 78c0-12 8-16 16-16s16 4 16 16Z" fill="#9fb8c9" />
      <g stroke="#9fb8c9" strokeWidth="5" strokeLinecap="round">
        <path d="M82 46h36M82 58h28M82 70h32" />
      </g>
    </svg>
  )
}

export function SuccessIllustration({ className }) {
  const dots = [
    [20, 30, F.sun],
    [140, 24, F.forestL],
    [36, 90, F.forestL],
    [128, 96, F.sun],
    [80, 8, F.sunD],
    [10, 64, F.sunD],
    [152, 64, F.sun],
    [56, 16, F.forestL],
    [108, 14, F.sun],
  ]
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden>
      {dots.map(([x, y, c], i) => (
        <rect key={i} x={x} y={y} width="6" height="3" rx="1.5" fill={c} transform={`rotate(${i * 37} ${x} ${y})`} />
      ))}
      <circle cx="80" cy="60" r="38" fill={F.forestL} />
      <path d="m62 60 12 12 24-26" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function HeadsetIllustration({ className }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <circle cx="32" cy="32" r="30" fill={F.cream} />
      <path d="M16 36v-6a16 16 0 0 1 32 0v6" fill="none" stroke={F.ink} strokeWidth="4" />
      <rect x="12" y="32" width="9" height="14" rx="4" fill={F.forest} />
      <rect x="43" y="32" width="9" height="14" rx="4" fill={F.forest} />
      <path d="M48 46c0 6-6 8-12 8" fill="none" stroke={F.ink} strokeWidth="3" />
      <circle cx="34" cy="54" r="3" fill={F.sun} />
    </svg>
  )
}

export function BankIllustration({ className }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <path d="M32 6 58 20H6Z" fill="#8d978e" />
      <rect x="8" y="20" width="48" height="5" fill="#69766b" />
      {[12, 22, 37, 47].map((x) => (
        <rect key={x} x={x} y="27" width="5" height="22" fill="#a7b0a8" />
      ))}
      <rect x="6" y="50" width="52" height="5" fill="#69766b" />
      <rect x="2" y="56" width="60" height="4" fill="#8d978e" />
    </svg>
  )
}

export function WalletPhoneIllustration({ className }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect x="16" y="4" width="30" height="56" rx="6" fill={F.ink} />
      <rect x="19" y="10" width="24" height="42" rx="2" fill="#eef1ee" />
      <circle cx="45" cy="40" r="13" fill={F.sun} />
      <circle cx="45" cy="40" r="9" fill={F.sunD} />
      <path d="M45 34v12M42 37h5a2 2 0 0 1 0 4h-4a2 2 0 0 0 0 4h5" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </svg>
  )
}
