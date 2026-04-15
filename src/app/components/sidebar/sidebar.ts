import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { PermissionService } from '../../services/permission.service';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
})
export class Sidebar implements OnInit, OnDestroy {
  currentUser: any = null;
  isSuperAdmin = false;
  private readonly subscriptions = new Subscription();

  constructor(
    private readonly authService: AuthService,
    private readonly permissionService: PermissionService,
    private readonly cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.currentUser = this.authService.getCurrentUser();
    this.isSuperAdmin = this.permissionService.isSuperAdmin();
    this.subscriptions.add(
      this.permissionService.permissionsChanged$.subscribe(() => {
        this.isSuperAdmin = this.permissionService.isSuperAdmin();
        this.cdr.detectChanges();
      })
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  get canViewGroups(): boolean {
    return this.permissionService.hasPermission('group:view');
  }

  get canManageGroup(): boolean {
    return this.permissionService.canManageGroup();
  }

  get canViewUsers(): boolean {
    return this.permissionService.hasPermission('user:view');
  }

  logout(): void {
    this.authService.logout();
  }
}

