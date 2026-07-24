import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// @react-three/test-renderer drives its own React root outside RTL's
// render(), so React 18 needs this flag told explicitly or every act()
// call (scene/sceneAssertion.test.tsx) warns about the test environment.
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// RTL's automatic per-test cleanup only self-registers when it detects
// global describe/it/afterEach (i.e. Vitest's `test.globals: true`), which
// this project deliberately doesn't set. Registering it once here — this
// setup file runs for every test file — covers both `render()` and
// `renderHook()` (renderHook uses the same internal registry cleanup()
// unmounts), so individual test files no longer need their own
// afterEach(cleanup) or manual renderHook-unmount tracking.
afterEach(() => cleanup());
