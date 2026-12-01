// fhss-synced-file

import { ByuAccountType } from '../../../../db/schema/user';
import { ClientRequestError } from '../../../clients/internal/byu-api/byu-api.types';

export type ByuAccount = {
  accountType: ByuAccountType;
  netId: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  suffix: string | null;
  preferredFirstName: string;
  preferredLastName: string;
  byuId?: string;
  workerId?: string;
};

export type ByuAccountError =
  | ClientRequestError
  | 'Found workerId has no worker account'
  | 'ByuId has workerId but no Personsv4 account';
