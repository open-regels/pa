// The entry. A placeholder until the shell and the routes arrive: it renders the name of the
// product so the build, the type check and the bundle check have something to work on. The one
// global stylesheet is imported here.
import './styles/global.scss';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root element');

createRoot(root).render(
  <StrictMode>
    <h1>Persoonlijke Assistent</h1>
  </StrictMode>
);
