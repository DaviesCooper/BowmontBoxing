import { Router } from 'express';
import { z } from 'zod';
import type { AccountService } from '../BusinessLogic/AccountService.js';
import type { UserService } from '../BusinessLogic/UserService.js';
import { requireAccount } from './requireAccount.js';

const idParams = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });
const chosenBody = z.object({ accountIds: z.array(z.int()).min(1).max(10_000) });
const staffBody = z.object({
  changes: z.array(z.object({ accountId: z.int(), isStaff: z.boolean() })).min(1).max(1000),
});

/** What admins do about users. Mounted at /api/users. */
export function userRoutes(users: UserService, accounts: AccountService): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    res.json(await users.list(await requireAccount(accounts, req)));
  });

  // A POST, because the list of people can be longer than an address may be.
  router.post('/export', async (req, res) => {
    const actor = await requireAccount(accounts, req);
    res.json(await users.export(actor, chosenBody.parse(req.body).accountIds));
  });

  router.post('/staff', async (req, res) => {
    const actor = await requireAccount(accounts, req);
    await users.setStaff(actor, staffBody.parse(req.body).changes);
    res.status(204).end();
  });

  router.get('/:id', async (req, res) => {
    const actor = await requireAccount(accounts, req);
    res.json(await users.find(actor, idParams.parse(req.params).id));
  });

  router.post('/delete', async (req, res) => {
    const actor = await requireAccount(accounts, req);
    await users.remove(actor, chosenBody.parse(req.body).accountIds);
    res.status(204).end();
  });

  return router;
}
