import Heading from './ui/Heading'

export default function EmptyState({ icon: Icon, title, children, action }) {
    return (
        <div className="flex flex-col items-center text-center px-6 py-16 sm:py-20 rounded-2xl bg-ink-800">
            {Icon && (
                <span className="grid place-items-center w-14 h-14 rounded-full bg-ink-700 mb-5">
                    <Icon className="w-6 h-6 text-bone-muted" aria-hidden="true" />
                </span>
            )}
            <Heading as="h3" size="panel">{title}</Heading>
            {children && <p className="mt-2 max-w-md text-[15px] leading-relaxed text-bone-muted">{children}</p>}
            {action && <div className="mt-6">{action}</div>}
        </div>
    )
}
