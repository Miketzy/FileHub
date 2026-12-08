import { FileText, ArrowLeftRight, UserSquare2, Eraser, Smartphone, Monitor } from 'lucide-react'
import FeatureCard from '../components/FeatureCard.jsx'

const steps = [
  'Pick Send or Receive',
  'Show a QR code or short code',
  'Scan it on the other device',
  'Choose files and watch the speed',
]

function LinkArt() {
  return (
    <div className="mt-10 flex items-center gap-3 text-white/90" aria-hidden>
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15"><Smartphone size={22} /></span>
      <svg viewBox="0 0 160 8" className="h-2 w-40 sm:w-56">
        <line x1="0" y1="4" x2="160" y2="4" stroke="#8da2ff" strokeWidth="2" strokeLinecap="round" className="link-flow" />
      </svg>
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15"><Monitor size={22} /></span>
    </div>
  )
}

export default function Home() {
  return (
    <>
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-6xl px-5 pb-40 pt-14 sm:pt-20">
          <h1 className="max-w-3xl font-display text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
            Move, convert and prepare your files in one place.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-white/70">
            Send big videos straight from your phone to your PC, switch documents between Word and PDF, and make a clean 2×2 ID photo. No account needed.
          </p>
          <LinkArt />
        </div>
      </section>

      <section className="mx-auto -mt-28 max-w-6xl px-5" aria-label="Features">
        <div className="grid gap-6 sm:grid-cols-2">
          <FeatureCard
            to="/converter"
            icon={FileText}
            title="File converter"
            summary="Change a document's format and download it."
            points={['Word to PDF', 'PDF to Word', 'Drag and drop upload', 'Progress while converting']}
            cta="Open converter"
          />
          <FeatureCard
            dark
            to="/transfer"
            icon={ArrowLeftRight}
            title="File transfer"
            summary="Send files directly between devices, over Wi-Fi or the internet."
            points={[
              'Phone, PC, or both ends of either',
              'Connect with a QR code',
              'Multiple and very large files',
              'Live speed, time left, and cancel',
            ]}
            cta="Open file transfer"
          />
          <FeatureCard
            to="/photo-editor"
            icon={UserSquare2}
            title="2×2 photo editor"
            summary="Turn a personal photo into a formal ID photo."
            points={['Choose from 8 formal outfits', 'Your face stays unchanged', 'White background, auto crop', 'Preview, then export in high resolution']}
            cta="Open photo editor"
          />
          <FeatureCard
            to="/background-remover"
            icon={Eraser}
            title="Background remover"
            summary="Cut out the subject of any photo, right in your browser."
            points={['Automatic cutout, no upload', 'Transparent, white or custom color', 'Preview before download', 'PNG, JPG and WebP']}
            cta="Open background remover"
          />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="font-display text-3xl font-bold tracking-tight">How sending works</h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s} className="rounded-2xl bg-mist p-5">
              <span className="font-display text-2xl font-bold text-signal">{i + 1}</span>
              <p className="mt-2 font-medium">{s}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}