import { UserSquare2 } from 'lucide-react'
import PageShell from '../components/PageShell.jsx'

export default function PhotoEditor() {
  return (
    <PageShell
      icon={UserSquare2}
      title="2×2 photo editor"
      phase="Phase 5"
      intro="Prepare a formal 2×2 ID photo from a personal picture, with the face left unchanged."
      willDo={[
        'Let you pick one of eight clothing styles before anything is generated',
        'Replace clothing with an image-editing model, then crop to the face and set a white background',
        'Preview the result and export a high-resolution 2×2 file',
      ]}
      needs={[
        'An AI image-editing API key, stored only on the Laravel backend (never in the browser)',
        'A background-removal step and a face-detection step for accurate cropping',
        'Note: AI models can alter faces slightly, so the face region will be restored from the original photo',
      ]}
    />
  )
}
