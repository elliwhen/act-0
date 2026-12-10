import '@fontsource-variable/inter';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { LABEL_FONT } from './stage/labelFont';

// Labels in the 3D view are drawn once, with whatever font is ready, so Inter is loaded first.
// If it can't load, the app starts anyway with the fallback fonts.
document.fonts
  .load(`600 44px ${LABEL_FONT}`)
  .catch(() => [])
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
