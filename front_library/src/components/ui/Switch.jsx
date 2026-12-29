// On/off toggle with its label beside it. onChange gets the new state.
export default function Switch({ checked, onChange, icon: Icon, disabled, className = '', children }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={'inline-flex items-center gap-2 text-sm font-medium text-bone disabled:opacity-50 disabled:pointer-events-none ' + className}
        >
            <span className={'relative w-9 h-5 shrink-0 rounded-full transition-colors ' + (checked ? 'bg-marquee' : 'bg-veil/20')}>
                <span className={'absolute top-0.5 w-4 h-4 rounded-full bg-bone shadow transition-[left] ' + (checked ? 'left-[18px]' : 'left-0.5')} />
            </span>
            {Icon && <Icon className="w-4 h-4" aria-hidden="true" />}
            {children}
        </button>
    )
}
