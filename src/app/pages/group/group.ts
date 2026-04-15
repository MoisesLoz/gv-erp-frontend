import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { AuthService } from 'app/services/auth.service';
import { PermissionService } from 'app/services/permission.service';
import { TicketService, Ticket } from 'app/services/ticket.service';
import { GroupMember, GroupService } from 'app/services/group.service';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { DialogModule } from 'primeng/dialog';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { DatePickerModule } from 'primeng/datepicker';
import { ToastModule } from 'primeng/toast';
import { MessageService, ConfirmationService } from 'primeng/api';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-group',
  imports: [
    CommonModule,
    FormsModule,
    CardModule,
    ButtonModule,
    TableModule,
    TagModule,
    DialogModule,
    ConfirmDialogModule,
    InputTextModule,
    SelectModule,
    DatePickerModule,
    ToastModule
  ],
  providers: [MessageService, ConfirmationService],
  templateUrl: './group.html',
  styleUrl: './group.css',
})
export class Group implements OnInit, OnDestroy {
  selectedGroup: any = null;
  currentUser: any = null;
  private readonly subscriptions = new Subscription();

  // Datos del grupo
  groupStats: any = null;
  allTickets: Ticket[] = [];
  filteredTickets: Ticket[] = []; // Para la vista Lista con filtros
  recentTickets: Ticket[] = [];

  // Vista activa
  activeTabIndex: number = 0;

  // Tickets por estado (para Kanban)
  pendienteTickets: Ticket[] = [];
  enProgresoTickets: Ticket[] = [];
  hechoTickets: Ticket[] = [];
  bloqueadoTickets: Ticket[] = [];

  // Modal de ticket
  displayTicketModal: boolean = false;
  displayCreateModal: boolean = false;
  displayEditStatusModal: boolean = false;
  displayEditModal: boolean = false;
  selectedTicket: Ticket | null = null;
  editingTicket: Ticket | null = null;
  deletingTicketId: number | null = null;

  // Filtros para la vista Lista
  filtroEstado: string = 'Todos';
  filtroPrioridad: string = 'Todos';
  filtroAsignado: string = '';
  busquedaTexto: string = '';

  // Filtros rápidos
  filtroMisTickets: boolean = false;
  filtroSinAsignar: boolean = false;
  filtroPrioridadAlta: boolean = false;

  // Ordenamiento
  ordenarPor: string = 'id';
  ordenAscendente: boolean = true;

  // Comentarios
  nuevoComentario: string = '';
  isSavingTicket = false;
  isSavingStatus = false;
  isSavingComment = false;
  groupUsers: GroupMember[] = [];
  groupUserOptions: Array<{ label: string; value: string }> = [];

  // Formulario de creación
  newTicket = {
    titulo: '',
    descripcion: '',
    estado: 'Pendiente' as 'Pendiente' | 'En Progreso' | 'Hecho' | 'Bloqueado',
    prioridad: 'Media' as 'Alta' | 'Media' | 'Baja',
    asignadoA: '',
    fechaLimite: null as Date | null
  };

  estadoOptions = [
    { label: 'Pendiente', value: 'Pendiente' },
    { label: 'En Progreso', value: 'En Progreso' },
    { label: 'Hecho', value: 'Hecho' },
    { label: 'Bloqueado', value: 'Bloqueado' }
  ];

  prioridadOptions = [
    { label: 'Alta', value: 'Alta' },
    { label: 'Media', value: 'Media' },
    { label: 'Baja', value: 'Baja' }
  ];

  constructor(
    private readonly authService: AuthService,
    private readonly ticketService: TicketService,
    private readonly groupService: GroupService,
    private readonly router: Router,
    private readonly messageService: MessageService,
    private readonly permissionService: PermissionService,
    private readonly confirmationService: ConfirmationService
  ) { }

