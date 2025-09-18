# RBAC Frontend Implementation Plan

## Overview
This document outlines the complete frontend implementation plan for the Role-Based Access Control (RBAC) system in the ClearVoice.AI multi-tenant architecture. The backend RBAC system is already implemented and functional.

## Current Backend API Endpoints

### User Management
- `GET /api/v1/users` - List users in organization
- `POST /api/v1/users` - Create new user
- `PUT /api/v1/users/:id` - Update user
- `DELETE /api/v1/users/:id` - Remove user from organization

### Role Management
- `GET /api/v1/roles` - List organization roles
- `POST /api/v1/roles` - Create custom role
- `PUT /api/v1/roles/:id` - Update role
- `DELETE /api/v1/roles/:id` - Delete role
- `POST /api/v1/roles/:roleId/permissions` - Add permissions to role
- `DELETE /api/v1/roles/:roleId/permissions/:permissionId` - Remove permission from role

### Permission Management
- `GET /api/v1/permissions` - List all available permissions
- `GET /api/v1/permissions/contexts` - Get permission contexts

### Role Templates
- `GET /api/v1/role-templates` - List available role templates
- `POST /api/v1/role-templates/:templateId/apply` - Apply template to create role

### Organization Management
- `GET /api/v1/organizations` - List organizations (Master Admin only)
- `POST /api/v1/organizations` - Create organization (Master Admin only)
- `PUT /api/v1/organizations/:id` - Update organization

## Frontend Implementation Requirements

### 1. Master Admin Panel Enhancements

#### User Creation with Organization Assignment
**Location**: Master Admin Dashboard → Users Section

**Features**:
- Create users and assign them to specific organizations
- Set initial role during user creation
- Bulk user import functionality
- User search and filtering across all organizations

**API Integration**:
```javascript
// Create user with organization assignment
POST /api/v1/users
{
  "email": "user@example.com",
  "name": "John Doe",
  "organization_id": "org-uuid",
  "role_id": "role-uuid" // Optional initial role
}
```

#### Organization Management
**Location**: Master Admin Dashboard → Organizations Section

**Features**:
- View all organizations
- Create new organizations
- Edit organization settings
- View organization user counts and limits
- Set organization-specific configurations

### 2. Organization Admin Panel

#### Role Management Interface
**Location**: Organization Dashboard → Settings → Roles

**Features**:
- **View Roles**: Display all roles in the organization
  - System roles (read-only, marked as "System")
  - Custom roles (editable)
  - Role templates available for use

- **Create Custom Roles**:
  - Role name and description
  - Permission selection interface with categories
  - Permission search and filtering
  - Preview of role capabilities

- **Edit Roles**:
  - Modify custom role permissions
  - Cannot edit system roles
  - Warning when removing permissions that might affect existing users

- **Role Templates**:
  - Browse available templates
  - Preview template permissions
  - Apply templates to create new roles
  - Customize template-based roles

**UI Components Needed**:
```jsx
// Role Management Components
<RoleList />
<RoleEditor />
<PermissionSelector />
<RoleTemplateGallery />
<RolePreview />
```

#### User Management Interface
**Location**: Organization Dashboard → Settings → Users

**Features**:
- **User List**:
  - Display all organization users
  - Show current roles and permissions
  - User status (active/inactive)
  - Last login information

- **User Role Assignment**:
  - Assign/change user roles
  - Multiple role support
  - Role effective date settings
  - Bulk role assignments

- **User Permissions**:
  - View effective permissions per user
  - Permission inheritance visualization
  - Override specific permissions if needed

**UI Components Needed**:
```jsx
// User Management Components
<UserList />
<UserRoleEditor />
<PermissionViewer />
<BulkRoleAssignment />
```

### 3. Permission-Based UI Controls

#### Dynamic Menu System
**Implementation**: Update navigation components to check permissions

