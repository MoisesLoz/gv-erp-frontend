import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { CardModule } from 'primeng/card';
import { PanelModule } from 'primeng/panel';
import { ToastModule } from 'primeng/toast';
import { MessageService, ConfirmationService } from 'primeng/api';
import { TableModule } from 'primeng/table';
import { DialogModule } from 'primeng/dialog';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MultiSelectModule } from 'primeng/multiselect';
import { TagModule } from 'primeng/tag';
import { AuthService } from '../../services/auth.service';
import { PermissionService } from '../../services/permission.service';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { UserService } from '../../services/user.service';

interface UserPermission {
  name: string;
  label: string;
  description: string;
}

@Component({
  selector: 'app-user',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    InputTextModule,
    ButtonModule,
    MessageModule,
    CardModule,
    PanelModule,
    ToastModule,
    TableModule,
    DialogModule,
    ConfirmDialogModule,
    InputNumberModule,
    MultiSelectModule,
    TagModule
  ],
  providers: [MessageService, ConfirmationService],
  templateUrl: './user.html',
  styleUrl: './user.css',
})
export class User implements OnInit, OnDestroy {
  currentUser: any = null;
  isSuperAdmin = false;
  private readonly subscriptions = new Subscription();

  user = {
    id: null as number | null,
    username: '',
    email: '',
    password: '',
    fullName: '',
    birthDate: '',
    phone: '',
    address: '',
    status: 'Activo',
    permissions: [] as string[]
  };

  users: any[] = [];

  availablePermissions: UserPermission[] = [
    { name: 'user:view', label: 'Ver usuarios', description: 'Puede ver la lista de usuarios' },
    { name: 'user:create', label: 'Crear usuarios', description: 'Puede crear nuevos usuarios' },
    { name: 'user:edit', label: 'Editar usuarios', description: 'Puede editar usuarios existentes' },
    { name: 'user:delete', label: 'Eliminar usuarios', description: 'Puede eliminar usuarios' },
    { name: 'group:view', label: 'Ver grupos', description: 'Puede ver grupos' },
    { name: 'group:create', label: 'Crear grupos', description: 'Puede crear nuevos grupos' },
    { name: 'group:edit', label: 'Editar grupos', description: 'Puede editar grupos' },
    { name: 'group:delete', label: 'Eliminar grupos', description: 'Puede eliminar grupos' },
    { name: 'group:add', label: 'Añadir usuarios a grupos', description: 'Puede añadir usuarios a grupos' },
    { name: 'ticket:view', label: 'Ver tickets', description: 'Puede ver tickets' },
    { name: 'ticket:create', label: 'Crear tickets', description: 'Puede crear tickets' },
    { name: 'ticket:edit', label: 'Editar tickets', description: 'Puede editar tickets' },
    { name: 'ticket:delete', label: 'Eliminar tickets', description: 'Puede eliminar tickets' },
    { name: 'comment:add', label: 'Añadir comentarios', description: 'Puede añadir comentarios' }
  ];

  displayDialog: boolean = false;
  displayPermissionsModal: boolean = false;
  isEditing: boolean = false;
  totalValue: string = '0';
  selectedUserForPermissions: any = null;
  isSavingUser = false;
  isSavingPermissions = false;

  constructor(
    private readonly messageService: MessageService,
    private readonly confirmationService: ConfirmationService,
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly permissionService: PermissionService,
    private readonly cdr: ChangeDetectorRef,
    private readonly userService: UserService
  ) { }

  ngOnInit(): void {
    this.currentUser = this.authService.getCurrentUser();

    if (!this.permissionService.hasPermission('user:view')) {
      this.messageService.add({
        severity: 'error',
        summary: 'Acceso denegado',
        detail: 'No tienes permisos para ver usuarios'
      });
      this.router.navigate(['/dashboard/home']);
      return;
    }

    this.isSuperAdmin = this.permissionService.isSuperAdmin();
    void this.loadUsers();

    this.subscriptions.add(
      this.permissionService.permissionsChanged$.subscribe(() => {
        this.isSuperAdmin = this.permissionService.isSuperAdmin();
        if (!this.permissionService.hasPermission('user:view')) {
          this.router.navigate(['/dashboard/home']);
          return;
        }
        this.cdr.detectChanges();
      })
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  private normalizeDateForInput(value: unknown): string {
    if (!value) return '';

    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
    }

    if (typeof value !== 'string') {
      return '';
    }

    const raw = value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      return raw;
    }

    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      return '';
    }

