// Supabase connection. Both values are in Supabase > Project Settings > API.
// The anon key is meant to be public: the data is protected by the database's
// Row Level Security rules (supabase/schema.sql), not by hiding this key.
window.APP_CONFIG = {
  SUPABASE_URL: 'https://YOUR-PROJECT.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR-ANON-PUBLIC-KEY',
  // false = only people already invited in Supabase > Authentication can receive a sign-in link
  ALLOW_NEW_USERS: false
};
