import { FileText } from 'lucide-react'
import PageShell from '../components/PageShell.jsx'

export default function Converter() {
  return (
    <PageShell
      icon={FileText}
      title="File converter"
      phase="Phase 3"
      intro="Turn Word documents into PDFs and PDFs back into Word files."
      willDo={[
        'Accept files by drag and drop or file picker, and validate type and size',
        'Show conversion progress, then offer the converted file for download',
        'Delete uploaded and converted files automatically after a short time',
      ]}
      needs={[
        'A Laravel endpoint that runs LibreOffice in headless mode (Word to PDF)',
        'A PDF to Word engine: LibreOffice for simple files, or a paid API for scanned or complex layouts',
      ]}
    />
  )
}
