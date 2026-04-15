import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root'
})
export class PermissionService {
    private readonly permissionsChangedSubject = new BehaviorSubject<number>(0);
    readonly permissionsChanged$ = this.permissionsChangedSubject.asObservable();

    constructor(private readonly authService: AuthService) {
        this.authService.sessionChanged$.subscribe(() => {
            this.permissionsChangedSubject.next(Date.now());
        });
  }

  hasPermission(permission: string, groupId?: number): boolean {
    const currentUser = this.authService.getCurrentUser();
      if (!currentUser) {
          return false;
      }

      const permissions = this.authService.getPermissionsForGroup(groupId);
      if (!permissions.length) return false;

      return permissions.includes(permission);
  }

    refreshPermissionsForGroup(groupId: string): void {
        if (groupId) {
            this.authService.selectGroup(Number(groupId));
        }

        this.permissionsChangedSubject.next(Date.now());
    }

    refreshPermissions(): void {
        this.permissionsChangedSubject.next(Date.now());
  }

    isSuperAdmin(): boolean {
        return this.authService.getCurrentUser()?.isSuperAdmin || false;
  }

    canManageGroup(groupId?: number): boolean {
        return this.hasPermission('group:create', groupId) ||
            this.hasPermission('group:edit', groupId) ||
            this.hasPermission('group:delete', groupId) ||
            this.hasPermission('group:add', groupId);
  }
}
