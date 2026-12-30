import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Send 127.0.0.1 to localhost, as the backend does for its own pages. Cookies belong
 * to one of them, and Google and Microsoft return to localhost, so a sign-in that
 * starts at 127.0.0.1 cannot finish.
 */
const useLocalhost: Plugin = {
  name: 'use-localhost',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const port = /^(?:127\.0\.0\.1|\[::1\])(:\d+)?$/.exec(req.headers.host ?? '');
      if (!port) return next();
      res.writeHead(302, { Location: `http://localhost${port[1] ?? ''}${req.url}` }).end();
    });
  },
};

export default defineConfig({
  plugins: [react(), useLocalhost],
  // .env files live at the repo root, shared with the backend
  envDir: '..',
  server: {
    // Keep the browser's own Host header, so the backend's log shows the real address.
    proxy: { '/api': { target: 'http://localhost:3000', changeOrigin: false } },
  },
});
