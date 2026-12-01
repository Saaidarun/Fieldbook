import {supabaseUrl, supabasePublishableKey} from './supabase-config.js';

export const cloudConfigured = Boolean(supabaseUrl && supabasePublishableKey);
const columns = 'id,record,revision';
const pageSize = 100;
const unavailable = 'Could not reach Cloud farm. Check your connection and try again.';
const conflict = 'This cloud record changed. Review the latest entry and try again.';
let sdk, user, records = new Map();
let onAccountChange = () => {};

export class CloudError extends Error {}

function databaseError(error) {
  return new CloudError(error.code === 'PGRST205'
    ? 'The Cloud farm database needs to be set up in Supabase.'
    : unavailable);
}

function useSession(session) {
  const next = session?.user || null;
  const changed = user?.id !== next?.id;
  user = next;
  if (changed) {
    records = new Map();
    onAccountChange();
  }
}

async function client() {
  if (!cloudConfigured || !supabasePublishableKey.startsWith('sb_publishable_')) {
    throw new CloudError('Set the Supabase project URL and publishable key first.');
  }
  if (!sdk) {
    sdk = (async () => {
      const {createClient} = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm');
      const instance = createClient(supabaseUrl, supabasePublishableKey, {
        auth: {detectSessionInUrl: new URLSearchParams(location.search).get('auth') === 'confirm'}
      });
      instance.auth.onAuthStateChange((_event, session) => useSession(session));
      const {data, error} = await instance.auth.getSession();
      if (error && !data.session) useSession(null);
      else useSession(data.session);
      return instance;
    })().catch(() => {
      sdk = null;
      throw new CloudError(unavailable);
    });
  }
  return sdk;
}

export function watchCloudAccount(callback) {
  onAccountChange = callback;
}

export const cloudUser = () => user;

export async function connectCloud() {
  await client();
  return user;
}

export async function signInCloud(email, password) {
  const {data, error} = await (await client()).auth.signInWithPassword({email, password});
  if (error) {
    if (error.code === 'email_not_confirmed') throw new CloudError('Confirm your email before signing in.');
    throw new CloudError(error.status === 400 || error.status === 401
      ? 'Could not sign in. Check your email and password.'
      : unavailable);
  }
  useSession(data.session);
  return Boolean(data.session);
}

export async function signUpCloud(email, password) {
  const redirect = new URL('./', location.href);
  redirect.searchParams.set('auth', 'confirm');
  const {data, error} = await (await client()).auth.signUp({
    email, password, options: {emailRedirectTo: redirect.href}
  });
  if (error) {
    const messages = {
      signup_disabled: 'Sign-up is disabled for this Supabase project.',
      weak_password: 'Choose a stronger password.',
      email_address_not_authorized: 'This email address cannot receive verification emails. Contact the Fieldbook administrator.',
      over_email_send_rate_limit: 'Too many emails sent. Wait a few minutes and try again.'
    };
    throw new CloudError(messages[error.code] || 'Could not create an account. Check your details and try again.');
  }
  if (data.session) useSession(data.session);
  return Boolean(data.session);
}

export async function signOutCloud() {
  const {error} = await (await client()).auth.signOut({scope: 'local'});
  if (error) throw new CloudError(unavailable);
  useSession(null);
}

function requireOwner() {
  if (!user) throw new CloudError('Sign in to open Cloud farm.');
  return user.id;
}

function checkOwner(owner) {
  if (user?.id !== owner) throw new CloudError('The Cloud farm account changed. Reopen the farm.');
}

const table = client => client.from('fieldbook_records');
export const cloudRecords = () => Array.from(records.values(), row => row.record);
export const cloudRecord = id => records.get(id)?.record || null;

export async function loadCloudFarm(validate) {
  const owner = requireOwner(), database = await client();
  const next = new Map();
  let after = null;
  for (;;) {
    let query = table(database).select(columns).eq('user_id', owner).order('id').limit(pageSize);
    if (after !== null) query = query.gt('id', after);
    const {data, error} = await query;
    checkOwner(owner);
    if (error) throw databaseError(error);
    for (const row of data) {
      if (!validate(row.record)) throw new CloudError('A cloud record has an invalid format.');
      next.set(row.id, row);
    }
    if (!data.length) break;
    after = data.at(-1).id;
  }
  records = next;
}

export async function writeCloudRecord(id, record, validate) {
  if (record && !validate(record)) throw new CloudError('Check the entry details before saving.');
  const owner = requireOwner();
  const previous = records.get(id);
  const database = await client();
  checkOwner(owner);
  let request;
  if (previous) {
    request = record ? table(database).update({record}) : table(database).delete();
    request = request.eq('user_id', owner).eq('id', id).eq('revision', previous.revision);
  } else if (record) {
    request = table(database).insert({user_id: owner, id, record});
  } else {
    return;
  }
  const {data, error} = await request.select(columns).maybeSingle();
  checkOwner(owner);
  if (error?.code === '23505' || (!error && !data)) {
    await loadCloudFarm(validate);
    throw new CloudError(conflict);
  }
  if (error) throw databaseError(error);
  if (record) records.set(id, data);
  else records.delete(id);
}
