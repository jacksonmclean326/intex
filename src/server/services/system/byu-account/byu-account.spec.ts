// fhss-synced-file

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getByuAccount } from './byu-account';
import { err, ok } from '../../../../utils/result';
import type { ByuAccount, ByuAccountError } from './byu-account.types';
import { ByuApiClientProvider } from '../../../clients/providers/byu.pvdr';

const clientMock = {
  getStudentAccount: vi.fn(),
  getWorkerIdByuId: vi.fn(),
  getWorkerAccount: vi.fn(),
  getWorkerNetId: vi.fn(),
  getPersonsAccount: vi.fn(),
};
const provideSpy = vi.spyOn(ByuApiClientProvider, 'provide');

const studentApiAccount = {
  net_id: 'stu-net',
  byu_id: '111111111',
  first_name: 'Stu',
  middle_name: 'D',
  last_name: 'Dent',
  suffix: null,
  preferred_name: 'Stu Dent',
  preferred_last_name: 'Dent',
  sort_name: 'Dent, Stu',
  rest_of_name: 'D',
};

const workerApiAccount = {
  worker_id: 'W123',
  first_name: 'Work',
  middle_name: 'Er',
  last_name: 'Bee',
  preferred_first_name: 'Work',
  preferred_last_name: 'Bee',
  company_id: 'C1',
  company_name: 'BYU',
  worker_type_reference_id: 'E1',
  worker_type: 'Employee',
  is_active: true,
  continuous_service_date: '2020-01-01',
  termination_date: '',
  time_off_service_date: '',
};

const workerNetId = {
  worker_id: 'W123',
  net_id: 'wrk-net',
};

const personsApiWithByuId = {
  net_id: { value: 'per-net' },
  byu_id: { value: '222222222' },
  first_name: { value: 'Per' },
  middle_name: { value: 'Son' },
  surname: { value: 'Sons' },
  suffix: { value: null },
  preferred_first_name: { value: 'Per' },
  preferred_surname: { value: 'Sons' },
};

const personsApiNoByuId = {
  net_id: { value: 'per-net' },
  first_name: { value: 'Per' },
  middle_name: { value: 'Son' },
  surname: { value: 'Sons' },
  suffix: { value: null },
  preferred_first_name: { value: 'Per' },
  preferred_surname: { value: 'Sons' },
};

const studentAccount: ByuAccount = {
  accountType: 'Student',
  netId: 'stu-net',
  byuId: '111111111',
  firstName: 'Stu',
  middleName: 'D',
  lastName: 'Dent',
  suffix: null,
  preferredFirstName: 'Stu',
  preferredLastName: 'Dent',
};

const workerAccount = {
  accountType: 'Employee',
  workerId: 'W123',
  firstName: 'Work',
  middleName: 'Er',
  lastName: 'Bee',
  suffix: null,
  preferredFirstName: 'Work',
  preferredLastName: 'Bee',
};

const personsAccountWithByuId: ByuAccount = {
  accountType: 'NonByu',
  netId: 'per-net',
  byuId: '222222222',
  firstName: 'Per',
  middleName: 'Son',
  lastName: 'Sons',
  suffix: null,
  preferredFirstName: 'Per',
  preferredLastName: 'Sons',
};

const personsAccountNoByuId: ByuAccount = {
  accountType: 'NonByu',
  netId: 'per-net',
  firstName: 'Per',
  middleName: 'Son',
  lastName: 'Sons',
  suffix: null,
  preferredFirstName: 'Per',
  preferredLastName: 'Sons',
};

const clientError: ByuAccountError = 'Unknown';

