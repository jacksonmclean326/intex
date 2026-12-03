import { DatePipe, DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  isDevMode,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField, max, min } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MAT_FORM_FIELD_DEFAULT_OPTIONS,
  MatFormField,
  MatHint,
  MatLabel,
} from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';
import type { FieldProject } from '../../../shared/field-project';
import { AuthService } from '../../services/auth/auth.service';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { pillars } from '../our-work/pillars';
import {
  fieldEntryLabels,
  fieldEntryTypes,
  fieldDraftVersion,
  newFieldDraft,
  type DraftPhoto,
  type FieldDraft,
  type FieldDraftVersion,
} from './field-draft';
import { FieldDraftStore } from './field-draft-store';
import { FieldMapComponent, type FieldPoint } from './field-map.component';
import { prepareFieldPhoto } from './field-photo';
import { FieldSync } from './field-sync';
import { FieldEmployeesComponent } from './field-employees.component';
import { FieldPhotoDescriptionComponent } from './field-photo-description.component';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { fetchResult } from '../../services/fetchResult/fetchResult';

function toPoint(
  latitude: number | null,
  longitude: number | null
): FieldPoint | undefined {
  return latitude !== null &&
    longitude !== null &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
    ? { latitude, longitude }
    : undefined;
}

function groupConsents(
  consents: {
    id: string;
    scope: string;
    photoFileKey: string | null;
    subjectName: string;
    consentedOn: string;
    isMinor: boolean;
    guardianName: string | null;
    withdrawalEmail: string | null;
  }[],
  photoIds: Map<string, string>
) {
  const groups = new Map<
    string,
    {
      id: string;
      photoId: string;
      people: {
        id: string;
        name: string;
        consentDate: string;
        isMinor: boolean;
        guardianName: string;
        withdrawalEmail: string;
      }[];
    }
  >();
  for (const consent of consents) {
    const photoId = consent.photoFileKey
      ? (photoIds.get(consent.photoFileKey) ?? '')
      : '';
    const key = consent.scope === 'photo' ? photoId : consent.id;
    const person = {
      id: consent.id,
      name: consent.subjectName,
      consentDate: consent.consentedOn,
      isMinor: consent.isMinor,
      guardianName: consent.guardianName ?? '',
      withdrawalEmail: consent.withdrawalEmail ?? '',
    };
    const group = groups.get(key);
    if (group) group.people.push(person);
    else
      groups.set(key, { id: crypto.randomUUID(), photoId, people: [person] });
  }
  return [...groups.values()];
}

type FieldConsentGroup = FieldDraft['values']['consents'][number];

function newConsentGroup(
  photoId: string,
  consentDate: string
): FieldConsentGroup {
  return {
    id: crypto.randomUUID(),
    photoId,
    people: [
      {
        id: crypto.randomUUID(),
        name: '',
        consentDate,
        isMinor: false,
        guardianName: '',
        withdrawalEmail: '',
      },
    ],
  };
}

@Component({
  selector: 'app-field',
  imports: [
    DatePipe,
    FieldMapComponent,
    FieldEmployeesComponent,
    FieldPhotoDescriptionComponent,
    FormField,
    MatButton,
    MatCheckbox,
    MatFormField,
    MatHint,
    MatInput,
    MatLabel,
  ],
  providers: [
    {
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: { appearance: 'outline', subscriptSizing: 'dynamic' },
    },
  ],
  templateUrl: './field.page.html',
  styleUrl: './field.page.scss',
  host: {
    '(window:online)': 'reconnect()',
    '(window:offline)': 'disconnect()',
    '(window:beforeunload)': 'protectUnsavedDraft($event)',
  },
})
export class FieldPage {
  private readonly auth = inject(AuthService);
  private readonly store = inject(FieldDraftStore);
  protected readonly sync = inject(FieldSync);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly trpc = inject(TRPC_CLIENT);
  protected readonly reports = trpcResource(
    this.trpc.field.listReports.query,
    () => ({})
  );
  protected readonly submissionErrors = signal<string[]>([]);
  protected readonly validationErrors = signal<Record<string, string>>({});
  private correctionOf?: string;
  protected readonly localDrafts = computed(() =>
    this.drafts().filter(draft => draft.submissionState === 'draft')
  );
  protected readonly queuedDrafts = computed(() =>
    this.drafts().filter(draft => draft.submissionState === 'queued')
  );
  private readonly injector = inject(Injector);
  private readonly draftEditor =
    viewChild<ElementRef<HTMLFormElement>>('draftEditor');
  protected readonly formValues = signal(newFieldDraft());
  protected readonly draftId = signal<string>(crypto.randomUUID());
  private readonly reload = signal(0);
  private savedVersion?: FieldDraftVersion;
  private locationRequest = 0;
  private locationTimeout?: number;
  private displayedUserId?: string;
  private reportsRequest?: AbortController;
  private readonly catalog = trpcResource(
    inject(TRPC_CLIENT).field.listProjects.query,
    () => ({})
  );

