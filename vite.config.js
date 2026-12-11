import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
const REQUIRED = ['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_DATABASE_URL', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_STORAGE_BUCKET', 'VITE_FIREBASE_MESSAGING_SENDER_ID', 'VITE_FIREBASE_APP_ID'];
export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_');
    const missing = REQUIRED.filter(k => !String(env[k] || '').trim());
    if (missing.length) {
      throw new Error('BUILD STOPPED — missing Firebase env: ' + missing.join(', ') + '. Copy env.public to .env before building.');
    }
  }
  return {
    plugins: [react()]
  };
});
