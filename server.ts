import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import cron from 'node-cron';
import { applySecurityHeaders, isCorsOriginAllowed, isProduction } from './api_handlers/_utils/httpSecurity.js';
import { readBearerSession } from './api_handlers/_utils/appSession.js';

import productsHandler from './api_handlers/products.js';
import employeesHandler from './api_handlers/employees.js';
import transactionsHandler from './api_handlers/transactions.js';
import ordersHandler from './api_handlers/orders.js';
import assetsHandler from './api_handlers/assets.js';
import auditsHandler from './api_handlers/audits.js';
import periodicAssetAuditsHandler from './api_handlers/periodic_asset_audits.js';
import settlementsHandler from './api_handlers/settlements.js';
import systemUtilsHandler from './api_handlers/system_utils.js';
import systemConfigHandler from './api_handlers/system_config.js';
import zaloHandler from './api_handlers/zalo.js';
import geminiHandler from './api_handlers/gemini.js';
import documentSummaryHandler from './api_handlers/document_summary.js';
import ocrHandler from './api_handlers/ocr.js';
import trinhkyHandler from './api_handlers/trinhky.js';
import omnivoiceHandler from './api_handlers/omnivoice.js';
import cronSyncHandler from './api_handlers/cron-sync.js';
import cronSyncStockHandler from './api_handlers/cron-sync-stock.js';
import weeklyBackupHandler from './api_handlers/weekly-backup.js';
import uploadInventoryNVHandler from './api_handlers/upload_inventory_nv.js';
import uploadInventoryDonViHandler from './api_handlers/upload_inventory_donvi.js';
import syncWarehouseShelvesHandler from './api_handlers/sync-warehouse-shelves.js';
import imageControlHandler from './api_handlers/image_control.js';
import examCampaignsHandler from './api_handlers/exam_campaigns.js';
import bulkSerialEntriesHandler from './api_handlers/bulk_serial_entries.js';

const app = express();
const PORT = process.env.PORT || 3001;
const corsOptions = {
    origin: (origin: string | undefined, callback: (error: Error | null, allowed?: boolean) => void) => {
        callback(null, isCorsOriginAllowed(origin));
    }
};

// Middleware
app.disable('x-powered-by');
app.use(compression());
app.use((_, res, next) => {
    applySecurityHeaders(res);
    next();
});
app.use(cors(corsOptions));
app.use((req, res, next) => {
    const start = Date.now();
    console.log(`[REQ] ${req.method} ${req.url}`);
    res.on('finish', () => {
        console.log(`[RES] ${req.method} ${req.url} -> ${res.statusCode} (${Date.now() - start}ms)`);
    });
    next();
});
// Giới hạn payload theo nhóm route: 2MB mặc định, 25MB cho các route upload/OCR/import lớn ở local
const LARGE_PAYLOAD_PREFIXES = [
    '/api/ocr',
    '/api/document-summary',
    '/api/drive_upload',
    '/api/image-control',
    '/api/trinhky',
    '/api/upload_inventory_nv',
    '/api/upload_inventory_donvi',
    '/api/assets',
    '/api/asset_handovers',
    '/api/employees',
    '/api/hr_profiles',
    '/api/transactions',
    '/api/bulk-serial-entries',
    '/api/audits',
    '/api/settlement_',
];
const standardJsonParser = express.json({ limit: '2mb' });
const largeJsonParser = express.json({ limit: '25mb' });
const standardUrlencodedParser = express.urlencoded({ limit: '2mb', extended: true });
const largeUrlencodedParser = express.urlencoded({ limit: '25mb', extended: true });

app.use((req, res, next) => {
    const isLarge = LARGE_PAYLOAD_PREFIXES.some((prefix) => req.path.startsWith(prefix));
    return (isLarge ? largeJsonParser : standardJsonParser)(req, res, next);
});
app.use((req, res, next) => {
    const isLarge = LARGE_PAYLOAD_PREFIXES.some((prefix) => req.path.startsWith(prefix));
    return (isLarge ? largeUrlencodedParser : standardUrlencodedParser)(req, res, next);
});
app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err?.type === 'entity.too.large' || err?.status === 413) {
        return res.status(413).json({ error: 'Dữ liệu gửi lên vượt quá giới hạn cho phép.' });
    }
    return next(err);
});
app.use((req, res, next) => {
    const sessionSecret = process.env.APP_SESSION_SECRET;
    if (!sessionSecret || req.method === 'OPTIONS') return next();
    if (req.path === '/api/employees' && req.method === 'POST' && req.body?.action === 'login') return next();
    if (req.path.startsWith('/api/cron-') && process.env.CRON_SECRET && req.headers.authorization === `Bearer ${process.env.CRON_SECRET}`) return next();
    const session = readBearerSession(req.headers.authorization, sessionSecret);
    if (!session) {
        if (!isProduction()) return next();
        return res.status(401).json({ error: 'Unauthorized' });
    }
    (req as express.Request & { appSession?: unknown }).appSession = session;
    return next();
});

