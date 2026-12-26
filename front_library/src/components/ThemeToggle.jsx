import { useEffect, useState } from 'react'
import { FiMonitor, FiMoon, FiSun } from 'react-icons/fi'
import { getThemePreference, onSystemThemeChange, setThemePreference } from '../lib/theme'
import ChoiceGroup from './ui/ChoiceGroup'
import { IconButton } from './ui/Button'

const OPTIONS = [
    { key: 'system', label: 'System theme', Icon: FiMonitor },
    { key: 'light', label: 'Light theme', Icon: FiSun },
    { key: 'dark', label: 'Dark theme', Icon: FiMoon },
]

function useThemePreference() {
    const [pref, setPref] = useState(getThemePreference)
    useEffect(() => onSystemThemeChange(() => setPref(getThemePreference())), [])
    const change = (next) => { setThemePreference(next); setPref(next) }
    return [pref, change]
}

// Three-way switch for the desktop rail.
export function ThemeSwitch({ className = '' }) {
    const [pref, change] = useThemePreference()
    return (
        <ChoiceGroup
            label="Theme"
            value={pref}
            onChange={change}
            size="sm"
            className={'w-full [&>button]:flex-1 ' + className}
            options={OPTIONS.map(({ key, label, Icon }) => ({ value: key, aria: label, icon: <Icon className="w-4 h-4" aria-hidden="true" /> }))}
        />
    )
}

// Single button that steps through the options, for tight spaces.
export function ThemeButton({ className = '' }) {
    const [pref, change] = useThemePreference()
    const i = OPTIONS.findIndex(o => o.key === pref)
    const { Icon, label } = OPTIONS[i]
    const next = OPTIONS[(i + 1) % OPTIONS.length]
    return (
        <IconButton
            icon={Icon}
            label={`${label}. Switch to ${next.label.toLowerCase()}`}
            onClick={() => change(next.key)}
            className={className}
        />
    )
}
