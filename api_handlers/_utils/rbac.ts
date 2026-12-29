import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { AppSession } from './appSession.js';

export const getRequestSession = (req: VercelRequest): AppSession | undefined => {
    return (req as VercelRequest & { appSession?: AppSession }).appSession;
};

const normalizePermissions = (permissions: unknown): string[] => {
    if (Array.isArray(permissions)) return permissions.map(String);
    if (typeof permissions === 'string') {
        try {
            const parsed = JSON.parse(permissions);
            return Array.isArray(parsed) ? parsed.map(String) : [];
        } catch {
            return [];
        }
    }
    return [];
};

export const sessionHasRole = (session: AppSession | undefined, roles: string[]): boolean => {
    if (!session) return true; // Local dev without APP_SESSION_SECRET; production enforces session in api/index.ts
    const role = (session.role || '').toLowerCase();
    return roles.map(r => r.toLowerCase()).includes(role);
};

export const sessionHasPermission = (session: AppSession | undefined, allowedPermissions: string[]): boolean => {
    if (!session) return true;
    const role = (session.role || '').toLowerCase();
    if (role === 'admin') return true;
    const perms = normalizePermissions(session.permissions);
    if (perms.includes('*')) return true;
    return allowedPermissions.some(p => perms.includes(p));
};

export const requireAdmin = (req: VercelRequest, res: VercelResponse): boolean => {
    const session = getRequestSession(req);
    if (!session) return true;
    if (sessionHasRole(session, ['admin']) || sessionHasPermission(session, ['*'])) {
        return true;
    }
    res.status(403).json({ error: 'Bạn không có quyền quản trị viên để thực hiện thao tác này.' });
    return false;
};

export const requireRolesOrPermissions = (
    req: VercelRequest,
    res: VercelResponse,
    options: { roles?: string[]; permissions?: string[] }
): boolean => {
    const session = getRequestSession(req);
    if (!session) return true;
    if (options.roles && sessionHasRole(session, options.roles)) return true;
    if (options.permissions && sessionHasPermission(session, options.permissions)) return true;
    res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    return false;
};
