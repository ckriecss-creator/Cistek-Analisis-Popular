/**
 * Security Rules Specification Verification Matrix (Dirty Dozen Payloads)
 * Maps each adversarial payload from security_spec.md to its expected PERMISSION_DENIED gate.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByGate: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated review read',
    operation: 'get',
    path: '/users/uid1/reviews/rev_1',
    auth: null,
    expectedResult: 'PERMISSION_DENIED',
    enforcedByGate: 'isSignedIn() && request.auth.token.email_verified == true',
  },
  {
    id: 2,
    name: 'Unverified email user profile creation',
    operation: 'create',
    path: '/users/uid1',
    auth: { uid: 'uid1', email_verified: false },
    payload: { uid: 'uid1', email: 'spoof@example.com' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByGate: 'isVerifiedUser()',
  },
  {
    id: 3,
    name: 'Cross-user profile/review get',
    operation: 'get',
    path: '/users/uid1/reviews/rev_1',
    auth: { uid: 'uid2', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByGate: 'isOwner(userId)',
  },
  {
    id: 4,
    name: 'Cross-user review list scraping',
    operation: 'list',
    path: '/users/uid1/reviews',
    auth: { uid: 'uid2', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByGate: 'isOwner(userId) && resource.data.ownerId == request.auth.uid',
  },
  {
    id: 5,
    name: 'OwnerId spoofing on create',
    operation: 'create',
    path: '/users/uid1/reviews/rev_1',
    auth: { uid: 'uid1', email_verified: true },
    payload: { id: 'rev_1', ownerId: 'uid2' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByGate: 'data.ownerId == userId && data.ownerId == request.auth.uid',
  },
  {
    id: 6,
    name: 'Shadow field injection (isAdmin: true)',
    operation: 'create',
    path: '/users/uid1',
    auth: { uid: 'uid1', email_verified: true },
    payload: { uid: 'uid1', isAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByGate: 'data.keys().hasOnly([...])',
  },
  {
    id: 7,
    name: 'Path variable ID poisoning',
    operation: 'create',
    path: '/users/uid1/reviews/' + 'a'.repeat(200),
    auth: { uid: 'uid1', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByGate: 'isValidId(reviewId)',
  },
  {
    id: 8,
    name: 'Client timestamp spoofing',
    operation: 'create',
    path: '/users/uid1/reviews/rev_1',
    auth: { uid: 'uid1', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByGate: 'incoming().createdAt == request.time && incoming().updatedAt == request.time',
  },
  {
    id: 9,
    name: 'Mutating immutable ownerId or createdAt on update',
    operation: 'update',
    path: '/users/uid1/reviews/rev_1',
    auth: { uid: 'uid1', email_verified: true },
    payload: { ownerId: 'uid2' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByGate: 'incoming().ownerId == existing().ownerId && affectedKeys().hasOnly([...])',
  },
  {
    id: 10,
    name: 'Oversized verdictText DoS',
    operation: 'update',
    path: '/users/uid1/reviews/rev_1',
    auth: { uid: 'uid1', email_verified: true },
    payload: { verdictText: 'x'.repeat(60000) },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByGate: 'data.verdictText.size() <= 50000',
  },
  {
    id: 11,
    name: 'Invalid category or generationMode enum',
    operation: 'create',
    path: '/users/uid1/reviews/rev_1',
    auth: { uid: 'uid1', email_verified: true },
    payload: { category: 'Comic', generationMode: 'bypass' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByGate: "data.category in ['Videojuego', 'Película', 'Serie']",
  },
  {
    id: 12,
    name: 'Orphaned review creation without parent user profile',
    operation: 'create',
    path: '/users/uid1/reviews/rev_1',
    auth: { uid: 'uid1', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByGate: 'exists(/databases/$(database)/documents/users/$(userId))',
  },
];
