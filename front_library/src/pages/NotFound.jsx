import { useEffect } from 'react'
import { LogoMark } from '../components/Logo'
import Button from '../components/ui/Button'
import Heading from '../components/ui/Heading'

export default function NotFound() {
    useEffect(() => { document.title = 'Not found · TV Library' }, [])
    return (
        <div className="min-h-dvh grid place-items-center px-6 text-center">
            <div className="enter">
                <LogoMark className="w-14 h-14 mx-auto" />
                <Heading as="h1" size="hero" className="mt-6">Off the air</Heading>
                <p className="mt-2 text-bone-muted text-[17px]">There's nothing on this channel. The page may have moved, or the link is wrong.</p>
                <Button to="/" variant="primary" className="mt-8">Back to your library</Button>
            </div>
        </div>
    )
}
