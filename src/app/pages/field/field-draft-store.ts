// Offline field drafts and their supporting project data are kept in IndexedDB.
import { Injectable } from '@angular/core';
import type { fieldEmployeeSchema } from '../../../shared/field-report';
import type { z } from 'zod';
import type { FieldProject } from '../../../shared/field-project';
import {
  fieldDraftVersion,
  type FieldDraft,
  type FieldDraftVersion,
} from './field-draft';

@Injectable({ providedIn: 'root' })
export class FieldDraftStore {
  private database?: Promise<IDBDatabase>;

  async listDrafts(
    userId: string
  ): Promise<{ drafts: FieldDraft[]; unreadable: number }> {
    const stored: unknown[] = await this.request('drafts', 'readonly', store =>
      store.index('userId').getAll(userId)
    );
    if (!stored.length) return { drafts: [], unreadable: 0 };
    const { fieldDraftSchema } = await import('./field-draft-schema');
    const drafts: FieldDraft[] = [];
    for (const record of stored) {
      const parsed = fieldDraftSchema.safeParse(record);
      if (parsed.success) drafts.push(parsed.data);
    }
    drafts.sort((a, b) => b.savedAt - a.savedAt);
    return { drafts, unreadable: stored.length - drafts.length };
  }

  saveDraft(
    draft: FieldDraft,
    expected: FieldDraftVersion | undefined
  ): Promise<boolean> {
    return this.changeDraft(draft.userId, draft.id, expected, store => {
      store.put(draft);
    });
  }

  markSubmitted(draft: FieldDraft): Promise<boolean> {
    return this.changeDraft(
      draft.userId,
      draft.id,
      fieldDraftVersion(draft),
      store => {
        // The server receipt confirms the photos are safely stored remotely.
        store.put({ ...draft, photos: [], submissionState: 'submitted' });
      },
      true
    );
  }

  returnToDraft(draft: FieldDraft): Promise<boolean> {
    return this.changeDraft(
      draft.userId,
      draft.id,
      fieldDraftVersion(draft),
      store => {
        store.put({
          ...draft,
          submissionState: 'draft',
          report: undefined,
          revision: crypto.randomUUID(),
        });
      },
      true
    );
  }

  deleteDraft(draft: FieldDraft): Promise<boolean> {
    return this.changeDraft(
      draft.userId,
      draft.id,
      fieldDraftVersion(draft),
      store => {
        store.delete([draft.userId, draft.id]);
      }
    );
  }

  async loadProjects(userId: string): Promise<FieldProject[]> {
    const stored: unknown = await this.request('projects', 'readonly', store =>
      store.get(userId)
    );
    if (stored === undefined) return [];
    const { fieldProjectsSchema } =
      await import('../../../shared/field-project');
    return fieldProjectsSchema.parse(stored);
  }

  async saveProjects(userId: string, projects: FieldProject[]): Promise<void> {
    await this.request('projects', 'readwrite', store =>
      store.put(projects, userId)
    );
  }

  async saveRoster(
    userId: string,
    projectId: string,
    employees: z.infer<typeof fieldEmployeeSchema>[]
  ): Promise<void> {
    await this.request('projects', 'readwrite', store =>
      store.put(employees, `${userId}:roster:${projectId}`)
    );
  }
  async loadRoster(
    userId: string,
    projectId: string
  ): Promise<z.infer<typeof fieldEmployeeSchema>[]> {
    const stored: unknown = await this.request('projects', 'readonly', store =>
      store.get(`${userId}:roster:${projectId}`)
    );
    const { fieldEmployeeSchema } =
      await import('../../../shared/field-report');
    return fieldEmployeeSchema.array().parse(stored ?? []);
  }

  private async changeDraft(
    userId: string,
    id: string,
    expected: FieldDraftVersion | undefined,
    apply: (store: IDBObjectStore) => void,
    allowSubmitted = false
  ): Promise<boolean> {
    const { fieldDraftSchema } = await import('./field-draft-schema');
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('drafts', 'readwrite');
      const store = transaction.objectStore('drafts');
      const request = store.get([userId, id]);
      let changed = false;
      request.onsuccess = () => {
        const current: unknown = request.result;
        // Skip stale writes so another tab's newer draft doesn't get overwritten.
        if (current === undefined) {
          if (expected !== undefined) return;
        } else {
          const parsed = fieldDraftSchema.safeParse(current);
          if (!parsed.success || fieldDraftVersion(parsed.data) !== expected)
            return;
          if (parsed.data.submissionState !== 'draft' && !allowSubmitted)
            return;
        }
        apply(store);
        changed = true;
      };
      transaction.oncomplete = () => {
        resolve(changed);
      };
      transaction.onabort = () => {
        reject(
          transaction.error ?? new Error('Field draft could not be changed')
        );
      };
    });
  }

  private open(): Promise<IDBDatabase> {
    this.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('intex-field', 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        database
          .createObjectStore('drafts', { keyPath: ['userId', 'id'] })
          .createIndex('userId', 'userId');
        database.createObjectStore('projects');
      };
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(request.error ?? new Error('Unable to open field storage'));
      };
    }).catch((error: unknown) => {
      this.database = undefined;
      throw error;
    });
    return this.database;
  }

  private async request<T>(
    name: string,
    mode: IDBTransactionMode,
    execute: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(name, mode);
      const request = execute(transaction.objectStore(name));
      transaction.oncomplete = () => {
        resolve(request.result);
      };
      transaction.onabort = () => {
        reject(
          transaction.error ?? new Error('Field storage operation aborted')
        );
      };
    });
  }
}
