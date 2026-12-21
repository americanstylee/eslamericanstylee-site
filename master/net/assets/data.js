// Picks the backend: real Supabase on the live domain once keys are set, sample data everywhere else.
import { isLive } from './config.js';

export const api = isLive()
  ? (await import('./store-live.js')).createLive()
  : (await import('./store-demo.js')).createDemo();

export function errMsg(e) {
  return (e && (e.userMessage || e.message)) || 'Something went wrong. Please try again.';
}
