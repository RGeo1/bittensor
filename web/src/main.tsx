import { createRoot } from 'react-dom/client'
import '@fontsource/press-start-2p/latin.css'
import './style.css'
import { preview } from './api'
import Owner from './Owner'
import Player from './Player'
const route = location.pathname.replace(/\/$/, '')
createRoot(document.getElementById('root')!).render(
  <>
    {preview && <div className="preview">开发预览 · 未连接真实链</div>}
    {route === '/owner' ? <Owner /> : <Player world={route === '/world'} />}
  </>,
)
