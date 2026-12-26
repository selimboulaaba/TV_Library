import { toast } from 'react-toastify'
import Button from '../components/ui/Button'

const base = { position: 'bottom-center', autoClose: 3500, hideProgressBar: true, closeOnClick: false, pauseOnHover: true, draggable: true, theme: 'dark' }

export const notify = (message, options) => toast(message, { ...base, icon: false, ...options })

export const notifyError = (message = 'Something went wrong. Try again.') =>
    toast.error(message, { ...base, autoClose: 5000 })

// A toast that carries its own undo, used wherever something changes or disappears.
export const notifyUndo = (message, onUndo) =>
    toast(({ closeToast }) => (
        <div className="flex items-center gap-4 justify-between w-full">
            <span>{message}</span>
            <Button size="sm" className="!h-8 shrink-0" onClick={() => { closeToast(); onUndo() }}>Undo</Button>
        </div>
    ), { ...base, icon: false, autoClose: 6000, closeButton: false })
