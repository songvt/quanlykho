import { parseSerialInput, tryDetectConcatenated, SEPARATORS } from '../utils/serialParser';

export interface BulkSerialEntry {
    id: string;
    entry_time: string;
    product_id: string;
    item_code?: string | null;
    product_name: string;
    serial_code: string;
    quantity: number;
    unit_price: number;
    district: string;
    item_status: string;
    created_by?: string | null;
    created_at?: string;
    updated_at?: string;
}

export const BULK_SERIAL_DISTRICTS = ['Q12', 'HMN', 'CCI'] as const;

export const BULK_SERIAL_STATUSES = [
    'Hàng mới',
    'Hàng thu hồi bảo hành',
    'Hàng thu hồi',
] as const;

/**
 * Tách chuỗi serial đơn hoặc serial chùm (ngăn cách bởi khoảng trắng, dấu phẩy ",",
 * dấu chấm phẩy ";", xuống dòng char(10)/char(13), tab, dấu "|", hoặc mã GS1/ghép liền)
 * thành mảng các serial riêng lẻ (không trùng, giữ nguyên thứ tự).
 */
export function splitBulkSerials(rawInput: string): string[] {
    if (!rawInput || !rawInput.trim()) return [];

    // Nếu chuỗi có chứa các ký tự phân tách chùm phổ biến (khoảng trắng, , ; | tab, char(10), char(13))
    // thì tách theo từng phần tử trước.
    const clusterDelimiterRegex = /[\r\n\t\s,;|]+/;
    const hasClusterDelimiter = clusterDelimiterRegex.test(rawInput);

    // Ký tự GS1 thực sự (control chars GS/RS/FS/EOT, symbology ID hoặc human-readable "(01)")
    const hasExplicitGS1Marker = (s: string) =>
        s.includes(SEPARATORS.GS) ||
        s.includes(SEPARATORS.RS) ||
        s.includes(SEPARATORS.FS) ||
        s.includes(SEPARATORS.EOT) ||
        /^\](d2|C1|Q\d|e\d)/.test(s) ||
        /^\(\d{2,4}\)/.test(s);

    const rawTokens = hasClusterDelimiter
        ? rawInput.split(clusterDelimiterRegex).map((s) => s.trim()).filter(Boolean)
        : [rawInput.trim()];

    const results: string[] = [];
    const seen = new Set<string>();

    for (const token of rawTokens) {
        let extracted: string[];
        if (hasExplicitGS1Marker(token)) {
            extracted = parseSerialInput(token);
        } else if (token.length > 25) {
            extracted = tryDetectConcatenated(token);
        } else {
            extracted = [token];
        }

        for (const serial of extracted) {
            const cleaned = serial.trim();
            if (!cleaned) continue;
            const key = cleaned.toLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                results.push(cleaned);
            }
        }
    }

    return results;
}

/**
 * Định dạng thời gian hiển thị theo múi giờ Việt Nam (dd/MM/yyyy HH:mm:ss).
 */
export function formatEntryTime(value?: string | null): string {
    if (!value) return '-';
    const d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    const parts = new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    }).formatToParts(d);
    const get = (type: string) => parts.find(p => p.type === type)?.value || '00';
    return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

async function parseJsonResponse(res: Response) {
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
        const msg = typeof body?.error === 'string'
            ? body.error
            : body?.error?.message || `HTTP ${res.status}`;
        throw new Error(msg);
    }
    return body;
}

export const bulkSerialEntriesService = {
    async fetchAll(): Promise<BulkSerialEntry[]> {
        const res = await fetch('/api/bulk-serial-entries');
        const body = await parseJsonResponse(res);
        return Array.isArray(body?.data) ? body.data : [];
    },

    async createBatch(payload: {
        product_id: string;
        serials: string[];
        district: string;
        item_status: string;
        created_by?: string;
    }): Promise<{ data: BulkSerialEntry[]; syncQueued: boolean }> {
        const res = await fetch('/api/bulk-serial-entries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const body = await parseJsonResponse(res);
        return {
            data: Array.isArray(body?.data) ? body.data : [],
            syncQueued: Boolean(body?.syncQueued),
        };
    },

    async deleteByIds(ids: string[]): Promise<{ deletedIds: string[]; syncQueued: boolean }> {
        const res = await fetch('/api/bulk-serial-entries', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids }),
        });
        const body = await parseJsonResponse(res);
        return {
            deletedIds: Array.isArray(body?.deletedIds) ? body.deletedIds : ids,
            syncQueued: Boolean(body?.syncQueued),
        };
    },

    async syncToGoogleSheet(): Promise<{ ok: boolean; count: number }> {
        const res = await fetch('/api/bulk-serial-entries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'sync_sheet' }),
        });
        return await parseJsonResponse(res);
    },
};
