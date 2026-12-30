import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FiSend, FiSmile, FiImage, FiX, FiHeart, FiLoader } from 'react-icons/fi'
import { IconButton } from '../ui/Button'
import Pressable from '../ui/Pressable'
import TextField from '../ui/TextField'
import FilePicker from '../ui/FilePicker'
import usePopover, { panelClass, popoverRoot } from '../ui/usePopover'
import { partyImageUrl } from '../../lib/social'
import { imageFromTransfer, isImageFile, shrinkImage } from '../../lib/images'
import { notifyError } from '../../lib/notify'

// Messages from the same person this close together share one name and time.
const GROUP_MS = 5 * 60 * 1000
const DOUBLE_TAP_MS = 320

const EMOJIS = [
    '😂', '🤣', '😭', '😍', '🥰', '😊', '😁', '😅',
    '😮', '😱', '😳', '🤯', '🥺', '😢', '😡', '🤔',
    '🙄', '😴', '🤢', '😬', '🫣', '🤫', '😏', '😎',
    '👍', '👎', '👏', '🙌', '🙏', '💪', '👀', '🫶',
    '❤️', '💔', '🔥', '💯', '✨', '🎉', '🍿', '🎬',
    '📺', '⭐', '💀', '👻', '🤡', '😈', '☕', '🍕',
]

const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const fullTime = (iso) => new Date(iso).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const dayKey = (iso) => new Date(iso).toDateString()

// "Today", "Yesterday", "Monday 28 December".
function dayLabel(iso) {
    const d = new Date(iso)
    const today = new Date()
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
    if (d.toDateString() === today.toDateString()) return 'Today'
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
    return d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) })
}

// Lays the messages out: a divider when the day changes, and runs of
// messages from one person grouped under a single name and time.
function layout(messages) {
    const rows = []
    let prev = null
    for (const m of messages) {
        const at = m.createdAt || new Date().toISOString()
        if (!prev || dayKey(prev.createdAt || at) !== dayKey(at)) rows.push({ divider: dayLabel(at), key: `d${m.seq}` })
        const joins = prev && m.kind === 'chat' && prev.kind === 'chat' && String(prev.userId) === String(m.userId)
            && new Date(at) - new Date(prev.createdAt) < GROUP_MS && dayKey(prev.createdAt) === dayKey(at)
        if (joins) rows[rows.length - 1].last = false
        rows.push({ message: m, first: !joins, last: true, key: m.seq })
        prev = m
    }
    return rows
}

// A second tap soon after the first is a double tap. `later` runs a single
// tap's action only once it's clear no second tap is coming.
function useDoubleTap(onDouble) {
    const last = useRef(0)
    const pending = useRef(null)
    useEffect(() => () => clearTimeout(pending.current), [])
    return {
        onPointerUp: (e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return
            const now = Date.now()
            if (now - last.current < DOUBLE_TAP_MS) {
                last.current = 0
                clearTimeout(pending.current)
                onDouble()
            } else last.current = now
        },
        // A double click shouldn't select the words it landed on.
        onMouseDown: (e) => { if (e.detail > 1) e.preventDefault() },
        later: (fn) => { clearTimeout(pending.current); pending.current = setTimeout(fn, DOUBLE_TAP_MS) },
    }
}

// A photo at a size that fits the bubble, keeping its shape before it loads.
function Photo({ image, onOpen, taps }) {
    const scale = Math.min(1, 240 / image.w, 280 / image.h)
    return (
        <Pressable
            onClick={(e) => (e.detail === 0 ? onOpen() : taps.later(onOpen))}
            className="block overflow-hidden rounded-2xl bg-veil/[0.06] max-w-full"
            style={{ width: Math.max(80, Math.round(image.w * scale)), aspectRatio: `${image.w} / ${image.h}` }}
            aria-label="Open photo"
        >
            <img src={partyImageUrl(image.id)} alt="" loading="lazy" draggable={false} className="w-full h-full object-cover" />
        </Pressable>
    )
}

