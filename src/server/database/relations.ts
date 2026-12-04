import { defineRelationsPart } from 'drizzle-orm';

import {
  apikeys,
  jwkss,
  oauthClientAssertions,
  verifications,
} from './schema/auth';

export const relations = defineRelationsPart(
  { apikeys, jwkss, oauthClientAssertions, verifications },
  () => ({
    apikeys: {},
    jwkss: {},
    oauthClientAssertions: {},
    verifications: {},
  }),
);
