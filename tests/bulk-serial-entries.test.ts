import test from 'node:test';
import assert from 'node:assert/strict';
import { splitBulkSerials, formatEntryTime } from '../src/services/bulkSerialEntries.ts';
import { parseSerialInput } from '../src/utils/serialParser.ts';
import { toSheetRow } from '../api_handlers/_utils/syncQueue.ts';

test('splitBulkSerials splits multi-line (char 10/13), comma, semicolon, tab, and space-separated cluster serials into unique rows', () => {
    const raw = `SN0001, SN0002; SN0003${String.fromCharCode(10)}SN0004\r\nSN0005\tSN0006   SN0002`;
    const result = splitBulkSerials(raw);
    assert.deepEqual(result, ['SN0001', 'SN0002', 'SN0003', 'SN0004', 'SN0005', 'SN0006']);
});

test('splitBulkSerials keeps multi-line numeric serials starting with 01 intact instead of treating as one GS1 block', () => {
    const raw = `0112345678901234${String.fromCharCode(10)}0112345678901235,0112345678901236;0112345678901237`;
    const result = splitBulkSerials(raw);
    assert.deepEqual(result, [
        '0112345678901234',
        '0112345678901235',
        '0112345678901236',
        '0112345678901237',
    ]);
});

test('splitBulkSerials detects concatenated cluster serials sharing a common prefix', () => {
    const raw = 'VTEL20260001VTEL20260002VTEL20260003';
    const result = splitBulkSerials(raw);
    assert.deepEqual(result, ['VTEL20260001', 'VTEL20260002', 'VTEL20260003']);
});

test('parseSerialInput (used by Outbound & Returns) splits 32-unit AP WiFi 6 carton cluster (concatenated and delimited)', () => {
    const expected = Array.from({ length: 32 }, (_, i) => `VTGR8347${String(i + 1).padStart(4, '0')}`);
    assert.deepEqual(parseSerialInput(expected.join('')), expected);
    assert.deepEqual(parseSerialInput(expected.join(String.fromCharCode(10))), expected);
    assert.deepEqual(parseSerialInput(expected.join(', ')), expected);
});

test('formatEntryTime formats ISO timestamps into Vietnamese dd/MM/yyyy HH:mm:ss', () => {
    const formatted = formatEntryTime('2026-12-07T06:30:15.000Z');
    assert.equal(formatted, '07/12/2026 13:30:15');
});

test('toSheetRow preserves serial_code as string and formats entry_time for bulk_serial_entries', () => {
    const row = toSheetRow(
        {
            id: 'uuid-1',
            entry_time: '2026-12-07T06:30:15.000Z',
            product_id: 'P001',
            product_name: 'ONT WiFi 6',
            serial_code: 12345678901234,
            quantity: 1,
            unit_price: 550000,
            district: 'Q12',
            item_status: 'Hàng mới',
        },
        'bulk_serial_entries'
    );
    assert.equal(typeof row.serial_code, 'string');
    assert.equal(row.serial_code, '12345678901234');
    assert.equal(row.entry_time, '07/12/2026 13:30:15');
    assert.equal(row.quantity, 1);
});
