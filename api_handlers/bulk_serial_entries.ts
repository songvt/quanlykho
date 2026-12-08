import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { AppSession } from './_utils/appSession.js';
import { runSyncQueue } from './_utils/syncQueue.js';

type RequestWithSession = VercelRequest & { appSession?: AppSession };

const TABLE_NAME = 'bulk_serial_entries';

function getDatabase() {
    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const key =
        process.env.SUPABASE_SECRET_KEY ||
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.SUPABASE_ANON_KEY ||
        process.env.VITE_SUPABASE_ANON_KEY;
    if (!url || !key) {
        throw new Error('Bulk serial database is not configured');
    }
    return createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

function hasPermission(session: AppSession | undefined, permission: string): boolean {
    if (!session) return false;
    if (session.role === 'admin') return true;
    return Array.isArray(session.permissions) && (
        session.permissions.includes('*') || session.permissions.includes(permission)
    );
}

function canView(session: AppSession | undefined): boolean {
    if (!session) return false;
    return (
        session.role === 'admin' ||
        session.role === 'manager' ||
        hasPermission(session, 'inbound.view') ||
        hasPermission(session, 'inbound.create') ||
        hasPermission(session, 'inventory.view') ||
        hasPermission(session, 'inventory.manage')
    );
}

function canManage(session: AppSession | undefined): boolean {
    if (!session) return false;
    return (
        session.role === 'admin' ||
        session.role === 'manager' ||
        hasPermission(session, 'inbound.create') ||
        hasPermission(session, 'inbound.view') ||
        hasPermission(session, 'inventory.manage')
    );
}

async function fetchAllBulkSerialEntries(db: ReturnType<typeof getDatabase>) {
    const pageSize = 1000;
    const allRows: any[] = [];
    let from = 0;

    while (true) {
        const { data, error } = await db
            .from(TABLE_NAME)
            .select('*')
            .order('entry_time', { ascending: false })
            .range(from, from + pageSize - 1);

        if (error) throw error;
        if (!data || data.length === 0) break;
        allRows.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
    }

    return allRows;
}

export default async function handler(req: RequestWithSession, res: VercelResponse) {
    const allowedMethods = ['GET', 'POST', 'DELETE'];
    if (!allowedMethods.includes(req.method || '')) {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    const session = req.appSession;
    const requireAuth = Boolean(process.env.APP_SESSION_SECRET);
    if (requireAuth) {
        if (!session) {
            return res.status(401).json({ error: 'Yêu cầu đăng nhập lại' });
        }
        if (req.method === 'GET' && !canView(session)) {
            return res.status(403).json({ error: 'Bạn không có quyền xem dữ liệu nhập serial hàng loạt' });
        }
        if ((req.method === 'POST' || req.method === 'DELETE') && !canManage(session)) {
            return res.status(403).json({ error: 'Bạn không có quyền cập nhật dữ liệu nhập serial hàng loạt' });
        }
    }

    let db: ReturnType<typeof getDatabase>;
    try {
        db = getDatabase();
    } catch (e: any) {
        return res.status(503).json({ error: e?.message || 'Database chưa được cấu hình' });
    }

    try {
        if (req.method === 'GET') {
            const rows = await fetchAllBulkSerialEntries(db);
            return res.status(200).json({ data: rows });
        }

        if (req.method === 'POST') {
            const { action } = req.body || {};

            // Thủ công đồng bộ toàn bộ bảng Supabase -> Google Sheets
            if (action === 'sync_sheet') {
                const allRows = await fetchAllBulkSerialEntries(db);
                const { error: queueErr } = await db.from('gs_sync_queue').insert({
                    table_name: TABLE_NAME,
                    action: 'replace',
                    payload: allRows,
                });
                if (queueErr) throw queueErr;

                const syncResult = await runSyncQueue();
                return res.status(200).json({
                    ok: true,
                    count: allRows.length,
                    syncResult,
                });
            }

            const productId = text(req.body?.product_id);
            const district = text(req.body?.district);
            const itemStatus = text(req.body?.item_status);
            const rawSerials = Array.isArray(req.body?.serials) ? req.body.serials : [];

            const serials: string[] = [];
            const seen = new Set<string>();
            for (const item of rawSerials) {
                const cleaned = text(item);
                if (!cleaned) continue;
                const key = cleaned.toLowerCase();
                if (!seen.has(key)) {
                    seen.add(key);
                    serials.push(cleaned);
                }
            }

            if (!productId) {
                return res.status(422).json({ error: 'Vui lòng chọn vật tư' });
            }
            if (!district) {
                return res.status(422).json({ error: 'Vui lòng chọn Quận/Huyện' });
            }
            if (!itemStatus) {
                return res.status(422).json({ error: 'Vui lòng chọn Trạng thái' });
            }
            if (serials.length === 0) {
                return res.status(422).json({ error: 'Vui lòng nhập ít nhất 1 mã serial' });
            }

            // Lấy thông tin tên vật tư và đơn giá trực tiếp từ bảng products
            const { data: product, error: productError } = await db
                .from('products')
                .select('id, item_code, name, unit_price')
                .eq('id', productId)
                .maybeSingle();

            if (productError) throw productError;
            if (!product) {
                return res.status(404).json({ error: 'Không tìm thấy vật tư trong bảng sản phẩm' });
            }

            const nowIso = new Date().toISOString();
            const unitPrice = Number(product.unit_price) || 0;
            const createdBy = text(req.body?.created_by) || session?.email || session?.id || 'system';

            const recordsToInsert = serials.map((serialCode) => ({
                entry_time: nowIso,
                product_id: product.id,
                item_code: product.item_code || null,
                product_name: product.name,
                serial_code: serialCode,
                quantity: 1,
                unit_price: unitPrice,
                district,
                item_status: itemStatus,
                created_by: createdBy,
                created_at: nowIso,
                updated_at: nowIso,
            }));

            const insertedRows: any[] = [];
            const chunkSize = 500;
            for (let i = 0; i < recordsToInsert.length; i += chunkSize) {
                const chunk = recordsToInsert.slice(i, i + chunkSize);
                const { data: inserted, error: insertError } = await db
                    .from(TABLE_NAME)
                    .insert(chunk)
                    .select('*');
                if (insertError) throw insertError;
                if (inserted) insertedRows.push(...inserted);
            }

            let syncQueued = true;
            try {
                const { error: queueError } = await db.from('gs_sync_queue').insert({
                    table_name: TABLE_NAME,
                    action: 'insert',
                    payload: insertedRows,
                });
                if (queueError) throw queueError;
                // Await sync briefly (up to 4.5s) so Vercel serverless completes Google Sheets sync immediately
                await Promise.race([
                    runSyncQueue().catch((err) => console.error('[BulkSerial Sync Trigger] Error:', err)),
                    new Promise((resolve) => setTimeout(resolve, 4500)),
                ]);
            } catch (queueErr) {
                console.error('[BulkSerial Queue Error]:', queueErr);
                syncQueued = false;
            }

            return res.status(201).json({ data: insertedRows, syncQueued });
        }

        if (req.method === 'DELETE') {
            const singleId = text(req.body?.id) || text(req.query?.id);
            const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : singleId ? [singleId] : [];
            const ids = [...new Set(rawIds.map((v: unknown) => text(v)).filter(Boolean))];

            if (ids.length === 0) {
                return res.status(422).json({ error: 'Thiếu mã dòng cần xóa' });
            }

            const chunkSize = 500;
            for (let i = 0; i < ids.length; i += chunkSize) {
                const { error: deleteError } = await db
                    .from(TABLE_NAME)
                    .delete()
                    .in('id', ids.slice(i, i + chunkSize));
                if (deleteError) throw deleteError;
            }

            let syncQueued = true;
            try {
                if (ids.length > 5) {
                    // Khi xóa nhiều dòng, dùng replace toàn bảng để tránh timeout/rate-limit xóa từng dòng trên Google Sheets
                    const remainingRows = await fetchAllBulkSerialEntries(db);
                    const { error: queueError } = await db.from('gs_sync_queue').insert({
                        table_name: TABLE_NAME,
                        action: 'replace',
                        payload: remainingRows,
                    });
                    if (queueError) throw queueError;
                } else {
                    const { error: queueError } = await db.from('gs_sync_queue').insert({
                        table_name: TABLE_NAME,
                        action: 'delete',
                        payload: { ids },
                    });
                    if (queueError) throw queueError;
                }
                await Promise.race([
                    runSyncQueue().catch((err) => console.error('[BulkSerial Delete Sync Trigger] Error:', err)),
                    new Promise((resolve) => setTimeout(resolve, 8500)),
                ]);
            } catch (queueErr) {
                console.error('[BulkSerial Delete Queue Error]:', queueErr);
                syncQueued = false;
            }

            return res.status(200).json({ deletedIds: ids, syncQueued });
        }

        return res.status(405).json({ error: 'Method Not Allowed' });
    } catch (e: any) {
        console.error('[BulkSerial API Error]:', e);
        return res.status(500).json({ error: e?.message || 'Lỗi xử lý dữ liệu nhập serial hàng loạt' });
    }
}
