/** True when the browser can open a live camera (needs HTTPS or localhost). */
export const canUseCamera = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