function Message({ row, mine, myId, names, onLike, onOpenImage }) {
    const { message: m, first, last } = row
    const likes = (m.likes || []).map(String)
    const liked = likes.includes(String(myId))
    const [burst, setBurst] = useState(0)
    const toggle = (on) => { if (on) setBurst(b => b + 1); onLike(m.seq, on) }
    const taps = useDoubleTap(() => toggle(!liked))
    const who = likes.map(id => (id === String(myId) ? 'You' : names.get(id) || 'Someone')).join(', ')
    const onlyPhoto = m.image && !m.text

    return (
        <li className={'group flex flex-col max-w-[85%] ' + (mine ? 'self-end items-end' : 'self-start items-start') + (first ? ' mt-2' : '') + (likes.length ? ' mb-2' : '')}>
            {first && (
                <p className={'flex items-baseline gap-1.5 mb-0.5 px-1 text-[12px] ' + (mine ? 'flex-row-reverse' : '')}>
                    {!mine && <span className="font-semibold text-bone-muted">{m.username}</span>}
                    <time dateTime={m.createdAt} title={fullTime(m.createdAt)} className="text-bone-dim tnum">{timeOf(m.createdAt)}</time>
                </p>
            )}
            <div className={'relative flex items-center gap-1 ' + (mine ? 'flex-row-reverse' : '')}>
                <div
                    onPointerUp={taps.onPointerUp}
                    onMouseDown={taps.onMouseDown}
                    title={first ? undefined : timeOf(m.createdAt)}
                    className={'relative touch-manipulation select-text ' + (onlyPhoto ? '' : 'rounded-2xl px-3 py-2 text-[14px] leading-snug break-words ' + (mine ? 'bg-marquee text-marquee-ink' : 'bg-veil/[0.08] text-bone')) + (!onlyPhoto && !last ? (mine ? ' rounded-br-md' : ' rounded-bl-md') : '')}
                >
                    {m.image && <div className={m.text ? '-mx-1.5 -mt-0.5 mb-1.5' : ''}><Photo image={m.image} onOpen={() => onOpenImage(m.image)} taps={taps} /></div>}
                    {m.text && <span className="whitespace-pre-wrap">{m.text}</span>}
                    {burst > 0 && <span key={burst} aria-hidden="true" className="heart-burst pointer-events-none absolute inset-0 grid place-items-center text-3xl">❤️</span>}
                    {likes.length > 0 && (
                        <Pressable
                            onClick={() => toggle(!liked)}
                            title={`Liked by ${who}`}
                            aria-label={`${likes.length} ${likes.length === 1 ? 'like' : 'likes'}: ${who}. ${liked ? 'Remove your like' : 'Like'}`}
                            className={'absolute -bottom-3 inline-flex items-center gap-0.5 h-5 px-1.5 rounded-full bg-raised text-[11px] font-semibold text-bone tnum shadow ring-1 transition-transform active:scale-90 ' + (mine ? 'left-2 ' : 'right-2 ') + (liked ? 'ring-marquee/70' : 'ring-veil/10')}
                        >
                            <span aria-hidden="true">❤️</span>{likes.length > 1 && likes.length}
                        </Pressable>
                    )}
                </div>
                <IconButton
                    size="sm"
                    icon={FiHeart}
                    label={liked ? 'Remove your like' : 'Like (or double tap the message)'}
                    onClick={() => toggle(!liked)}
                    className={'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:hidden ' + (liked ? '!text-danger' : '')}
                />
            </div>
        </li>
    )
}