describe('ByuAccount', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    provideSpy.mockReturnValue(clientMock as never);
  });

  it('returns null for empty string input', async () => {
    const result = await getByuAccount('net_id', '');

    expect(result).toEqual(ok(null));
    expect(clientMock.getStudentAccount).not.toHaveBeenCalled();
    expect(clientMock.getWorkerIdByuId).not.toHaveBeenCalled();
    expect(clientMock.getWorkerAccount).not.toHaveBeenCalled();
    expect(clientMock.getWorkerNetId).not.toHaveBeenCalled();
    expect(clientMock.getPersonsAccount).not.toHaveBeenCalled();
  });

  it('propagates errors from student lookup', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(err(clientError));

    const result = await getByuAccount('net_id', 'n1');

    expect(result).toEqual(err(clientError));
  });

  it('returns student account when found', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(studentApiAccount));

    const result = await getByuAccount('net_id', 'n1');

    expect(result).toEqual(ok(studentAccount));
    expect(clientMock.getWorkerIdByuId).not.toHaveBeenCalled();
    expect(clientMock.getPersonsAccount).not.toHaveBeenCalled();
  });

  it('propagates errors from worker id lookup (byu_id)', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getWorkerIdByuId.mockResolvedValueOnce(err(clientError));

    const result = await getByuAccount('byu_id', '111111111');

    expect(result).toEqual(err(clientError));
  });

  it('propagates errors from worker account lookup', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getWorkerIdByuId.mockResolvedValueOnce(
      ok({ worker_id: 'W123', byu_id: '111111111' })
    );
    clientMock.getWorkerAccount.mockResolvedValueOnce(err(clientError));

    const result = await getByuAccount('byu_id', '111111111');

    expect(result).toEqual(err(clientError));
  });

  it('returns error when worker id has no worker account', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getWorkerIdByuId.mockResolvedValueOnce(
      ok({ worker_id: 'W123', byu_id: '111111111' })
    );
    clientMock.getWorkerAccount.mockResolvedValueOnce(ok(null));

    const result = await getByuAccount('byu_id', '111111111');

    expect(result).toEqual(err('Found workerId has no worker account'));
  });

  it('returns worker account with net id when available', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getWorkerIdByuId.mockResolvedValueOnce(
      ok({ worker_id: 'W123', byu_id: '111111111' })
    );
    clientMock.getWorkerAccount.mockResolvedValueOnce(ok(workerApiAccount));
    clientMock.getWorkerNetId.mockResolvedValueOnce(ok(workerNetId));

    const result = await getByuAccount('byu_id', '111111111');

    expect(result).toEqual(
      ok({
        ...workerAccount,
        netId: 'wrk-net',
        byuId: '111111111',
      })
    );
    expect(clientMock.getPersonsAccount).not.toHaveBeenCalled();
  });

  it('propagates errors from persons lookup when worker net id is missing', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getWorkerIdByuId.mockResolvedValueOnce(
      ok({ worker_id: 'W123', byu_id: '111111111' })
    );
    clientMock.getWorkerAccount.mockResolvedValueOnce(ok(workerApiAccount));
    clientMock.getWorkerNetId.mockResolvedValueOnce(ok(null));
    clientMock.getPersonsAccount.mockResolvedValueOnce(err(clientError));

    const result = await getByuAccount('byu_id', '111111111');

    expect(result).toEqual(err(clientError));
  });

  it('returns error when worker id has no persons account', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getWorkerIdByuId.mockResolvedValueOnce(
      ok({ worker_id: 'W123', byu_id: '111111111' })
    );
    clientMock.getWorkerAccount.mockResolvedValueOnce(ok(workerApiAccount));
    clientMock.getWorkerNetId.mockResolvedValueOnce(ok(null));
    clientMock.getPersonsAccount.mockResolvedValueOnce(ok(null));

    const result = await getByuAccount('byu_id', '111111111');

    expect(result).toEqual(err('ByuId has workerId but no Personsv4 account'));
  });

  it('returns merged worker account when worker net id lookup fails but persons exists', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getWorkerIdByuId.mockResolvedValueOnce(
      ok({ worker_id: 'W123', byu_id: '111111111' })
    );
    clientMock.getWorkerAccount.mockResolvedValueOnce(ok(workerApiAccount));
    clientMock.getWorkerNetId.mockResolvedValueOnce(err(clientError));
    clientMock.getPersonsAccount.mockResolvedValueOnce(ok(personsApiWithByuId));

    const result = await getByuAccount('byu_id', '111111111');

    expect(result).toEqual(
      ok({
        ...workerAccount,
        netId: personsAccountWithByuId.netId,
        byuId: personsAccountWithByuId.byuId,
      })
    );
  });

  it('propagates errors from persons lookup', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getPersonsAccount.mockResolvedValueOnce(err(clientError));

    const result = await getByuAccount('net_id', 'n1');

    expect(result).toEqual(err(clientError));
  });

  it('returns null when persons lookup is empty', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getPersonsAccount.mockResolvedValueOnce(ok(null));

    const result = await getByuAccount('net_id', 'n1');

    expect(result).toEqual(ok(null));
  });

  it('returns persons account when byu id is missing', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getPersonsAccount.mockResolvedValueOnce(ok(personsApiNoByuId));

    const result = await getByuAccount('net_id', 'n1');

    expect(result).toEqual(ok(personsAccountNoByuId));
  });

  it('propagates errors from worker id lookup for persons byu id', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getPersonsAccount.mockResolvedValueOnce(ok(personsApiWithByuId));
    clientMock.getWorkerIdByuId.mockResolvedValueOnce(err(clientError));

    const result = await getByuAccount('net_id', 'n1');

    expect(clientMock.getWorkerIdByuId).toHaveBeenCalledWith(
      'byu_id',
      personsAccountWithByuId.byuId
    );
    expect(result).toEqual(err(clientError));
  });

  it('returns persons account when no worker id matches persons byu id', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getPersonsAccount.mockResolvedValueOnce(ok(personsApiWithByuId));
    clientMock.getWorkerIdByuId.mockResolvedValueOnce(ok(null));

    const result = await getByuAccount('net_id', 'n1');

    expect(result).toEqual(ok(personsAccountWithByuId));
  });

  it('propagates errors from worker account lookup for persons byu id', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getPersonsAccount.mockResolvedValueOnce(ok(personsApiWithByuId));
    clientMock.getWorkerIdByuId.mockResolvedValueOnce(
      ok({ worker_id: 'W123', byu_id: personsAccountWithByuId.byuId as string })
    );
    clientMock.getWorkerAccount.mockResolvedValueOnce(err(clientError));

    const result = await getByuAccount('net_id', 'n1');

    expect(result).toEqual(err(clientError));
  });

  it('returns error when persons byu id maps to no worker account', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getPersonsAccount.mockResolvedValueOnce(ok(personsApiWithByuId));
    clientMock.getWorkerIdByuId.mockResolvedValueOnce(
      ok({ worker_id: 'W123', byu_id: personsAccountWithByuId.byuId as string })
    );
    clientMock.getWorkerAccount.mockResolvedValueOnce(ok(null));

    const result = await getByuAccount('net_id', 'n1');

    expect(result).toEqual(err('Found workerId has no worker account'));
  });

  it('returns merged worker account when persons byu id maps to worker account', async () => {
    clientMock.getStudentAccount.mockResolvedValueOnce(ok(null));
    clientMock.getPersonsAccount.mockResolvedValueOnce(ok(personsApiWithByuId));
    clientMock.getWorkerIdByuId.mockResolvedValueOnce(
      ok({ worker_id: 'W123', byu_id: personsAccountWithByuId.byuId as string })
    );
    clientMock.getWorkerAccount.mockResolvedValueOnce(ok(workerApiAccount));

    const result = await getByuAccount('net_id', 'n1');

    expect(result).toEqual(
      ok({
        ...workerAccount,
        netId: personsAccountWithByuId.netId,
        byuId: personsAccountWithByuId.byuId,
      })
    );
  });
});
