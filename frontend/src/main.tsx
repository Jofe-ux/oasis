import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Avisos } from './componentes/Avisos';
import './panel.css';

const cliente = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: true, staleTime: 5_000 } } });
const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('Falta el elemento #raiz');

createRoot(raiz).render(
  <StrictMode>
    <QueryClientProvider client={cliente}>
      <Avisos><App /></Avisos>
    </QueryClientProvider>
  </StrictMode>,
);
