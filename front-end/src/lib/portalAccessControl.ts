/**
 * Portal Access Control Utility
 * 
 * Provides role-based access control for the Client Success Portal.
 * Only users with master_admin or lojiq_internal roles can access the portal.
 */

import { User } from '@supabase/supabase-js';

const PORTAL_ACCESSIBLE_ROLES = ['master_admin', 'lojiq_internal', 'super_admin'] as const;

export type PortalRole = typeof PORTAL_ACCESSIBLE_ROLES[number];

/**
 * Check if a user has access to the Client Success Portal
 * @param user - The authenticated user object
 * @returns true if user has portal access, false otherwise
 */
export function hasPortalAccess(user: User | null | undefined): boolean {
  if (!user) {
    return false;
  }

  // Check for system_role property directly on user object
  const systemRole = (user as any).system_role;
  
  if (!systemRole) {
    return false;
  }

  return PORTAL_ACCESSIBLE_ROLES.includes(systemRole as PortalRole);
}

/**
 * Get the list of roles that have access to the portal
 * @returns Array of role names that can access the portal
 */
export function getPortalAccessibleRoles(): readonly string[] {
  return PORTAL_ACCESSIBLE_ROLES;
}

/**
 * Get a user-friendly error message for portal access denial
 * @returns Error message string
 */
export function getPortalAccessDeniedMessage(): string {
  return 'Access denied. The Client Success Portal is only accessible to Lojiq internal team members.';
}
