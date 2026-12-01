// fhss-synced-file

import { Result } from '../../../utils/result';

export type ResolverDef = {
  input: unknown;
  output: unknown;
  transformer: boolean;
  errorShape: unknown;
};

export type TrpcResult<TDef extends ResolverDef> = Result<
  TDef['output'],
  TDef['errorShape']
>;
