import { cn } from '../../lib/cn'

const tones = {
  leaf: 'bg-leaf-100 text-forest-700',
  sun: 'bg-sun-100 text-sun-700',
  forest: 'bg-forest-700 text-white',
  cream: 'bg-cream-200 text-ink-700',
}

/** Square tile wrapping an icon. */
export function IconTile({ icon: Icon, tone = 'leaf', size = 'md', className }) {
  const s =
    size === 'lg'
      ? 'size-14 rounded-2xl [&>svg]:size-7'
      : size === 'sm'
        ? 'size-8 rounded-lg [&>svg]:size-4'
        : 'size-11 rounded-xl [&>svg]:size-5'
  return (
    <span className={cn('grid shrink-0 place-items-center', tones[tone], s, className)}>
      <Icon aria-hidden />
    </span>
  )
}
