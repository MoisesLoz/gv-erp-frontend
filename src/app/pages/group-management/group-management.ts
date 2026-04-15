import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CardModule } from 'primeng/card';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageService, ConfirmationService } from 'primeng/api';
import { AuthService } from '../../services/auth.service';
import { PermissionService } from '../../services/permission.service';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { GroupService } from '../../services/group.service';

interface GroupUser {
  id: number;
  email: string;
  username: string;
  role: string;
  permissions: string[];
}

interface GroupConfig {
  id: number;
  nombre: string;
  categoria: string;
  usuarios: GroupUser[];
}

@Component({
  selector: 'app-group-management',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    CardModule,
    TableModule,
    ButtonModule,
    DialogModule,
    ConfirmDialogModule,
    InputTextModule,
    SelectModule,
    ToastModule
  ],
  providers: [MessageService, ConfirmationService],
  templateUrl: './group-management.html',
  styleUrl: './group-management.css'
})
export class GroupManagement implements OnInit, OnDestroy {
  currentUser: any = null;
  selectedGroup: any = null;
  groupConfig: GroupConfig | null = null;
  private readonly subscriptions = new Subscription();
  
  displayAddUserModal = false;
  displayEditGroupModal = false;
  
  newUserEmail = '';
  availableUserOptions: Array<{ label: string; value: string }> = [];
  isAddingUser = false;
  isSavingGroup = false;
  isDeletingGroup = false;
  removingUserIds = new Set<number>();
  editedGroupName = '';
  editedGroupCategory = '';

  // Permisos disponibles
  availablePermissions = [
    'group:view',
    'group:edit',
    'group:add',
    'group:delete',
    'ticket:view',
    'ticket:create',
    'ticket:edit',
    'ticket:delete',
    'comment:add'
  ];

  constructor(
    private readonly authService: AuthService,
    private readonly messageService: MessageService,
    private readonly confirmationService: ConfirmationService,
    private readonly router: Router,
    private readonly permissionService: PermissionService,
    private readonly cdr: ChangeDetectorRef,
    private readonly groupService: GroupService
  ) {}

