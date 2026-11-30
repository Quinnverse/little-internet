/**
 * Switches for the hand-worker experiment. Both live in localStorage on this device; neither is ever sent anywhere.
 *   li-hand-worker = 1   run hand inference in a Worker (default: off, the stable main-thread path)
 *   li-hand-lowpower = 1 never look at the camera faster than about 8 times a second (only the worker path honours it)
 */
const read = (key: string): boolean => {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}
let workerBroken = false

export const handWorkerRequested = (): boolean => read('li-hand-worker')
/** Requested, supported by this browser, and not already found broken in this page. */
export const handWorkerEnabled = (): boolean =>
  handWorkerRequested() &&
  // Only in a production build: the dev server hands out the worker as a module, and MediaPipe's wasm loader needs
  // `importScripts`, which a module worker does not have. Rather than start a worker that cannot work, dev runs the
  // main-thread tracker; the worker path is verified against a real build (scripts/gesture-lab.mjs).
  import.meta.env.PROD &&
  !workerBroken &&
  typeof Worker !== 'undefined' &&
  typeof createImageBitmap === 'function'
/** After a crash or timeout the page stays on the main-thread path until it is reloaded. */
export const markHandWorkerBroken = (): void => void (workerBroken = true)
export const handLowPower = (): boolean => read('li-hand-lowpower')
export const setHandLowPower = (on: boolean): void => {
  try {
    if (on) localStorage.setItem('li-hand-lowpower', '1')
    else localStorage.removeItem('li-hand-lowpower')
  } catch {
    /* private mode: the setting lasts only until reload, which is fine */
  }
}
