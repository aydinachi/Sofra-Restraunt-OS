/**
 * Firestore Security Rules Specification & Verification Matrix
 * Executed conceptually against DRAFT_firestore.rules & firestore.rules.
 */

export interface SecurityTestCase {
  id: string;
  actorRole: 'anonymous' | 'customer' | 'waiter' | 'chef' | 'accountant' | 'owner';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
  reason: string;
}

export const DIRTY_DOZEN_TEST_CASES: SecurityTestCase[] = [
  {
    id: 'DD-01',
    actorRole: 'customer',
    operation: 'create',
    path: '/users/attacker_uid',
    expected: 'PERMISSION_DENIED',
    reason: 'Self-assigning role=owner during user creation is blocked.',
  },
  {
    id: 'DD-02',
    actorRole: 'customer',
    operation: 'create',
    path: '/orders/ord_ghost',
    expected: 'PERMISSION_DENIED',
    reason: 'Ghost field injection blocked by keys().hasOnly() schema gate.',
  },
  {
    id: 'DD-03',
    actorRole: 'customer',
    operation: 'create',
    path: '/orders/ord_spoof',
    expected: 'PERMISSION_DENIED',
    reason: 'customerId != request.auth.uid blocked by identity integrity check.',
  },
  {
    id: 'DD-04',
    actorRole: 'customer',
    operation: 'update',
    path: '/orders/ord_1',
    expected: 'PERMISSION_DENIED',
    reason: 'Customer cannot transition order status to preparing/ready/completed.',
  },
  {
    id: 'DD-05',
    actorRole: 'anonymous',
    operation: 'update',
    path: '/restaurants/rest_sarajevo',
    expected: 'PERMISSION_DENIED',
    reason: 'Unverified email or unauthenticated user cannot pass isOwnerRole().',
  },
  {
    id: 'DD-06',
    actorRole: 'waiter',
    operation: 'update',
    path: '/orders/ord_completed',
    expected: 'PERMISSION_DENIED',
    reason: 'Terminal state locking prevents non-owner edits after completed/cancelled.',
  },
  {
    id: 'DD-07',
    actorRole: 'accountant',
    operation: 'update',
    path: '/menuItems/item_cevapi',
    expected: 'PERMISSION_DENIED',
    reason: 'Accountant has read-only access to operational/menu collections.',
  },
  {
    id: 'DD-08',
    actorRole: 'waiter',
    operation: 'delete',
    path: '/transactions/tx_100',
    expected: 'PERMISSION_DENIED',
    reason: 'Financial transactions are immutable and cannot be deleted.',
  },
  {
    id: 'DD-09',
    actorRole: 'customer',
    operation: 'create',
    path: '/orders/' + 'A'.repeat(160),
    expected: 'PERMISSION_DENIED',
    reason: 'Oversized document ID rejected by isValidId().',
  },
  {
    id: 'DD-10',
    actorRole: 'customer',
    operation: 'create',
    path: '/orders/ord_bad_time',
    expected: 'PERMISSION_DENIED',
    reason: 'Client-supplied createdAt != request.time rejected.',
  },
  {
    id: 'DD-11',
    actorRole: 'customer',
    operation: 'list',
    path: '/users',
    expected: 'PERMISSION_DENIED',
    reason: 'Customers cannot list all user PII profiles.',
  },
  {
    id: 'DD-12',
    actorRole: 'customer',
    operation: 'create',
    path: '/orders/ord_flood',
    expected: 'PERMISSION_DENIED',
    reason: 'Order items array > 40 rejected by size bound check.',
  },
];
