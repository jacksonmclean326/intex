// Shared field draft types and labels used by the offline report flow.
import type { FieldReport } from '../../../shared/field-report';
import type { FieldDraft, FieldDraftValues } from './field-draft-schema';
export type {
  FieldDraft,
  FieldDraftValues,
  DraftPhoto,
} from './field-draft-schema';

export const fieldEntryLabels = {
  visit: 'Project visit',
  people_served: 'People served',
  business_metrics: 'Business metrics',
  story: 'Story',
} satisfies Record<FieldReport['entryType'], string>;

export const fieldEntryTypes = [
  'visit',
  'people_served',
  'business_metrics',
  'story',
] satisfies FieldReport['entryType'][];

export type FieldDraftVersion = string | number;

export function fieldDraftVersion(draft: FieldDraft): FieldDraftVersion {
  return draft.revision ?? draft.savedAt;
}

export function newFieldDraft(): FieldDraftValues {
  const date = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Pacific/Guadalcanal',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  return {
    projectId: '',
    entryType: '',
    date,
    latitude: null,
    longitude: null,
    peopleServed: null,
    hours: null,
    revenue: null,
    representativeName: '',
    representativeEmail: '',
    consentDate: date,
    note: '',
    employees: [],
    consents: [],
  };
}
