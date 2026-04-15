import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../models/api-response';

export interface ManagedUser {
  id: number;
  username: string;
  email: string;
  fullName?: string;
  birthDate?: string;
  phone?: string;
  address?: string;
  status?: string;
  isSuperAdmin?: boolean;
  permissions: string[];
}

@Injectable({
  providedIn: 'root'
})
export class UserService {
  private readonly usersApiUrl = `${environment.apiGatewayUrl}/users`;

  constructor(private readonly http: HttpClient) {}

  async getUsers(): Promise<ManagedUser[]> {
    try {
      const response = await firstValueFrom(this.http.get<ApiResponse<ManagedUser[]>>(this.usersApiUrl));
      if (response.statusCode !== 200 || !Array.isArray(response.data)) {
        return [];
      }

      return response.data.map((user) => ({
        ...user,
        permissions: Array.isArray(user.permissions) ? user.permissions : []
      }));
    } catch {
      return [];
    }
  }

  async updateUser(userId: number, payload: Partial<ManagedUser>): Promise<ManagedUser | null> {
    try {
      const response = await firstValueFrom(
        this.http.patch<ApiResponse<ManagedUser>>(`${this.usersApiUrl}/${userId}`, payload)
      );

      if (response.statusCode !== 200 || !response.data) {
        return null;
      }

      return {
        ...response.data,
        permissions: Array.isArray(response.data.permissions) ? response.data.permissions : []
      };
    } catch {
      return null;
    }
  }

  async createUser(payload: {
    username: string;
    email: string;
    password: string;
    fullName?: string;
    birthDate?: string;
    phone?: string;
    address?: string;
    status?: string;
    permissions?: string[];
  }): Promise<ManagedUser | null> {
    try {
      const response = await firstValueFrom(
        this.http.post<ApiResponse<ManagedUser>>(this.usersApiUrl, payload)
      );

      if (response.statusCode !== 201 || !response.data) {
        return null;
      }

      return {
        ...response.data,
        permissions: Array.isArray(response.data.permissions) ? response.data.permissions : []
      };
    } catch {
      return null;
    }
  }

  async deleteUser(userId: number): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.http.delete<ApiResponse<{ id: number }>>(`${this.usersApiUrl}/${userId}`)
      );

      return response.statusCode === 200;
    } catch {
      return false;
    }
  }
}