  protected readonly online = signal(
    typeof window !== 'undefined' &&
      navigator.onLine &&
      !this.auth.fieldConnectionUnavailable()
  );
  protected readonly canCheckConnection = computed(
    () =>
      !this.online() &&
      this.auth.fieldConnectionUnavailable() &&
      navigator.onLine
  );
  protected readonly offlineLaunchUnavailable = signal(false);
  protected readonly projects = signal<FieldProject[]>([]);
  protected readonly drafts = signal<FieldDraft[]>([]);
  protected readonly entry = form(this.formValues, fields => {
    min(fields.latitude, -90);
    max(fields.latitude, 90);
    min(fields.longitude, -180);
    max(fields.longitude, 180);
    min(fields.peopleServed, 0);
    max(fields.peopleServed, 10_000_000);
    min(fields.hours, 0);
    min(fields.revenue, 0);
  });
  protected readonly types = fieldEntryTypes;
  protected readonly labels = fieldEntryLabels;
  protected readonly pillars = pillars;
  protected readonly loading = signal(true);
  protected readonly catalogUnavailable = signal(false);
  protected readonly storageUnavailable = signal(false);
  protected readonly unreadableDrafts = signal(0);
  protected readonly draftListStatus = signal('');
  protected readonly hasConflict = signal(false);
  protected readonly showMap = signal(false);
  protected readonly locationStatus = signal('');
  protected readonly locationStatusType = signal<
    'success' | 'error' | 'pending' | ''
  >('');
  private readonly saveStatus = signal<
    { message: string; error?: boolean; reportId?: string } | undefined
  >(undefined);
  protected readonly saving = signal(false);
  protected readonly userId = this.auth.fieldUserId;
  protected readonly addingPhotos = signal(false);
  protected readonly photoStatus = signal('');
  protected readonly photos = signal<DraftPhoto[]>([]);
  protected readonly previews = signal<(DraftPhoto & { url: string })[]>([]);
  private readonly photoUrls = new Map<string, { image: Blob; url: string }>();
  private readonly savedState = signal({
    values: this.formValues(),
    photos: this.photos(),
  });
  protected readonly dirty = computed(() => {
    const saved = this.savedState();
    return this.formValues() !== saved.values || this.photos() !== saved.photos;
  });
  protected readonly saveMessage = computed(() => {
    const status = this.saveStatus();
    if (status?.reportId && !this.dirty()) {
      const draft = this.drafts().find(item => item.id === status.reportId);
      if (draft?.submissionState === 'submitted')
        return 'Report submitted for administrator review.';
      return draft?.submissionState === 'queued' ? status.message : '';
    }
    return status && (status.error || !this.dirty()) ? status.message : '';
  });
  protected readonly editingSavedDraft = computed(() =>
    this.drafts().some(draft => draft.id === this.draftId())
  );
  protected readonly projectNames = computed(
    () => new Map(this.projects().map(project => [project.id, project.name]))
  );

  protected readonly selectedProject = computed(() =>
    this.projects().find(({ id }) => id === this.entry.projectId().value())
  );
  protected readonly projectCenter = computed(() => {
    const project = this.selectedProject();
    return project?.latitude.trim() && project.longitude.trim()
      ? toPoint(Number(project.latitude), Number(project.longitude))
      : undefined;
  });
  protected readonly point = computed(() => {
    return toPoint(
      this.entry.latitude().value(),
      this.entry.longitude().value()
    );
  });

  protected validationError(key: string): string {
    return this.validationErrors()[key] ?? '';
  }

  protected photoConsent(photoId: string): FieldConsentGroup | undefined {
    return this.formValues().consents.find(group => group.photoId === photoId);
  }

  protected storyConsentGroups(): FieldConsentGroup[] {
    return this.formValues().consents.filter(group => !group.photoId);
  }

  protected consentGroupIndex(groupId: string): number {
    return this.formValues().consents.findIndex(group => group.id === groupId);
  }

  protected clearValidationError(key: string): void {
    this.validationErrors.update(errors => {
      if (!(key in errors)) return errors;
      const remaining: Record<string, string> = {};
      for (const [field, message] of Object.entries(errors)) {
        if (field !== key) remaining[field] = message;
      }
      return remaining;
    });
  }

