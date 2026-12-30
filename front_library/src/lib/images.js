// Photos for the party chat: shrunk in the browser before they're sent, so a
// phone picture doesn't cost everyone a 10 MB download.
const MAX_SIDE = 1600
const QUALITY = 0.85
const KEEP_GIF_BYTES = 4 * 1024 * 1024 // animated GIFs go as they are, up to this size

const readAsDataUrl = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
})

const loadImage = (src) => new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Not an image'))
    img.src = src
})

export const isImageFile = (file) => Boolean(file && /^image\//.test(file.type))

// → { data (a data URL), w, h }, ready for sendPartyMessage.
export async function shrinkImage(file) {
    const original = await readAsDataUrl(file)
    const img = await loadImage(original)
    const w = img.naturalWidth, h = img.naturalHeight
    if (file.type === 'image/gif' && file.size <= KEEP_GIF_BYTES) return { data: original, w, h }
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h))
    const width = Math.max(1, Math.round(w * scale)), height = Math.max(1, Math.round(h * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    // JPEG has no transparency: a transparent PNG gets a white page behind it.
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(img, 0, 0, width, height)
    return { data: canvas.toDataURL('image/jpeg', QUALITY), w: width, h: height }
}

// The first image in a paste or a drop, if there is one.
export function imageFromTransfer(transfer) {
    if (!transfer) return null
    for (const item of transfer.items || []) {
        if (item.kind === 'file' && /^image\//.test(item.type)) return item.getAsFile()
    }
    return [...(transfer.files || [])].find(isImageFile) || null
}
