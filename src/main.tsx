import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { initAndroidBridge } from './utils/androidBridge';

initAndroidBridge();

if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onNeedReload() {
      // Avoid unexpected reload loops inside preview iframes
    },
    onRegisterError() {
      // Ignore registration errors in restricted preview contexts
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
