import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import db from '../../../db';
import { fieldParticipantTable } from '../../../db/schema/project';
import {
  participantMatchSchema,
  participantRegistrationSchema,
} from '../../../shared/field-participant';
import { authorizedProcedure } from '../trpc';

export const registerFieldParticipant = authorizedProcedure
  .meta({ requiredPermissions: ['make_field_changes'] })
  .input(participantRegistrationSchema)
  .output(participantMatchSchema)
  .mutation(async ({ input }) => {
    const [created] = await db
      .insert(fieldParticipantTable)
      .values(input)
      .onConflictDoNothing()
      .returning();
    const [existing] = created
      ? []
      : await db
          .select()
          .from(fieldParticipantTable)
          .where(eq(fieldParticipantTable.code, input.code));
    const participant = created ?? existing;
    if (
      participant?.displayName !== input.displayName ||
      participant.username !== input.username ||
      participant.email !== input.email
    ) {
      throw new TRPCError({
        code: 'CONFLICT',
        message: 'Search for the participant before issuing another code.',
      });
    }
    return {
      code: participant.code,
      displayName: participant.displayName,
      username: participant.username,
    };
  });