```javascript
// Permission-based navigation
const NavigationItem = ({ permission, children }) => {
  const hasPermission = usePermission(permission);
  return hasPermission ? children : null;
};

// Usage
<NavigationItem permission="campaigns.view">
  <MenuItem>Campaigns</MenuItem>
</NavigationItem>
```

#### Feature Access Control
**Implementation**: Wrap components with permission checks

```javascript
// Permission wrapper component
const PermissionGate = ({ permission, fallback = null, children }) => {
  const hasPermission = usePermission(permission);
  return hasPermission ? children : fallback;
};

// Usage
<PermissionGate permission="campaigns.create">
  <CreateCampaignButton />
</PermissionGate>
```

#### Button and Action Controls
**Implementation**: Disable/hide buttons based on permissions

```javascript
// Permission-aware button
const PermissionButton = ({ permission, ...props }) => {
  const hasPermission = usePermission(permission);
  return (
    <Button 
      {...props} 
      disabled={!hasPermission}
      style={{ display: hasPermission ? 'block' : 'none' }}
    />
  );
};
```

### 4. React Hooks and Context

#### Permission Context
```javascript
// contexts/PermissionContext.js
const PermissionContext = createContext();

export const PermissionProvider = ({ children }) => {
  const [permissions, setPermissions] = useState([]);
  const [roles, setRoles] = useState([]);
  
  // Load user permissions on mount
  useEffect(() => {
    loadUserPermissions();
  }, []);
  
  const hasPermission = (permission) => {
    return permissions.includes(permission);
  };
  
  const hasRole = (role) => {
    return roles.some(r => r.slug === role);
  };
  
  return (
    <PermissionContext.Provider value={{
      permissions,
      roles,
      hasPermission,
      hasRole,
      refreshPermissions: loadUserPermissions
    }}>
      {children}
    </PermissionContext.Provider>
  );
};
```

#### Custom Hooks
```javascript
// hooks/usePermission.js
export const usePermission = (permission) => {
  const { hasPermission } = useContext(PermissionContext);
  return hasPermission(permission);
};

// hooks/useRole.js
export const useRole = (role) => {
  const { hasRole } = useContext(PermissionContext);
  return hasRole(role);
};

// hooks/useRoles.js
export const useRoles = () => {
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    fetchRoles().then(setRoles).finally(() => setLoading(false));
  }, []);
  
  return { roles, loading, refetch: () => fetchRoles().then(setRoles) };
};
```

### 5. API Integration Layer

#### Permission Service
```javascript
// services/permissionService.js
export const permissionService = {
  // Get user permissions
  getUserPermissions: async () => {
    const response = await api.get('/api/v1/permissions/user');
    return response.data;
  },
  
  // Get all available permissions
  getAllPermissions: async () => {
    const response = await api.get('/api/v1/permissions');
    return response.data;
  },
  
  // Get permission contexts
  getPermissionContexts: async () => {
    const response = await api.get('/api/v1/permissions/contexts');
    return response.data;
  }
};
```

#### Role Service
```javascript
// services/roleService.js
export const roleService = {
  // Get organization roles
  getRoles: async () => {
    const response = await api.get('/api/v1/roles');
    return response.data;
  },
  
  // Create role
  createRole: async (roleData) => {
    const response = await api.post('/api/v1/roles', roleData);
    return response.data;
  },
  
  // Update role
  updateRole: async (roleId, roleData) => {
    const response = await api.put(`/api/v1/roles/${roleId}`, roleData);
    return response.data;
  },
  
  // Delete role
  deleteRole: async (roleId) => {
    await api.delete(`/api/v1/roles/${roleId}`);
  },
  
  // Add permission to role
  addPermissionToRole: async (roleId, permissionId) => {
    const response = await api.post(`/api/v1/roles/${roleId}/permissions`, {
      permission_id: permissionId
    });
    return response.data;
  },
  
  // Remove permission from role
  removePermissionFromRole: async (roleId, permissionId) => {
    await api.delete(`/api/v1/roles/${roleId}/permissions/${permissionId}`);
  }
};
```

