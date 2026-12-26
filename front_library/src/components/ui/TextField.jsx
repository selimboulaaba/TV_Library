import { forwardRef, useId, useState } from 'react'
import { FiEye, FiEyeOff, FiSearch, FiX } from 'react-icons/fi'

const SIZES = {
    sm: { box: 'h-10 rounded-xl text-sm', pad: 'pl-3.5', padIcon: 'pl-10', icon: 'left-3.5 w-4 h-4' },
    md: { box: 'h-11 rounded-xl text-[15px]', pad: 'pl-4', padIcon: 'pl-11', icon: 'left-4 w-[18px] h-[18px]' },
    lg: { box: 'h-14 rounded-2xl text-[17px]', pad: 'pl-5', padIcon: 'pl-14', icon: 'left-5 w-5 h-5' },
}

// Text input with optional label, leading icon, clear button, password reveal,
// hint and error. Every text entry in the app goes through this.
const TextField = forwardRef(function TextField(
    { label, hideLabel, hint, error, icon: Icon, size = 'md', type = 'text', value, onChange, onClear, className = '', inputClassName = '', ...props },
    ref
) {
    const id = useId()
    const [reveal, setReveal] = useState(false)
    const s = SIZES[size]
    const isPassword = type === 'password'
    const hasTrailing = isPassword || (onClear && value)
    const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined

    return (
        <div className={'min-w-0 ' + className}>
            {label && (
                <label htmlFor={id} className={hideLabel ? 'sr-only' : 'block mb-1.5 text-sm font-medium text-bone-muted'}>
                    {label}
                </label>
            )}
            <div className="relative">
                {Icon && <Icon className={`absolute top-1/2 -translate-y-1/2 text-bone-dim pointer-events-none ${s.icon}`} aria-hidden="true" />}
                <input
                    ref={ref}
                    id={id}
                    type={isPassword && reveal ? 'text' : type}
                    value={value}
                    onChange={onChange}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={describedBy}
                    className={
                        `w-full ${s.box} ${Icon ? s.padIcon : s.pad} ${hasTrailing ? 'pr-12' : 'pr-4'} ` +
                        'bg-ink-800 border text-bone placeholder:text-bone-dim outline-none appearance-none ' +
                        'transition-[border-color,background-color] duration-150 ' +
                        (error ? 'border-danger/70 ' : 'border-ink-600 hover:border-ink-500 ') +
                        'focus:border-ring focus:bg-ink-700 [&::-webkit-search-cancel-button]:hidden ' +
                        inputClassName
                    }
                    {...props}
                />
                {isPassword && (
                    <button
                        type="button"
                        onClick={() => setReveal(r => !r)}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 grid place-items-center w-9 h-9 rounded-full text-bone-muted hover:text-bone hover:bg-veil/[0.08] transition-colors"
                        aria-label={reveal ? 'Hide password' : 'Show password'}
                    >
                        {reveal ? <FiEyeOff className="w-4 h-4" /> : <FiEye className="w-4 h-4" />}
                    </button>
                )}
                {!isPassword && onClear && value && (
                    <button
                        type="button"
                        onClick={onClear}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 grid place-items-center w-8 h-8 rounded-full text-bone-muted hover:text-bone hover:bg-veil/[0.08] transition-colors"
                        aria-label="Clear"
                    >
                        <FiX className="w-4 h-4" />
                    </button>
                )}
            </div>
            {hint && !error && <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-bone-dim">{hint}</p>}
            {error && <p id={`${id}-error`} className="mt-1.5 text-[13px] text-danger">{error}</p>}
        </div>
    )
})

export default TextField

// Search box: a TextField with the search icon, clear button and search keyboard.
export const SearchField = forwardRef(function SearchField({ label = 'Search', placeholder, ...props }, ref) {
    return (
        <TextField
            ref={ref}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
            label={label}
            hideLabel
            placeholder={placeholder ?? label}
            icon={FiSearch}
            {...props}
        />
    )
})
