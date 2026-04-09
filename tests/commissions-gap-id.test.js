import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { findNextCommissionId } from '../functions/api/commission-id.js';

function setupDb() {
    const db = new Database(':memory:');
    db.exec(`
        CREATE TABLE Commissions (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL
        )
    `);
    return db;
}

describe('commission gap-fill ID assignment', () => {
    let db;

    beforeEach(() => { db = setupDb(); });
    afterEach(() => { db.close(); });

    it('returns 1 when the table is empty', () => {
        expect(findNextCommissionId(db)).toBe(1);
    });

    it('returns lowest gap for existing IDs {1,2,3,5,6,15,19}', () => {
        for (const id of [1, 2, 3, 5, 6, 15, 19]) {
            db.prepare('INSERT INTO Commissions (id, name) VALUES (?, ?)').run(id, 'existing');
        }
        expect(findNextCommissionId(db)).toBe(4);
    });

    it('returns max+1 when there are no gaps', () => {
        for (const id of [1, 2, 3]) {
            db.prepare('INSERT INTO Commissions (id, name) VALUES (?, ?)').run(id, 'existing');
        }
        expect(findNextCommissionId(db)).toBe(4);
    });

    it('fills gaps sequentially across multiple inserts', () => {
        for (const id of [1, 2, 3, 5]) {
            db.prepare('INSERT INTO Commissions (id, name) VALUES (?, ?)').run(id, 'existing');
        }

        const id1 = findNextCommissionId(db);
        db.prepare('INSERT INTO Commissions (id, name) VALUES (?, ?)').run(id1, 'new1');

        const id2 = findNextCommissionId(db);
        db.prepare('INSERT INTO Commissions (id, name) VALUES (?, ?)').run(id2, 'new2');

        expect(id1).toBe(4);
        expect(id2).toBe(6);
    });
});
