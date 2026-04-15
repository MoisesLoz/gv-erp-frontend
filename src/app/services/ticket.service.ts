import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../models/api-response';

export interface Comentario {
  id: number;
  usuario: string;
  texto: string;
  fecha: Date;
}

export interface HistorialEntry {
  id: number;
  usuario: string;
  accion: string;
  campo?: string;
  valorAnterior?: string;
  valorNuevo?: string;
  fecha: Date;
}

export interface Ticket {
  id: number;
  titulo: string;
  descripcion: string;
  estado: 'Pendiente' | 'En Progreso' | 'Hecho' | 'Bloqueado';
  prioridad: 'Alta' | 'Media' | 'Baja';
  asignadoA: string;
  creadoPor: string;
  groupId: number;
  fechaCreacion: Date;
  fechaLimite?: Date;
  comentarios: Comentario[];
  historial: HistorialEntry[];
}

@Injectable({
  providedIn: 'root'
})
export class TicketService {
  private readonly apiBaseUrl = `${environment.apiGatewayUrl}/tickets`;

  private tickets: Ticket[] = [];
  private lastSyncAt = 0;
  private syncPromise: Promise<void> | null = null;
  private readonly syncCacheTtlMs = 5000;

  constructor(private readonly http: HttpClient) {
    this.loadTickets();
  }

  /**
   * Inicializar cache en memoria (la fuente de verdad es la API)
   */
  private loadTickets(): void {
    this.tickets = [];
  }

  /**
   * Mantener hook de persistencia para futuras optimizaciones de cache
   */
  private saveTickets(): void {
    // Intencionalmente vacio: la persistencia oficial es en la base de datos.
  }

  private normalizeApiTicket(ticket: any): Ticket {
    return {
      id: Number(ticket.id),
      titulo: String(ticket.titulo || ticket.title || ''),
      descripcion: String(ticket.descripcion || ''),
      estado: (ticket.estado || ticket.status || 'Pendiente') as Ticket['estado'],
      prioridad: (ticket.prioridad || 'Media') as Ticket['prioridad'],
      asignadoA: String(ticket.asignadoA || ''),
      creadoPor: String(ticket.creadoPor || ''),
      groupId: Number(ticket.groupId),
      fechaCreacion: new Date(ticket.fechaCreacion || Date.now()),
      fechaLimite: ticket.fechaLimite ? new Date(ticket.fechaLimite) : undefined,
      comentarios: Array.isArray(ticket.comentarios)
        ? ticket.comentarios.map((comentario: any) => ({
          id: Number(comentario.id),
          usuario: String(comentario.usuario || ''),
          texto: String(comentario.texto || ''),
          fecha: new Date(comentario.fecha || Date.now())
        }))
        : [],
      historial: Array.isArray(ticket.historial)
        ? ticket.historial.map((entry: any) => ({
          id: Number(entry.id),
          usuario: String(entry.usuario || ''),
          accion: String(entry.accion || ''),
          campo: entry.campo,
          valorAnterior: entry.valorAnterior,
          valorNuevo: entry.valorNuevo,
          fecha: new Date(entry.fecha || Date.now())
        }))
        : []
    };
  }

  private async syncTicketsFromApi(force = false): Promise<void> {
    if (this.syncPromise) {
      return this.syncPromise;
    }

    if (!force && this.tickets.length > 0 && Date.now() - this.lastSyncAt < this.syncCacheTtlMs) {
      return;
    }

    this.syncPromise = (async () => {
      try {
        const response = await firstValueFrom(this.http.get<ApiResponse<any[]>>(this.apiBaseUrl));
        if (response.statusCode === 200 && Array.isArray(response.data)) {
          this.tickets = response.data.map((ticket) => this.normalizeApiTicket(ticket));
          this.lastSyncAt = Date.now();
          this.saveTickets();
        }
      } catch (error) {
        console.warn('No se pudieron sincronizar tickets desde el gateway:', error);
      }
    })().finally(() => {
      this.syncPromise = null;
    });

    return this.syncPromise;
  }

  refreshFromApi(): void {
    void this.syncTicketsFromApi();
  }

  async refreshFromApiNow(): Promise<void> {
    await this.syncTicketsFromApi();
  }

  private upsertTicketInMemory(ticket: Ticket): void {
    const index = this.tickets.findIndex((item) => item.id === ticket.id);
    if (index === -1) {
      this.tickets.push(ticket);
      return;
    }

    this.tickets[index] = ticket;
  }