#### Role Template Service
```javascript
// services/roleTemplateService.js
export const roleTemplateService = {
  // Get available templates
  getTemplates: async () => {
    const response = await api.get('/api/v1/role-templates');
    return response.data;
  },
  
  // Apply template
  applyTemplate: async (templateId, customizations = {}) => {
    const response = await api.post(`/api/v1/role-templates/${templateId}/apply`, customizations);
    return response.data;
  }
};
```

### 6. UI Component Library

#### Permission Components
```jsx
// components/permissions/PermissionGate.jsx
export const PermissionGate = ({ permission, children, fallback = null }) => {
  const hasPermission = usePermission(permission);
  return hasPermission ? children : fallback;
};

// components/permissions/RoleGate.jsx
export const RoleGate = ({ role, children, fallback = null }) => {
  const hasRole = useRole(role);
  return hasRole ? children : fallback;
};
```

#### Role Management Components
```jsx
// components/roles/RoleList.jsx
export const RoleList = () => {
  const { roles, loading } = useRoles();
  
  if (loading) return <LoadingSpinner />;
  
  return (
    <div className="role-list">
      {roles.map(role => (
        <RoleCard key={role.id} role={role} />
      ))}
    </div>
  );
};

// components/roles/RoleEditor.jsx
export const RoleEditor = ({ roleId, onSave, onCancel }) => {
  // Role editing logic
};

// components/roles/PermissionSelector.jsx
export const PermissionSelector = ({ selectedPermissions, onChange }) => {
  // Permission selection interface
};
```

### 7. Implementation Phases

#### Phase 1: Core Infrastructure (Week 1)
- Set up permission context and hooks
- Implement basic permission checking
- Create permission service layer
- Add permission gates to existing components

#### Phase 2: Role Management UI (Week 2)
- Build role management interface
- Implement role creation/editing
- Add permission selector component
- Integrate role templates

#### Phase 3: User Management Enhancement (Week 3)
- Enhance user management interface
- Add role assignment functionality
- Implement bulk operations
- Add user permission viewer

#### Phase 4: Master Admin Features (Week 4)
- Build organization management interface
- Add cross-organization user creation
- Implement organization-specific settings
- Add reporting and analytics

#### Phase 5: Testing and Refinement (Week 5)
- Comprehensive testing
- Performance optimization
- UI/UX refinements
- Documentation completion

### 8. Testing Strategy

#### Unit Tests
- Permission hook functionality
- Role service methods
- Component permission checking
- API integration

#### Integration Tests
- Role creation workflow
- Permission assignment flow
- User role management
- Cross-organization functionality

#### E2E Tests
- Complete role management workflow
- User creation and assignment
- Permission-based navigation
- Master admin operations

### 9. Security Considerations

#### Frontend Security
- Never rely solely on frontend permission checks
- Always validate permissions on backend
- Secure API endpoints with proper authentication
- Implement proper error handling for unauthorized access

#### Data Protection
- Encrypt sensitive data in transit
- Implement proper session management
- Add audit logging for role changes
- Secure role template storage

### 10. Performance Optimization

#### Caching Strategy
- Cache user permissions in context
- Implement role data caching
- Use React.memo for permission components
- Optimize API calls with proper dependencies

#### Lazy Loading
- Load role management components on demand
- Implement progressive permission loading
- Use code splitting for admin interfaces
- Optimize bundle size

## Conclusion

This implementation plan provides a comprehensive approach to integrating the existing RBAC backend system with a robust frontend interface. The phased approach ensures systematic development while maintaining system stability and user experience.

The key success factors are:
1. Proper separation of concerns between frontend and backend
2. Comprehensive permission checking at all UI levels
3. Intuitive role management interfaces
4. Scalable architecture for future enhancements
5. Thorough testing and security validation

This plan will enable organization admins to fully customize their role structures while maintaining system security and providing an excellent user experience.