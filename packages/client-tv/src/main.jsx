import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import '@fontsource/cinzel/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/special-elite/400.css';
import '../../../docs/design/tokens.css';
import './styles.css';
import './game/game.css';
import '../../ui-commun/src/commun.css';
import '../../ui-commun/src/loups.css';
import '../../ui-commun/src/manoir.css';
import './game/menu.css';
import { App } from './App.jsx';

createRoot(document.getElementById('root')).render(<App native={Capacitor.isNativePlatform()} />);
