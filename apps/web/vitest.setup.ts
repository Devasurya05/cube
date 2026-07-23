import '@testing-library/jest-dom/vitest';

// @react-three/test-renderer drives its own React root outside RTL's
// render(), so React 18 needs this flag told explicitly or every act()
// call (scene/sceneAssertion.test.tsx) warns about the test environment.
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
