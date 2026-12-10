-- Vamsha Production PostgreSQL / Supabase Migration
-- Includes all 12 core relational tables + share_links, indexes, and Row-Level Security (RLS)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users (mirrors auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  avatar_url TEXT,
  preferred_lang TEXT NOT NULL DEFAULT 'en' CHECK (preferred_lang IN ('en', 'kn')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Families
CREATE TABLE IF NOT EXISTS public.families (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  surname TEXT,
  description TEXT,
  origin_village TEXT,
  is_public BOOLEAN NOT NULL DEFAULT false,
  default_lang TEXT NOT NULL DEFAULT 'en' CHECK (default_lang IN ('en', 'kn')),
  custom_kinship_terms JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Family Branches
CREATE TABLE IF NOT EXISTS public.family_branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  name_kn TEXT,
  description TEXT,
  color TEXT NOT NULL DEFAULT '#4338ca',
  root_member_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pg_branches_family ON public.family_branches(family_id);

-- 4. Family Members
CREATE TABLE IF NOT EXISTS public.family_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.family_branches(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  nickname TEXT,
  gender TEXT NOT NULL DEFAULT 'unknown' CHECK (gender IN ('male', 'female', 'other', 'unknown')),
  photo_url TEXT,
  date_of_birth TEXT,
  birth_order INTEGER,
  date_of_death TEXT,
  is_living BOOLEAN NOT NULL DEFAULT true,
  blood_group TEXT,
  phone TEXT,
  email TEXT,
  current_location TEXT,
  native_place TEXT,
  occupation TEXT,
  biography TEXT,
  notes TEXT,
  generation INTEGER,
  is_adopted BOOLEAN NOT NULL DEFAULT false,
  linked_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'rejected')),
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pg_members_family ON public.family_members(family_id);
CREATE INDEX IF NOT EXISTS idx_pg_members_branch ON public.family_members(branch_id);
CREATE INDEX IF NOT EXISTS idx_pg_members_name ON public.family_members(family_id, full_name);

-- 5. Relationships
CREATE TABLE IF NOT EXISTS public.relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  member_a_id UUID NOT NULL REFERENCES public.family_members(id) ON DELETE CASCADE,
  member_b_id UUID NOT NULL REFERENCES public.family_members(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('parent_child', 'spouse', 'sibling')),
  subtype TEXT NOT NULL DEFAULT 'biological',
  start_date TEXT,
  end_date TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'rejected')),
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (member_a_id <> member_b_id),
  UNIQUE (family_id, member_a_id, member_b_id, type)
);

CREATE INDEX IF NOT EXISTS idx_pg_rel_family ON public.relationships(family_id);
CREATE INDEX IF NOT EXISTS idx_pg_rel_a ON public.relationships(member_a_id);
CREATE INDEX IF NOT EXISTS idx_pg_rel_b ON public.relationships(member_b_id);

-- 6. Family Events
CREATE TABLE IF NOT EXISTS public.family_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  title_kn TEXT,
  event_type TEXT NOT NULL DEFAULT 'custom' CHECK (event_type IN ('birth', 'marriage', 'death', 'migration', 'achievement', 'reunion', 'historical', 'custom')),
  event_date TEXT NOT NULL,
  generation INTEGER,
  location TEXT,
  description TEXT,
  description_kn TEXT,
  photo_url TEXT,
  member_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  reminder_enabled BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Family Albums
CREATE TABLE IF NOT EXISTS public.family_albums (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  branch_id UUID REFERENCES public.family_branches(id) ON DELETE SET NULL,
  generation INTEGER,
  cover_photo_url TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Family Photos
CREATE TABLE IF NOT EXISTS public.family_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  album_id UUID REFERENCES public.family_albums(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  caption TEXT,
  photo_url TEXT NOT NULL,
  taken_date TEXT,
  location TEXT,
  branch_id UUID REFERENCES public.family_branches(id) ON DELETE SET NULL,
  generation INTEGER,
  tagged_member_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  uploaded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Invitations
CREATE TABLE IF NOT EXISTS public.invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
  linked_member_id UUID REFERENCES public.family_members(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invited_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. User Permissions
CREATE TABLE IF NOT EXISTS public.user_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
  linked_member_id UUID REFERENCES public.family_members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (family_id, user_id)
);

-- 11. Activity Logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  user_name TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  title_kn TEXT,
  message TEXT NOT NULL,
  message_kn TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  link TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Share Links
CREATE TABLE IF NOT EXISTS public.share_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL DEFAULT 'Read-Only Tree Share',
  is_public BOOLEAN NOT NULL DEFAULT false,
  allow_export BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Helper function for RLS role checks
CREATE OR REPLACE FUNCTION public.has_family_role(target_family UUID, allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_permissions
    WHERE family_id = target_family
      AND user_id = auth.uid()
      AND role = ANY(allowed_roles)
  );
$$;

-- Enable Row-Level Security on all family tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.families ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_albums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.share_links ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users view own profile" ON public.users
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.users
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Family members can read family" ON public.families
  FOR SELECT USING (public.has_family_role(id, ARRAY['owner','admin','editor','viewer']) OR is_public = true);
CREATE POLICY "Owners and admins update family" ON public.families
  FOR UPDATE USING (public.has_family_role(id, ARRAY['owner','admin']));

CREATE POLICY "Family members read members" ON public.family_members
  FOR SELECT USING (public.has_family_role(family_id, ARRAY['owner','admin','editor','viewer']));
CREATE POLICY "Editors+ write members" ON public.family_members
  FOR INSERT WITH CHECK (public.has_family_role(family_id, ARRAY['owner','admin','editor']));
CREATE POLICY "Editors+ update members" ON public.family_members
  FOR UPDATE USING (public.has_family_role(family_id, ARRAY['owner','admin','editor']));
CREATE POLICY "Admins+ delete members" ON public.family_members
  FOR DELETE USING (public.has_family_role(family_id, ARRAY['owner','admin']));

CREATE POLICY "Family members read relationships" ON public.relationships
  FOR SELECT USING (public.has_family_role(family_id, ARRAY['owner','admin','editor','viewer']));
CREATE POLICY "Editors+ write relationships" ON public.relationships
  FOR ALL USING (public.has_family_role(family_id, ARRAY['owner','admin','editor']));

CREATE POLICY "Family members read events" ON public.family_events
  FOR SELECT USING (public.has_family_role(family_id, ARRAY['owner','admin','editor','viewer']));
CREATE POLICY "Editors+ manage events" ON public.family_events
  FOR ALL USING (public.has_family_role(family_id, ARRAY['owner','admin','editor']));

CREATE POLICY "Family members read photos" ON public.family_photos
  FOR SELECT USING (public.has_family_role(family_id, ARRAY['owner','admin','editor','viewer']));
CREATE POLICY "Editors+ manage photos" ON public.family_photos
  FOR ALL USING (public.has_family_role(family_id, ARRAY['owner','admin','editor']));

CREATE POLICY "Admins manage permissions" ON public.user_permissions
  FOR ALL USING (public.has_family_role(family_id, ARRAY['owner','admin']));
CREATE POLICY "Users read own permissions" ON public.user_permissions
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Admins read audit logs" ON public.activity_logs
  FOR SELECT USING (public.has_family_role(family_id, ARRAY['owner','admin','editor','viewer']));
