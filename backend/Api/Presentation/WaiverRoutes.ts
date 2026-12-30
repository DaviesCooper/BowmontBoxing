import { Router } from 'express';
import { z } from 'zod';
import type { AccountService } from '../BusinessLogic/AccountService.js';
import type { WaiverService } from '../BusinessLogic/WaiverService.js';
import { requireAccount } from './requireAccount.js';

const idParams = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });
const chosenBody = z.object({ accountIds: z.array(z.int()).min(1).max(10_000) });

/** Signed waivers as files. Mounted at /api/waivers. */
export function waiverRoutes(waivers: WaiverService, accounts: AccountService): Router {
  const router = Router();

  router.get('/:id', async (req, res) => {
    const actor = await requireAccount(accounts, req);
    const { name, content } = await waivers.download(actor, idParams.parse(req.params).id);
    res.attachment(name).type('application/pdf').send(content);
  });

  router.post('/zip', async (req, res) => {
    const actor = await requireAccount(accounts, req);
    const { count, content } = await waivers.zip(actor, chosenBody.parse(req.body).accountIds);
    res.set('X-File-Count', String(count));
    res.attachment('waivers.zip').type('application/zip').send(content);
  });

  return router;
}
