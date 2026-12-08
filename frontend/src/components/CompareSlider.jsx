import { useState } from 'react'

const checker = {
  backgroundImage:
    'linear-gradient(45deg,#d9dbe0 25%,transparent 25%),linear-gradient(-45deg,#d9dbe0 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#d9dbe0 75%),linear-gradient(-45deg,transparent 75%,#d9dbe0 75%)',
  backgroundSize: '20px 20px',
  backgroundPosition: '0 0,0 10px,10px -10px,-10px 0',
  backgroundColor: '#fff',
}

// Left of the handle shows the original, right shows the result. Zoom scales the width; scroll to pan.
export default function CompareSlider({ before, after, zoom }) {
  const [pos, setPos] = useState(50)
  return (
    <div className="max-h-[65vh] overflow-auto rounded-2xl">
      <div className="relative select-none" style={{ width: `${zoom * 100}%`, ...checker }}>
        <img src={after} alt="Result" className="block w-full" draggable={false} />
        <img
          src={before} alt="Original" draggable={false}
          className="absolute inset-0 h-full w-full"
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        />
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${pos}%` }}>
          <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white px-2 py-1 text-xs font-semibold text-ink shadow">⇆</span>
        </div>
        <input
          type="range" min="0" max="100" value={pos} onChange={(e) => setPos(+e.target.value)}
          aria-label="Compare original and result"
          className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
        />
      </div>
    </div>
  )
}
