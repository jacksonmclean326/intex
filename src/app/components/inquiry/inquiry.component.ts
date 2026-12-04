// The inquiry form handles validation and sends the visitor’s message.
import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  type AfterViewInit,
  type OnInit,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  email,
  type FieldTree,
  form,
  FormField,
  FormRoot,
  hidden,
  minLength,
  pattern,
  required,
  requiredError,
} from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MAT_FORM_FIELD_DEFAULT_OPTIONS,
  MatError,
  MatFormField,
  MatLabel,
} from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { Router } from '@angular/router';
import type {
  GivingRange,
  InquiryType,
  Pillar,
  SupportType,
} from '../../../db/schema/enum';
import { countryCodes } from '../../../utils/country-codes';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { TRPC_CLIENT } from '../../utils/trpc.client';

type InquiryDraft = {
  type: InquiryType | '';
  name: string;
  email: string;
  phone: string;
  onBehalfOfOrganization: boolean;
  organization: string;
  role: string;
  country: string;
  state: string;
  pillar: Pillar[];
  typeOfSupport: SupportType[];
  givingRange: GivingRange | '';
  university: string;
  program: string;
  message: string;
  newsletterOptIn: boolean;
  consentToContact: boolean;
  turnstileToken: string;
};

type Turnstile = {
  render: (
    container: HTMLElement,
    options: {
      'sitekey': string;
      'callback': (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    }
  ) => string;
  reset: (widgetId: string) => void;
};

declare global {
  // Window's type must be augmented through an interface declaration.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface Window {
    turnstile?: Turnstile;
  }
}

let turnstileScript: Promise<void> | undefined;

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (turnstileScript) return turnstileScript;

  turnstileScript = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src =
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.turnstile) resolve();
      else reject(new Error('Turnstile failed to load.'));
    };
    script.onerror = () => {
      reject(new Error('Turnstile failed to load.'));
    };
    document.head.append(script);
  });
  return turnstileScript;
}

const emptyInquiry: InquiryDraft = {
  type: '',
  name: '',
  email: '',
  phone: '',
  onBehalfOfOrganization: false,
  organization: '',
  role: '',
  country: '',
  state: '',
  pillar: [],
  typeOfSupport: [],
  givingRange: '',
  university: '',
  program: '',
  message: '',
  newsletterOptIn: false,
  consentToContact: false,
  turnstileToken: '',
};

@Component({
  selector: 'app-inquiry-form',
  imports: [
    FormField,
    FormRoot,
    MatButton,
    MatCheckbox,
    MatError,
    MatFormField,
    MatInput,
    MatLabel,
    MatOption,
    MatSelect,
  ],
  providers: [
    {
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: { appearance: 'outline', subscriptSizing: 'dynamic' },
    },
  ],
  templateUrl: './inquiry.component.html',
  styleUrl: './inquiry.component.scss',
})
export class InquiryFormComponent implements AfterViewInit, OnInit {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly captchaContainer =
    viewChild.required<ElementRef<HTMLDivElement>>('captchaContainer');
  private captchaWidgetId: string | undefined;
  private readonly draft = signal(emptyInquiry);

  readonly initialType = input<InquiryType>();
  readonly introduction = input(
    'Tell us a bit about yourself and how you’d like to get involved. Our team will be in touch soon.'
  );

  protected readonly submissionStatus = signal<'success' | 'error' | undefined>(
    undefined
  );
  protected readonly captchaStatus = signal('Loading verification…');
  protected readonly inquiryTypes = Object.entries({
    donor: 'Donor',
    funder: 'Funder',
    university: 'University',
    business: 'Business',
    volunter_or_mentor: 'Volunteer or mentor',
    other: 'Other',
  } satisfies Record<InquiryType, string>);
  protected readonly pillars = Object.entries({
    education: 'Education',
    basic_human_needs: 'Basic human needs',
    job_creation: 'Job creation',
  } satisfies Record<Pillar, string>);
  protected readonly supportTypes = Object.entries({
    funding: 'Funding',
    student_projects: 'Student projects',
    mentoring: 'Mentoring',
    expertise: 'Expertise',
    in_kind: 'In-kind support',
    other: 'Other',
  } satisfies Record<SupportType, string>);
  protected readonly givingRanges = Object.entries({
    one_time: 'One-time',
    monthly: 'Monthly',
    yearly: 'Yearly',
  } satisfies Record<GivingRange, string>);
  protected readonly countries = (() => {
    const names = new Intl.DisplayNames('en', { type: 'region' });
    return countryCodes
      .map(code => ({ code, label: names.of(code) ?? code }))
      .sort((a, b) => a.label.localeCompare(b.label, 'en'));
  })();

