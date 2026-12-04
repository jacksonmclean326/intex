// Shared types for the success and error results returned by tRPC calls.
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
