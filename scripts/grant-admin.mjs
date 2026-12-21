#!/usr/bin/env node
/**
 * Grants Admin permissions (both Firebase Auth custom claims + Firestore users/{uid})
 * to a user by email address.
 * Usage: node scripts/grant-admin.mjs <email>
 */

import {
  firestoreGetDoc,
  firestorePatchDoc,
  getFirebaseAuthUserByEmail,
  updateFirebaseAuthUser,
} from '../app/lib/music/firebaseAdmin.js';

function parseClaims(raw) {
  if (!raw) return {};
  try {
    return JSON.parse(String(raw));
  } catch {
    return {};
  }
}

async function main() {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    console.error('Usage: node scripts/grant-admin.mjs <user-email>');
    process.exit(1);
  }

  console.log(`[Admin Grant] Looking up ${email} in Firebase Auth...`);
  const authUser = await getFirebaseAuthUserByEmail(email);
  if (!authUser?.localId) {
    console.error(`Error: No Firebase Auth user found for email "${email}".`);
    process.exit(1);
  }

  const uid = authUser.localId;
  const existingClaims = parseClaims(authUser.customAttributes);
  const nextClaims = {
    ...existingClaims,
    admin: true,
    role: 'admin',
  };

  await updateFirebaseAuthUser(uid, {
    customAttributes: JSON.stringify(nextClaims),
  });

  const existingProfile = await firestoreGetDoc(`users/${uid}`);
  const nowIso = new Date().toISOString();
  await firestorePatchDoc(`users/${uid}`, {
    uid,
    email: authUser.email || email,
    displayName: existingProfile?.displayName || authUser.displayName || email.split('@')[0],
    role: 'admin',
    isAdmin: true,
    banned: false,
    adminGrantedAt: nowIso,
    updatedAt: nowIso,
  });

  console.log(`[Admin Grant] Success! Admin permission granted to ${authUser.email || email} (uid: ${uid}).`);
  console.log('[Admin Grant] Both Firebase Auth custom claims and Firestore users/{uid} updated.');
}

main().catch((err) => {
  console.error('[Admin Grant] Failed:', err?.message || err);
  process.exit(1);
});