  protected readonly inquiryForm: FieldTree<InquiryDraft> = form(
    this.draft,
    fields => {
      required(fields.type, { message: 'Select an inquiry type.' });
      required(fields.email, { message: 'Enter your email address.' });
      email(fields.email, { message: 'Please enter a valid email.' });
      required(fields.country, { message: 'Select your country.' });
      required(fields.consentToContact, {
        message: 'Please give consent so we can respond to your inquiry.',
      });
      required(fields.givingRange, { message: 'Select a giving frequency.' });
      for (const { field, message } of [
        { field: fields.name, message: 'Enter your name.' },
        { field: fields.organization, message: 'Enter your organization.' },
        { field: fields.role, message: 'Enter your role.' },
        { field: fields.university, message: 'Enter your university.' },
        { field: fields.program, message: 'Enter your program.' },
        { field: fields.message, message: 'Enter a message.' },
      ]) {
        required(field, { message });
        pattern(field, /\S/, { message });
      }

      required(fields.pillar);
      minLength(fields.pillar, 1, { message: 'Select at least one pillar.' });
      required(fields.typeOfSupport);
      minLength(fields.typeOfSupport, 1, {
        message: 'Select at least one type of support.',
      });

      hidden(fields.onBehalfOfOrganization, {
        when: ({ valueOf }) => valueOf(fields.type) === 'business',
      });
      hidden(fields.organization, {
        when: ({ valueOf }) =>
          valueOf(fields.type) !== 'business' &&
          !valueOf(fields.onBehalfOfOrganization),
      });
      hidden(fields.role, {
        when: ({ stateOf }) => stateOf(fields.organization).hidden(),
      });
      hidden(fields.givingRange, {
        when: ({ valueOf }) => {
          const type = valueOf(fields.type);
          return type !== 'donor' && type !== 'funder';
        },
      });
      hidden(fields.university, {
        when: ({ valueOf }) => valueOf(fields.type) !== 'university',
      });
      hidden(fields.program, {
        when: ({ stateOf }) => stateOf(fields.university).hidden(),
      });
    },
    {
      submission: {
        action: () => this.sendInquiry(),
        onInvalid: () => {
          this.submissionStatus.set(undefined);
          this.inquiryForm().errorSummary()[0]?.fieldTree().focusBoundControl();
        },
      },
    }
  );

  readonly selectedType = computed(() => this.inquiryForm.type().value());
  readonly submitting = computed(() => this.inquiryForm().submitting());
  readonly canChangeTypeAutomatically = computed(
    () =>
      !this.inquiryForm().dirty() &&
      !this.submitting() &&
      this.submissionStatus() === undefined
  );

  ngAfterViewInit() {
    void this.initializeCaptcha();
  }

  private async initializeCaptcha() {
    if (!isPlatformBrowser(this.platformId)) return;
    const config = await this.trpc.inquiry.captchaConfig
      .query({})
      .catch(() => undefined);
    if (!config?.siteKey) {
      this.captchaStatus.set(
        'Verification is not configured. Please try again later.'
      );
      return;
    }
    try {
      await loadTurnstile();
      const api = window.turnstile;
      if (!api) throw new Error('Turnstile failed to load.');
      this.captchaWidgetId = api.render(this.captchaContainer().nativeElement, {
        'sitekey': config.siteKey,
        'callback': token => {
          this.draft.update(value => ({ ...value, turnstileToken: token }));
          this.captchaStatus.set('');
        },
        'expired-callback': () => {
          this.draft.update(value => ({ ...value, turnstileToken: '' }));
          this.captchaStatus.set('Please complete the verification again.');
        },
        'error-callback': () => {
          this.draft.update(value => ({ ...value, turnstileToken: '' }));
          this.captchaStatus.set(
            'Verification could not load. Please try again.'
          );
        },
      });
      this.captchaStatus.set('Complete the verification to send your inquiry.');
    } catch {
      this.captchaStatus.set(
        'Verification could not load. Please refresh and try again.'
      );
    }
  }

  ngOnInit() {
    const initialType = this.initialType();
    if (initialType) this.selectType(initialType);
  }

  selectType(type: InquiryType) {
    this.inquiryForm.type().value.set(type);
    this.submissionStatus.set(undefined);
  }

  private async sendInquiry() {
    this.submissionStatus.set(undefined);
    if (!this.draft().turnstileToken) {
      this.submissionStatus.set('error');
      this.captchaStatus.set(
        'Please complete the verification before sending.'
      );
      return;
    }
    const { type, givingRange, consentToContact, ...details } = this.draft();
    if (!type) {
      return requiredError({
        fieldTree: this.inquiryForm.type,
        message: 'Select an inquiry type.',
      });
    }
    if (!consentToContact) {
      return requiredError({
        fieldTree: this.inquiryForm.consentToContact,
        message: 'Please give consent so we can respond to your inquiry.',
      });
    }

    const result = await trpcResult(this.trpc.inquiry.submit.mutate, {
      ...details,
      type,
      givingRange: givingRange || undefined,
      consentToContact,
      turnstileToken: this.draft().turnstileToken,
      sourcePage: this.router.url.split(/[?#]/)[0] ?? '/',
    });

    this.draft.update(value => ({ ...value, turnstileToken: '' }));
    if (this.captchaWidgetId && window.turnstile) {
      window.turnstile.reset(this.captchaWidgetId);
    }
    this.captchaStatus.set('Complete the verification to send your inquiry.');

    if (!result.ok) {
      this.submissionStatus.set('error');
      return;
    }

    this.inquiryForm().reset({ ...emptyInquiry, type });
    this.submissionStatus.set('success');
    return;
  }
}
