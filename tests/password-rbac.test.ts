import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPassword, isHashedPassword, verifyPassword } from '../api_handlers/_utils/passwordAuth.ts';
import { sessionHasPermission, sessionHasRole } from '../api_handlers/_utils/rbac.ts';

test('hashPassword creates scrypt hash and verifyPassword accepts matching password', () => {
    const hashed = hashPassword('MatKhau@123');
    assert.equal(isHashedPassword(hashed), true);
    assert.notEqual(hashed, 'MatKhau@123');
    assert.equal(verifyPassword('MatKhau@123', hashed), true);
    assert.equal(verifyPassword('SaiMatKhau', hashed), false);
});

test('verifyPassword remains backward-compatible with legacy plaintext passwords', () => {
    assert.equal(isHashedPassword('legacy123'), false);
    assert.equal(verifyPassword('legacy123', 'legacy123'), true);
    assert.equal(verifyPassword('wrong123', 'legacy123'), false);
    assert.equal(verifyPassword('', 'legacy123'), false);
});

test('RBAC helpers enforce role and permission checks when session is present', () => {
    const staff = { id: 'u1', email: 'staff@example.com', role: 'staff', permissions: ['inventory.view'] };
    const admin = { id: 'u2', email: 'admin@example.com', role: 'admin', permissions: ['*'] };

    assert.equal(sessionHasRole(staff, ['admin']), false);
    assert.equal(sessionHasRole(admin, ['admin']), true);
    assert.equal(sessionHasPermission(staff, ['employees.manage']), false);
    assert.equal(sessionHasPermission(staff, ['inventory.view']), true);
    assert.equal(sessionHasPermission(admin, ['employees.manage']), true);
});
