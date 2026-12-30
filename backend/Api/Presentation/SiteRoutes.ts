import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';

/** Serve the built React site, if there is one. In development Vite serves it instead. */
export function siteRoutes(siteDirectory: string): Router {
  const router = Router();
  if (!existsSync(path.join(siteDirectory, 'index.html'))) return router;

  // Vite puts a content hash in every filename under assets/, so cache them for good.
  router.use(
    '/assets',
    express.static(path.join(siteDirectory, 'assets'), {
      immutable: true,
      maxAge: '1y',
      fallthrough: false,
    }),
  );
  router.use(express.static(siteDirectory));

  // React Router handles page URLs in the browser, so they all get index.html.
  router.get('/{*path}', (req, res, next) => {
    if (path.extname(req.path)) return next();
    res.sendFile('index.html', { root: siteDirectory });
  });
  return router;
}
