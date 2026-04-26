import { cn } from '@/lib/cn'
import { type InputHTMLAttributes, forwardRef } from 'react'

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label?: string
  error?: string
  required?: boolean
}

export const Input = forwardRef<HTMLInputElement, Props>(
  ({ label, error, required, className, id, ...props }, ref) => {
    const inputId = id ?? label?.replace(/\s+/g, '-').toLowerCase()
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="form-label">
            {label}
            {required && <span className="ml-1 text-red-500">*</span>}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn('form-input', error && 'border-red-400 focus:ring-red-400', className)}
          {...props}
        />
        {error && <p className="form-error">{error}</p>}
      </div>
    )
  },
)

Input.displayName = 'Input'