  ngOnInit(): void {
    this.currentUser = this.authService.getCurrentUser();
    this.selectedGroup = this.authService.getSelectedGroup();

    this.subscriptions.add(
      this.permissionService.permissionsChanged$.subscribe(() => {
        if (!this.canManageGroup()) {
          this.router.navigate(['/dashboard/home']);
          return;
        }

        this.cdr.detectChanges();
      })
    );

    if (!this.currentUser) {
      this.router.navigate(['/dashboard/home']);
      return;
    }

    if (!this.selectedGroup) {
      return;
    }

    if (!this.canManageGroup()) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para gestionar el grupo'
      });
      this.router.navigate(['/dashboard/home']);
      return;
    }

    void this.loadGroupConfig();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  async loadGroupConfig(): Promise<void> {
    if (!this.selectedGroup) return;

    const [users, available] = await Promise.all([
      this.groupService.getGroupUsers(this.selectedGroup.id),
      this.groupService.getAvailableUsers(this.selectedGroup.id)
    ]);

    this.groupConfig = {
      id: this.selectedGroup.id,
      nombre: this.selectedGroup.nombre,
      categoria: this.selectedGroup.categoria,
      usuarios: users.map((user) => ({
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.isSuperAdmin ? 'SuperAdmin' : 'Member',
        permissions: []
      }))
    };

    if (this.groupConfig) {
      this.editedGroupName = this.groupConfig.nombre;
      this.editedGroupCategory = this.groupConfig.categoria;
      this.availableUserOptions = available.map((item) => ({
        label: `${item.username} (${item.email})`,
        value: item.email
      }));
    }

  }

  saveGroupConfig(): void {
    this.permissionService.refreshPermissions();
  }

  canManageGroup(): boolean {
    return this.permissionService.canManageGroup(this.selectedGroup?.id);
  }

  canEditGroup(): boolean {
    return this.permissionService.hasPermission('group:edit', this.selectedGroup?.id);
  }

  canAddUser(): boolean {
    return this.permissionService.hasPermission('group:add', this.selectedGroup?.id);
  }

  canDeleteUser(): boolean {
    return this.permissionService.hasPermission('group:delete', this.selectedGroup?.id);
  }

  canDeleteGroup(): boolean {
    return this.permissionService.hasPermission('group:delete', this.selectedGroup?.id);
  }

  hasPermission(permission: string): boolean {
    return this.permissionService.hasPermission(permission, this.selectedGroup?.id);
  }

  openAddUserModal(): void {
    if (!this.hasPermission('group:add')) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para añadir usuarios al grupo'
      });
      return;
    }
    this.newUserEmail = '';
    if (this.groupConfig && this.availableUserOptions.length === 0) {
      void this.groupService.getAvailableUsers(this.groupConfig.id).then((available) => {
        this.availableUserOptions = available.map((item) => ({
          label: `${item.username} (${item.email})`,
          value: item.email
        }));
      });
    }
    this.displayAddUserModal = true;
  }

  async addUserToGroup(): Promise<void> {
    if (this.isAddingUser) return;
    if (!this.groupConfig || !this.newUserEmail.trim()) return;
    this.isAddingUser = true;

    // Verificar si el usuario ya está en el grupo
    const userExists = this.groupConfig.usuarios.some(
      u => u.email === this.newUserEmail
    );

    if (userExists) {
      this.isAddingUser = false;
      this.messageService.add({
        severity: 'warn',
        summary: 'Usuario existente',
        detail: 'Este usuario ya pertenece al grupo'
      });
      return;
    }

    const added = await this.groupService.addUserToGroup(this.groupConfig.id, this.newUserEmail);
    if (!added) {
      this.isAddingUser = false;
      this.messageService.add({
        severity: 'error',
        summary: 'No encontrado',
        detail: 'No existe un usuario con ese email'
      });
      return;
    }

    this.groupConfig.usuarios.push({
      id: added.id,
      email: added.email,
      username: added.username,
      role: added.isSuperAdmin ? 'SuperAdmin' : 'Member',
      permissions: []
    });

    this.saveGroupConfig();
    this.availableUserOptions = this.availableUserOptions.filter((item) => item.value !== added.email);

    this.messageService.add({
      severity: 'success',
      summary: 'Usuario añadido',
      detail: `${this.newUserEmail} ha sido añadido al grupo`
    });

    this.displayAddUserModal = false;
    this.isAddingUser = false;
    void this.authService.reloadGroups();
  }

  removeUserFromGroup(userEmail: string): void {
    if (!this.groupConfig) return;

    if (!this.hasPermission('group:delete')) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para eliminar usuarios del grupo'
      });
      return;
    }

    // No permitir eliminar al último admin
    const admins = this.groupConfig.usuarios.filter(u => u.role === 'Admin');
    const userToRemove = this.groupConfig.usuarios.find(u => u.email === userEmail);
    if (!userToRemove || this.removingUserIds.has(userToRemove.id)) return;

    if (admins.length === 1 && userToRemove?.role === 'Admin') {
      this.messageService.add({
        severity: 'error',
        summary: 'No se puede eliminar',
        detail: 'No puedes eliminar al último administrador del grupo'
      });
      return;
    }

    this.confirmationService.confirm({
      message: `¿Seguro que deseas eliminar a ${userToRemove?.username || userEmail} del grupo?`,
      header: 'Confirmar eliminación',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sí, eliminar',
      rejectLabel: 'Cancelar',
      accept: async () => {
        if (!userToRemove || this.removingUserIds.has(userToRemove.id)) return;
        this.removingUserIds.add(userToRemove.id);

        const removed = await this.groupService.removeUserFromGroup(this.groupConfig!.id, userToRemove.id);
        if (!removed) {
          this.removingUserIds.delete(userToRemove.id);
          this.messageService.add({
            severity: 'error',
            summary: 'Error',
            detail: 'No fue posible eliminar al usuario del grupo'
          });
          return;
        }

        this.groupConfig!.usuarios = this.groupConfig!.usuarios.filter((u) => u.email !== userEmail);
        this.removingUserIds.delete(userToRemove.id);
        this.saveGroupConfig();
        void this.authService.reloadGroups();

        this.messageService.add({
          severity: 'success',
          summary: 'Usuario eliminado',
          detail: 'El usuario ha sido eliminado del grupo'
        });
      }
    });
  }

  isRemovingUser(userId: number): boolean {
    return this.removingUserIds.has(userId);
  }

  openEditGroupModal(): void {
    if (!this.hasPermission('group:edit')) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para editar la configuración del grupo'
      });
      return;
    }
    this.displayEditGroupModal = true;
  }

  async saveGroupSettings(): Promise<void> {
    if (this.isSavingGroup) return;
    if (!this.groupConfig) return;
    this.isSavingGroup = true;

    const updated = await this.groupService.updateGroup(this.groupConfig.id, {
      nombre: this.editedGroupName,
      categoria: this.editedGroupCategory
    });

    if (!updated) {
      this.isSavingGroup = false;
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'No fue posible guardar la configuracion del grupo'
      });
      return;
    }

    this.groupConfig.nombre = updated.nombre;
    this.groupConfig.categoria = updated.categoria;
    this.selectedGroup.nombre = updated.nombre;
    this.selectedGroup.categoria = updated.categoria;
    await this.authService.reloadGroups();
    this.saveGroupConfig();

    this.messageService.add({
      severity: 'success',
      summary: 'Configuración guardada',
      detail: 'Los cambios han sido guardados correctamente'
    });

    this.displayEditGroupModal = false;
    this.isSavingGroup = false;
    void this.authService.reloadGroups();
  }

  deleteGroup(): void {
    if (!this.groupConfig || !this.canDeleteGroup()) {
      return;
    }

    if (this.isDeletingGroup) return;

    this.confirmationService.confirm({
      message: `¿Seguro que deseas eliminar el grupo ${this.groupConfig.nombre}?`,
      header: 'Confirmar eliminación',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sí, eliminar',
      rejectLabel: 'Cancelar',
      accept: async () => {
        if (this.isDeletingGroup) return;
        this.isDeletingGroup = true;

        const removed = await this.groupService.deleteGroup(this.groupConfig!.id);
        if (!removed) {
          this.isDeletingGroup = false;
          this.messageService.add({
            severity: 'error',
            summary: 'Error',
            detail: 'No fue posible eliminar el grupo'
          });
          return;
        }

        this.isDeletingGroup = false;
        this.messageService.add({
          severity: 'success',
          summary: 'Grupo eliminado',
          detail: 'El grupo fue eliminado correctamente'
        });
        void this.authService.reloadGroups();
        this.router.navigate(['/dashboard/home']);
      }
    });
  }

  getPermissionLabel(permission: string): string {
    const labels: { [key: string]: string } = {
      'group:view': 'Ver grupo',
      'group:edit': 'Editar grupo',
      'group:add': 'Añadir usuarios',
      'group:delete': 'Eliminar usuarios',
      'ticket:create': 'Crear tickets',
      'ticket:edit': 'Editar tickets',
      'ticket:delete': 'Eliminar tickets',
      'comment:add': 'Añadir comentarios'
    };
    return labels[permission] || permission;
  }
}
