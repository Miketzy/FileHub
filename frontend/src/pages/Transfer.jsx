import { ArrowLeftRight } from 'lucide-react'
import PageShell from '../components/PageShell.jsx'

export default function Transfer() {
  return (
    <PageShell
      icon={ArrowLeftRight}
      title="File transfer"
      phase="Phase 4"
      intro="Send files directly between phones and computers, with no account and no cloud upload."
      willDo={[
        'Create a QR code or short code, and connect the other device over encrypted WebRTC',
        'Stream files in chunks with backpressure so large videos never load fully into memory',
        'Show speed in MB/s, time remaining, cancel, and automatic reconnection',
      ]}
      needs={[
        'A small WebSocket signaling server (Node.js) to exchange connection details',
        'STUN for discovery; a TURN server (for example coturn) for devices on different networks',
        'HTTPS in production, since browsers require it for camera access and WebRTC on phones',
      ]}
    />
  )
}
