import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../models/api-response';
import { AuthUser, GroupSummary, LoginResponse } from '../models/auth.models';

interface StoredAuthState {
    user: AuthUser;
    token: string;
    permissionsByGroup: Record<string, string[]>;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
    private currentUser: AuthUser | null = null;
    private selectedGroupId: number | null = null;
    private permissionsByGroup: Record<string, string[]> = {};
    private userGroups: GroupSummary[] = [];
    private lastSessionSyncAt = 0;
    private lastGroupsSyncAt = 0;
    private bootstrapPromise: Promise<void> | null = null;
    private refreshSessionPromise: Promise<void> | null = null;
    private loadGroupsPromise: Promise<GroupSummary[]> | null = null;
    private refreshTimer: ReturnType<typeof setInterval> | null = null;
    private readonly sessionSyncTtlMs = 5000;
    private readonly groupSyncTtlMs = 10000;
    private readonly sessionChangedSubject = new BehaviorSubject<number>(Date.now());
    readonly sessionChanged$ = this.sessionChangedSubject.asObservable();

    constructor(
        private readonly router: Router,
        private readonly http: HttpClient
    ) {
        this.startSessionRefresh();
    }

    async login(email: string, password: string): Promise<boolean> {
        const response = await firstValueFrom(
            this.http.post<ApiResponse<LoginResponse>>(`${environment.apiGatewayUrl}/auth/login`, {
                email,
                password
            })
        );

        if (response.statusCode !== 200 || !response.data?.token || !response.data?.user) {
            return false;
        }

        this.setAuthState({
            user: response.data.user,
            token: response.data.token,
            permissionsByGroup: response.data.permissionsByGroup || {}
        });

        void this.loadUserGroups();
      return true;
    }

    async register(payload: {
        username: string;
        email: string;
        password: string;
        fullName?: string;
        birthDate?: string;
        address?: string;
        phone?: string;
    }): Promise<boolean> {
        const response = await firstValueFrom(
            this.http.post<ApiResponse<{ id: number; email: string; username: string }>>(
                `${environment.apiGatewayUrl}/auth/register`,
                payload
            )
        );

        return response.statusCode === 201;
  }

  logout(): void {
    this.currentUser = null;
    this.selectedGroupId = null;
      this.permissionsByGroup = {};
      this.userGroups = [];
      this.lastSessionSyncAt = 0;
      this.lastGroupsSyncAt = 0;
      this.bootstrapPromise = null;
      this.refreshSessionPromise = null;
      this.loadGroupsPromise = null;
      localStorage.removeItem('auth_token');
      this.stopSessionRefresh();
      this.sessionChangedSubject.next(Date.now());
    this.router.navigate(['/auth/login']);
  }

    getCurrentUser(): AuthUser | null {
    return this.currentUser;
  }

    getAuthToken(): string | null {
        return localStorage.getItem('auth_token');
    }

  isAuthenticated(): boolean {
        return Boolean(this.getAuthToken());
    }

    async refreshSession(force = false): Promise<void> {
        if (!this.isAuthenticated()) return;

        if (this.refreshSessionPromise) {
            return this.refreshSessionPromise;
        }

        if (!force && this.currentUser && Date.now() - this.lastSessionSyncAt < this.sessionSyncTtlMs) {
            return;
        }

        this.refreshSessionPromise = (async () => {
            const response = await firstValueFrom(
                this.http.get<ApiResponse<LoginResponse['user'] & { permissionsByGroup?: Record<string, string[]> }>>(
                    `${environment.apiGatewayUrl}/users/me`
                )
            );

            if (response.statusCode === 200 && response.data) {
                this.currentUser = {
                    id: response.data.id,
                    username: response.data.username,
                    email: response.data.email,
                    isSuperAdmin: response.data.isSuperAdmin
                };
                this.permissionsByGroup = response.data.permissionsByGroup || {};
                this.lastSessionSyncAt = Date.now();
                this.sessionChangedSubject.next(Date.now());
            }
        })().finally(() => {
            this.refreshSessionPromise = null;
        });

        return this.refreshSessionPromise;
    }

    async bootstrapSession(): Promise<void> {
        if (!this.isAuthenticated()) return;

        if (this.bootstrapPromise) {
            return this.bootstrapPromise;
        }

        this.bootstrapPromise = (async () => {
            try {
                await this.refreshSession();
                await this.loadUserGroups();
            } catch {
                // Si el token ya no sirve, dejamos la sesión local como está hasta que el usuario reautentique.
            } finally {
                this.bootstrapPromise = null;
            }
        })();

        return this.bootstrapPromise;
    }

    async loadUserGroups(force = false): Promise<GroupSummary[]> {
        if (!this.isAuthenticated()) {
            this.userGroups = [];
            return [];
        }

        if (this.loadGroupsPromise) {
            return this.loadGroupsPromise;
        }

        if (!force && this.userGroups.length > 0 && Date.now() - this.lastGroupsSyncAt < this.groupSyncTtlMs) {
            return [...this.userGroups];
        }

        this.loadGroupsPromise = (async () => {
            const response = await firstValueFrom(
                this.http.get<ApiResponse<GroupSummary[]>>(`${environment.apiGatewayUrl}/groups/my`)
            );

            this.userGroups = response.statusCode === 200 && Array.isArray(response.data) ? response.data : [];
            this.lastGroupsSyncAt = Date.now();
            return this.userGroups;
        })().finally(() => {
            this.loadGroupsPromise = null;
        });

        return this.loadGroupsPromise;
    }

    getUserGroups(): GroupSummary[] {
        return [...this.userGroups];
  }

    saveUserGroups(_email: string, groups: GroupSummary[]): void {
        this.userGroups = Array.isArray(groups) ? groups : [];
  }

  selectGroup(groupId: number): void {
      this.selectedGroupId = groupId;
  }

  getSelectedGroupId(): number | null {
    return this.selectedGroupId;
  }

    getSelectedGroup(): GroupSummary | null {
        if (!this.selectedGroupId) {
      return null;
    }

        return this.getUserGroups().find((group) => group.id === this.selectedGroupId) || null;
    }

    getPermissionsByGroup(): Record<string, string[]> {
        return { ...this.permissionsByGroup };
    }

    getPermissionsForGroup(groupId?: number | null): string[] {
        if (groupId) {
            return this.permissionsByGroup[String(groupId)] || [];
        }

        if (this.selectedGroupId) {
            return this.permissionsByGroup[String(this.selectedGroupId)] || [];
        }

        return Array.from(
            new Set(Object.values(this.permissionsByGroup).flatMap((permissions) => permissions || []))
        );
    }

    async reloadGroups(): Promise<void> {
        await this.loadUserGroups(true);
    }

    private setAuthState(state: StoredAuthState): void {
        this.currentUser = state.user;
        this.permissionsByGroup = state.permissionsByGroup || {};
        this.lastSessionSyncAt = Date.now();
        localStorage.setItem('auth_token', state.token);
        this.sessionChangedSubject.next(Date.now());
        this.startSessionRefresh();
    }

    private startSessionRefresh(): void {
        if (this.refreshTimer) {
            return;
        }

        this.refreshTimer = setInterval(() => {
            if (!this.isAuthenticated()) {
                return;
            }

            void this.refreshSession();
        }, 30000);
    }

    private stopSessionRefresh(): void {
        if (this.refreshTimer) {
            clearInterval(this.refreshTimer);
            this.refreshTimer = null;
        }
    }

    private loadFromStorage(): void {
        const token = localStorage.getItem('auth_token');

        if (!token) {
            return;
        }
    }
}