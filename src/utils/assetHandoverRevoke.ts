import type { HRProfile } from '../types';
import { createDefaultBhlItems, type BhlItem } from './assetBhlItems';
import { restoreDefaultAssetsFromHistory, type DefaultHandoverAsset } from './assetHandoverDefault';

export interface HandoverHistoryRecord {
    id?: string;
    employee_id?: string | null;
    receiver_name?: string | null;
    template_type?: 'default' | 'bhl' | string;
    action_type?: 'allocate' | 'revoke' | 'transfer' | string;
    items?: unknown;
    created_at?: string;
}

const normalizeText = (value: unknown): string =>
    String(value || '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLocaleLowerCase('vi-VN');

const parseRecordItems = (rawItems: unknown): any[] => {
    if (Array.isArray(rawItems)) return rawItems;
    if (typeof rawItems === 'string') {
        try {
            const parsed = JSON.parse(rawItems);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }
    return [];
};

const isMatchingEmployee = (
    record: HandoverHistoryRecord,
    employee: Pick<HRProfile, 'id' | 'full_name'> | null,
    receiverName: string
): boolean => {
    const empId = normalizeText(employee?.id);
    const recEmpId = normalizeText(record.employee_id);
    if (empId && recEmpId && empId === recEmpId) return true;

    const targetName = normalizeText(employee?.full_name || receiverName);
    const recName = normalizeText(record.receiver_name);
    return Boolean(targetName && recName && targetName === recName);
};

const getAllocatedRecordsForEmployee = (
    history: HandoverHistoryRecord[],
    templateType: 'bhl' | 'default',
    employee: Pick<HRProfile, 'id' | 'full_name'> | null,
    receiverName: string
): HandoverHistoryRecord[] => {
    return (history || [])
        .filter((record) => {
            const recTemplate = record.template_type || 'bhl';
            const recAction = record.action_type || 'allocate';
            return (
                recTemplate === templateType &&
                recAction === 'allocate' &&
                isMatchingEmployee(record, employee, receiverName)
            );
        })
        .sort((a, b) => {
            const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
            const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
            return ta - tb;
        });
};

const mergeDistinctText = (existing: string, incoming: string): string => {
    const cleanIncoming = incoming.trim();
    if (!cleanIncoming) return existing;
    const cleanExisting = existing.trim();
    if (!cleanExisting) return cleanIncoming;
    const parts = cleanExisting.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.some((p) => p.toLowerCase() === cleanIncoming.toLowerCase())) {
        return cleanExisting;
    }
    return `${cleanExisting}, ${cleanIncoming}`;
};

export interface RevokeBhlLoadResult {
    items: BhlItem[];
    matchedRecordCount: number;
    matchedItemCount: number;
    totalQuantity: number;
}

/**
 * Aggregates all previously handed-over (`allocate`) CCDC-BHLĐ items for an employee
 * into the editable BhlItem list for a revoke (`Thu hồi`) handover record.
 */
export const buildRevokeBhlItemsFromHistory = (
    history: HandoverHistoryRecord[],
    employee: Pick<HRProfile, 'id' | 'full_name'> | null,
    receiverName: string
): RevokeBhlLoadResult => {
    const baseItems = createDefaultBhlItems();
    const matchedRecords = getAllocatedRecordsForEmployee(history, 'bhl', employee, receiverName);

    if (matchedRecords.length === 0) {
        return {
            items: baseItems,
            matchedRecordCount: 0,
            matchedItemCount: 0,
            totalQuantity: 0,
        };
    }

    const items = baseItems.map((item) => ({ ...item, quantity: 0 }));

    matchedRecords.forEach((record) => {
        const recordItems = parseRecordItems(record.items);
        recordItems.forEach((raw) => {
            const itemName = String(raw?.name || raw?.asset_name || '').trim();
            const qty = Math.max(0, Number(raw?.quantity) || 0);
            if (!itemName || qty <= 0) return;

            const normalizedName = normalizeText(itemName);
            const existing = items.find((entry) => normalizeText(entry.name) === normalizedName);
            const serial = String(raw?.serial || raw?.serial_number || '').trim();
            const note = String(raw?.note || '').trim();

            if (existing) {
                existing.quantity += qty;
                existing.serial = mergeDistinctText(existing.serial, serial);
                if (note) existing.note = note;
            } else {
                items.push({
                    stt: items.length + 1,
                    name: itemName,
                    unit: String(raw?.unit || 'Cái'),
                    contract: String(raw?.contract || '≥ 1'),
                    quota: String(raw?.quota || '1/1 NV'),
                    quantity: qty,
                    spec: String(raw?.spec || itemName),
                    serial,
                    note,
                });
            }
        });
    });

    const active = items.filter((i) => i.quantity > 0);
    return {
        items,
        matchedRecordCount: matchedRecords.length,
        matchedItemCount: active.length,
        totalQuantity: active.reduce((sum, i) => sum + i.quantity, 0),
    };
};

export interface RevokeDefaultAssetsResult {
    assets: DefaultHandoverAsset[];
    matchedRecordCount: number;
}

/**
 * Combines an employee's system-assigned assets with any previously handed-over (`allocate`)
 * default-template items (including manual/outside-catalog assets) for a revoke record.
 */
export const buildRevokeDefaultAssetsFromHistory = (
    history: HandoverHistoryRecord[],
    systemAssets: DefaultHandoverAsset[],
    employee: Pick<HRProfile, 'id' | 'full_name'> | null,
    receiverName: string
): RevokeDefaultAssetsResult => {
    const matchedRecords = getAllocatedRecordsForEmployee(history, 'default', employee, receiverName);
    const merged: DefaultHandoverAsset[] = systemAssets.map((a) => ({ ...a }));
    const seenKeys = new Set<string>(
        merged.map((a) => {
            const code = normalizeText(a.asset_code);
            if (code && code !== 'ngoai-ds') return `code:${code}`;
            return `name:${normalizeText(a.asset_name)}|sn:${normalizeText(a.serial_number)}`;
        })
    );

    matchedRecords.forEach((record) => {
        const restored = restoreDefaultAssetsFromHistory(parseRecordItems(record.items));
        restored.forEach((item) => {
            const code = normalizeText(item.asset_code);
            const key =
                code && code !== 'ngoai-ds'
                    ? `code:${code}`
                    : `name:${normalizeText(item.asset_name)}|sn:${normalizeText(item.serial_number)}`;
            if (!seenKeys.has(key)) {
                seenKeys.add(key);
                merged.push(item);
            }
        });
    });

    return {
        assets: merged,
        matchedRecordCount: matchedRecords.length,
    };
};
