// Turns tRPC calls into a result that screens can show without scattered try/catch blocks.
import { isTRPCClientError, Resolver, TRPCClientError } from '@trpc/client';
import { ResolverDef, TrpcResult } from './trpcResult.types';
import { err, ok } from '../../../utils/result';

export async function trpcResult<TDef extends ResolverDef>(
  procedure: Resolver<TDef>,
  input: TDef['input']
): Promise<TrpcResult<TDef>> {
  try {
    return ok(await procedure(input));
  } catch (error) {
    if (isTRPCClientError(error)) {
      return err(error);
    }
    return err(new TRPCClientError('Unknown Error'));
  }
}
