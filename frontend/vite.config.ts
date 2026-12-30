import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // .env files live at the repo root, shared with the backend
  envDir: '..',
});
