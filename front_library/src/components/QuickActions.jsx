import { FiMoreHorizontal, FiPlay, FiSkipForward, FiTrash2, FiInfo } from 'react-icons/fi'
import { useNavigate } from 'react-router-dom'
import Menu, { MenuDivider, MenuItem } from './Menu'
import { IconButton } from './ui/Button'
import { STATUSES, StatusMark } from '../lib/status'
import { useLibrary } from '../lib/library'
import { playLabel } from '../lib/format'

// Every library title can be updated in place: status, next episode, removal.
// variant: 'scrim' on artwork, 'ghost' in lists, 'soft' on page surfaces.
export default function QuickActions({ doc, className = '', variant = 'scrim', size = 'md', onChange }) {
    const { setStatus, bumpEpisode, remove } = useLibrary()
    const navigate = useNavigate()

    const run = async (fn) => {
        const result = await fn()
        onChange?.(result)
    }

    return (
        <Menu
            label={`Actions for ${doc.title}`}
            trigger={(props) => (
                <IconButton {...props} icon={FiMoreHorizontal} variant={variant} size={size} className={(size === 'md' ? '!w-9 !h-9 ' : '') + className} />
            )}
        >
            {({ close }) => (
                <>
                    <MenuItem icon={FiPlay} close={close} onSelect={() => navigate(`/${doc.type}/${doc.tmdbId}/watch`)}>
                        {playLabel(doc)}
                    </MenuItem>
                    {doc.type === 'TV_SERIE' && (
                        <MenuItem icon={FiSkipForward} close={close} onSelect={() => run(() => bumpEpisode(doc))}>
                            Next episode
                        </MenuItem>
                    )}
                    <MenuItem icon={FiInfo} close={close} onSelect={() => navigate(`/${doc.type}/${doc.tmdbId}`)}>
                        Open details
                    </MenuItem>
                    <MenuDivider />
                    {STATUSES.map(s => (
                        <MenuItem
                            key={s.key}
                            icon={<StatusMark status={s.key} size={16} />}
                            checked={doc.status === s.key}
                            close={close}
                            onSelect={() => run(() => setStatus(doc, s.key))}
                        >
                            {s.label}
                        </MenuItem>
                    ))}
                    <MenuDivider />
                    <MenuItem icon={FiTrash2} tone="danger" close={close} onSelect={() => run(() => remove(doc))}>
                        Remove from library
                    </MenuItem>
                </>
            )}
        </Menu>
    )
}
