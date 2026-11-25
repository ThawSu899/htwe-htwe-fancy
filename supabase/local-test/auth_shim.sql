-- ==============================================================================
-- Supabase Auth Compatibility Shim for Local Isolated PostgreSQL Test Database
-- Target Database: htwe_test on htwe-test-postgres (127.0.0.1:54333)
-- Purpose: Provides mock Supabase Auth schema, roles, and functions so that
--          the full schema (01_schema.sql) and test suites can run locally.
-- ==============================================================================

-- 1. Create Core Supabase Roles
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon NOLOGIN NOINHERIT;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN NOINHERIT;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN
        CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'supabase_admin') THEN
        CREATE ROLE supabase_admin NOLOGIN SUPERUSER;
    END IF;
END $$;

-- 2. Allow administrative connection user (postgres) to switch to test roles
GRANT authenticated TO postgres;
GRANT anon TO postgres;
GRANT service_role TO postgres;
GRANT supabase_admin TO postgres;

-- 3. Create auth schema
CREATE SCHEMA IF NOT EXISTS auth;

-- 4. Create auth.users table compatible with Supabase Auth and test fixtures
CREATE TABLE IF NOT EXISTS auth.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    aud VARCHAR(255) DEFAULT 'authenticated',
    role VARCHAR(255) DEFAULT 'authenticated',
    email VARCHAR(255),
    encrypted_password VARCHAR(255),
    email_confirmed_at TIMESTAMPTZ DEFAULT NOW(),
    invited_at TIMESTAMPTZ,
    confirmation_token VARCHAR(255),
    confirmation_sent_at TIMESTAMPTZ,
    recovery_token VARCHAR(255),
    recovery_sent_at TIMESTAMPTZ,
    email_change_token_new VARCHAR(255),
    email_change VARCHAR(255),
    email_change_sent_at TIMESTAMPTZ,
    last_sign_in_at TIMESTAMPTZ,
    raw_app_meta_data JSONB DEFAULT '{}'::jsonb,
    raw_user_meta_data JSONB DEFAULT '{}'::jsonb,
    is_super_admin BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    phone TEXT,
    phone_confirmed_at TIMESTAMPTZ,
    phone_change TEXT,
    phone_change_token VARCHAR(255),
    phone_change_sent_at TIMESTAMPTZ,
    confirmed_at TIMESTAMPTZ DEFAULT NOW(),
    email_change_token_current VARCHAR(255),
    email_change_confirm_status SMALLINT DEFAULT 0,
    banned_until TIMESTAMPTZ,
    reauthentication_token VARCHAR(255),
    reauthentication_sent_at TIMESTAMPTZ,
    is_sso_user BOOLEAN DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    is_anonymous BOOLEAN DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS users_email_partial_key ON auth.users (email) WHERE (deleted_at IS NULL);

-- 5. Supabase Auth helper functions
-- Returns the current authenticated user's UUID from simulated JWT claims
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS UUID AS $$
    SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::UUID;
$$ LANGUAGE sql STABLE;

-- Returns the full JWT claims JSON object from request settings
CREATE OR REPLACE FUNCTION auth.jwt()
RETURNS JSONB AS $$
    SELECT NULLIF(current_setting('request.jwt.claims', true), '')::JSONB;
$$ LANGUAGE sql STABLE;

-- Returns the active JWT role from request settings
CREATE OR REPLACE FUNCTION auth.role()
RETURNS TEXT AS $$
    SELECT NULLIF(current_setting('request.jwt.claim.role', true), '')::TEXT;
$$ LANGUAGE sql STABLE;

-- Returns user email from JWT
CREATE OR REPLACE FUNCTION auth.email()
RETURNS TEXT AS $$
    SELECT NULLIF(current_setting('request.jwt.claim.email', true), '')::TEXT;
$$ LANGUAGE sql STABLE;

-- 6. Permissions and Grants
GRANT USAGE ON SCHEMA auth TO postgres, authenticated, anon, service_role, supabase_admin;
GRANT ALL ON ALL TABLES IN SCHEMA auth TO postgres, service_role, supabase_admin;
GRANT SELECT ON ALL TABLES IN SCHEMA auth TO authenticated, anon;
GRANT ALL ON ALL SEQUENCES IN SCHEMA auth TO postgres, service_role, supabase_admin;
GRANT ALL ON ALL ROUTINES IN SCHEMA auth TO postgres, authenticated, anon, service_role, supabase_admin;

ALTER DEFAULT PRIVILEGES IN SCHEMA auth GRANT ALL ON TABLES TO postgres, service_role, supabase_admin;
ALTER DEFAULT PRIVILEGES IN SCHEMA auth GRANT SELECT ON TABLES TO authenticated, anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA auth GRANT ALL ON SEQUENCES TO postgres, service_role, supabase_admin;
ALTER DEFAULT PRIVILEGES IN SCHEMA auth GRANT ALL ON ROUTINES TO postgres, authenticated, anon, service_role, supabase_admin;

-- 7. Public Schema Privileges & Default Grants (Least Privilege)
-- Grants USAGE on schema public (no CREATE privilege is granted to anon or authenticated)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Grant DML on existing public tables (if any)
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;

-- Grant usage on existing sequences (if any)
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Configure default privileges for future objects created by postgres in schema public:
-- 1. Tables: authenticated receives DML (access governed by RLS); anon receives SELECT only; service_role receives ALL.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT SELECT ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT ALL ON TABLES TO service_role;

-- 2. Sequences: authenticated receives USAGE, SELECT; service_role receives ALL.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT ALL ON SEQUENCES TO service_role;

-- 3. Types: anon, authenticated, and service_role receive USAGE for custom ENUMs.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT USAGE ON TYPES TO anon, authenticated, service_role;
