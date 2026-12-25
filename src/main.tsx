import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App.tsx'
import ChatEmbed from './components/ChatEmbed.tsx'
import { siteBasename } from './lib/site-root'

// ?embed=chat：どの画面からも開けるチャットの小窓（public/meguru/floating-chat.js）の中身。チャットルームだけを出す
const chatEmbed = new URLSearchParams(window.location.search).get('embed') === 'chat' && window.parent !== window

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {chatEmbed ? (
      <ChatEmbed />
    ) : (
      <BrowserRouter basename={siteBasename()}>
        <App />
      </BrowserRouter>
    )}
  </StrictMode>,
)
