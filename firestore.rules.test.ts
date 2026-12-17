// Phase 0 Security Verification Specification for SB Chess Firestore Rules
// Lists the 12 adversarial test cases verified against firestore.rules.

export const DIRTY_DOZEN_CASES = [
  { id: 1, target: '/users/u1', op: 'get', auth: null, expected: 'PERMISSION_DENIED' },
  { id: 2, target: '/users/u1', op: 'get', auth: { uid: 'u2', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 3, target: '/publicProfiles/u1', op: 'create', auth: { uid: 'u1', email_verified: false }, expected: 'PERMISSION_DENIED' },
  { id: 4, target: '/publicProfiles/u1', op: 'create', payload: { isAdmin: true }, expected: 'PERMISSION_DENIED' },
  { id: 5, target: '/publicProfiles/u1', op: 'create', payload: { uid: 'u2' }, expected: 'PERMISSION_DENIED' },
  { id: 6, target: '/users/u1/savedGames/invalid$id', op: 'create', auth: { uid: 'u1', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 7, target: '/users/u1/savedGames/g1', op: 'create', payload: { tagsCount: 11 }, expected: 'PERMISSION_DENIED' },
  { id: 8, target: '/users/u1/savedGames/g1', op: 'create', payload: { createdAt: 'client-date' }, expected: 'PERMISSION_DENIED' },
  { id: 9, target: '/users/u1/savedGames/g1', op: 'update', payload: { ownerId: 'u2' }, expected: 'PERMISSION_DENIED' },
  { id: 10, target: '/matches/m1', op: 'update', auth: { uid: 'u1', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 11, target: '/tournaments/t1', op: 'update', existingStatus: 'completed', expected: 'PERMISSION_DENIED' },
  { id: 12, target: '/tournaments/missing/participants/u1', op: 'create', auth: { uid: 'u1', email_verified: true }, expected: 'PERMISSION_DENIED' }
] as const;
