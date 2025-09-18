# Organization Memberships to User Roles Migration TODO

This document lists the remaining production server files that need to be updated to complete the migration from `organization_memberships` to `user_roles`.

**Status**: 12 references found across 5 core server files

## Files Requiring Updates

### 🔧 Service Files

#### [`services/UserService.js`](services/UserService.js)
- **Line 590**: Comment about migration from `organization_memberships` - update to reflect completion
- **Line 670**: Comment about migration from `organization_memberships` - update to reflect completion

### 🛣️ Route Files

#### [`routes/user-routes.js`](routes/user-routes.js)
- **Line 299**: Comment "MIGRATION: Updated from organization_memberships to user_roles table"
- **Line 372**: Comment "MIGRATION: Updated from organization_memberships to user_roles table"
- **Line 458**: Comment "MIGRATION: Updated from organization_memberships to user_roles table"
- **Line 739**: Comment "MIGRATION COMPLETED: Successfully migrated from organization_memberships to user_roles system"

#### [`organization-routes.js`](organization-routes.js)
- **Line 528**: Comment "MIGRATION: Using user_roles.id instead of organization_memberships.id"
- **Line 806**: Comment "MIGRATION: Assign role using RoleService instead of direct INSERT to organization_memberships"
- **Line 859**: Comment "MIGRATION: Query user_roles table instead of organization_memberships"
- **Line 915**: Comment "MIGRATION: Update role using RoleService instead of direct UPDATE to organization_memberships"
- **Line 968**: Comment "MIGRATION: Remove user from organization using RoleService instead of direct DELETE from organization_memberships"

### 🔐 Middleware Files

#### [`middleware/auth.js`](middleware/auth.js)
- **Line 251**: Comment "Migrated from organization_memberships to user_roles"
- **Line 308**: Comment "Migrated from organization_memberships to user_roles with role lookup"
- **Line 600**: Comment "Check if user has roles in the organization (migrated from organization_memberships)"

## Migration Strategy

### Update Comments and Documentation
All the remaining references are migration comments in the code. These should be updated to:

1. **Remove "MIGRATION:" prefixes** from comments since migration is complete
2. **Update language** to present tense rather than migration context
3. **Clean up temporary migration comments** that are no longer needed
4. **Keep explanatory comments** that help understand the current RBAC system

### Example Updates

**Before:**
```javascript
// MIGRATION: Updated from organization_memberships to user_roles table
```

**After:**
```javascript
// Check user roles using RBAC user_roles table
```

**Before:**
```javascript
// Migrated from organization_memberships to user_roles
```

**After:**
```javascript
// Query user roles from RBAC system
```

## Key Changes Needed

- **Service Comments**: Update to reflect current RBAC system, not migration status
- **Route Comments**: Remove migration language, keep functional descriptions
- **Middleware Comments**: Simplify to describe current behavior
- **No Code Changes**: All functional code has already been migrated

## Notes

- All database queries have been successfully migrated to use `user_roles`
- All role assignment/removal operations use RoleService
- Database compatibility views are in place
- This is purely a documentation cleanup task
- No functional changes are required