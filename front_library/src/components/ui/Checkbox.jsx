import { FiCheck } from 'react-icons/fi'

// A whole row that toggles, with the tick box at its end. The row's content
// comes from children, so it can hold an avatar, two lines of text, etc.
export default function Checkbox({ checked, onChange, disabled, className = '', children }) {
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={'w-full flex items-center gap-3 px-2 py-2 rounded-xl text-left hover:bg-veil/[0.05] disabled:opacity-50 disabled:hover:bg-transparent ' + className}
        >
            {children}
            <span className={'grid place-items-center w-6 h-6 shrink-0 rounded-md border transition-colors ' + (checked ? 'bg-marquee border-marquee text-marquee-ink' : 'border-ink-500')}>
                {checked && <FiCheck className="w-4 h-4" aria-hidden="true" />}
            </span>
        </button>
    )
}
