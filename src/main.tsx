import React from 'react'
import ReactDOM from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import App from './App.tsx'
import './index.css'

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
const safeClientId = googleClientId || 'dummy_client_id_to_prevent_crash';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <GoogleOAuthProvider clientId={safeClientId}>
      <App googleClientId={googleClientId} />
    </GoogleOAuthProvider>
  </React.StrictMode>,
)