function EmojiButton({ onPick }) {
    const { open, toggle, close, triggerRef, panelRef, panelStyle } = usePopover({ align: 'start' })
    return (
        <>
            <IconButton ref={triggerRef} icon={FiSmile} label="Emoji" aria-expanded={open} aria-haspopup="true" onClick={toggle} variant={open ? 'soft' : 'ghost'} />
            {open && createPortal(
                <div
                    ref={panelRef}
                    style={panelStyle}
                    className={panelClass + ' w-[296px] grid grid-cols-8 gap-0.5'}
                    role="dialog"
                    aria-label="Emoji"
                    onKeyDown={(e) => { if (e.key === 'Escape') close() }}
                >
                    {EMOJIS.map(e => (
                        <Pressable key={e} onClick={() => onPick(e)} className="grid place-items-center h-9 rounded-lg text-[20px] hover:bg-veil/[0.08] active:scale-90 transition-transform" aria-label={e}>
                            {e}
                        </Pressable>
                    ))}
                </div>,
                popoverRoot()
            )}
        </>
    )
}

// A photo, big. Native <dialog>, like the trailer.
function PhotoDialog({ image, onClose }) {
    const ref = useRef(null)
    useEffect(() => {
        const el = ref.current
        if (!el) return
        if (image && !el.open) el.showModal()
        if (!image && el.open) el.close()
    }, [image])
    return (
        <dialog
            ref={ref}
            onClose={onClose}
            onClick={(e) => { if (e.target === ref.current) onClose() }}
            className="max-w-[calc(100vw-24px)] max-h-[calc(100vh-24px)] p-0 bg-transparent backdrop:bg-black/85 overflow-visible"
            aria-label="Photo"
        >
            {image && (
                <div className="relative">
                    <img src={partyImageUrl(image.id)} alt="" className="block max-w-[calc(100vw-24px)] max-h-[calc(100vh-80px)] rounded-xl object-contain" />
                    <IconButton icon={FiX} variant="scrim" label="Close photo" onClick={onClose} className="absolute top-2 right-2" />
                </div>
            )}
        </dialog>
    )
}

