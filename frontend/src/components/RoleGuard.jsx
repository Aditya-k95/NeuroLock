import React from 'react';
import { useUser } from '../context/UserContext';

/**
 * RoleGuard Component
 *
 * Conditionally renders child elements based on the authenticated server-issued role.
 * IMPORTANT: This is a UI-convenience gating component only. All security authorization
 * is strictly enforced on backend routes and services.
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children - Elements to render if authorized
 * @param {string[]|string} [props.allowedRoles=['owner']] - Roles permitted to view children
 * @param {React.ReactNode} [props.fallback=null] - Optional element when unauthorized
 * @returns {React.ReactNode}
 */
export default function RoleGuard({
  children,
  allowedRoles = ['owner'],
  fallback = null
}) {
  const { role } = useUser();
  const activeRole = String(role || '').toLowerCase().trim();

  const allowedList = Array.isArray(allowedRoles)
    ? allowedRoles.map((r) => String(r).toLowerCase().trim())
    : [String(allowedRoles).toLowerCase().trim()];

  const isAllowed = Boolean(activeRole && allowedList.includes(activeRole));

  if (isAllowed) {
    return <>{children}</>;
  }

  return fallback ? <>{fallback}</> : null;
}

export { useUser } from '../context/UserContext';
