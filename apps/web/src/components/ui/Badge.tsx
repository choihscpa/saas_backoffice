import { cn } from '@/lib/cn'

type Variant = 'draft' | 'pending' | 'approved' | 'rejected' | 'active' | 'closed' | 'default'

type Props = {
  variant?: Variant
  children: React.ReactNode
  className?: string
}

const variantClass: Record<Variant, string> = {
  draft: 'bg-slate-100 text-slate-600',
  pending: 'bg-amber-100 text-amber-700',
  approved: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-red-100 text-red-700',
  active: 'bg-blue-100 text-blue-700',
  closed: 'bg-gray-100 text-gray-600',
  default: 'bg-gray-100 text-gray-700',
}

export function Badge({ variant = 'default', children, className }: Props) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
        variantClass[variant],
        className,
      )}
    >
      {children}
    </span>
  )
}
