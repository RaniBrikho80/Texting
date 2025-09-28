// Reuse the fetchWithAuth utility from existing code
const fetchWithAuth = async (url: string, options: RequestInit = {}) => {
  const token = localStorage.getItem('jwt_token');
  if (!token) {
    throw new Error('No authentication token found');
  }

  return fetch(url, {
    ...options,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
};

export interface Permission {
  id: string;
  name: string;
  display_name: string;
  description?: string;
  category: string;
  action: string;
  scope: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PermissionCategory {
  category: string;
  display_name: string;
  description?: string;
  permissions: Permission[];
}

export interface RolePermission {
  role_id: string;
  permission_id: string;
  granted_by?: string;
  granted_at: string;
  permission: Permission;
}

/**
 * Permissions API Service
 * Provides methods to interact with the permissions API
 */
export class PermissionsApi {
  private baseUrl: string;

  constructor() {
    this.baseUrl = `${import.meta.env.VITE_API_BASE_URL}/api/v1`;
  }

  /**
   * Get all available permissions, optionally filtered
   */
  async getAllPermissions(filters?: {
    category?: string;
    scope?: string;
    action?: string;
  }): Promise<Permission[]> {
    const params = new URLSearchParams();
    if (filters?.category) params.append('category', filters.category);
    if (filters?.scope) params.append('scope', filters.scope);
    if (filters?.action) params.append('action', filters.action);

    const queryString = params.toString() ? `?${params.toString()}` : '';
    const response = await fetchWithAuth(`${this.baseUrl}/permissions${queryString}`);
    
    if (!response.ok) {
      throw new Error('Failed to fetch permissions');
    }

    const data = await response.json();
    return data.data || [];
  }

  /**
   * Get permission categories with their permissions
   */
  async getPermissionCategories(): Promise<PermissionCategory[]> {
    const response = await fetchWithAuth(`${this.baseUrl}/permissions/categories`);
    
    if (!response.ok) {
      throw new Error('Failed to fetch permission categories');
    }

    const data = await response.json();
    const categories = data.data || [];

    // Fetch permissions for each category
    const categoriesWithPermissions = await Promise.all(
      categories.map(async (category: any) => {
        const permissions = await this.getPermissionsByCategory(category.category);
        return {
          ...category,
          permissions
        };
      })
    );

    return categoriesWithPermissions;
  }

  /**
   * Get permissions by category
   */
  async getPermissionsByCategory(category: string): Promise<Permission[]> {
    const response = await fetchWithAuth(`${this.baseUrl}/permissions/category/${category}`);
    
    if (!response.ok) {
      throw new Error(`Failed to fetch permissions for category ${category}`);
    }

    const data = await response.json();
    return data.data || [];
  }

  /**
   * Get permissions for a specific role
   */
  async getRolePermissions(roleId: string, organizationId: string): Promise<RolePermission[]> {
    const response = await fetchWithAuth(
      `${this.baseUrl}/roles/${roleId}/permissions?organizationId=${organizationId}`,
      {
        headers: {
          'X-Organization-ID': organizationId
        }
      }
    );
    
    if (!response.ok) {
      throw new Error('Failed to fetch role permissions');
    }

    const data = await response.json();
    return data.data || [];
  }

  /**
   * Add permissions to a role
   */
  async addPermissionsToRole(
    roleId: string, 
    organizationId: string, 
    permissionIds: string[]
  ): Promise<void> {
    const response = await fetchWithAuth(
      `${this.baseUrl}/roles/${roleId}/permissions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Organization-ID': organizationId
        },
        body: JSON.stringify({
          permission_ids: permissionIds
        })
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to add permissions to role');
    }
  }

  /**
   * Remove permissions from a role
   */
  async removePermissionsFromRole(
    roleId: string, 
    organizationId: string, 
    permissionIds: string[]
  ): Promise<void> {
    const response = await fetchWithAuth(
      `${this.baseUrl}/roles/${roleId}/permissions`,
      {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-Organization-ID': organizationId
        },
        body: JSON.stringify({
          permission_ids: permissionIds
        })
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to remove permissions from role');
    }
  }

  /**
   * Update role permissions (replace all)
   */
  async updateRolePermissions(
    roleId: string,
    organizationId: string,
    permissionIds: string[]
  ): Promise<void> {
    const response = await fetchWithAuth(
      `${this.baseUrl}/roles/${roleId}/permissions`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Organization-ID': organizationId
        },
        body: JSON.stringify({
          permission_ids: permissionIds
        })
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to update role permissions');
    }
  }

  /**
   * Check if user has specific permissions
   */
  async checkUserPermissions(
    organizationId: string,
    permissions: string[],
    userId?: string
  ): Promise<Record<string, boolean>> {
    const response = await fetchWithAuth(`${this.baseUrl}/permissions/check`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Organization-ID': organizationId
      },
      body: JSON.stringify({
        organizationId,
        permissions,
        userId
      })
    });

    if (!response.ok) {
      throw new Error('Failed to check permissions');
    }

    const data = await response.json();
    return data.data.permissions || {};
  }

  /**
   * Get all permissions for a user
   */
  async getUserPermissions(userId: string, organizationId: string): Promise<Permission[]> {
    const response = await fetchWithAuth(
      `${this.baseUrl}/permissions/users/${userId}?organizationId=${organizationId}`,
      {
        headers: {
          'X-Organization-ID': organizationId
        }
      }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch user permissions');
    }

    const data = await response.json();
    return data.data.permissions || [];
  }

  /**
   * Validate permission name format
   */
  async validatePermissionName(name: string): Promise<{ isValid: boolean; parsed?: any }> {
    const response = await fetchWithAuth(`${this.baseUrl}/permissions/validate-name`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ name })
    });

    if (!response.ok) {
      throw new Error('Failed to validate permission name');
    }

    const data = await response.json();
    return data.data;
  }

  /**
   * Create a new permission (admin only)
   */
  async createPermission(permissionData: {
    name: string;
    display_name: string;
    description?: string;
    category: string;
    action: string;
    scope: string;
  }): Promise<Permission> {
    const response = await fetchWithAuth(`${this.baseUrl}/permissions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(permissionData)
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to create permission');
    }

    const data = await response.json();
    return data.data;
  }
}

// Export singleton instance
export const permissionsApi = new PermissionsApi();