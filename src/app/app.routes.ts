import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { permissionGuard } from './guards/permission.guard';

export const routes: Routes = [

    { path: '', loadComponent: () => import('./pages/landing/landing').then(m => m.Landing) },

    {
        path: 'dashboard',
        canActivate: [authGuard],
        loadComponent: () => import('./layouts/main-layout/main-layout').then(m => m.MainLayoutComponent),
        children: [
            { path: 'home', loadComponent: () => import('./pages/home/home').then(m => m.Home) },
            { path: 'group', canActivate: [permissionGuard('group:view')], loadComponent: () => import('./pages/group/group').then(m => m.Group) },
            { path: 'profile', canActivate: [permissionGuard('ticket:view')], loadComponent: () => import('./pages/user-profile/user-profile').then(m => m.UserProfile) },
            { path: 'group-management', canActivate: [permissionGuard(['group:create', 'group:edit', 'group:delete', 'group:add'])], loadComponent: () => import('./pages/group-management/group-management').then(m => m.GroupManagement) },
            { path: 'user', canActivate: [permissionGuard('user:view')], loadComponent: () => import('./pages/user/user').then(m => m.User) },
            { path: '', redirectTo: 'home', pathMatch: 'full' }
        ]
    },

    {
        path: 'auth',
        children: [
            { path: 'login', loadComponent: () => import('./pages/auth/login/login').then(m => m.Login) },
            { path: 'register', loadComponent: () => import('./pages/auth/register/register').then(m => m.Register) }
        ]
    },

];
