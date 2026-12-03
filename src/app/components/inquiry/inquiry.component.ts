import {
  Component,
  computed,
  inject,
  input,
  type OnInit,
  signal,
} from '@angular/core';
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
export class InquiryFormComponent implements OnInit {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly router = inject(Router);
  private readonly draft = signal(emptyInquiry);

  readonly initialType = input<InquiryType>();
  readonly introduction = input(
    'Tell us a bit about yourself and how you’d like to get involved. Our team will be in touch soon.'
  );

  protected readonly submissionStatus = signal<'success' | 'error' | undefined>(
    undefined
  );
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
      email(fields.email, { message: 'Enter a valid email address.' });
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

    if (!result.ok) {
      this.submissionStatus.set('error');
      return;
    }

    this.inquiryForm().reset({ ...emptyInquiry, type });
    this.submissionStatus.set('success');
    return;
  }
}