    return parsed.toISOString().slice(0, 10);
  }

  async loadUsers(): Promise<void> {
    const loaded = await this.userService.getUsers();
    this.users = loaded.map((item) => ({
      ...item,
      birthDate: this.normalizeDateForInput(item.birthDate)
    }));
    this.updateTotalValue();
  }

  canCreateUser(): boolean {
    return this.permissionService.hasPermission('user:create');
  }

  canEditUser(): boolean {
    return this.permissionService.hasPermission('user:edit');
  }

  canDeleteUser(): boolean {
    return this.permissionService.hasPermission('user:delete');
  }

  private async handleUpdateUser(): Promise<void> {
    const index = this.users.findIndex((item) => item.id === this.user.id);
    if (index === -1) {
      return;
    }

    const updated = await this.userService.updateUser(this.user.id!, {
      username: this.user.username,
      email: this.user.email,
      fullName: this.user.fullName,
      birthDate: this.user.birthDate,
      phone: this.user.phone,
      address: this.user.address,
      status: this.user.status,
      permissions: this.user.permissions
    });

    if (!updated) {
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'No se pudo actualizar el usuario'
      });
      return;
    }

    this.users[index] = {
      ...updated,
      birthDate: this.normalizeDateForInput(updated.birthDate)
    };

    this.messageService.add({
      severity: 'success',
      summary: 'Exito',
      detail: 'Usuario actualizado correctamente'
    });
  }

  private async handleCreateUser(): Promise<void> {
    const created = await this.userService.createUser({
      username: this.user.username,
      email: this.user.email,
      password: this.user.password,
      fullName: this.user.fullName,
      birthDate: this.user.birthDate,
      phone: this.user.phone,
      address: this.user.address,
      status: this.user.status,
      permissions: this.user.permissions
    });

    if (!created) {
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'No se pudo crear el usuario'
      });
      return;
    }

    this.users = [...this.users, {
      ...created,
      birthDate: this.normalizeDateForInput(created.birthDate)
    }];

    this.messageService.add({
      severity: 'success',
      summary: 'Exito',
      detail: 'Usuario creado correctamente'
    });
  }

  async onSubmit(form: NgForm): Promise<void> {
    if (this.isSavingUser) return;
    if (!form.valid) {
      return;
    }
    this.isSavingUser = true;

    try {
      if (this.isEditing) {
        if (!this.canEditUser()) {
          this.messageService.add({
            severity: 'error',
            summary: 'Sin permisos',
            detail: 'No tienes permisos para editar usuarios'
          });
          return;
        }

        await this.handleUpdateUser();
      } else {
        if (!this.canCreateUser()) {
          this.messageService.add({
            severity: 'error',
            summary: 'Sin permisos',
            detail: 'No tienes permisos para crear usuarios'
          });
          return;
        }

        await this.handleCreateUser();
      }

      if (this.currentUser?.id === this.user.id) {
        await this.authService.refreshSession();
        this.permissionService.refreshPermissions();
      }

      this.resetForm();
      this.displayDialog = false;
      this.updateTotalValue();
      this.isSavingUser = false;
    } catch (error) {
      this.isSavingUser = false;
      console.error('Error al guardar usuario', error);
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'Error al guardar el usuario'
      });
    }
  }

  editUser(user: any) {
    if (!this.canEditUser()) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para editar usuarios'
      });
      return;
    }
    this.user = {
      ...user,
      birthDate: this.normalizeDateForInput(user.birthDate),
      permissions: [...(user.permissions || [])]
    };
    this.isEditing = true;
    this.displayDialog = true;
  }

  deleteUser(user: any): void {
    if (!this.canDeleteUser()) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para eliminar usuarios'
      });
      return;
    }
    if (user.username === 'admin') {
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'No se puede eliminar al SuperAdmin principal'
      });
      return;
    }

    this.confirmationService.confirm({
      message: '¿Está seguro de que desea eliminar este usuario?',
      header: 'Confirmación',
      icon: 'pi pi-exclamation-triangle',
      accept: async () => {
        try {
          await this.userService.deleteUser(user.id);
          this.users = this.users.filter((item) => item.id !== user.id);
          this.messageService.add({
            severity: 'success',
            summary: 'Éxito',
            detail: 'Usuario eliminado correctamente'
          });
          this.updateTotalValue();
        } catch (error) {
          console.error('Error al eliminar usuario', error);
          this.messageService.add({
            severity: 'error',
            summary: 'Error',
            detail: 'Error al eliminar el usuario'
          });
        }
      }
    });
  }

  openPermissionsModal(user: any) {
    if (!this.canEditUser()) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para gestionar permisos'
      });
      return;
    }
    this.selectedUserForPermissions = { ...user, permissions: [...(user.permissions || [])] };
    this.displayPermissionsModal = true;
  }

  async savePermissions() {
    if (this.isSavingPermissions) return;
    if (!this.selectedUserForPermissions) return;
    this.isSavingPermissions = true;

    const index = this.users.findIndex(u => u.id === this.selectedUserForPermissions.id);
    if (index !== -1) {
      const updated = await this.userService.updateUser(this.selectedUserForPermissions.id, {
        permissions: [...this.selectedUserForPermissions.permissions]
      });

      if (!updated) {
        this.isSavingPermissions = false;
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: 'No se pudieron guardar los permisos'
        });
        return;
      }

      this.users[index] = {
        ...updated,
        birthDate: this.normalizeDateForInput(updated.birthDate)
      };

      if (this.currentUser?.id === this.selectedUserForPermissions.id) {
        await this.authService.refreshSession();
        this.permissionService.refreshPermissions();
      }

      this.messageService.add({
        severity: 'success',
        summary: 'Permisos actualizados',
        detail: 'Los permisos del usuario han sido actualizados'
      });
      this.displayPermissionsModal = false;
      this.isSavingPermissions = false;
    }
  }

  showCreateDialog() {
    this.resetForm();
    this.isEditing = false;
    this.displayDialog = true;
  }

  resetForm() {
    this.user = {
      id: null,
      username: '',
      email: '',
      password: '',
      fullName: '',
      birthDate: '',
      phone: '',
      address: '',
      status: 'Activo',
      permissions: []
    };
  }

  updateTotalValue() {
    this.totalValue = this.users.length.toString();
  }

  getPermissionCount(user: any): number {
    return (user.permissions || []).length;
  }

  togglePermission(event: any, permissionName: string): void {
    if (!this.selectedUserForPermissions) return;

    const checked = event.target.checked;
    if (checked) {
      if (!this.selectedUserForPermissions.permissions.includes(permissionName)) {
        this.selectedUserForPermissions.permissions.push(permissionName);
      }
    } else {
      this.selectedUserForPermissions.permissions = this.selectedUserForPermissions.permissions.filter(
        (p: string) => p !== permissionName
      );
    }
  }
}