  async createTicketServer(payload: {
    titulo: string;
    descripcion: string;
    estado: Ticket['estado'];
    prioridad: Ticket['prioridad'];
    asignadoA: string;
    creadoPor: string;
    groupId: number;
    fechaLimite?: Date;
    assignedToUserId?: number | null;
  }): Promise<Ticket | null> {
    try {
      const response = await firstValueFrom(
        this.http.post<ApiResponse<any>>(this.apiBaseUrl, {
          titulo: payload.titulo,
          descripcion: payload.descripcion,
          estado: payload.estado,
          prioridad: payload.prioridad,
          asignadoA: payload.asignadoA,
          creadoPor: payload.creadoPor,
          groupId: payload.groupId,
          fechaLimite: payload.fechaLimite ? payload.fechaLimite.toISOString() : null,
          assignedToUserId: payload.assignedToUserId ?? null
        })
      );

      if (response.statusCode !== 201 || !response.data) {
        return null;
      }

      const created = this.normalizeApiTicket(response.data);
      this.upsertTicketInMemory(created);
      return created;
    } catch (error) {
      console.warn('No se pudo crear el ticket en el gateway:', error);
      return null;
    }
  }

  async updateTicketServer(
    ticketId: number,
    updates: Partial<Ticket> & { assignedToUserId?: number | null }
  ): Promise<Ticket | null> {
    try {
      const response = await firstValueFrom(
        this.http.patch<ApiResponse<any>>(`${this.apiBaseUrl}/${ticketId}`, {
          ...updates,
          fechaLimite: updates.fechaLimite ? updates.fechaLimite.toISOString() : updates.fechaLimite
        })
      );

      if (response.statusCode !== 200 || !response.data) {
        return null;
      }

      const updated = this.normalizeApiTicket(response.data);
      this.upsertTicketInMemory(updated);
      return updated;
    } catch (error) {
      console.warn('No se pudo actualizar el ticket en el gateway:', error);
      return null;
    }
  }

