// Supabase connection. Both values are in Supabase > Project Settings > API.
// The anon key is meant to be public: the data is protected by the database's
// Row Level Security rules (supabase/schema.sql), not by hiding this key.
window.APP_CONFIG = {
  SUPABASE_URL: 'https://ntqwagxummqgvrpaclqg.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im50cXdhZ3h1bW1xZ3ZycGFjbHFnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1OTg5MzIsImV4cCI6MjExMzE3NDkzMn0.UPgnVnppxaknwrtyzhFEmzU7SVZOoDs9xR3LKeM7iDs',
  // false = only people already invited in Supabase > Authentication can receive a sign-in link
  ALLOW_NEW_USERS: false
};