  constructor() {
    this.document.documentElement.classList.add('field-app');
    this.destroyRef.onDestroy(() => {
      this.document.documentElement.classList.remove('field-app');
    });
    afterNextRender(() => {
      const timer = window.setInterval(() => {
        void this.syncReports();
      }, 30_000);
      this.destroyRef.onDestroy(() => {
        window.clearInterval(timer);
      });
      if (!isDevMode() && this.online() && this.userId()) {
        void this.enableOfflineLaunch();
      }
    });
    effect(onCleanup => {
      const userId = this.userId();
      const online = this.online();
      this.reload();
      const controller = new AbortController();
      onCleanup(() => {
        controller.abort();
      });
      if (this.displayedUserId !== userId) {
        this.reportsRequest?.abort();
        this.reports.value.set(undefined);
        this.displayedUserId = userId;
        this.projects.set([]);
        this.drafts.set([]);
        this.resetDraft();
      }
      if (!userId) {
        this.loading.set(false);
        return;
      }
      void this.load(userId, online, controller.signal);
    });
    effect(() => {
      const entryType = this.entry.entryType().value();
      const values = this.formValues();
      const missingPhotoConsents = this.photos().filter(
        photo => !values.consents.some(group => group.photoId === photo.id)
      );
      if (missingPhotoConsents.length) {
        this.formValues.set({
          ...values,
          consents: [
            ...values.consents,
            ...missingPhotoConsents.map(photo =>
              newConsentGroup(photo.id, values.consentDate)
            ),
          ],
        });
        return;
      }
      const storyGroups = values.consents.filter(group => !group.photoId);
      if (entryType === 'story' && !storyGroups.length) {
        this.formValues.set({
          ...values,
          consents: [
            ...values.consents,
            newConsentGroup('', values.consentDate),
          ],
        });
      } else if (entryType !== 'story' && storyGroups.length) {
        this.formValues.set({
          ...values,
          consents: values.consents.filter(group => Boolean(group.photoId)),
        });
      }
    });
    effect(() => {
      const photos = this.photos();
      const ids = new Set(photos.map(photo => photo.id));
      for (const [id, preview] of this.photoUrls) {
        if (!ids.has(id)) {
          URL.revokeObjectURL(preview.url);
          this.photoUrls.delete(id);
        }
      }
      this.previews.set(
        photos.map(photo => {
          let preview = this.photoUrls.get(photo.id);
          if (preview?.image !== photo.image) {
            if (preview) URL.revokeObjectURL(preview.url);
            preview = {
              image: photo.image,
              url: URL.createObjectURL(photo.image),
            };
            this.photoUrls.set(photo.id, preview);
          }
          return { ...photo, url: preview.url };
        })
      );
    });
    this.destroyRef.onDestroy(() => {
      for (const preview of this.photoUrls.values())
        URL.revokeObjectURL(preview.url);
      this.photoUrls.clear();
    });
  }

  protected async reconnect(): Promise<void> {
    const browserOnline = () => navigator.onLine;
    if (!browserOnline()) return;
    await this.auth.update();
    const connected =
      browserOnline() && !this.auth.fieldConnectionUnavailable();
    if (!connected) this.auth.authorizeOfflineFieldAccess();
    this.online.set(connected);
    if (connected) await this.syncReports();
    if (connected && !isDevMode() && this.userId()) {
      void this.enableOfflineLaunch();
    }
  }

  protected async syncReports(): Promise<void> {
    if (!navigator.onLine || !this.userId() || this.sync.running()) return;
    await this.sync.flush();
    const userId = this.userId();
    if (!userId) return;
    const stored = await this.store.listDrafts(userId).catch(() => undefined);
    if (stored && this.userId() === userId) this.drafts.set(stored.drafts);
    if (this.userId() !== userId) return;
    this.reportsRequest?.abort();
    const request = new AbortController();
    this.reportsRequest = request;
    await this.reports.refresh(request.signal, false);
  }

  protected setPhotoDescription(id: string, altText: string): void {
    this.clearValidationError(`photo:${id}`);
    this.photos.update(photos =>
      photos.map(photo => (photo.id === id ? { ...photo, altText } : photo))
    );
  }

  protected setEmployees(employees: FieldDraft['values']['employees']): void {
    this.entry.employees().value.set(employees);
    this.clearValidationError('employees');
  }

  protected async viewReport(id: string): Promise<void> {
    const [{ FieldReportDialog }, { MatDialog }] = await Promise.all([
      import('./field-report.dialog'),
      import('@angular/material/dialog'),
    ]);
    this.injector.get(MatDialog).open(FieldReportDialog, {
      data: { id },
      width: '40rem',
      maxWidth: 'calc(100vw - 2rem)',
      autoFocus: 'dialog',
    });
  }

