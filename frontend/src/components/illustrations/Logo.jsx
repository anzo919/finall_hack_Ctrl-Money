import { cn } from '../../lib/cn'

export function LogoMark({ className }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <path d="M32 60V30" stroke="#245a32" strokeWidth="5" strokeLinecap="round" />
      <path d="M32 36C17 36 8 25 8 11c15 0 24 10 24 25Z" fill="#2f6e3d" />
      <path d="M32 36c15 0 24-11 24-25-15 0-24 10-24 25Z" fill="#f8c440" />
      <path d="M32 31c-7-7-7-18 0-27 7 9 7 20 0 27Z" fill="#f2b01e" />
    </svg>
  )
}

/** Brand logo. `theme="dark"` renders white text for the green sidebar. */
export function Logo({ theme = 'light', showTagline = true, size = 'md', className }) {
  const dark = theme === 'dark'
  return (
    <div className={cn('flex items-center gap-2', className)} aria-label="Tamweel+">
      <LogoMark className={size === 'lg' ? 'size-14' : size === 'sm' ? 'size-8' : 'size-10'} />
      <div className="leading-none">
        <p
          className={cn(
            'font-extrabold tracking-tight',
            dark ? 'text-white' : 'text-ink-900',
            size === 'lg' ? 'text-3xl' : size === 'sm' ? 'text-lg' : 'text-2xl',
          )}
        >
          Tamweel<span className="text-sun-400">+</span>
        </p>
        {showTagline && (
          <p className={cn('mt-1 text-[11px] font-medium', dark ? 'text-white/70' : 'text-ink-700')}>Ensemble pour vos projets</p>
        )}
      </div>
    </div>
  )
}
