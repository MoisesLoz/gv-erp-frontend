import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { PermissionService } from '../../services/permission.service';
import { TicketService, Ticket } from '../../services/ticket.service';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { GroupService } from '../../services/group.service';

@Component({
  selector: 'app-home',
  imports: [CardModule, ButtonModule, TableModule, TagModule, DialogModule, InputTextModule, FormsModule],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home implements OnInit, OnDestroy {
  currentUser: any = null;
  userGroups: any[] = [];
  selectedGroup: any = null;
  private readonly subscriptions = new Subscription();

  // Tickets del grupo seleccionado
  groupStats: any = null;
  recentTickets: Ticket[] = [];
  myTickets: Ticket[] = [];

  displayCreateGroupModal = false;
  newGroupName = '';
  newGroupCategory = '';
  isCreatingGroup = false;

  constructor(
    private readonly authService: AuthService,
    private readonly ticketService: TicketService,
    private readonly router: Router,
    private readonly permissionService: PermissionService,
    private readonly cdr: ChangeDetectorRef,
    private readonly groupService: GroupService
  ) { }

  ngOnInit(): void {
    this.currentUser = this.authService.getCurrentUser();
    this.userGroups = this.authService.getUserGroups();

    this.subscriptions.add(
      this.permissionService.permissionsChanged$.subscribe(() => {
        this.cdr.detectChanges();
      })
    );

    void this.initializeDashboard();
  }

  private async initializeDashboard(): Promise<void> {
    this.userGroups = await this.authService.loadUserGroups();
    this.ticketService.refreshFromApi();

    if (!this.canViewGroups()) {
      this.userGroups = [];
      this.selectedGroup = null;
      return;
    }

    // Cargar grupo seleccionado si existe
    const selectedGroupId = this.authService.getSelectedGroupId();
    if (selectedGroupId) {
      this.selectedGroup = this.authService.getSelectedGroup();
      this.loadGroupData(selectedGroupId);
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  selectGroup(group: any): void {
    this.selectedGroup = group;
    this.authService.selectGroup(group.id);
    this.loadGroupData(group.id);
    // Navegar al workspace del grupo
    this.router.navigate(['/dashboard/group']);
  }

  async loadGroupData(groupId: number): Promise<void> {
    // Cargar estadísticas del grupo
    this.groupStats = this.ticketService.getGroupStats(groupId);

    // Cargar tickets recientes
    this.recentTickets = this.ticketService.getRecentTickets(groupId, 5);

    // Cargar tickets asignados al usuario actual
    if (this.currentUser?.username) {
      this.myTickets = this.ticketService.getTicketsByUser(groupId, this.currentUser.username);
    }

    void this.ticketService.refreshFromApiNow().then(() => {
      this.groupStats = this.ticketService.getGroupStats(groupId);
      this.recentTickets = this.ticketService.getRecentTickets(groupId, 5);
      if (this.currentUser?.username) {
        this.myTickets = this.ticketService.getTicketsByUser(groupId, this.currentUser.username);
      }
      this.cdr.detectChanges();
    });
  }

  isGroupSelected(group: any): boolean {
    return this.selectedGroup?.id === group.id;
  }

  getStatusSeverity(status: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    switch (status) {
      case 'Hecho': return 'success';
      case 'En Progreso': return 'info';
      case 'Pendiente': return 'warn';
      case 'Bloqueado': return 'danger';
      default: return 'secondary';
    }
  }

  getPrioritySeverity(priority: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    switch (priority) {
      case 'Alta': return 'danger';
      case 'Media': return 'warn';
      case 'Baja': return 'info';
      default: return 'secondary';
    }
  }

  onCreateTicket(): void {
    if (!this.canCreateTicket()) return;
    console.log('Crear nuevo ticket para grupo:', this.selectedGroup?.nombre);
  }

  canCreateTicket(): boolean {
    return this.permissionService.hasPermission('ticket:create', this.selectedGroup?.id);
  }

  canCreateGroup(): boolean {
    return this.permissionService.hasPermission('group:create');
  }

  canViewTickets(): boolean {
    return this.permissionService.hasPermission('ticket:view', this.selectedGroup?.id);
  }

  canViewGroups(): boolean {
    return this.permissionService.hasPermission('group:view', this.selectedGroup?.id);
  }

  openCreateGroupModal(): void {
    if (!this.canCreateGroup()) return;
    this.newGroupName = '';
    this.newGroupCategory = '';
    this.displayCreateGroupModal = true;
  }

  async createGroup(): Promise<void> {
    if (this.isCreatingGroup) return;
    if (!this.canCreateGroup()) return;
    if (!this.newGroupName.trim() || !this.newGroupCategory.trim()) return;
    this.isCreatingGroup = true;

    const created = await this.groupService.createGroup({
      nombre: this.newGroupName.trim(),
      categoria: this.newGroupCategory.trim()
    });

    if (!created) {
      this.isCreatingGroup = false;
      return;
    }

    this.userGroups = await this.authService.loadUserGroups();
    this.displayCreateGroupModal = false;
    this.isCreatingGroup = false;
  }

}