export default function Chat({ party }) {
    const { messages, myId, members } = party
    const [text, setText] = useState('')
    const [photo, setPhoto] = useState(null) // { data, w, h } waiting to be sent
    const [preparing, setPreparing] = useState(false)
    const [sending, setSending] = useState(false)
    const [viewing, setViewing] = useState(null)
    const [dragging, setDragging] = useState(false)
    const listRef = useRef(null)
    const inputRef = useRef(null)
    const pickerRef = useRef(null)
    const stick = useRef(true)

    const rows = useMemo(() => layout(messages), [messages])
    // Names for "Liked by": who's here, and anyone who wrote earlier.
    const names = useMemo(() => {
        const map = new Map(messages.filter(m => m.userId).map(m => [String(m.userId), m.username]))
        members.forEach(m => map.set(String(m.userId), m.username))
        return map
    }, [messages, members])

    // Follow new messages unless you've scrolled up to read.
    useEffect(() => {
        const el = listRef.current
        if (el && stick.current) el.scrollTop = el.scrollHeight
    }, [messages.length, photo])

    const attach = async (file) => {
        if (!isImageFile(file)) { notifyError('Only photos can be sent.'); return }
        setPreparing(true)
        try {
            setPhoto(await shrinkImage(file))
            inputRef.current?.focus()
        } catch {
            notifyError("Couldn't read that photo.")
        }
        setPreparing(false)
    }

    const onPaste = (e) => {
        const file = imageFromTransfer(e.clipboardData)
        if (!file) return
        e.preventDefault()
        attach(file)
    }

    const insert = (emoji) => {
        const el = inputRef.current
        const start = el?.selectionStart ?? text.length
        const end = el?.selectionEnd ?? text.length
        setText((text.slice(0, start) + emoji + text.slice(end)).slice(0, 500))
        requestAnimationFrame(() => {
            el?.focus()
            el?.setSelectionRange(start + emoji.length, start + emoji.length)
        })
    }

    const submit = async (e) => {
        e.preventDefault()
        const value = text.trim()
        if ((!value && !photo) || sending || preparing) return
        setSending(true)
        stick.current = true
        if (await party.say(value, photo || undefined)) { setText(''); setPhoto(null) }
        setSending(false)
    }

    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files')

    return (
        <section
            aria-label="Chat"
            className={'relative flex flex-col min-h-0 flex-1 rounded-xl ' + (dragging ? 'ring-2 ring-marquee/60' : '')}
            onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); setDragging(true) } }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false) }}
            onDrop={(e) => {
                if (!hasFiles(e)) return
                e.preventDefault()
                setDragging(false)
                const file = imageFromTransfer(e.dataTransfer)
                if (file) attach(file)
            }}
        >
            <ol
                ref={listRef}
                onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40 }}
                className="flex-1 min-h-[180px] overflow-y-auto py-2 flex flex-col gap-0.5"
                aria-live="polite"
            >
                {messages.length === 0 && <li className="m-auto px-6 text-center text-[13px] text-bone-dim">Say hi. Paste or drop a photo to share it, and double tap a message to like it.</li>}
                {rows.map(row => {
                    if (row.divider) {
                        return (
                            <li key={row.key} className="flex items-center gap-3 my-2 text-[11px] font-semibold uppercase tracking-wide text-bone-dim" role="separator">
                                <span className="flex-1 h-px bg-veil/[0.08]" />{row.divider}<span className="flex-1 h-px bg-veil/[0.08]" />
                            </li>
                        )
                    }
                    const m = row.message
                    if (m.kind === 'system') {
                        return (
                            <li key={row.key} className="my-1 text-center text-[12px] text-bone-dim">
                                {m.text}{m.createdAt && <time dateTime={m.createdAt} title={fullTime(m.createdAt)} className="tnum opacity-70"> · {timeOf(m.createdAt)}</time>}
                            </li>
                        )
                    }
                    return <Message key={row.key} row={row} mine={String(m.userId) === String(myId)} myId={myId} names={names} onLike={party.like} onOpenImage={setViewing} />
                })}
            </ol>

            {(photo || preparing) && (
                <div className="flex items-center gap-3 pt-2">
                    {photo
                        ? <img src={photo.data} alt="Photo to send" className="h-16 max-w-[120px] rounded-lg object-cover bg-veil/[0.06]" />
                        : <span className="grid place-items-center w-16 h-16 rounded-lg bg-veil/[0.06]"><FiLoader className="w-4 h-4 animate-spin text-bone-dim" aria-hidden="true" /></span>}
                    <p className="flex-1 min-w-0 text-[13px] text-bone-muted">{photo ? 'Add a message or send it as is.' : 'Getting the photo ready…'}</p>
                    {photo && <IconButton size="sm" icon={FiX} label="Remove photo" onClick={() => setPhoto(null)} />}
                </div>
            )}

            <form onSubmit={submit} className="flex items-center gap-0.5 pt-2">
                <FilePicker ref={pickerRef} accept="image/*" onPick={(files) => attach(files[0])} />
                <EmojiButton onPick={insert} />
                <IconButton icon={FiImage} label="Send a photo" onClick={() => pickerRef.current?.open()} disabled={preparing} />
                <TextField
                    ref={inputRef}
                    label="Message"
                    hideLabel
                    size="sm"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onPaste={onPaste}
                    maxLength={500}
                    autoComplete="off"
                    enterKeyHint="send"
                    placeholder={photo ? 'Add a caption' : 'Message'}
                    className="flex-1 ml-1"
                />
                <IconButton type="submit" icon={sending ? FiLoader : FiSend} label="Send" variant="primary" className={'ml-1.5 ' + (sending ? '[&>svg]:animate-spin' : '')} disabled={(!text.trim() && !photo) || sending || preparing} />
            </form>
            {dragging && (
                <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-xl bg-ink/70 text-[14px] font-semibold text-bone">Drop the photo to send it</div>
            )}
            <PhotoDialog image={viewing} onClose={() => setViewing(null)} />
        </section>
    )
}
