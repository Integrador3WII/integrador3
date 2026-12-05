import 'react-native-url-polyfill/auto';

import {
  createClient,
  type SupabaseClient,
} from '@supabase/supabase-js';

import {
  API_CONFIG,
  validateSupabaseConfig,
} from '../config/api.config';

import {
  createFetchWithTimeout,
} from './fetch-with-timeout';

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {

  if (client) {
    return client;
  }

  validateSupabaseConfig();

  client = createClient(
    API_CONFIG.supabaseUrl,
    API_CONFIG.supabasePublishableKey,
    {
      global: {
        fetch: createFetchWithTimeout(
          API_CONFIG.timeout
        ),
      },

      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    }
  );

  return client;
}
