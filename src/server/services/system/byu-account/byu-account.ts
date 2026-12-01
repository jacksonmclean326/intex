// fhss-synced-file

import { Result, ok, err } from '../../../../utils/result';
import { ByuApiClientProvider } from '../../../clients/providers/byu.pvdr';
import { getBaseLogger } from '../../../utils/logger/logger';
import { ByuAccount, ByuAccountError } from './byu-account.types';

export async function getByuAccount(
  type: 'byu_id' | 'net_id',
  value: string
): Promise<Result<ByuAccount | null, ByuAccountError>> {
  const logger = getBaseLogger();
  if (!value) return ok(null);

  logger.debug({ msg: 'About to provide BYU api client' });
  const client = ByuApiClientProvider.provide();
  logger.debug({ client, msg: 'Provided Client' });

  const studentRes = await client.getStudentAccount(type, value);
  logger.debug({ studentRes, msg: 'retrieved Student Account' });

  if (!studentRes.ok) return studentRes;
  if (studentRes.value) {
    return ok({
      accountType: 'Student',
      netId: studentRes.value.net_id,
      byuId: studentRes.value.byu_id,
      firstName: studentRes.value.first_name,
      middleName: studentRes.value.middle_name,
      lastName: studentRes.value.last_name,
      suffix: studentRes.value.suffix,
      preferredFirstName:
        studentRes.value.preferred_name.split(' ')[0] ??
        studentRes.value.preferred_name,
      preferredLastName: studentRes.value.preferred_last_name,
    });
  }

  if (type === 'byu_id') {
    logger.debug({ msg: 'type byu_id' });

    const workerByuIdRes = await client.getWorkerIdByuId(type, value);
    logger.debug({ workerByuIdRes, msg: 'WorkerIdByuId' });

    if (!workerByuIdRes.ok) return workerByuIdRes;
    const workerId = workerByuIdRes.value?.worker_id;

    if (workerId) {
      logger.debug({ msg: 'WorkerId' });
      const workerRes = await client.getWorkerAccount(workerId);
      logger.debug({ workerRes, msg: 'WorkerRes' });
      if (!workerRes.ok) return workerRes;
      if (!workerRes.value) return err('Found workerId has no worker account');

      const employeeAcct = {
        accountType: 'Employee' as const,
        workerId: workerRes.value.worker_id,
        firstName: workerRes.value.first_name,
        middleName: workerRes.value.middle_name,
        lastName: workerRes.value.last_name,
        suffix: null,
        preferredFirstName: workerRes.value.preferred_first_name,
        preferredLastName: workerRes.value.preferred_last_name,
      };

      const workerNetIdRes = await client.getWorkerNetId(workerId);
      logger.debug({ workerByuIdRes, msg: 'WorkerNetIdRes' });
      if (!workerNetIdRes.ok || !workerNetIdRes.value) {
        const personsRes = await client.getPersonsAccount(type, value);
        logger.debug({ personsRes, msg: 'personsRes' });
        if (!personsRes.ok) return personsRes;
        if (!personsRes.value) {
          return err('ByuId has workerId but no Personsv4 account');
        }

        return ok({
          ...employeeAcct,
          netId: personsRes.value.net_id.value,
          byuId: personsRes.value.byu_id?.value,
        });
      }

      return ok({
        ...employeeAcct,
        netId: workerNetIdRes.value.net_id,
        byuId: value,
      });
    }
  }

  const personsRes = await client.getPersonsAccount(type, value);
  logger.debug({ personsRes, msg: 'second personsRes' });
  if (!personsRes.ok) return personsRes;
  if (!personsRes.value) return ok(null);
  const byuId = personsRes.value.byu_id?.value;

  const personsAccount: ByuAccount = {
    accountType: 'NonByu',
    netId: personsRes.value.net_id.value,
    byuId: personsRes.value.byu_id?.value,
    firstName: personsRes.value.first_name.value,
    middleName: personsRes.value.middle_name.value,
    lastName: personsRes.value.surname.value,
    suffix: personsRes.value.suffix.value,
    preferredFirstName: personsRes.value.preferred_first_name.value,
    preferredLastName: personsRes.value.preferred_surname.value,
  };

  if (!byuId) return ok(personsAccount);

  const workerByuIdRes = await client.getWorkerIdByuId('byu_id', byuId);
  logger.debug({ workerByuIdRes, msg: 'second? workerByuIdRes' });
  if (!workerByuIdRes.ok) return workerByuIdRes;
  const workerId = workerByuIdRes.value?.worker_id;

  if (!workerId) return ok(personsAccount);

  const workerRes = await client.getWorkerAccount(workerId);
  logger.debug({ workerRes, msg: 'second? workerRes' });
  if (!workerRes.ok) return workerRes;
  if (!workerRes.value) return err('Found workerId has no worker account');

  return ok({
    accountType: 'Employee',
    workerId: workerRes.value.worker_id,
    firstName: workerRes.value.first_name,
    middleName: workerRes.value.middle_name,
    lastName: workerRes.value.last_name,
    suffix: null,
    preferredFirstName: workerRes.value.preferred_first_name,
    preferredLastName: workerRes.value.preferred_last_name,
    netId: personsRes.value.net_id.value,
    byuId: byuId,
  });
}
