import { useGamepadInput } from './input/useGamepadInput';
import { useKeyboardInput } from './input/useKeyboardInput';
import { CubeScene } from './scene/CubeScene';
import { SettingsPanel } from './settings/SettingsPanel';
import { SolvedAnnouncer } from './status/SolvedAnnouncer';
import { useCubeStore } from './store/cubeStore';
import { ThemeProvider } from './theme/ThemeContext';
import './App.css';

export function App() {
  const dispatchMove = useCubeStore((s) => s.dispatchMove);
  useKeyboardInput();
  useGamepadInput();

  return (
    <ThemeProvider>
      <div className="app">
        <CubeScene onStickerMove={dispatchMove} />
        <SettingsPanel />
        <SolvedAnnouncer />
      </div>
    </ThemeProvider>
  );
}
