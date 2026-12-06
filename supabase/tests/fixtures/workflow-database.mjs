import { readFile, readdir } from 'node:fs/promises';

export async function installWorkflowDatabase(db, { currentQuality = false } = {}) {
  await db.exec(await readFile(new URL('./order-quote-baseline.sql', import.meta.url), 'utf8'));
  // Minimal storage schema stub for isolated PostgreSQL contract tests (buckets, objects, foldername).
  await db.exec(`
    create schema if not exists storage;
    create table if not exists storage.buckets (
      id text primary key,
      name text not null,
      public boolean not null default false,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table if not exists storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text not null references storage.buckets(id),
      name text not null,
      owner uuid,
      metadata jsonb default '{}'::jsonb,
      user_metadata jsonb,
      created_at timestamptz not null default now(),
      unique (bucket_id, name)
    );
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select, insert, delete on storage.objects to authenticated;
    create or replace function storage.foldername(name text)
    returns text[] language sql immutable as $$
      select string_to_array(regexp_replace(name, '/[^/]*$', ''), '/')
    $$;
  `);
  const migrations = new URL('../../migrations/', import.meta.url);
  const names = await readdir(migrations);
  for (const name of names.filter(name => /^(20261101184030|20261101185431|20261102|20261110183|20261114120000|20261130120000|20261204|20261205).*sql$/.test(name)).sort()) {
    await db.exec(await readFile(new URL(name, migrations), 'utf8'));
  }
  if (currentQuality) {
    for (const name of names.filter(name => /^20261206.*\.sql$/.test(name)).sort()) {
      await db.exec(await readFile(new URL(name, migrations), 'utf8'));
    }
  }
  // The workflow fixture omits the hosted project's public catalog grants.
  await db.exec('grant select on products, categories, product_variants to anon');
}
