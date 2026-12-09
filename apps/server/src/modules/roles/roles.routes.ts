import { createRoleInput, reorderRolesInput, updateRoleInput } from '@discordia/shared';
import { Router } from 'express';
import { currentUserId } from '../../http/requireAuth';
import { parse } from '../../http/validate';
import type { RolesService } from './roles.service';

/** Montado na raiz, depois do requireAuth de `/servers`. */
export function rolesRoutes(roles: RolesService): Router {
  const router = Router();

  router.get('/servers/:serverId/roles', async (req, res) => {
    res.json(await roles.list(currentUserId(req), req.params.serverId));
  });

  router.post('/servers/:serverId/roles', async (req, res) => {
    const input = parse(createRoleInput, req.body);
    res.status(201).json(await roles.create(currentUserId(req), req.params.serverId, input));
  });

  // Antes das rotas com `:roleId`, para `order` nunca ser lido como id.
  router.put('/servers/:serverId/roles/order', async (req, res) => {
    const input = parse(reorderRolesInput, req.body);
    res.json(await roles.reorder(currentUserId(req), req.params.serverId, input));
  });

  router.patch('/servers/:serverId/roles/:roleId', async (req, res) => {
    const input = parse(updateRoleInput, req.body);
    res.json(await roles.update(currentUserId(req), req.params.serverId, req.params.roleId, input));
  });

  router.delete('/servers/:serverId/roles/:roleId', async (req, res) => {
    await roles.remove(currentUserId(req), req.params.serverId, req.params.roleId);
    res.status(204).end();
  });

  const assignmentPath = '/servers/:serverId/members/:userId/roles/:roleId';

  router.put(assignmentPath, async (req, res) => {
    const { serverId, userId, roleId } = req.params;
    res.json(await roles.assign(currentUserId(req), serverId, userId, roleId));
  });

  router.delete(assignmentPath, async (req, res) => {
    const { serverId, userId, roleId } = req.params;
    res.json(await roles.unassign(currentUserId(req), serverId, userId, roleId));
  });

  return router;
}
