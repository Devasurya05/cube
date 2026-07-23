import { DevPanel } from './devpanel/DevPanel';
import { CubeScene } from './scene/CubeScene';
import { ThemeProvider } from './theme/ThemeContext';
import './App.css';

export function App() {
  return (
    <ThemeProvider>
      <div className="app">
        <CubeScene />
        <DevPanel />
      </div>
    </ThemeProvider>
  );
}
