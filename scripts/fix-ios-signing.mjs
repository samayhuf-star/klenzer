// One-off repair for Klenzer's iOS App Store signing on EAS.
// Builds 55 and 56 failed because the app target and the OneSignal extension
// used two different distribution certificates (same name), and neither
// profile had the group.com.krosz.klenzer.onesignal App Group.
//
// This script, run inside an EAS Workflow job (EXPO_TOKEN is provided there):
//   1. lists the iOS credentials of both bundle ids (no secrets printed)
//   2. makes both targets use the same distribution certificate (the app's)
//   3. links the account's App Store Connect API key for this Apple team to
//      both bundle ids if none is linked, so a non-interactive build can talk
//      to Apple
//   4. removes the two stale App Store provisioning profiles from EAS, so the
//      next build syncs the App Group capability and creates fresh profiles
// Set APPLY=1 to make changes; otherwise it only prints what it would do.
const API = 'https://api.expo.dev/graphql';
const APP_ID = 'c6034b7f-62d6-487e-aff1-f013636ae0b5';
const TEAM = 'PGLT2QZX88';
const BUNDLES = ['com.krosz.klenzer', 'com.krosz.klenzer.OneSignalNotificationServiceExtension'];
const APPLY = process.env.APPLY === '1';
const token = process.env.EXPO_TOKEN;
if (!token) throw new Error('EXPO_TOKEN is not set');

async function gql(query, variables = {}) {
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (body.errors?.length) throw new Error(JSON.stringify(body.errors.map((e) => e.message)));
  return body.data;
}

const { app: { byId: app } } = await gql(`query($id: String!) { app { byId(appId: $id) {
  id fullName ownerAccount { name }
  iosAppCredentials {
    id
    appleAppIdentifier { bundleIdentifier }
    appStoreConnectApiKeyForSubmissions { id keyIdentifier issuerIdentifier }
    iosAppBuildCredentialsList {
      id iosDistributionType
      distributionCertificate { id serialNumber developerPortalIdentifier validityNotAfter updatedAt appleTeam { appleTeamIdentifier } }
      provisioningProfile { id developerPortalIdentifier expiration updatedAt }
    }
  }
} } }`, { id: APP_ID });

console.log(`Project ${app.fullName}`);
const creds = BUNDLES.map((b) => {
  const c = app.iosAppCredentials.find((x) => x.appleAppIdentifier.bundleIdentifier === b);
  if (!c) throw new Error(`No iOS credentials for ${b}`);
  const store = c.iosAppBuildCredentialsList.filter((x) => x.iosDistributionType === 'APP_STORE');
  if (store.length !== 1) throw new Error(`Expected one App Store build credential for ${b}, found ${store.length}`);
  const bc = store[0];
  console.log(`\n${b}`);
  console.log(`  ASC key for submissions: ${c.appStoreConnectApiKeyForSubmissions ? c.appStoreConnectApiKeyForSubmissions.keyIdentifier : 'none'}`);
  console.log(`  distribution cert: ${bc.distributionCertificate?.serialNumber ?? 'none'} (portal ${bc.distributionCertificate?.developerPortalIdentifier ?? '-'}, valid to ${bc.distributionCertificate?.validityNotAfter ?? '-'}, updated ${bc.distributionCertificate?.updatedAt ?? '-'})`);
  console.log(`  profile: ${bc.provisioningProfile?.developerPortalIdentifier ?? 'none'} (expires ${bc.provisioningProfile?.expiration ?? '-'}, updated ${bc.provisioningProfile?.updatedAt ?? '-'})`);
  return { bundle: b, c, bc };
});

// 1. one distribution certificate for both targets: the app target's own
// certificate (known to the Apple portal and used by every good build), unless
// it has expired; otherwise any valid one that the Apple portal knows.
const now = Date.now();
const valid = (d) => d && new Date(d.validityNotAfter).getTime() > now;
const mainCert = creds[0].bc.distributionCertificate;
const cert = valid(mainCert) && mainCert.developerPortalIdentifier
  ? mainCert
  : creds.map((x) => x.bc.distributionCertificate).find((d) => valid(d) && d.developerPortalIdentifier);
if (!cert) throw new Error('No valid distribution certificate known to the Apple portal');
console.log(`\nUsing distribution cert ${cert.serialNumber} (portal ${cert.developerPortalIdentifier}) for both targets`);

// 2. App Store Connect API key for this team
const { account: { byName: acct } } = await gql(`query($n: String!) { account { byName(accountName: $n) {
  appStoreConnectApiKeysPaginated(first: 50) { edges { node { id keyIdentifier issuerIdentifier name updatedAt appleTeam { appleTeamIdentifier } } } }
} } }`, { n: app.ownerAccount.name });
const teamKeys = acct.appStoreConnectApiKeysPaginated.edges.map((e) => e.node)
  .filter((k) => k.issuerIdentifier && (!k.appleTeam || k.appleTeam.appleTeamIdentifier === TEAM))
  .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
console.log(`Team API keys on the account: ${teamKeys.map((k) => `${k.keyIdentifier} (${k.name ?? 'no name'})`).join(', ') || 'none'}`);

// Prefer the key already linked to the app target.
const mainKeyId = creds[0].c.appStoreConnectApiKeyForSubmissions?.id;
const linkKey = teamKeys.find((k) => k.id === mainKeyId) ?? teamKeys[0];

const plan = [];
for (const x of creds) {
  if (!x.c.appStoreConnectApiKeyForSubmissions?.issuerIdentifier) {
    if (!teamKeys.length) throw new Error('No team App Store Connect API key on the account; a build cannot reach Apple');
    plan.push([`link API key ${linkKey.keyIdentifier} to ${x.bundle}`, () => gql(`mutation($id: ID!, $k: ID!) { iosAppCredentials { setAppStoreConnectApiKeyForSubmissions(id: $id, ascApiKeyId: $k) { id } } }`, { id: x.c.id, k: linkKey.id })]);
  }
  if (x.bc.distributionCertificate?.id !== cert.id) {
    plan.push([`set ${x.bundle} distribution cert to ${cert.serialNumber}`, () => gql(`mutation($id: ID!, $d: ID!) { iosAppBuildCredentials { setDistributionCertificate(id: $id, distributionCertificateId: $d) { id } } }`, { id: x.bc.id, d: cert.id })]);
  }
}
const profileIds = creds.map((x) => x.bc.provisioningProfile?.id).filter(Boolean);
if (profileIds.length) {
  plan.push([`remove ${profileIds.length} stale App Store profile(s) from EAS so the next build makes new ones with the App Group`, () => gql(`mutation($ids: [ID!]!) { appleProvisioningProfile { deleteAppleProvisioningProfiles(ids: $ids) { id } } }`, { ids: profileIds })]);
}

console.log(`\n${APPLY ? 'Applying' : 'Would apply'}:`);
for (const [label, run] of plan) {
  console.log(`- ${label}`);
  if (APPLY) await run();
}
console.log(APPLY ? '\nDone.' : '\nDry run only.');
