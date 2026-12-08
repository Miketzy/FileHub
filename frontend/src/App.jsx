import { useEffect } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import Navbar from './components/Navbar.jsx'
import Footer from './components/Footer.jsx'
import Home from './pages/Home.jsx'
import Converter from './pages/Converter.jsx'
import Transfer from './pages/Transfer.jsx'
import PhotoEditor from './pages/PhotoEditor.jsx'
import BackgroundRemover from './pages/BackgroundRemover.jsx'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollToTop />
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/converter" element={<Converter />} />
          <Route path="/transfer" element={<Transfer />} />
          <Route path="/photo-editor" element={<PhotoEditor />} />
          <Route path="/background-remover" element={<BackgroundRemover />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <Footer />
    </div>
  )
}