  protected async correctReport(id: string): Promise<void> {
    if (!(await this.confirmDiscard())) return;
    const userId = this.userId();
    if (!userId) return;
    this.saving.set(true);
    this.submissionErrors.set([]);
    this.validationErrors.set({});
    try {
      const result = await trpcResult(this.trpc.field.getReport.query, id);
      if (!result.ok || result.value.report.review_status !== 'rejected')
        throw new Error('This report is no longer available for correction.');
      const { report, location, employees, consents, photos } = result.value;
      const reportConsent = consents.find(
        consent => consent.scope === 'report' && !consent.withdrawnAt
      );
      const prepared: DraftPhoto[] = [];
      const photoIds = new Map<string, string>();
      for (const photo of photos) {
        const token = await this.auth.accessToken();
        if (!token || this.userId() !== userId)
          throw new Error('Sign in again to load this report.');
        const response = await fetchResult(
          `/api/field-photos/${id}/${photo.fileKey}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!response.ok)
          throw new Error(
            'A report photo could not be downloaded. Please try again.'
          );
        const image = await response.value.blob();
        const preparedPhoto = await prepareFieldPhoto(
          new File([image], `${photo.fileKey}.jpg`, { type: image.type })
        );
        photoIds.set(photo.fileKey, preparedPhoto.id);
        prepared.push({ ...preparedPhoto, altText: photo.altText });
      }
      if (this.userId() !== userId) return;
      this.resetDraft();
      this.correctionOf = id;
      this.formValues.set({
        ...newFieldDraft(),
        projectId: report.projectId,
        entryType: report.entryType,
        date: report.dateOfEntry?.toISOString().slice(0, 10) ?? '',
        latitude: location ? Number(location.latitude) : null,
        longitude: location ? Number(location.longitude) : null,
        hours:
          report.workedMinutes === null
            ? report.hours
            : report.workedMinutes / 60,
        revenue:
          report.monthly_revenue === null ? null : report.monthly_revenue / 100,
        note: report.note ?? '',
        peopleServed: report.peopleServed,
        employees: employees.map(employee => ({
          id: employee.id,
          firstName: employee.firstName ?? 'Unnamed employee',
          lastName: employee.lastName ?? '',
        })),
        representativeName: reportConsent?.subjectName ?? '',
        representativeEmail: reportConsent?.withdrawalEmail ?? '',
        consentDate: reportConsent?.consentedOn ?? '',
        consents: groupConsents(
          consents.filter(
            consent => consent.scope !== 'report' && !consent.withdrawnAt
          ),
          photoIds
        ),
      });
      this.photos.set(prepared);
      this.draftEditor()?.nativeElement.focus();
    } catch (error) {
      this.submissionErrors.set([
        error instanceof Error
          ? error.message
          : 'The report could not be loaded.',
      ]);
    } finally {
      this.saving.set(false);
    }
  }

  protected async queueReport(): Promise<void> {
    if (this.saving() || this.addingPhotos()) return;
    await this.persistDraft(false);
    if (this.dirty() || this.hasConflict()) return;
    const draft = this.drafts().find(item => item.id === this.draftId());
    if (!draft) return;
    this.saving.set(true);
    this.submissionErrors.set([]);
    try {
      const values = draft.values;
      const photos = [];
      for (const photo of draft.photos) {
        const bytes = new Uint8Array(
          await crypto.subtle.digest('SHA-256', await photo.image.arrayBuffer())
        );
        photos.push({
          id: photo.id,
          name: photo.name,
          altText: photo.altText,
          size: photo.image.size,
          digest: Array.from(bytes, byte =>
            byte.toString(16).padStart(2, '0')
          ).join(''),
        });
      }
      const { fieldReportSchema } =
        await import('../../../shared/field-report');
      const parsed = fieldReportSchema.safeParse({
        id: draft.id,
        recordedBy: draft.userId,
        replacesEntryId: draft.replacesEntryId,
        ...values,
        peopleServed:
          values.entryType === 'people_served' ? values.peopleServed : null,
        consents: values.consents.flatMap(group =>
          group.people.map(person => ({
            ...person,
            photoId: group.photoId,
          }))
        ),
        workedMinutes: values.hours === null ? null : values.hours * 60,
        revenueCents:
          values.revenue === null ? null : Math.round(values.revenue * 100),
        photos,
      });
      if (!parsed.success) {
        const errors: Record<string, string> = {};
        const setError = (key: string, message: string) => {
          errors[key] ??= message;
        };
        const consentPeople = values.consents.flatMap(group =>
          group.people.map(person => ({ group, person }))
        );
        const rootKeys: Record<string, string> = {
          projectId: 'projectId',
          entryType: 'entryType',
          latitude: 'location',
          longitude: 'location',
          peopleServed: 'peopleServed',
          workedMinutes: 'hours',
          revenueCents: 'revenue',
          representativeName: 'representativeName',
          representativeEmail: 'representativeEmail',
          note: 'note',
        };
        const unplacedErrors: string[] = [];
        for (const issue of parsed.error.issues) {
          const [root, index, field] = issue.path;
          const issueField =
            typeof field === 'string'
              ? field
              : typeof root === 'string'
                ? root
                : undefined;
          const requiredTextField =
            issue.message.startsWith('Too small:') &&
            ['altText', 'firstName', 'name', 'representativeName'].includes(
              issueField ?? ''
            );
          const message = requiredTextField
            ? 'Required field: Please fill out this box.'
            : issue.message;
          if (root === 'consents' && typeof index === 'number') {
            const consent = consentPeople[index];
            if (consent && typeof field === 'string') {
              setError(
                `consent:${consent.person.id}:${field}`,
                requiredTextField ||
                  (field === 'guardianName' &&
                    !consent.person.guardianName.trim())
                  ? 'Required field: Please fill out this box.'
                  : message
              );
            } else {
              setError('verbalConsent', message);
            }
            continue;
          }
          if (root === 'photos' && typeof index === 'number') {
            const photo = draft.photos[index];
            if (photo) setError(`photo:${photo.id}`, message);
            else unplacedErrors.push(message);
            continue;
          }
          if (
            root === 'employees' &&
            typeof index === 'number' &&
            field === 'firstName'
          ) {
            setError('employees', 'Required field: Please fill out this box.');
            continue;
          }
          if (typeof root === 'string' && rootKeys[root]) {
            setError(
              rootKeys[root],
              root === 'entryType'
                ? 'Required field: please select report type'
                : message
            );
            continue;
          }
          if (!issue.path.length) {
            if (issue.message === 'Enter the number of people served.') {
              setError('peopleServed', issue.message);
            } else if (
              issue.message ===
              'Record employees, hours worked, and revenue for the business.'
            ) {
              if (!values.employees.length)
                setError('employees', 'Select or add an employee.');
              if (values.hours === null)
                setError('hours', 'Enter the hours worked.');
              if (values.revenue === null)
                setError('revenue', 'Enter the monthly revenue.');
            } else if (
              issue.message ===
              'Enter the story and record consent for each person identified.'
            ) {
              if (!values.note.trim())
                setError('note', 'Required field: Please fill out this box.');
              if (
                !consentPeople.some(
                  consent =>
                    !consent.group.photoId && consent.person.name.trim()
                )
              ) {
                setError(
                  'storyConsent',
                  'Required field: Please fill out this box.'
                );
              }
            } else if (issue.message.startsWith('Record consent for ')) {
              const photo = draft.photos.find(
                candidate =>
                  issue.message === `Record consent for ${candidate.name}.`
              );
              if (photo) setError(`photo:${photo.id}`, issue.message);
              else unplacedErrors.push(issue.message);
            } else {
              unplacedErrors.push(issue.message);
            }
            continue;
          }
          unplacedErrors.push(issue.message);
        }
        this.validationErrors.set(errors);
        this.submissionErrors.set([...new Set(unplacedErrors)]);
        return;
      }
      const queued: FieldDraft = {
        ...draft,
        report: parsed.data,
        submissionState: 'queued',
        revision: crypto.randomUUID(),
      };
      const saved = await this.store.saveDraft(
        queued,
        fieldDraftVersion(draft)
      );
      if (!saved) {
        this.submissionErrors.set([
          'This draft changed in another tab. Reload its saved version before submitting.',
        ]);
        return;
      }
      this.drafts.update(drafts =>
        drafts.map(item => (item.id === queued.id ? queued : item))
      );
      this.resetDraft();
      this.saveStatus.set({
        message: 'Report saved on this device and waiting to upload.',
        reportId: queued.id,
      });
    } catch {
      this.submissionErrors.set([
        'This report could not be queued. Its saved draft remains on this device.',
      ]);
    } finally {
      this.saving.set(false);
    }
    await this.syncReports();
  }

  private async enableOfflineLaunch(): Promise<void> {
    try {
      await navigator.serviceWorker.register('/ngsw-worker.js', {
        updateViaCache: 'none',
      });
    } catch {
      this.offlineLaunchUnavailable.set(true);
    }
  }

  protected disconnect(): void {
    this.online.set(false);
    this.auth.authorizeOfflineFieldAccess();
  }

  protected retry(): void {
    this.reload.update(count => count + 1);
  }

  protected async signOut(): Promise<void> {
    if (await this.confirmDiscard()) {
      this.resetDraft();
      this.auth.logout();
    }
  }

  protected protectUnsavedDraft(event: BeforeUnloadEvent): void {
    if (this.dirty()) event.preventDefault();
  }

  protected setPoint(point: FieldPoint | undefined): void {
    if (point) {
      this.clearLocationTimeout();
      this.clearValidationError('location');
      this.formValues.update(values => ({
        ...values,
        latitude: point.latitude,
        longitude: point.longitude,
      }));
      this.locationRequest++;
      this.locationStatus.set('Location saved to this report.');
      this.locationStatusType.set('success');
    }
  }

  protected useProjectLocation(): void {
    const projectLocation = this.projectCenter();
    if (!projectLocation) return;
    this.setPoint(projectLocation);
    this.locationStatus.set('Project location saved to this report.');
  }

  protected useDeviceLocation(): void {
    if (!window.isSecureContext) {
      this.locationStatus.set(
        'Location access is unavailable here. Choose a point on the map instead.'
      );
      this.locationStatusType.set('error');
      return;
    }
    this.clearLocationTimeout();
    const request = ++this.locationRequest;
    const offline = !navigator.onLine;
    const timeout = offline ? 60_000 : 15_000;
    this.locationStatus.set(
      offline ? 'Checking for a recent location…' : 'Looking for your location…'
    );
    this.locationStatusType.set('pending');
    this.locationTimeout = window.setTimeout(
      () => {
        this.failLocationRequest(request);
      },
      timeout + (offline ? 7_000 : 2_000)
    );
    try {
      if (offline) {
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => {
            if (request === this.locationRequest) this.setPoint(coords);
          },
          error => {
            if (request !== this.locationRequest) return;
            if (error.code === 1) {
              this.failLocationRequest(request, error);
              return;
            }
            this.locationStatus.set('Searching for a GPS signal…');
            try {
              navigator.geolocation.getCurrentPosition(
                ({ coords }) => {
                  if (request === this.locationRequest) this.setPoint(coords);
                },
                gpsError => {
                  this.failLocationRequest(request, gpsError);
                },
                {
                  enableHighAccuracy: true,
                  maximumAge: 0,
                  timeout,
                }
              );
            } catch {
              this.failLocationRequest(request);
            }
          },
          { maximumAge: 60 * 60 * 1_000, timeout: 5_000 }
        );
        return;
      }
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (request === this.locationRequest) this.setPoint(coords);
        },
        error => {
          this.failLocationRequest(request, error);
        },
        {
          enableHighAccuracy: false,
          maximumAge: 60 * 1_000,
          timeout,
        }
      );
    } catch {
      this.failLocationRequest(request);
    }
  }

  private cancelLocationRequest(): void {
    this.locationRequest++;
    this.clearLocationTimeout();
    this.locationStatus.set('');
    this.locationStatusType.set('');
  }

  private failLocationRequest(
    request: number,
    error?: GeolocationPositionError
  ): void {
    if (request !== this.locationRequest) return;
    this.locationRequest++;
    this.clearLocationTimeout();
    const errorCode = error?.code;
    const message =
      errorCode === 1
        ? 'Allow location access in your phone settings, or choose a point on the map.'
        : errorCode === 3
          ? 'Location search timed out. Turn on Location on your phone or choose a point on the map.'
          : 'Your phone could not find its location. Turn on Location or choose a point on the map.';
    this.locationStatus.set(message);
    this.locationStatusType.set('error');
  }

  private clearLocationTimeout(): void {
    if (this.locationTimeout === undefined) return;
    window.clearTimeout(this.locationTimeout);
    this.locationTimeout = undefined;
  }

  protected async openDraft(draft: FieldDraft): Promise<void> {
    if (draft.submissionState !== 'draft') return;
    const version = fieldDraftVersion(draft);
    if (draft.id === this.draftId() && version === this.savedVersion) return;
    if (!(await this.confirmDiscard()) || this.userId() !== draft.userId)
      return;
    this.draftId.set(draft.id);
    this.formValues.set(draft.values);
    this.photos.set(draft.photos);
    this.savedVersion = version;
    this.correctionOf = draft.replacesEntryId;
    this.savedState.set({ values: draft.values, photos: draft.photos });
    this.showMap.set(false);
    this.photoStatus.set('');
    this.cancelLocationRequest();
    this.hasConflict.set(false);
    this.saveStatus.set(undefined);
    this.draftEditor()?.nativeElement.focus();
  }

  protected async newDraft(): Promise<void> {
    if (await this.confirmDiscard()) {
      this.resetDraft();
      this.draftEditor()?.nativeElement.focus();
    }
  }

  protected async deleteDraft(draft: FieldDraft): Promise<void> {
    const confirmation = await this.confirmationDialog();
    const answer = await firstValueFrom(
      confirmation
        .open({
          title: 'Delete this draft?',
          description:
            'This removes the saved report and its photos from this device.',
          buttons: ['Cancel', 'Delete draft'],
        })
        .afterClosed()
    );
    if (
      answer !== 'Delete draft' ||
      this.userId() !== draft.userId ||
      !this.auth.canUseFieldStorage(draft.userId)
    )
      return;
    try {
      const deleted = await this.store.deleteDraft(draft);
      if (this.userId() !== draft.userId) return;
      if (deleted) {
        this.drafts.update(drafts =>
          drafts.filter(item => item.id !== draft.id)
        );
        if (this.draftId() === draft.id) this.resetDraft();
        this.draftListStatus.set('Draft deleted.');
      } else {
        this.draftListStatus.set(
          'This draft changed in another tab. Open its latest version before deleting it.'
        );
        this.retry();
      }
    } catch {
      this.draftListStatus.set('The draft could not be deleted.');
    }
  }

  private async confirmDiscard(): Promise<boolean> {
    if (!this.dirty()) return true;
    const confirmation = await this.confirmationDialog();
    const answer = await firstValueFrom(
      confirmation
        .open({
          title: 'Discard unsaved changes?',
          description: 'Save the draft before leaving to keep your edits.',
          buttons: ['Keep editing', 'Discard changes'],
        })
        .afterClosed()
    );
    return answer === 'Discard changes';
  }

  private async confirmationDialog() {
    const { ConfirmationDialog } =
      await import('../../components/system/confirmation/confirmation.dialog');
    return this.injector.get(ConfirmationDialog);
  }

  private resetDraft(): void {
    const values = newFieldDraft();
    const photos: DraftPhoto[] = [];
    this.draftId.set(crypto.randomUUID());
    this.formValues.set(values);
    this.photos.set(photos);
    this.savedVersion = undefined;
    this.correctionOf = undefined;
    this.submissionErrors.set([]);
    this.validationErrors.set({});
    this.savedState.set({ values, photos });
    this.photoStatus.set('');
    this.showMap.set(false);
    this.cancelLocationRequest();
    this.hasConflict.set(false);
    this.saveStatus.set(undefined);
  }

  protected async addPhotos(event: Event): Promise<void> {
    if (!(event.target instanceof HTMLInputElement) || this.addingPhotos())
      return;
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    event.target.value = '';
    const id = this.draftId();
    const added: DraftPhoto[] = [];
    this.addingPhotos.set(true);
    this.photoStatus.set('Preparing photos…');
    try {
      for (const file of files) {
        try {
          added.push(await prepareFieldPhoto(file));
        } catch {
          continue;
        }
      }
      if (this.draftId() === id) {
        this.photos.update(photos => [...photos, ...added]);
        this.formValues.update(values => ({
          ...values,
          consents: [
            ...values.consents,
            ...added.map(photo =>
              newConsentGroup(photo.id, values.consentDate)
            ),
          ],
        }));
        this.photoStatus.set(
          added.length === files.length
            ? ''
            : 'Some selected photos could not be read.'
        );
      }
    } finally {
      this.addingPhotos.set(false);
    }
  }

  protected removePhoto(photoId: string): void {
    this.photos.update(photos => photos.filter(photo => photo.id !== photoId));
    this.clearValidationError(`photo:${photoId}`);
    this.formValues.update(values => ({
      ...values,
      consents: values.consents.filter(consent => consent.photoId !== photoId),
    }));
  }

  protected addConsentPerson(groupId: string): void {
    const group = this.formValues().consents.find(item => item.id === groupId);
    if (group?.photoId) this.clearValidationError(`photo:${group.photoId}`);
    else this.clearValidationError('storyConsent');
    this.formValues.update(values => ({
      ...values,
      consents: values.consents.map(group =>
        group.id === groupId
          ? {
              ...group,
              people: [
                ...group.people,
                {
                  id: crypto.randomUUID(),
                  name: '',
                  consentDate: values.consentDate,
                  isMinor: false,
                  guardianName: '',
                  withdrawalEmail: '',
                },
              ],
            }
          : group
      ),
    }));
  }

  protected removeConsentPerson(groupId: string, personId: string): void {
    for (const field of ['name', 'guardianName', 'withdrawalEmail'])
      this.clearValidationError(`consent:${personId}:${field}`);
    this.formValues.update(values => ({
      ...values,
      consents: values.consents.map(group => {
        if (group.id !== groupId) return group;
        const people = group.people.filter(person => person.id !== personId);
        return people.length ? { ...group, people } : group;
      }),
    }));
  }

  protected saveDraft(event: Event): Promise<void> {
    event.preventDefault();
    return this.persistDraft(false);
  }

  protected saveCopy(): Promise<void> {
    return this.persistDraft(true);
  }

  private async persistDraft(copy: boolean): Promise<void> {
    if (this.saving() || this.addingPhotos()) return;
    const userId = this.userId();
    if (!userId || !this.auth.canUseFieldStorage(userId)) {
      this.saveStatus.set({
        message: 'Sign in online to resume saving field reports.',
        error: true,
      });
      return;
    }

    const draft: FieldDraft = {
      userId,
      id: copy ? crypto.randomUUID() : this.draftId(),
      savedAt: Date.now(),
      revision: crypto.randomUUID(),
      values: this.formValues(),
      photos: this.photos(),
      submissionState: 'draft',
      replacesEntryId: this.correctionOf,
    };
    this.saving.set(true);
    this.saveStatus.set(undefined);
    try {
      const saved = await this.store.saveDraft(
        draft,
        copy ? undefined : this.savedVersion
      );
      if (this.userId() !== userId) return;
      if (!saved) {
        this.hasConflict.set(true);
        this.saveStatus.set({
          message:
            'This draft changed in another tab. Save a copy to keep your edits.',
          error: true,
        });
        this.retry();
        return;
      }
      this.draftId.set(draft.id);
      this.savedVersion = fieldDraftVersion(draft);
      this.savedState.set({ values: draft.values, photos: draft.photos });
      this.hasConflict.set(false);
      this.drafts.update(drafts => [
        draft,
        ...drafts.filter(item => item.id !== draft.id),
      ]);
      this.saveStatus.set({
        message: copy
          ? 'A copy was saved on this device.'
          : 'Draft saved on this device.',
      });
    } catch {
      this.saveStatus.set({
        message:
          'The draft could not be saved. Your changes are still on this screen.',
        error: true,
      });
    } finally {
      this.saving.set(false);
    }
  }

  private async load(
    userId: string,
    online: boolean,
    signal: AbortSignal
  ): Promise<void> {
    const isAborted = () => signal.aborted;
    this.loading.set(true);
    this.catalogUnavailable.set(false);
    this.storageUnavailable.set(false);
    const [drafts, projects] = await Promise.allSettled([
      this.store.listDrafts(userId),
      this.store.loadProjects(userId),
    ]);
    if (isAborted()) return;
    this.drafts.set(drafts.status === 'fulfilled' ? drafts.value.drafts : []);
    this.unreadableDrafts.set(
      drafts.status === 'fulfilled' ? drafts.value.unreadable : 0
    );
    this.projects.set(projects.status === 'fulfilled' ? projects.value : []);
    this.storageUnavailable.set(
      drafts.status === 'rejected' || projects.status === 'rejected'
    );

    if (online && this.auth.userId() === userId) {
      await this.catalog.refresh(signal, false);
      if (isAborted()) return;
      const latest = this.catalog.value();
      if (latest) {
        this.projects.set(latest);
        void this.store.saveProjects(userId, latest).catch(() => {
          if (!isAborted()) this.storageUnavailable.set(true);
        });
        // Cache every project roster before staff leave coverage, including
        // projects whose business form has not been opened on this phone.
        const employees = await trpcResult(
          this.trpc.field.listEmployees.query,
          undefined
        );
        if (isAborted()) return;
        if (employees.ok) {
          const saved = await Promise.allSettled(
            latest.map(project =>
              this.store.saveRoster(
                userId,
                project.id,
                employees.value
                  .filter(employee => employee.projectId === project.id)
                  .map(employee => ({
                    id: employee.id,
                    firstName: employee.firstName ?? 'Unnamed employee',
                    lastName: employee.lastName ?? '',
                  }))
              )
            )
          );
          if (isAborted()) return;
          if (saved.some(result => result.status === 'rejected'))
            this.storageUnavailable.set(true);
        }
      } else {
        this.catalogUnavailable.set(true);
      }
    }
    this.loading.set(false);
    if (online && !isAborted()) await this.syncReports();
  }
}