  async deleteTicketServer(ticketId: number): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.http.delete<ApiResponse<{ removed: boolean }>>(`${this.apiBaseUrl}/${ticketId}`)
      );

      if (response.statusCode !== 200) {
        return false;
      }

      this.tickets = this.tickets.filter((ticket) => ticket.id !== ticketId);
      return true;
    } catch (error) {
      console.warn('No se pudo eliminar el ticket en el gateway:', error);
      return false;
    }
  }

  async addCommentServer(ticketId: number, usuario: string, texto: string): Promise<Ticket | null> {
    try {
      const response = await firstValueFrom(
        this.http.post<ApiResponse<any>>(`${this.apiBaseUrl}/${ticketId}/comments`, {
          usuario,
          texto
        })
      );

      if (response.statusCode !== 201 || !response.data) {
        return null;
      }

      const updated = this.normalizeApiTicket(response.data);
      this.upsertTicketInMemory(updated);
      return updated;
    } catch (error) {
      console.warn('No se pudo agregar comentario en el gateway:', error);
      return null;
    }
  }

  private async pushTicketToApi(ticket: Ticket): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post<ApiResponse<any>>(this.apiBaseUrl, {
          titulo: ticket.titulo,
          descripcion: ticket.descripcion,
          estado: ticket.estado,
          prioridad: ticket.prioridad,
          asignadoA: ticket.asignadoA,
          creadoPor: ticket.creadoPor,
          groupId: ticket.groupId,
          fechaLimite: ticket.fechaLimite ? ticket.fechaLimite.toISOString() : null,
          assignedToUserId: 1
        })
      );
    } catch (error) {
      console.warn('No se pudo crear el ticket en el gateway:', error);
    }
  }

  private async patchTicketOnApi(ticketId: number, updates: Partial<Ticket>): Promise<void> {
    try {
      await firstValueFrom(
        this.http.patch<ApiResponse<any>>(`${this.apiBaseUrl}/${ticketId}`, {
          ...updates,
          fechaLimite: updates.fechaLimite ? updates.fechaLimite.toISOString() : updates.fechaLimite
        })
      );
    } catch (error) {
      console.warn('No se pudo actualizar el ticket en el gateway:', error);
    }
  }

  /**
   * Obtener tickets por grupo
   */
  getTicketsByGroup(groupId: number): Ticket[] {
    return this.tickets.filter(t => t.groupId === groupId);
  }

  /**
   * Obtener estadísticas de tickets por grupo
   */
  getGroupStats(groupId: number): any {
    const groupTickets = this.getTicketsByGroup(groupId);
    
    return {
      total: groupTickets.length,
      pendiente: groupTickets.filter(t => t.estado === 'Pendiente').length,
      enProgreso: groupTickets.filter(t => t.estado === 'En Progreso').length,
      hecho: groupTickets.filter(t => t.estado === 'Hecho').length,
      bloqueado: groupTickets.filter(t => t.estado === 'Bloqueado').length,
    };
  }

  /**
   * Obtener tickets recientes del grupo (últimos 5)
   */
  getRecentTickets(groupId: number, limit: number = 5): Ticket[] {
    return this.getTicketsByGroup(groupId)
      .sort((a, b) => b.fechaCreacion.getTime() - a.fechaCreacion.getTime())
      .slice(0, limit);
  }

  /**
   * Obtener tickets asignados a un usuario
   */
  getTicketsByUser(groupId: number, username: string): Ticket[] {
    return this.getTicketsByGroup(groupId)
      .filter(t => t.asignadoA === username);
  }

  /**
   * Obtener todos los tickets
   */
  getAllTickets(): Ticket[] {
    return [...this.tickets];
  }

  /**
   * Crear un nuevo ticket
   */
  createTicket(ticket: Ticket): Ticket {
    this.tickets.push(ticket);
    this.saveTickets();
    void this.pushTicketToApi(ticket);
    return ticket;
  }

  /**
   * Actualizar un ticket existente
   */
  updateTicket(ticketId: number, updates: Partial<Ticket>): Ticket | null {
    const index = this.tickets.findIndex(t => t.id === ticketId);
    if (index !== -1) {
      this.tickets[index] = { ...this.tickets[index], ...updates };
      this.saveTickets();
      void this.patchTicketOnApi(ticketId, updates);
      return this.tickets[index];
    }
    return null;
  }

  /**
   * Eliminar un ticket
   */
  deleteTicket(ticketId: number): boolean {
    const index = this.tickets.findIndex(t => t.id === ticketId);
    if (index !== -1) {
      this.tickets.splice(index, 1);
      this.saveTickets();
      return true;
    }
    return false;
  }

  /**
   * Generar un nuevo ID único
   */
  generateId(): number {
    return this.tickets.length > 0 
      ? Math.max(...this.tickets.map(t => t.id)) + 1 
      : 1;
  }

  /**
   * Agregar un comentario a un ticket
   */
  addComentario(ticketId: number, usuario: string, texto: string): boolean {
    const ticket = this.tickets.find(t => t.id === ticketId);
    if (ticket) {
      const nuevoComentario: Comentario = {
        id: (ticket.comentarios.length > 0 ? Math.max(...ticket.comentarios.map(c => c.id)) : 0) + 1,
        usuario,
        texto,
        fecha: new Date()
      };
      ticket.comentarios.push(nuevoComentario);
      this.saveTickets();
      return true;
    }
    return false;
  }

  /**
   * Agregar entrada al historial de un ticket
   */
  addHistorial(
    ticketId: number, 
    usuario: string, 
    accion: string, 
    campo?: string,
    valorAnterior?: string,
    valorNuevo?: string
  ): boolean {
    const ticket = this.tickets.find(t => t.id === ticketId);
    if (ticket) {
      const nuevaEntrada: HistorialEntry = {
        id: (ticket.historial.length > 0 ? Math.max(...ticket.historial.map(h => h.id)) : 0) + 1,
        usuario,
        accion,
        campo,
        valorAnterior,
        valorNuevo,
        fecha: new Date()
      };
      ticket.historial.push(nuevaEntrada);
      this.saveTickets();
      return true;
    }
    return false;
  }

  /**
   * Actualizar ticket con registro automático en historial
   */
  updateTicketWithHistory(
    ticketId: number, 
    updates: Partial<Ticket>, 
    usuario: string
  ): Ticket | null {
    const ticket = this.tickets.find(t => t.id === ticketId);
    if (!ticket) return null;

    // Registrar cambios en el historial
    Object.keys(updates).forEach(key => {
      const campo = key as keyof Ticket;
      if (campo === 'comentarios' || campo === 'historial') return; // No registrar estos
      
      const valorAnterior = String(ticket[campo] || '');
      const valorNuevo = String((updates as any)[campo] || '');
      
      if (valorAnterior !== valorNuevo) {
        let accion = 'Modificó';
        let nombreCampo = campo;
        
        switch (campo) {
          case 'estado':
            accion = 'Cambió estado';
            break;
          case 'prioridad':
            accion = 'Cambió prioridad';
            break;
          case 'asignadoA':
            accion = 'Reasignó ticket';
            nombreCampo = 'asignadoA';
            break;
          case 'titulo':
            accion = 'Modificó título';
            break;
          case 'descripcion':
            accion = 'Modificó descripción';
            break;
          case 'fechaLimite':
            accion = 'Cambió fecha límite';
            break;
        }
        
        this.addHistorial(ticketId, usuario, accion, nombreCampo, valorAnterior, valorNuevo);
      }
    });

    // Actualizar el ticket
    return this.updateTicket(ticketId, updates);
  }
}
