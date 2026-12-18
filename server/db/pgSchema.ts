export const PG_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  avatar_url TEXT,
  preferred_lang TEXT NOT NULL DEFAULT 'en' CHECK (preferred_lang IN ('en', 'kn')),
  reset_token TEXT,
  reset_token_expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS families (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  surname TEXT,
  description TEXT,
  origin_village TEXT,
  is_public INTEGER NOT NULL DEFAULT 0,
  default_lang TEXT NOT NULL DEFAULT 'en' CHECK (default_lang IN ('en', 'kn')),
  custom_kinship_terms TEXT NOT NULL DEFAULT '{}',
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS family_branches (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  name_kn TEXT,
  description TEXT,
  color TEXT NOT NULL DEFAULT '#4338ca',
  root_member_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_branches_family ON family_branches(family_id);

CREATE TABLE IF NOT EXISTS family_members (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  branch_id TEXT REFERENCES family_branches(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  nickname TEXT,
  gender TEXT NOT NULL DEFAULT 'unknown' CHECK (gender IN ('male', 'female', 'other', 'unknown')),
  photo_url TEXT,
  date_of_birth TEXT,
  birth_order INTEGER,
  date_of_death TEXT,
  is_living INTEGER NOT NULL DEFAULT 1,
  blood_group TEXT,
  phone TEXT,
  email TEXT,
  current_location TEXT,
  native_place TEXT,
  occupation TEXT,
  biography TEXT,
  notes TEXT,
  generation INTEGER,
  is_adopted INTEGER NOT NULL DEFAULT 0,
  linked_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'rejected')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_members_family ON family_members(family_id);
CREATE INDEX IF NOT EXISTS idx_members_branch ON family_members(branch_id);
CREATE INDEX IF NOT EXISTS idx_members_name ON family_members(family_id, full_name);
CREATE INDEX IF NOT EXISTS idx_members_linked_user ON family_members(family_id, linked_user_id);

CREATE TABLE IF NOT EXISTS relationships (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  member_a_id TEXT NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  member_b_id TEXT NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('parent_child', 'spouse', 'sibling')),
  subtype TEXT NOT NULL DEFAULT 'biological',
  start_date TEXT,
  end_date TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'rejected')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (member_a_id != member_b_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_relationships_unique_directed
  ON relationships(family_id, member_a_id, member_b_id, type);
CREATE INDEX IF NOT EXISTS idx_relationships_family ON relationships(family_id);
CREATE INDEX IF NOT EXISTS idx_relationships_a ON relationships(member_a_id);
CREATE INDEX IF NOT EXISTS idx_relationships_b ON relationships(member_b_id);

CREATE TABLE IF NOT EXISTS family_events (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  title_kn TEXT,
  event_type TEXT NOT NULL DEFAULT 'custom' CHECK (event_type IN ('birth', 'marriage', 'death', 'migration', 'achievement', 'reunion', 'historical', 'custom')),
  event_date TEXT NOT NULL,
  generation INTEGER,
  location TEXT,
  description TEXT,
  description_kn TEXT,
  photo_url TEXT,
  member_ids TEXT NOT NULL DEFAULT '[]',
  reminder_enabled INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_events_family_date ON family_events(family_id, event_date);

CREATE TABLE IF NOT EXISTS family_albums (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  branch_id TEXT REFERENCES family_branches(id) ON DELETE SET NULL,
  generation INTEGER,
  cover_photo_url TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_albums_family ON family_albums(family_id);

CREATE TABLE IF NOT EXISTS family_photos (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  album_id TEXT REFERENCES family_albums(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  caption TEXT,
  photo_url TEXT NOT NULL,
  taken_date TEXT,
  location TEXT,
  branch_id TEXT REFERENCES family_branches(id) ON DELETE SET NULL,
  generation INTEGER,
  tagged_member_ids TEXT NOT NULL DEFAULT '[]',
  uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_photos_family ON family_photos(family_id);
CREATE INDEX IF NOT EXISTS idx_photos_album ON family_photos(album_id);

CREATE TABLE IF NOT EXISTS invitations (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
  linked_member_id TEXT REFERENCES family_members(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invited_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_invitations_family ON invitations(family_id);
CREATE INDEX IF NOT EXISTS idx_invitations_token ON invitations(token);

CREATE TABLE IF NOT EXISTS user_permissions (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
  linked_member_id TEXT REFERENCES family_members(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(family_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_permissions_user ON user_permissions(user_id);
CREATE INDEX IF NOT EXISTS idx_permissions_family ON user_permissions(family_id);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  user_name TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_activity_family_created ON activity_logs(family_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  title_kn TEXT,
  message TEXT NOT NULL,
  message_kn TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  link TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_family_user ON notifications(family_id, user_id, is_read);

CREATE TABLE IF NOT EXISTS share_links (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL DEFAULT 'Family Read-Only Share',
  is_public INTEGER NOT NULL DEFAULT 0,
  allow_export INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_shares_token ON share_links(token);

CREATE TABLE IF NOT EXISTS uploaded_files (
  filename TEXT PRIMARY KEY,
  mime_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS voice_stories (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  audio_url TEXT NOT NULL,
  duration_seconds INTEGER,
  recorded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_voice_stories_member ON voice_stories(family_id, member_id);
`;
