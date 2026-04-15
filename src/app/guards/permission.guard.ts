import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PermissionService } from '../services/permission.service';
import { AuthService } from '../services/auth.service';

export function permissionGuard(requiredPermission: string | string[]): CanActivateFn {
  return async () => {
    const permissionService = inject(PermissionService);
    const authService = inject(AuthService);
    const router = inject(Router);

    if (!authService.getCurrentUser()) {
      await authService.bootstrapSession();
    }

    permissionService.refreshPermissions();

    const permissions = Array.isArray(requiredPermission)
      ? requiredPermission
      : [requiredPermission];

    if (permissions.some((permission) => permissionService.hasPermission(permission))) {
      return true;
    }

    router.navigate(['/dashboard/home']);
    return false;
  };
}