  ngOnInit(): void {
    this.currentUser = this.authService.getCurrentUser();
    this.selectedGroup = this.authService.getSelectedGroup();
    this.ticketService.refreshFromApi();

    if (!this.selectedGroup) {
      return;
    }

    if (!this.hasPermission('group:view')) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para ver este grupo'
      });
      this.router.navigate(['/dashboard/home']);
      return;
    }

    this.subscriptions.add(
      this.permissionService.permissionsChanged$.subscribe(() => {
        if (!this.hasPermission('group:view')) {
          this.router.navigate(['/dashboard/home']);
          return;
        }

        void this.loadGroupData();
      })
    );

    void this.loadGroupData();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  async loadGroupData(syncFromApi: boolean = true): Promise<void> {
    if (!this.selectedGroup) return;

    this.groupUsers = await this.groupService.getGroupUsers(this.selectedGroup.id);
    this.groupUserOptions = this.groupUsers.map((user) => ({
      label: `${user.username} (${user.email})`,
      value: user.username
    }));

    const groupId = this.selectedGroup.id;

    // Cargar estadísticas
    this.groupStats = this.ticketService.getGroupStats(groupId);

    // Cargar todos los tickets del grupo
    this.allTickets = this.ticketService.getTicketsByGroup(groupId);

    // Cargar tickets recientes
    this.recentTickets = this.ticketService.getRecentTickets(groupId, 5);

    // Organizar tickets por estado (para Kanban)
    this.pendienteTickets = this.allTickets.filter(t => t.estado === 'Pendiente');
    this.enProgresoTickets = this.allTickets.filter(t => t.estado === 'En Progreso');
    this.hechoTickets = this.allTickets.filter(t => t.estado === 'Hecho');
    this.bloqueadoTickets = this.allTickets.filter(t => t.estado === 'Bloqueado');

    // Aplicar filtros para la vista Lista
    this.aplicarFiltros();

    if (syncFromApi) {
      void this.ticketService.refreshFromApiNow().then(() => {
        this.groupStats = this.ticketService.getGroupStats(groupId);
        this.allTickets = this.ticketService.getTicketsByGroup(groupId);
        this.recentTickets = this.ticketService.getRecentTickets(groupId, 5);
        this.pendienteTickets = this.allTickets.filter(t => t.estado === 'Pendiente');
        this.enProgresoTickets = this.allTickets.filter(t => t.estado === 'En Progreso');
        this.hechoTickets = this.allTickets.filter(t => t.estado === 'Hecho');
        this.bloqueadoTickets = this.allTickets.filter(t => t.estado === 'Bloqueado');
        this.aplicarFiltros();
      });
    }
  }

  // Aplicar filtros a la vista Lista
  aplicarFiltros(): void {
    let tickets = [...this.allTickets];

    // Filtro por estado
    if (this.filtroEstado !== 'Todos') {
      tickets = tickets.filter(t => t.estado === this.filtroEstado);
    }

    // Filtro por prioridad
    if (this.filtroPrioridad !== 'Todos') {
      tickets = tickets.filter(t => t.prioridad === this.filtroPrioridad);
    }

    // Filtro por asignado
    if (this.filtroAsignado.trim()) {
      tickets = tickets.filter(t =>
        t.asignadoA.toLowerCase().includes(this.filtroAsignado.toLowerCase())
      );
    }

    // Búsqueda por texto (título o descripción)
    if (this.busquedaTexto.trim()) {
      const busqueda = this.busquedaTexto.toLowerCase();
      tickets = tickets.filter(t =>
        t.titulo.toLowerCase().includes(busqueda) ||
        t.descripcion.toLowerCase().includes(busqueda)
      );
    }

    // Ordenar
    this.ordenarTickets(tickets);

    this.filteredTickets = tickets;
  }

  // Ordenar tickets
  ordenarTickets(tickets: Ticket[]): void {
    tickets.sort((a, b) => {
      let comparison = 0;

      switch (this.ordenarPor) {
        case 'id':
          comparison = a.id - b.id;
          break;
        case 'titulo':
          comparison = a.titulo.localeCompare(b.titulo);
          break;
        case 'estado':
          comparison = a.estado.localeCompare(b.estado);
          break;
        case 'prioridad': {
          const prioridadOrden = { 'Alta': 3, 'Media': 2, 'Baja': 1 };
          comparison = prioridadOrden[a.prioridad] - prioridadOrden[b.prioridad];
          break;
        }
        case 'fechaCreacion':
          comparison = a.fechaCreacion.getTime() - b.fechaCreacion.getTime();
          break;
        case 'fechaLimite': {
          const aFecha = a.fechaLimite?.getTime() || 0;
          const bFecha = b.fechaLimite?.getTime() || 0;
          comparison = aFecha - bFecha;
          break;
        }
      }

      return this.ordenAscendente ? comparison : -comparison;
    });
  }

  // Cambiar ordenamiento
  cambiarOrden(campo: string): void {
    if (this.ordenarPor === campo) {
      this.ordenAscendente = !this.ordenAscendente;
    } else {
      this.ordenarPor = campo;
      this.ordenAscendente = true;
    }
    this.aplicarFiltros();
  }

  // Métodos para severidad de tags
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

  // Abrir modal de creación
  openCreateTicketModal(): void {
    if (!this.canCreateTicket()) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para crear tickets'
      });
      return;
    }

    this.newTicket = {
      titulo: '',
      descripcion: '',
      estado: 'Pendiente',
      prioridad: 'Media',
      asignadoA: this.groupUsers[0]?.username || this.currentUser?.username || '',
      fechaLimite: null
    };
    this.displayCreateModal = true;
  }

  // Crear ticket
  async createTicket(): Promise<void> {
    if (this.isSavingTicket) return;
    if (!this.canCreateTicket()) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para crear tickets'
      });
      return;
    }

    if (!this.newTicket.titulo.trim()) {
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'El título es obligatorio'
      });
      return;
    }

    const currentUsername = this.currentUser?.username || 'desconocido';
    this.isSavingTicket = true;
    const assignedUser = this.groupUsers.find((u) => u.username === this.newTicket.asignadoA);

    const nuevoTicket = await this.ticketService.createTicketServer({
      titulo: this.newTicket.titulo,
      descripcion: this.newTicket.descripcion,
      estado: this.newTicket.estado,
      prioridad: this.newTicket.prioridad,
      asignadoA: this.newTicket.asignadoA,
      creadoPor: currentUsername,
      groupId: this.selectedGroup!.id,
      fechaLimite: this.newTicket.fechaLimite || undefined,
      assignedToUserId: assignedUser?.id ?? null
    });

    if (!nuevoTicket) {
      this.isSavingTicket = false;
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'No fue posible crear el ticket'
      });
      return;
    }

    await this.loadGroupData(false);

    this.messageService.add({
      severity: 'success',
      summary: 'Éxito',
      detail: `Ticket "${nuevoTicket.titulo}" creado correctamente`
    });

    this.displayCreateModal = false;
    this.isSavingTicket = false;
  }

  // Abrir modal de detalle
  openTicketDetail(ticket: Ticket): void {
    if (!this.canViewTickets()) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para ver tickets'
      });
      return;
    }
    this.selectedTicket = ticket;
    this.displayTicketModal = true;
  }

  // Drag & Drop (placeholder)
  onDragStart(event: DragEvent, ticket: Ticket): void {
    if (!this.puedeEditarEstado(ticket)) {
      event.preventDefault();
      this.messageService.add({
        severity: 'warn',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para mover este ticket'
      });
      return;
    }

    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('ticketId', ticket.id.toString());
    }
  }

  async onDrop(event: DragEvent, newStatus: 'Pendiente' | 'En Progreso' | 'Hecho' | 'Bloqueado'): Promise<void> {
    event.preventDefault();
    const ticketId = event.dataTransfer?.getData('ticketId');

    if (ticketId) {
      const id = Number.parseInt(ticketId);
      const ticket = this.allTickets.find(t => t.id === id);

      if (ticket && ticket.estado !== newStatus) {
        if (!this.puedeEditarEstado(ticket)) {
          this.messageService.add({
            severity: 'error',
            summary: 'Sin permisos',
            detail: 'No tienes permisos para cambiar el estado de este ticket'
          });
          return;
        }

        const oldStatus = ticket.estado;

        const updated = await this.ticketService.updateTicketServer(id, {
          estado: newStatus,
          historial: this.buildHistoryWithEntry(ticket, this.currentUser?.username || 'desconocido', 'Cambió estado')
        });
        if (!updated) {
          this.messageService.add({
            severity: 'error',
            summary: 'Error',
            detail: 'No fue posible actualizar el estado'
          });
          return;
        }

        await this.loadGroupData(false);

        this.messageService.add({
          severity: 'success',
          summary: 'Estado actualizado',
          detail: `"${ticket.titulo}" movido de ${oldStatus} a ${newStatus}`
        });
      }
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  // Abrir modal de editar estado
  openEditStatusModal(ticket: Ticket): void {
    if (!this.puedeEditarEstado(ticket)) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para editar el estado de este ticket'
      });
      return;
    }

    this.editingTicket = { ...ticket }; // Clonar el ticket
    this.displayEditStatusModal = true;
  }

  // Actualizar estado del ticket desde el modal
  async updateTicketStatus(): Promise<void> {
    if (this.isSavingStatus) return;
    if (!this.editingTicket) return;

    if (!this.puedeEditarEstado(this.editingTicket)) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para editar el estado de este ticket'
      });
      this.displayEditStatusModal = false;
      this.editingTicket = null;
      return;
    }

    const ticket = this.allTickets.find(t => t.id === this.editingTicket!.id);
    if (ticket) {
      this.isSavingStatus = true;
      const oldStatus = ticket.estado;

      const updated = await this.ticketService.updateTicketServer(this.editingTicket.id, {
        estado: this.editingTicket.estado,
        historial: this.buildHistoryWithEntry(ticket, this.currentUser?.username || 'desconocido', 'Cambió estado')
      });

      if (!updated) {
        this.isSavingStatus = false;
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: 'No fue posible actualizar el estado'
        });
        return;
      }

      await this.loadGroupData(false);
      this.isSavingStatus = false;

      this.messageService.add({
        severity: 'success',
        summary: 'Estado actualizado',
        detail: `Estado de "${ticket.titulo}" cambiado de ${oldStatus} a ${this.editingTicket.estado}`
      });
    }

    this.displayEditStatusModal = false;
    this.editingTicket = null;
  }

  // Actualizar estadísticas del grupo
  updateGroupStats(): void {
    this.groupStats = {
      total: this.allTickets.length,
      pendiente: this.pendienteTickets.length,
      enProgreso: this.enProgresoTickets.length,
      hecho: this.hechoTickets.length,
      bloqueado: this.bloqueadoTickets.length
    };
  }

  // Abrir modal de edición completo
  openEditTicketModal(ticket: Ticket): void {
    this.selectedTicket = { ...ticket }; // Clonar para edición
    this.displayEditModal = true;
  }

  private getEditPermissions(currentUser: any, ticket: Ticket): { puedeEditarTodo: boolean; puedeEditarEstado: boolean } {
    const tienePermisoEdicion = this.hasPermission('ticket:edit');
    const esCreador = ticket.creadoPor === currentUser.username;
    const estaAsignado = ticket.asignadoA === currentUser.username;

    return {
      puedeEditarTodo: tienePermisoEdicion && esCreador,
      puedeEditarEstado: tienePermisoEdicion && (estaAsignado || esCreador)
    };
  }

  private buildTicketUpdates(originalTicket: Ticket, selectedTicket: Ticket, puedeEditarTodo: boolean): Partial<Ticket> {
    const updates: Partial<Ticket> = {};

    if (puedeEditarTodo) {
      if (selectedTicket.titulo !== originalTicket.titulo) updates.titulo = selectedTicket.titulo;
      if (selectedTicket.descripcion !== originalTicket.descripcion) updates.descripcion = selectedTicket.descripcion;
      if (selectedTicket.prioridad !== originalTicket.prioridad) updates.prioridad = selectedTicket.prioridad;
      if (selectedTicket.asignadoA !== originalTicket.asignadoA) updates.asignadoA = selectedTicket.asignadoA;
      if (selectedTicket.fechaLimite?.getTime() !== originalTicket.fechaLimite?.getTime()) {
        updates.fechaLimite = selectedTicket.fechaLimite;
      }
    }

    if (selectedTicket.estado !== originalTicket.estado) {
      updates.estado = selectedTicket.estado;
    }

    return updates;
  }

  private buildHistoryWithEntry(ticket: Ticket, usuario: string, accion: string): Ticket['historial'] {
    const historial = [...(ticket.historial || [])];
    const nextId = historial.length ? Math.max(...historial.map((entry) => entry.id)) + 1 : 1;
    historial.push({
      id: nextId,
      usuario,
      accion,
      fecha: new Date()
    });
    return historial;
  }

  // Guardar cambios del ticket con historial
  async saveTicketChanges(): Promise<void> {
    if (this.isSavingTicket) return;
    if (!this.selectedTicket) return;

    const currentUser = this.authService.getCurrentUser();
    if (!currentUser) return;

    const { puedeEditarTodo, puedeEditarEstado } = this.getEditPermissions(currentUser, this.selectedTicket);

    if (!puedeEditarEstado) {
      this.messageService.add({
        severity: 'error',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para editar este ticket'
      });
      return;
    }

    const ticketOriginal = this.allTickets.find(t => t.id === this.selectedTicket!.id);

    if (!ticketOriginal) return;

    const updates = this.buildTicketUpdates(ticketOriginal, this.selectedTicket, puedeEditarTodo);

    if (Object.keys(updates).length > 0) {
      this.isSavingTicket = true;

      const assignedUser = this.groupUsers.find((u) => u.username === (updates.asignadoA || this.selectedTicket?.asignadoA));
      const currentHistorial = [...(ticketOriginal.historial || [])];
      const nextHistoryId = currentHistorial.length ? Math.max(...currentHistorial.map((entry) => entry.id)) + 1 : 1;
      currentHistorial.push({
        id: nextHistoryId,
        usuario: currentUser.username || 'desconocido',
        accion: 'Actualizó ticket',
        fecha: new Date()
      });
      const updated = await this.ticketService.updateTicketServer(this.selectedTicket.id, {
        ...updates,
        assignedToUserId: assignedUser?.id ?? null,
        historial: currentHistorial
      });

      if (!updated) {
        this.isSavingTicket = false;
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: 'No fue posible actualizar el ticket'
        });
        return;
      }

      this.messageService.add({
        severity: 'success',
        summary: 'Actualizado',
        detail: 'El ticket ha sido actualizado correctamente'
      });

      await this.loadGroupData(false);
      this.displayEditModal = false;
      this.isSavingTicket = false;
    } else {
      this.messageService.add({
        severity: 'info',
        summary: 'Sin cambios',
        detail: 'No se detectaron cambios en el ticket'
      });
    }
  }

  async agregarComentario(): Promise<void> {
    if (this.isSavingComment) return;
    if (!this.selectedTicket || !this.nuevoComentario.trim()) return;

    const currentUser = this.authService.getCurrentUser();
    if (!currentUser) return;

    this.isSavingComment = true;
    const ticketActualizado = await this.ticketService.addCommentServer(
      this.selectedTicket.id,
      currentUser.username || 'desconocido',
      this.nuevoComentario
    );

    if (ticketActualizado) {
      this.messageService.add({
        severity: 'success',
        summary: 'Comentario agregado',
        detail: 'Tu comentario ha sido agregado al ticket'
      });

      this.selectedTicket = ticketActualizado;
      await this.loadGroupData(false);

      this.nuevoComentario = '';
    }

    this.isSavingComment = false;
  }

  canDeleteTicket(ticket: Ticket): boolean {
    if (!this.hasPermission('ticket:delete')) return false;
    return true;
  }

  deleteTicket(ticket: Ticket): void {
    if (!this.canDeleteTicket(ticket) || this.deletingTicketId === ticket.id) return;

    this.confirmationService.confirm({
      message: `¿Seguro que deseas eliminar el ticket "${ticket.titulo}"?`,
      header: 'Confirmar eliminación',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sí, eliminar',
      rejectLabel: 'Cancelar',
      accept: async () => {
        if (this.deletingTicketId === ticket.id) return;
        this.deletingTicketId = ticket.id;
        this.displayTicketModal = false;
        this.displayEditModal = false;
        this.displayEditStatusModal = false;
        this.selectedTicket = null;
        this.editingTicket = null;

        const removed = await this.ticketService.deleteTicketServer(ticket.id);
        if (!removed) {
          this.deletingTicketId = null;
          this.messageService.add({
            severity: 'error',
            summary: 'Error',
            detail: 'No fue posible eliminar el ticket'
          });
          return;
        }

        this.deletingTicketId = null;
        await this.loadGroupData(false);
        this.messageService.add({
          severity: 'success',
          summary: 'Ticket eliminado',
          detail: 'El ticket fue eliminado correctamente'
        });
      }
    });
  }

  puedeEditarTicket(ticket: Ticket): boolean {
    if (!this.hasPermission('ticket:edit')) return false;

    const currentUser = this.authService.getCurrentUser();
    return currentUser ? ticket.creadoPor === currentUser.username : false;
  }

  puedeEditarEstado(ticket: Ticket): boolean {
    if (!this.hasPermission('ticket:edit')) return false;

    const currentUser = this.authService.getCurrentUser();
    if (!currentUser) return false;
    return ticket.creadoPor === currentUser.username ||
      ticket.asignadoA === currentUser.username;
  }

  hasPermission(permission: string): boolean {
    return this.permissionService.hasPermission(permission, this.selectedGroup?.id);
  }

  canCreateTicket(): boolean {
    return this.hasPermission('ticket:create');
  }

  canViewTickets(): boolean {
    return this.hasPermission('ticket:view');
  }

  // Aplicar filtro rápido
  aplicarFiltroRapido(tipo: string): void {
    const currentUsername = this.currentUser?.username;

    // Resetear todos los filtros rápidos
    this.filtroMisTickets = false;
    this.filtroSinAsignar = false;
    this.filtroPrioridadAlta = false;

    // Limpiar filtros manuales
    this.filtroEstado = 'Todos';
    this.filtroPrioridad = 'Todos';
    this.filtroAsignado = '';
    this.busquedaTexto = '';

    // Aplicar el filtro seleccionado
    switch (tipo) {
      case 'mis-tickets':
        this.filtroMisTickets = true;
        this.filtroAsignado = currentUsername || '';
        break;
      case 'sin-asignar':
        this.filtroSinAsignar = true;
        this.filtroAsignado = '-';
        break;
      case 'prioridad-alta':
        this.filtroPrioridadAlta = true;
        this.filtroPrioridad = 'Alta';
        break;
    }

    this.aplicarFiltros();
  }

  // Limpiar todos los filtros
  limpiarFiltros(): void {
    this.filtroEstado = 'Todos';
    this.filtroPrioridad = 'Todos';
    this.filtroAsignado = '';
    this.busquedaTexto = '';
    this.filtroMisTickets = false;
    this.filtroSinAsignar = false;
    this.filtroPrioridadAlta = false;
    this.aplicarFiltros();
  }
}
