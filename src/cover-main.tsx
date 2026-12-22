import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/titleFonts.css';
import './styles/layout.css';
import { CoverStudio } from './components/CoverStudio';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CoverStudio />
  </StrictMode>,
);
