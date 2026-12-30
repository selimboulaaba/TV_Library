import { forwardRef, useImperativeHandle, useRef } from 'react'

// The system file chooser without a visible control: render it anywhere and
// call `ref.current.open()` from a Button. `onPick` gets the chosen files.
const FilePicker = forwardRef(function FilePicker({ accept, multiple = false, onPick }, ref) {
    const input = useRef(null)
    useImperativeHandle(ref, () => ({ open: () => input.current?.click() }), [])
    return (
        <input
            ref={input}
            type="file"
            accept={accept}
            multiple={multiple}
            hidden
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
                const files = [...(e.target.files || [])]
                e.target.value = '' // picking the same file again still counts
                if (files.length) onPick(files)
            }}
        />
    )
})

export default FilePicker