// Function to cast Express req/res to Vercel/Next.js signature
const createVercelHandler = (handler: any) => {
    return async (req: express.Request, res: express.Response) => {
        try {
            await handler(req, res);
        } catch (error) {
            console.error('Unhandled Server Error:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    };
};

// Mount the API endpoints explicitly
app.all('/api/products', createVercelHandler(productsHandler));
app.all('/api/employees', createVercelHandler(employeesHandler));
app.all('/api/transactions', createVercelHandler(transactionsHandler));
app.all('/api/orders', createVercelHandler(ordersHandler));
app.all('/api/assets', createVercelHandler(assetsHandler));
app.all('/api/audits', createVercelHandler(auditsHandler));
app.all('/api/periodic_asset_audits', createVercelHandler(periodicAssetAuditsHandler));
app.all('/api/zalo', createVercelHandler(zaloHandler));
app.all('/api/gemini', createVercelHandler(geminiHandler));
app.all('/api/document-summary', createVercelHandler(documentSummaryHandler));
app.all('/api/ocr', createVercelHandler(ocrHandler));
app.all('/api/trinhky', createVercelHandler(trinhkyHandler));
app.all('/api/omnivoice', createVercelHandler(omnivoiceHandler));
app.all('/api/system_config', createVercelHandler(systemConfigHandler));
app.all('/api/cron-sync', createVercelHandler(cronSyncHandler));
app.all('/api/cron-sync-stock', createVercelHandler(cronSyncStockHandler));
app.all('/api/weekly-backup', createVercelHandler(weeklyBackupHandler));
app.all('/api/upload_inventory_nv', createVercelHandler(uploadInventoryNVHandler));
app.all('/api/upload_inventory_donvi', createVercelHandler(uploadInventoryDonViHandler));
app.all('/api/sync-warehouse-shelves', createVercelHandler(syncWarehouseShelvesHandler));
app.all('/api/image-control', createVercelHandler(imageControlHandler));
app.all('/api/exam-campaigns', createVercelHandler(examCampaignsHandler));
app.all('/api/bulk-serial-entries', createVercelHandler(bulkSerialEntriesHandler));

// Helper to safely override Express prototype query getter
const setQueryType = (req: express.Request, type: string) => {
    Object.defineProperty(req, 'query', {
        value: { ...req.query, type },
        writable: true,
        configurable: true,
        enumerable: true
    });
};

// Forwarded routes mimicking Vercel's rewrites in vercel.json
app.all('/api/settlement_history', (req, res) => {
    setQueryType(req, 'history');
    return createVercelHandler(settlementsHandler)(req, res);
});
app.all('/api/settlement_inventory', (req, res) => {
    setQueryType(req, 'inventory');
    return createVercelHandler(settlementsHandler)(req, res);
});
app.all('/api/settlement_outbound', (req, res) => {
    setQueryType(req, 'outbound');
    return createVercelHandler(settlementsHandler)(req, res);
});
app.all('/api/stats', (req, res) => {
    setQueryType(req, 'stats');
    return createVercelHandler(settlementsHandler)(req, res);
});
app.all('/api/asset_handovers', (req, res) => {
    setQueryType(req, 'handovers');
    return createVercelHandler(assetsHandler)(req, res);
});
app.all('/api/asset_logs', (req, res) => {
    setQueryType(req, 'logs');
    return createVercelHandler(assetsHandler)(req, res);
});
app.all('/api/qr_logs', (req, res) => {
    setQueryType(req, 'qr');
    return createVercelHandler(auditsHandler)(req, res);
});
app.all('/api/telegram', (req, res) => {
    setQueryType(req, 'telegram');
    return createVercelHandler(systemUtilsHandler)(req, res);
});
app.all('/api/drive_upload', (req, res) => {
    setQueryType(req, 'drive_upload');
    return createVercelHandler(systemUtilsHandler)(req, res);
});
app.all('/api/hr_profiles', (req, res) => {
    setQueryType(req, 'hr_profiles');
    return createVercelHandler(employeesHandler)(req, res);
});
app.all('/api/kpi_infractions', (req, res) => {
    setQueryType(req, 'kpi_infractions');
    return createVercelHandler(employeesHandler)(req, res);
});
app.all('/api/employee_returns', (req, res) => {
    setQueryType(req, 'employee_returns');
    return createVercelHandler(employeesHandler)(req, res);
});
app.all('/api/district_storekeepers', (req, res) => {
    setQueryType(req, 'district_storekeepers');
    return createVercelHandler(employeesHandler)(req, res);
});

app.get('/api/diagnose', (req, res) => {
    if (isProduction()) return res.status(404).json({ error: 'Not Found' });
    const key = process.env.SUPABASE_ANON_KEY || '';
    return res.json({
        SUPABASE_URL: process.env.SUPABASE_URL,
        VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL,
        ANON_KEY_LENGTH: key.length,
        ANON_KEY_PREVIEW: key ? `${key.substring(0, 10)}...${key.substring(key.length - 10)}` : 'empty',
        GOOGLE_SERVICE_ACCOUNT_CONFIGURED: Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL),
        GOOGLE_PRIVATE_KEY_CONFIGURED: Boolean(process.env.GOOGLE_PRIVATE_KEY),
        GOOGLE_SHEET_ID_CONFIGURED: Boolean(process.env.GOOGLE_SHEET_ID),
        ENV_KEYS: Object.keys(process.env).filter(k => k.includes('SUPABASE') || k.includes('SHEET'))
    });
});

// Chạy tự động đồng bộ hàng hóa mỗi ngày vào lúc 20:00
cron.schedule('0 20 * * *', async () => {
    console.log('[Cron] Đang tự động chạy đồng bộ hàng hóa...');
    try {
        const secret = process.env.CRON_SECRET;
        await fetch(`http://localhost:${PORT}/api/cron-sync-stock`, {
            method: 'POST',
            headers: secret ? { authorization: `Bearer ${secret}` } : undefined,
        });
        console.log('[Cron] Đã gửi request đồng bộ hàng hóa');
    } catch (e) {
        console.error('[Cron] Lỗi tự động đồng bộ hàng hóa:', e);
    }
});

app.listen(PORT, () => {
    console.log(`[Local API Server] Running on http://localhost:${PORT}`);
    console.log(`[Local API Server] Serving endpoints attached to Google Sheets.`);
});
