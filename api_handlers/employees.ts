import { VercelRequest, VercelResponse } from '@vercel/node';
import { getGoogleSheet, getSheetByTitle } from './_utils/googleSheets.js';
import { supabase } from './_utils/supabase.js';
import crypto from 'crypto';
import { createAppSession, type AppSession } from './_utils/appSession.js';
import { hashPassword, isHashedPassword, verifyPassword } from './_utils/passwordAuth.js';
import { getRequestSession, requireRolesOrPermissions, sessionHasPermission, sessionHasRole } from './_utils/rbac.js';

import hrProfilesHandler from './hr_profiles.js';
import kpiInfractionsHandler from './kpi_infractions.js';
import employeeReturnsHandler from './employee_returns.js';
import districtStorekeepersHandler from './district_storekeepers.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
    const allowedMethods = ['GET', 'POST', 'PUT', 'DELETE'];
    if (!allowedMethods.includes(req.method || '')) {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    const { type } = req.query;
    if (type === 'hr_profiles') return hrProfilesHandler(req, res);
    if (type === 'kpi_infractions') return kpiInfractionsHandler(req, res);
    if (type === 'employee_returns') return employeeReturnsHandler(req, res);
    if (type === 'district_storekeepers') return districtStorekeepersHandler(req, res);

    try {
        switch (req.method) {
            case 'GET': {
                const { data: sbData, error: sbError } = await supabase.from('employees').select('*');
                
                let gsEmployees: any[] = [];
                try {
                    const doc = await getGoogleSheet();
                    const sheet = await getSheetByTitle(doc, 'employees');
                    const rows = await sheet.getRows();
                    gsEmployees = rows.map(r => {
                        const obj = r.toObject();
                        if (obj.permissions && typeof obj.permissions === 'string') {
                            try { obj.permissions = JSON.parse(obj.permissions); } catch (e) { obj.permissions = []; }
                        }
                        return obj;
                    });
                } catch (gsErr: any) {
                    console.warn('Google Sheets load failed for GET employees:', gsErr.message);
                }

                if (!sbError && sbData && sbData.length > 0) {
                    const sbIds = new Set(sbData.map(e => e.id));
                    const missingInSb = gsEmployees.filter(e => e.id && !sbIds.has(e.id));
                    const combined = [...sbData, ...missingInSb].map(u => {
                        const { password, ...rest } = u;
                        return { ...rest, permissions: typeof u.permissions === 'string' ? JSON.parse(u.permissions) : u.permissions };
                    });
                    return res.status(200).json(combined);
                }

                if (sbError) {
                    if (gsEmployees.length > 0) {
                        const sanitizedGs = gsEmployees.map(u => {
                            const { password: _pwd, ...rest } = u;
                            return rest;
                        });
                        return res.status(200).json(sanitizedGs);
                    }
                    return res.status(500).json({ error: 'Failed to fetch employees from both sources', details: sbError.message });
                }
                return res.status(200).json([]);
            }

            case 'POST': {
                const { action, payload, email, password } = req.body;

                if (action === 'login') {
                    // Try Supabase first (supports both scrypt hashes and legacy plaintext passwords)
                    const { data, error } = await supabase.from('employees').select('*').eq('email', email).single();
                    if (!error && data && verifyPassword(password, data.password)) {
                        // Silently upgrade legacy plaintext password to scrypt hash without blocking login
                        if (!isHashedPassword(data.password) && typeof password === 'string' && password.length > 0) {
                            try {
                                const upgradedHash = hashPassword(password);
                                await supabase.from('employees').update({ password: upgradedHash }).eq('id', data.id);
                            } catch (upgradeErr) {
                                console.warn('Password hash upgrade skipped:', upgradeErr);
                            }
                        }
                        const { password: _, ...user } = data;
                        try {
                            const ip = (req.headers['x-forwarded-for'] as string || req.socket?.remoteAddress || 'Unknown').split(',')[0].trim();
                            await supabase.from('qr_logs').insert([{
                                action: 'LOGIN',
                                doc_title: 'Đăng nhập hệ thống',
                                created_by: email,
                                total_serials: 0,
                                total_qrs: 0,
                                details: JSON.stringify({ ip })
                            }]);

                            // Ghi nhận thiết bị đăng nhập
                            const ua = req.headers['user-agent'] || '';
                            let deviceName = 'Máy tính';
                            if (/iphone|ipad|ipod/i.test(ua)) deviceName = 'iPhone/iPad';
                            else if (/android/i.test(ua)) deviceName = 'Thiết bị Android';
                            else if (/macintosh/i.test(ua)) deviceName = 'Mac';
                            else if (/windows/i.test(ua)) deviceName = 'Windows PC';
                            else if (/linux/i.test(ua)) deviceName = 'Linux PC';

                            let browserName = 'Trình duyệt Web';
                            if (/chrome/i.test(ua) && !/edge|edg/i.test(ua)) browserName = 'Chrome';
                            else if (/safari/i.test(ua) && !/chrome/i.test(ua)) browserName = 'Safari';
                            else if (/firefox/i.test(ua)) browserName = 'Firefox';
                            else if (/edge|edg/i.test(ua)) browserName = 'Edge';

                            await supabase.from('logged_in_devices').insert([{
                                user_id: data.id,
                                email: email,
                                device_name: deviceName,
                                browser_name: browserName,
                                ip_address: ip,
                                last_active: new Date().toISOString()
                            }]);
                        } catch (logErr) {
                            console.error('Lỗi ghi log/thiết bị khi login:', logErr);
                        }
                        const authenticatedUser = { ...user, permissions: typeof data.permissions === 'string' ? JSON.parse(data.permissions) : data.permissions };
                        const sessionSecret = process.env.APP_SESSION_SECRET;
                        const sessionUser: AppSession = {
                            id: String(data.id),
                            email: String(data.email || email),
                            role: data.role ? String(data.role) : undefined,
                            permissions: authenticatedUser.permissions
                        };
                        return res.status(200).json({
                            ...authenticatedUser,
                            ...(sessionSecret ? { session_token: createAppSession(sessionUser, sessionSecret) } : {})
                        });
                    }
                    
                    // Fallback to Google Sheets
                    try {
                        const doc = await getGoogleSheet();
                        const sheet = await getSheetByTitle(doc, 'employees');
                        const rows = await sheet.getRows();
                        const userRow = rows.find(r => r.get('email') === email && verifyPassword(password, String(r.get('password') || '')));
                        if (!userRow) return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
                        const user = userRow.toObject();
                        delete user.password;
                        try {
                            const ip = (req.headers['x-forwarded-for'] as string || req.socket?.remoteAddress || 'Unknown').split(',')[0].trim();
                            await supabase.from('qr_logs').insert([{
                                action: 'LOGIN',
                                doc_title: 'Đăng nhập hệ thống (GS)',
                                created_by: email,
                                total_serials: 0,
                                total_qrs: 0,
                                details: JSON.stringify({ ip })
                            }]);

                            // Ghi nhận thiết bị đăng nhập từ GS fallback
                            const ua = req.headers['user-agent'] || '';
                            let deviceName = 'Máy tính';
                            if (/iphone|ipad|ipod/i.test(ua)) deviceName = 'iPhone/iPad';
                            else if (/android/i.test(ua)) deviceName = 'Thiết bị Android';
                            else if (/macintosh/i.test(ua)) deviceName = 'Mac';
                            else if (/windows/i.test(ua)) deviceName = 'Windows PC';
                            else if (/linux/i.test(ua)) deviceName = 'Linux PC';

                            let browserName = 'Trình duyệt Web';
                            if (/chrome/i.test(ua) && !/edge|edg/i.test(ua)) browserName = 'Chrome';
                            else if (/safari/i.test(ua) && !/chrome/i.test(ua)) browserName = 'Safari';
                            else if (/firefox/i.test(ua)) browserName = 'Firefox';
                            else if (/edge|edg/i.test(ua)) browserName = 'Edge';

                            await supabase.from('logged_in_devices').insert([{
                                user_id: user.id,
                                email: email,
                                device_name: deviceName,
                                browser_name: browserName,
                                ip_address: ip,
                                last_active: new Date().toISOString()
                            }]);
                        } catch (logErr) {
                            console.error('Lỗi ghi log/thiết bị khi login GS:', logErr);
                        }
                        const authenticatedUser = { ...user, permissions: typeof user.permissions === 'string' ? JSON.parse(user.permissions) : user.permissions };
                        const sessionSecret = process.env.APP_SESSION_SECRET;
                        const sessionUser: AppSession = {
                            id: String(user.id || userRow.get('id') || ''),
                            email: String(user.email || email),
                            role: user.role ? String(user.role) : undefined,
                            permissions: authenticatedUser.permissions
                        };
                        return res.status(200).json({
                            ...authenticatedUser,
                            ...(sessionSecret ? { session_token: createAppSession(sessionUser, sessionSecret) } : {})
                        });
                    } catch (gsErr: any) {
                        console.error('Google Sheets login fallback failed:', gsErr.message);
                        return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác hoặc lỗi cấu hình hệ thống.' });
                    }
                }

                if (!requireRolesOrPermissions(req, res, { roles: ['admin'], permissions: ['employees.manage'] })) return;

                const items = action === 'bulk_insert' ? payload : [payload];
                const formatted = items.map((p: any) => ({
                    ...p,
                    ...(p.password && !isHashedPassword(p.password) ? { password: hashPassword(String(p.password)) } : {}),
                    id: p.id || crypto.randomUUID(),
                    permissions: p.permissions ? (typeof p.permissions === 'string' ? p.permissions : JSON.stringify(p.permissions)) : '[]',
                    created_at: p.created_at || new Date().toISOString()
                }));

                const { data: sbData, error: sbError } = await supabase
                    .from('employees')
                    .upsert(formatted, { onConflict: 'id', ignoreDuplicates: true })
                    .select();
                
                if (sbError) {
                    console.error('SB Upsert Error:', sbError);
                    return res.status(500).json({ error: 'Supabase Upsert Failed' });
                }

                try {
                    const doc = await getGoogleSheet();
                    const sheet = await getSheetByTitle(doc, 'employees');
                    const writePromise = async () => {
                        await sheet.addRows(formatted);
                    };
                    await Promise.race([
                        writePromise(),
                        new Promise((_, reject) => setTimeout(() => reject(new Error('GS Sync Timeout')), 3000))
                    ]);
                } catch (e: any) {
                    console.error('GS Mirror Error, queuing:', e.message);
                    await supabase.from('gs_sync_queue').insert({
                        table_name: 'employees',
                        action: 'insert',
                        payload: formatted,
                        error_message: e.message
                    });
                }

                const resultItems = (sbData || formatted).map((u: any) => {
                    const { password: _pwd, ...rest } = u;
                    return rest;
                });
                return res.status(201).json(action === 'bulk_insert' ? resultItems : resultItems[0]);
            }

            case 'PUT': {
                const updates = req.body;
                if (!updates.id) return res.status(400).json({ error: 'ID required' });

                const session = getRequestSession(req);
                const canManageEmployees = !session || sessionHasRole(session, ['admin']) || sessionHasPermission(session, ['employees.manage']);
                const isSelfUpdate = Boolean(session && String(session.id) === String(updates.id));
                if (!canManageEmployees && !isSelfUpdate) {
                    return res.status(403).json({ error: 'Bạn không có quyền cập nhật tài khoản này.' });
                }

                const dbUpdates = { ...updates };
                // Non-managers updating their own profile/password cannot escalate role or permissions
                if (!canManageEmployees) {
                    delete dbUpdates.role;
                    delete dbUpdates.permissions;
                }
                if (dbUpdates.password && !isHashedPassword(dbUpdates.password)) {
                    dbUpdates.password = hashPassword(String(dbUpdates.password));
                }
                if (dbUpdates.permissions) dbUpdates.permissions = JSON.stringify(dbUpdates.permissions);

                const { data: sbData, error: sbError } = await supabase.from('employees').update(dbUpdates).eq('id', updates.id).select();
                if (sbError) {
                    console.error('SB Update Error:', sbError);
                    return res.status(500).json({ error: 'Supabase Update Failed' });
                }

                try {
                    const doc = await getGoogleSheet();
                    const sheet = await getSheetByTitle(doc, 'employees');
                    const updatePromise = async () => {
                        const rows = await sheet.getRows();
                        const row = rows.find(r => r.get('id') === updates.id);
                        if (row) { row.assign(dbUpdates); await row.save(); }
                    };
                    await Promise.race([
                        updatePromise(),
                        new Promise((_, reject) => setTimeout(() => reject(new Error('GS Sync Timeout')), 3000))
                    ]);
                } catch (e: any) {
                    console.error('GS Mirror Error, queuing:', e.message);
                    await supabase.from('gs_sync_queue').insert({
                        table_name: 'employees',
                        action: 'update',
                        payload: dbUpdates,
                        error_message: e.message
                    });
                }

                const updatedRecord = sbData ? sbData[0] : updates;
                const { password: _pwd, ...safeUpdated } = updatedRecord || {};
                return res.status(200).json(safeUpdated);
            }

            case 'DELETE': {
                if (!requireRolesOrPermissions(req, res, { roles: ['admin'], permissions: ['employees.manage'] })) return;
                const { id, ids } = req.body;
                const targetIds = Array.isArray(ids) ? ids : [id];

                const { error: sbError } = await supabase.from('employees').delete().in('id', targetIds);
                if (sbError) {
                    console.error('SB Delete Error:', sbError);
                    return res.status(500).json({ error: 'Supabase Delete Failed' });
                }

                try {
                    const doc = await getGoogleSheet();
                    const sheet = await getSheetByTitle(doc, 'employees');
                    const deletePromise = async () => {
                        const rows = await sheet.getRows();
                        for (let i = rows.length - 1; i >= 0; i--) {
                            if (targetIds.includes(rows[i].get('id'))) await rows[i].delete();
                        }
                    };
                    await Promise.race([
                        deletePromise(),
                        new Promise((_, reject) => setTimeout(() => reject(new Error('GS Sync Timeout')), 3000))
                    ]);
                } catch (e: any) {
                    console.error('GS Mirror Error, queuing:', e.message);
                    await supabase.from('gs_sync_queue').insert({
                        table_name: 'employees',
                        action: 'delete',
                        payload: { ids: targetIds },
                        error_message: e.message
                    });
                }

                return res.status(200).json({ message: 'Deleted', ids: targetIds });
            }

            default: return res.status(405).json({ error: 'Method Not Allowed' });
        }
    } catch (error: any) {
        console.error('API Error (Employees):', error);
        return res.status(500).json({ error: 'Internal Server Error', details: error.message });
    }
}
