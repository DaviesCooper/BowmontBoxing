import { Router } from 'express';

/**
 * Deliberately doesn't touch the database: regular health pings would stop the
 * free Azure SQL database from pausing and use up its monthly allowance.
 */
export function healthRoutes(): Router {
  const router = Router();
  router.get('/', (_req, res) => {
    res.json({ status: 'ok' });
  });
  return router;
}
