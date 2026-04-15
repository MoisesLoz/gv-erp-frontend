import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../models/api-response';

export interface GroupMember {
  id: number;
  username: string;
  email: string;
  isSuperAdmin?: boolean;
}

export interface GroupAvailableUser extends GroupMember {}

export interface GroupEntity {
  id: number;
  nombre: string;
  categoria: string;
  tickets?: number;
}

@Injectable({
  providedIn: 'root'
})
export class GroupService {
  private readonly groupsApiUrl = `${environment.apiGatewayUrl}/groups`;

  constructor(private readonly http: HttpClient) {}

  async createGroup(payload: { nombre: string; categoria: string }): Promise<GroupEntity | null> {
    try {
      const response = await firstValueFrom(
        this.http.post<ApiResponse<GroupEntity>>(this.groupsApiUrl, payload)
      );

      if (response.statusCode !== 201 || !response.data) {
        return null;
      }

      return response.data;
    } catch {
      return null;
    }
  }

  async updateGroup(groupId: number, payload: Partial<GroupEntity>): Promise<GroupEntity | null> {
    try {
      const response = await firstValueFrom(
        this.http.patch<ApiResponse<GroupEntity>>(`${this.groupsApiUrl}/${groupId}`, payload)
      );

      if (response.statusCode !== 200 || !response.data) {
        return null;
      }

      return response.data;
    } catch {
      return null;
    }
  }

  async getGroupUsers(groupId: number): Promise<GroupMember[]> {
    try {
      const response = await firstValueFrom(
        this.http.get<ApiResponse<GroupMember[]>>(`${this.groupsApiUrl}/${groupId}/users`)
      );

      if (response.statusCode !== 200 || !Array.isArray(response.data)) {
        return [];
      }

      return response.data;
    } catch {
      return [];
    }
  }

  async addUserToGroup(groupId: number, email: string): Promise<GroupMember | null> {
    try {
      const response = await firstValueFrom(
        this.http.post<ApiResponse<GroupMember>>(`${this.groupsApiUrl}/${groupId}/users`, { email })
      );

      if (response.statusCode !== 201 || !response.data) {
        return null;
      }

      return response.data;
    } catch {
      return null;
    }
  }

  async getAvailableUsers(groupId: number): Promise<GroupAvailableUser[]> {
    try {
      const response = await firstValueFrom(
        this.http.get<ApiResponse<GroupAvailableUser[]>>(`${this.groupsApiUrl}/${groupId}/users/available`)
      );

      if (response.statusCode !== 200 || !Array.isArray(response.data)) {
        return [];
      }

      return response.data;
    } catch {
      return [];
    }
  }

  async removeUserFromGroup(groupId: number, userId: number): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.http.delete<ApiResponse<{ removed: boolean }>>(`${this.groupsApiUrl}/${groupId}/users/${userId}`)
      );

      return response.statusCode === 200;
    } catch {
      return false;
    }
  }

  async deleteGroup(groupId: number): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.http.delete<ApiResponse<{ removed: boolean }>>(`${this.groupsApiUrl}/${groupId}`)
      );

      return response.statusCode === 200;
    } catch {
      return false;
    }
  }
}
