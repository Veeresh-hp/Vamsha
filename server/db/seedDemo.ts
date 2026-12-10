import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import { getDb } from './database.js';

/**
 * Populates a rich multi-generation sample family tree for testing & demo evaluation.
 * Never attached automatically to regular production signups unless explicitly requested.
 */
export async function seedDemoTreeForUser(userId: string, existingFamilyId?: string): Promise<string> {
  const db = await getDb();
  const familyId = existingFamilyId || uuid();

  if (!existingFamilyId) {
    await db.run(
      `INSERT INTO families (id, name, surname, description, origin_village, is_public, default_lang, created_by)
       VALUES (?, ?, ?, ?, ?, 0, 'en', ?)`,
      familyId,
      'Kulkarni Heritage (Sample Demo)',
      'Kulkarni',
      'Four-generation sample family tree demonstrating paternal/maternal branches, elder/younger sibling terms, cousins, in-laws, and Kannada kinship terminology.',
      'Dharwad, Karnataka',
      userId
    );

    await db.run(
      `INSERT INTO user_permissions (id, family_id, user_id, role, linked_member_id)
       VALUES (?, ?, ?, 'owner', NULL)`,
      uuid(),
      familyId,
      userId
    );
  }

  const bPaternal = uuid();
  const bMaternal = uuid();
  const bElderUncle = uuid();
  const bYoungerUncle = uuid();

  const branchSql = `INSERT INTO family_branches (id, family_id, name, name_kn, description, color) VALUES (?, ?, ?, ?, ?, ?)`;
  await db.run(branchSql, bPaternal, familyId, "Father's Family (Dharwad)", 'ತಂದೆಯ ಕುಟುಂಬ (ಧಾರವಾಡ)', 'Main paternal lineage from Dharwad', '#1e3a8a');
  await db.run(branchSql, bMaternal, familyId, "Mother's Family (Mysuru)", 'ತಾಯಿಯ ಕುಟುಂಬ (ಮೈಸೂರು)', 'Maternal lineage from Mysuru', '#7c3aed');
  await db.run(branchSql, bElderUncle, familyId, "Elder Uncle's Family (Bengaluru)", 'ದೊಡ್ಡಪ್ಪನ ಕುಟುಂಬ (ಬೆಂಗಳೂರು)', 'Ramesh Kulkarni branch', '#0f766e');
  await db.run(branchSql, bYoungerUncle, familyId, "Younger Uncle's Family (Hubballi)", 'ಚಿಕ್ಕಪ್ಪನ ಕುಟುಂಬ (ಹುಬ್ಬಳ್ಳಿ)', 'Suresh Kulkarni branch', '#b45309');

  const ids = {
    greatGrandfather: uuid(),
    patGrandfather: uuid(),
    patGrandmother: uuid(),
    matGrandfather: uuid(),
    matGrandmother: uuid(),
    ramesh: uuid(),
    lakshmi: uuid(),
    raghavendra: uuid(),
    sumitra: uuid(),
    suresh: uuid(),
    kavita: uuid(),
    mohan: uuid(),
    prakash: uuid(),
    anitha: uuid(),
    veeresh: uuid(),
    priya: uuid(),
    sneha: uuid(),
    arjun: uuid(),
    karthik: uuid(),
    aditya: uuid(),
    meera: uuid(),
    rohan: uuid(),
    aarav: uuid(),
    diya: uuid(),
    ved: uuid(),
  };

  const today = new Date();
  const nextMonth = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 10);
  const mm1 = String(nextMonth.getMonth() + 1).padStart(2, '0');
  const dd1 = String(nextMonth.getDate()).padStart(2, '0');
  const nextMonth2 = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 18);
  const mm2 = String(nextMonth2.getMonth() + 1).padStart(2, '0');
  const dd2 = String(nextMonth2.getDate()).padStart(2, '0');

  const memberSql = `INSERT INTO family_members (
    id, family_id, branch_id, full_name, nickname, gender, date_of_birth, birth_order,
    date_of_death, is_living, blood_group, current_location, native_place, occupation,
    biography, generation, linked_user_id, status, created_by
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)`;

  const membersSeed: unknown[][] = [
    [ids.greatGrandfather, familyId, bPaternal, 'Narayana Rao Kulkarni', 'Ajja', 'male', '1918-04-12', 1, '1994-11-03', 0, null, 'Dharwad', 'Dharwad', 'Village School Headmaster', 'Patriarch who established the family library in Dharwad.', 1, null, userId],
    [ids.patGrandfather, familyId, bPaternal, 'Venkatesh Kulkarni', 'Tatayya', 'male', '1942-07-19', 1, '2018-02-14', 0, 'O+', 'Dharwad', 'Dharwad', 'Civil Engineer', 'Built irrigation canals across North Karnataka.', 2, null, userId],
    [ids.patGrandmother, familyId, bPaternal, 'Sharada Kulkarni', 'Ajji', 'female', `1947-${mm1}-${dd1}`, 1, null, 1, 'B+', 'Dharwad', 'Belagavi', 'Classical Musician & Homemaker', 'Keeper of family recipes and folk songs.', 2, null, userId],
    [ids.matGrandfather, familyId, bMaternal, 'Shankar Murthy', 'Mysuru Tata', 'male', '1944-03-08', 1, '2020-09-21', 0, 'A+', 'Mysuru', 'Mysuru', 'Ayurvedic Physician', 'Respected physician in Mysuru.', 2, null, userId],
    [ids.matGrandmother, familyId, bMaternal, 'Padmavathi Murthy', 'Mysuru Ajji', 'female', '1949-12-02', 1, null, 1, 'A+', 'Mysuru', 'Mandya', 'Sanskrit Teacher', 'Taught Sanskrit for 35 years.', 2, null, userId],
    [ids.ramesh, familyId, bElderUncle, 'Ramesh Kulkarni', 'Doddappa', 'male', '1966-05-14', 1, null, 1, 'O+', 'Bengaluru', 'Dharwad', 'Senior Software Architect', 'Eldest son of Venkatesh Kulkarni; mentored the next generation.', 3, null, userId],
    [ids.lakshmi, familyId, bElderUncle, 'Lakshmi Kulkarni', 'Doddamma', 'female', '1970-08-22', 1, null, 1, 'AB+', 'Bengaluru', 'Hubballi', 'Botany Professor', 'Passionate gardener and educator.', 3, null, userId],
    [ids.raghavendra, familyId, bPaternal, 'Raghavendra Kulkarni', 'Appa', 'male', '1969-10-03', 2, null, 1, 'B+', 'Dharwad', 'Dharwad', 'Bank Manager', 'Second son of Venkatesh Kulkarni and father of Veeresh.', 3, null, userId],
    [ids.sumitra, familyId, bMaternal, 'Sumitra Kulkarni', 'Amma', 'female', `1973-${mm2}-${dd2}`, 1, null, 1, 'A+', 'Dharwad', 'Mysuru', 'High School Principal', 'Dedicated educator bridging Dharwad and Mysuru traditions.', 3, null, userId],
    [ids.suresh, familyId, bYoungerUncle, 'Suresh Kulkarni', 'Chikkappa', 'male', '1974-01-25', 3, null, 1, 'O+', 'Hubballi', 'Dharwad', 'Agricultural Entrepreneur', 'Runs organic spice farms near Hubballi.', 3, null, userId],
    [ids.kavita, familyId, bPaternal, 'Kavita Deshpande', 'Atte', 'female', '1976-06-11', 4, null, 1, 'B+', 'Pune', 'Dharwad', 'Pediatrician', 'Youngest child of Venkatesh and Sharada.', 3, null, userId],
    [ids.mohan, familyId, bPaternal, 'Mohan Deshpande', 'Mava', 'male', '1973-09-17', 1, null, 1, 'O-', 'Pune', 'Pune', 'Mechanical Engineer', 'Married Kavita in 1999.', 3, null, userId],
    [ids.prakash, familyId, bMaternal, 'Prakash Murthy', 'Prakash Mava', 'male', '1975-03-30', 2, null, 1, 'A+', 'Mysuru', 'Mysuru', 'Architect', 'Mother Sumitra’s younger brother.', 3, null, userId],
    [ids.anitha, familyId, bMaternal, 'Anitha Rao', 'Chikkamma', 'female', '1978-11-15', 3, null, 1, 'A-', 'Chennai', 'Mysuru', 'Carnatic Vocalist', 'Mother Sumitra’s younger sister.', 3, null, userId],
    [ids.sneha, familyId, bPaternal, 'Sneha Joshi', 'Akka', 'female', '1993-02-19', 1, null, 1, 'B+', 'Bengaluru', 'Dharwad', 'Product Designer', 'Veeresh’s elder sister.', 4, null, userId],
    [ids.arjun, familyId, bPaternal, 'Arjun Joshi', 'Bhava', 'male', '1991-07-04', 1, null, 1, 'O+', 'Bengaluru', 'Udupi', 'Data Scientist', 'Married Sneha in 2019.', 4, null, userId],
    [ids.veeresh, familyId, bPaternal, 'Veeresh Kulkarni', 'Veeru', 'male', '1996-09-12', 2, null, 1, 'B+', 'Bengaluru', 'Dharwad', 'Full-Stack Engineer', 'Curator of the Kulkarni digital family heritage.', 4, userId, userId],
    [ids.priya, familyId, bPaternal, 'Priya Kulkarni', null, 'female', '1997-05-27', 1, null, 1, 'O+', 'Bengaluru', 'Shivamogga', 'UX Researcher', 'Married Veeresh.', 4, null, userId],
    [ids.karthik, familyId, bPaternal, 'Karthik Kulkarni', 'Kittu', 'male', '2000-11-08', 3, null, 1, 'A+', 'Hyderabad', 'Dharwad', 'Robotics Engineer', 'Veeresh’s younger brother.', 4, null, userId],
    [ids.aditya, familyId, bElderUncle, 'Aditya Kulkarni', 'Adi', 'male', '1995-03-14', 1, null, 1, 'O+', 'Seattle, USA', 'Bengaluru', 'Cloud Engineer', 'Elder son of Ramesh & Lakshmi.', 4, null, userId],
    [ids.meera, familyId, bElderUncle, 'Meera Kulkarni', null, 'female', '1998-08-09', 2, null, 1, 'AB+', 'Bengaluru', 'Bengaluru', 'Chartered Accountant', 'Daughter of Ramesh & Lakshmi.', 4, null, userId],
    [ids.rohan, familyId, bMaternal, 'Rohan Murthy', null, 'male', '2002-01-16', 1, null, 1, 'A+', 'Mysuru', 'Mysuru', 'Medical Student', 'Son of Maternal Uncle Prakash.', 4, null, userId],
    [ids.aarav, familyId, bPaternal, 'Aarav Kulkarni', null, 'male', '2023-04-05', 1, null, 1, 'B+', 'Bengaluru', 'Dharwad', null, 'Son of Veeresh & Priya.', 5, null, userId],
    [ids.diya, familyId, bPaternal, 'Diya Kulkarni', null, 'female', '2025-07-18', 2, null, 1, 'O+', 'Bengaluru', 'Dharwad', null, 'Daughter of Veeresh & Priya.', 5, null, userId],
    [ids.ved, familyId, bPaternal, 'Ved Joshi', null, 'male', '2022-10-11', 1, null, 1, 'O+', 'Bengaluru', 'Udupi', null, 'Son of Sneha & Arjun.', 5, null, userId],
  ];

  for (const row of membersSeed) {
    await db.run(memberSql, ...row);
  }

  await db.run(
    `UPDATE user_permissions SET linked_member_id = ? WHERE family_id = ? AND user_id = ?`,
    ids.veeresh,
    familyId,
    userId
  );

  const relSql = `INSERT INTO relationships (id, family_id, member_a_id, member_b_id, type, subtype, start_date, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', ?)`;

  const pc = async (parent: string, child: string, subtype = 'biological') =>
    db.run(relSql, uuid(), familyId, parent, child, 'parent_child', subtype, null, userId);

  const sp = async (a: string, b: string, date: string | null = null) => {
    const [x, y] = a < b ? [a, b] : [b, a];
    await db.run(relSql, uuid(), familyId, x, y, 'spouse', 'married', date, userId);
  };

  await pc(ids.greatGrandfather, ids.patGrandfather);
  await sp(ids.patGrandfather, ids.patGrandmother, '1964-05-10');
  await sp(ids.matGrandfather, ids.matGrandmother, '1970-06-14');

  for (const childId of [ids.ramesh, ids.raghavendra, ids.suresh, ids.kavita]) {
    await pc(ids.patGrandfather, childId);
    await pc(ids.patGrandmother, childId);
  }
  for (const childId of [ids.sumitra, ids.prakash, ids.anitha]) {
    await pc(ids.matGrandfather, childId);
    await pc(ids.matGrandmother, childId);
  }

  await sp(ids.ramesh, ids.lakshmi, '1993-11-24');
  await sp(ids.raghavendra, ids.sumitra, `1992-${mm1}-${dd1}`);
  await sp(ids.kavita, ids.mohan, '1999-04-28');

  for (const c of [ids.aditya, ids.meera]) {
    await pc(ids.ramesh, c);
    await pc(ids.lakshmi, c);
  }
  for (const c of [ids.sneha, ids.veeresh, ids.karthik]) {
    await pc(ids.raghavendra, c);
    await pc(ids.sumitra, c);
  }
  await pc(ids.prakash, ids.rohan);

  await sp(ids.veeresh, ids.priya, '2021-11-28');
  await sp(ids.sneha, ids.arjun, '2019-02-14');

  for (const c of [ids.aarav, ids.diya]) {
    await pc(ids.veeresh, c);
    await pc(ids.priya, c);
  }
  await pc(ids.sneha, ids.ved);
  await pc(ids.arjun, ids.ved);

  const eventSql = `INSERT INTO family_events (id, family_id, title, title_kn, event_type, event_date, generation, location, description, description_kn, member_ids, reminder_enabled, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`;
  await db.run(eventSql, uuid(), familyId, 'Ancestral Home Built in Dharwad', 'ಧಾರವಾಡದಲ್ಲಿ ಪೂರ್ವಜರ ಮನೆ ನಿರ್ಮಾಣ', 'historical', '1954-06-15', 1, 'Dharwad', 'Narayana Rao Kulkarni built the ancestral stone house near Malamaddi.', 'ನಾರಾಯಣ ರಾವ್ ಕುಲಕರ್ಣಿ ಅವರು ಧಾರವಾಡದ ಮಾಳಮಡ್ಡಿಯಲ್ಲಿ ಪೂರ್ವಜರ ಮನೆಯನ್ನು ನಿರ್ಮಿಸಿದರು.', JSON.stringify([ids.greatGrandfather, ids.patGrandfather]), userId);
  await db.run(eventSql, uuid(), familyId, 'Golden Reunion in Mysuru', 'ಮೈಸೂರಿನಲ್ಲಿ ಕುಟುಂಬ ಮಹಾಸಮ್ಮೇಳನ', 'reunion', '2024-12-22', 4, 'Mysuru', 'All four living generations gathered for a 3-day heritage celebration.', 'ನಾಲ್ಕು ತಲೆಮಾರಿನ ಕುಟುಂಬ ಸದಸ್ಯರು ಮೈಸೂರಿನಲ್ಲಿ ಒಟ್ಟಾಗಿ ಸಂಭ್ರಮಿಸಿದರು.', JSON.stringify([ids.veeresh, ids.ramesh, ids.raghavendra, ids.sumitra]), userId);
  await db.run(eventSql, uuid(), familyId, 'Aarav’s Naming Ceremony', 'ಆರವ್ ನಾಮಕರಣ ಸಮಾರಂಭ', 'birth', '2023-05-12', 5, 'Bengaluru', 'Welcomed the 5th generation into the Kulkarni family.', 'ಕುಲಕರ್ಣಿ ಕುಟುಂಬದ 5ನೇ ತಲೆಮಾರಿನ ಆರವ್‌ಗೆ ನಾಮಕರಣ ನೆರವೇರಿತು.', JSON.stringify([ids.aarav, ids.veeresh, ids.priya]), userId);

  const albumId = uuid();
  await db.run(
    `INSERT INTO family_albums (id, family_id, title, description, branch_id, generation, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    albumId,
    familyId,
    'Dharwad & Mysuru Heritage',
    'Preserved memories across generations',
    bPaternal,
    3,
    userId
  );

  const demoSvgPhoto = (title: string, bg: string) =>
    `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg}"/><stop offset="100%" stop-color="#1e1b4b"/></linearGradient></defs><rect width="800" height="520" fill="url(#g)"/><circle cx="400" cy="210" r="85" fill="rgba(255,255,255,0.12)"/><path d="M290 380 Q400 290 510 380" stroke="#f59e0b" stroke-width="5" fill="none"/><text x="400" y="445" font-family="sans-serif" font-size="26" font-weight="bold" fill="#ffffff" text-anchor="middle">${title}</text></svg>`
    )}`;

  await db.run(
    `INSERT INTO family_photos (id, family_id, album_id, title, caption, photo_url, taken_date, location, branch_id, generation, tagged_member_ids, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    uuid(),
    familyId,
    albumId,
    'Dharwad Family Gathering 2024',
    'Three generations together at the ancestral home',
    demoSvgPhoto('Dharwad Family Gathering 2024', '#312e81'),
    '2024-12-22',
    'Dharwad',
    bPaternal,
    3,
    JSON.stringify([ids.raghavendra, ids.sumitra, ids.ramesh, ids.veeresh]),
    userId
  );

  await db.run(
    `INSERT INTO activity_logs (id, family_id, user_id, user_name, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, ?, 'seeded_demo', 'family', ?, ?)`,
    uuid(),
    familyId,
    userId,
    'Demo System',
    familyId,
    JSON.stringify({ memberCount: Object.keys(ids).length })
  );

  return familyId;
}

export async function ensureDemoUserAndSeed(): Promise<{ email: string; password: string; familyId: string }> {
  const db = await getDb();
  const demoEmail = 'veeresh@vamsha.demo';
  const demoPassword = 'DemoUser@123';

  let userRow = await db.get<Record<string, unknown>>('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', demoEmail);
  let userId: string;

  if (!userRow) {
    userId = uuid();
    const hash = await bcrypt.hash(demoPassword, 10);
    await db.run(
      `INSERT INTO users (id, email, password_hash, full_name, preferred_lang)
       VALUES (?, ?, ?, ?, 'en')`,
      userId,
      demoEmail,
      hash,
      'Veeresh Kulkarni'
    );
  } else {
    userId = String(userRow.id);
  }

  const existingPerm = await db.get<{ family_id: string }>(
    'SELECT family_id FROM user_permissions WHERE user_id = ? LIMIT 1',
    userId
  );

  if (existingPerm) {
    return { email: demoEmail, password: demoPassword, familyId: existingPerm.family_id };
  }

  const familyId = await seedDemoTreeForUser(userId);
  return { email: demoEmail, password: demoPassword, familyId };
}
