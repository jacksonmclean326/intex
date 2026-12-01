// fhss-synced-file

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sendEmail } from './email';
import { err, ok } from '../../../../utils/result';
import { EmailClientProvider } from '../../../clients/providers/email.pvdr';

vi.mock('../../../../env', () => ({
  getEnv: () => ({
    APP_NAME: 'fhss-starter-app',
    ENVIRONMENT: 'dev',
  }),
  checkTestEnv: () => false,
}));

const sendMailMock = vi.fn();
const provideSpy = vi.spyOn(EmailClientProvider, 'provide');

describe('sendEmail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    provideSpy.mockReturnValue({ sendMail: sendMailMock } as never);
  });

  it('returns error when an html param placeholder is not provided', async () => {
    const result = await sendEmail({
      from: 'noreply@byu.edu',
      destinations: { to: ['student@byu.edu'] },
      subject: 'Welcome',
      html: '<p>Hello {{name}} from {{program}}</p>',
      params: { name: 'Alex' },
    });

    expect(result).toEqual(err('Mismatched param: program'));
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('returns error when destination email is malformed', async () => {
    const result = await sendEmail({
      from: 'noreply@byu.edu',
      destinations: {
        to: ['valid@byu.edu'],
        cc: ['not-an-email' as never],
      },
      subject: 'Subject',
      html: '<p>Body</p>',
    });

    expect(result).toEqual(
      err('A destination email address was malformatted: "not-an-email"')
    );
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('returns error when from address is not a byu.edu address', async () => {
    const result = await sendEmail({
      from: 'noreply@example.com' as never,
      destinations: { to: ['student@byu.edu'] },
      subject: 'Subject',
      html: '<p>Body</p>',
    });

    expect(result).toEqual(
      err('The from email address was malformatted: "noreply@example.com"')
    );
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('sends email with substituted params and formatted from object', async () => {
    sendMailMock.mockResolvedValueOnce(undefined);

    const result = await sendEmail({
      from: { name: 'FHSS Team', address: 'noreply@byu.edu' },
      replyTo: ['support@byu.edu'],
      destinations: {
        to: ['student@byu.edu'],
        cc: ['advisor@byu.edu'],
      },
      subject: 'Welcome',
      html: '<p>Hello {{name}}, welcome to {{program}}!</p>',
      params: {
        name: 'Alex',
        program: 'Sociology',
      },
    });

    expect(result).toEqual(ok());
    expect(sendMailMock).toHaveBeenCalledWith({
      headers: {},
      from: '"FHSS Team" <noreply@byu.edu>',
      replyTo: ['support@byu.edu'],
      to: ['student@byu.edu'],
      cc: ['advisor@byu.edu'],
      subject: 'Welcome',
      html: '<p>Hello Alex, welcome to Sociology!</p>',
    });
  });

  it('sends email without params and keeps html unchanged', async () => {
    sendMailMock.mockResolvedValueOnce(undefined);

    const html = '<p>No template params here.</p>';
    const result = await sendEmail({
      from: 'noreply@byu.edu',
      destinations: { to: ['student@byu.edu'] },
      subject: 'Notice',
      html,
    });

    expect(result).toEqual(ok());
    expect(sendMailMock).toHaveBeenCalledWith({
      headers: {},
      from: 'noreply@byu.edu',
      replyTo: undefined,
      to: ['student@byu.edu'],
      subject: 'Notice',
      html,
    });
  });

  it('never throws and returns Unknown when the email client throws', async () => {
    sendMailMock.mockRejectedValueOnce(new Error('smtp unavailable'));

    await expect(
      sendEmail({
        from: 'noreply@byu.edu',
        destinations: { to: ['student@byu.edu'] },
        subject: 'Subject',
        html: '<p>Body</p>',
      })
    ).resolves.toEqual(err('Unknown'));

    expect(sendMailMock).toHaveBeenCalledOnce();
  });
});
