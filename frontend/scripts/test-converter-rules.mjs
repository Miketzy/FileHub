// Checks the browser-side validation against real files. Run: node scripts/test-converter-rules.mjs <fixtures dir>
import { readFileSync } from 'node:fs'
import { validateFile } from '../src/lib/converter/rules.js'
const dir = process.argv[2]
const f = (path, name) => { const b = readFileSync(`${dir}/${path}`); return new File([b], name || path.split('/').pop()) }
let fail = 0
const expect = async (label, file, mode, code) => {
  let got = 'ok'
  try { await validateFile(file, mode) } catch (e) { got = e.code }
  const pass = got === code
  if (!pass) fail++
  console.log(pass ? 'PASS' : 'FAIL', label, `-> ${got}${pass ? '' : ` (expected ${code})`}`)
}
await expect('valid .docx', f('test.docx'), 'word-to-pdf', 'ok')
await expect('valid legacy .doc', f('old/test.doc'), 'word-to-pdf', 'ok')
await expect('valid .pdf', f('out1/test.pdf'), 'pdf-to-word', 'ok')
await expect('password-protected .docx', f('enc.docx'), 'word-to-pdf', 'password_protected')
await expect('password-protected .pdf', f('enc.pdf'), 'pdf-to-word', 'password_protected')
await expect('random bytes named .docx', f('bad.docx'), 'word-to-pdf', 'corrupted')
await expect('text named .pdf', f('fake.pdf'), 'pdf-to-word', 'corrupted')
await expect('empty .docx', f('empty.docx'), 'word-to-pdf', 'empty')
await expect('.txt in Word mode', f('wrongext.txt'), 'word-to-pdf', 'unsupported')
await expect('.pdf in Word mode', f('out1/test.pdf'), 'word-to-pdf', 'unsupported')
await expect('.docx in PDF mode', f('test.docx'), 'pdf-to-word', 'unsupported')
await expect('26 MB .pdf', f('big.pdf'), 'pdf-to-word', 'too_large')
console.log(fail ? `\n${fail} FAILED` : '\nALL PASSED')
process.exit(fail ? 1 : 0)
