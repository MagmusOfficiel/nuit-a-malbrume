import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import '@fontsource/cinzel/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '../../../docs/design/tokens.css';
import './styles.css';
import { App } from './App.jsx';

createRoot(document.getElementById('root')).render(<App native={Capacitor.isNativePlatform()} />);
