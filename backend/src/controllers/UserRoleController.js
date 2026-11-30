import { asyncHandler } from '../utils/asyncHandler.js';

export class UserRoleController {
  constructor(userRoleService) {
    this.userRoleService = userRoleService;
  }

  listUsers = asyncHandler(async (req, res) => {
    const data = await this.userRoleService.listUsers(req.auth);
    res.status(200).json({ status: 'ok', data });
  });

  createUser = asyncHandler(async (req, res) => {
    const data = await this.userRoleService.createUser(req.auth, req.body || {});
    res.status(201).json({ status: 'ok', data });
  });

  updateUserRole = asyncHandler(async (req, res) => {
    const data = await this.userRoleService.updateUserRole(
      req.auth,
      req.params.uuid,
      req.body || {},
    );
    res.status(200).json({ status: 'ok', data });
  });

  updateUserStatus = asyncHandler(async (req, res) => {
    const data = await this.userRoleService.updateUserStatus(
      req.auth,
      req.params.uuid,
      req.body?.active,
    );
    res.status(200).json({ status: 'ok', data });
  });

  listRoles = asyncHandler(async (req, res) => {
    const data = await this.userRoleService.listRolePolicies(req.auth);
    res.status(200).json({ status: 'ok', data });
  });

  updateRolePermissions = asyncHandler(async (req, res) => {
    const data = await this.userRoleService.updateRolePermissions(
      req.auth,
      req.params.role,
      req.body?.permissions,
    );
    res.status(200).json({ status: 'ok', data });
  });
}
