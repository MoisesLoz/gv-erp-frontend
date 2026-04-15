export interface AuthUser {
  id: number;
  username: string;
  email: string;
  isSuperAdmin?: boolean;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
  permissionsByGroup: Record<string, string[]>;
}

export interface GroupSummary {
  id: number;
  nombre: string;
  categoria: string;
  tickets?: number;
}
