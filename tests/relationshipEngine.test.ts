import { describe, expect, it } from 'vitest';
import type { FamilyMember, Relationship } from '../shared/types';
import {
  answerFamilyQuestion,
  calculateRelationship,
  computeGenerations,
  detectMissingInformation,
  findCommonAncestors,
} from '../shared/relationshipEngine';

function makeMember(
  id: string,
  fullName: string,
  gender: FamilyMember['gender'],
  dateOfBirth?: string,
  extra: Partial<FamilyMember> = {}
): FamilyMember {
  return {
    id,
    familyId: 'fam-1',
    fullName,
    gender,
    dateOfBirth: dateOfBirth ?? null,
    isLiving: true,
    isAdopted: false,
    status: 'approved',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    ...extra,
  };
}

function makeRel(
  id: string,
  memberAId: string,
  memberBId: string,
  type: Relationship['type'],
  subtype: Relationship['subtype'] = type === 'parent_child' ? 'biological' : type === 'spouse' ? 'married' : 'full'
): Relationship {
  return {
    id,
    familyId: 'fam-1',
    memberAId,
    memberBId,
    type,
    subtype,
    status: 'approved',
    createdAt: '2026-01-01',
  };
}

describe('Vamsha Graph Relationship Engine', () => {
  const members: FamilyMember[] = [
    makeMember('ggf', 'Narayana', 'male', '1918-01-01'),
    makeMember('pgf', 'Venkatesh', 'male', '1942-05-01'),
    makeMember('pgm', 'Sharada', 'female', '1947-08-01'),
    makeMember('mgf', 'Shankar', 'male', '1944-03-01'),
    makeMember('mgm', 'Padma', 'female', '1949-11-01'),
    makeMember('ramesh', 'Ramesh', 'male', '1966-05-14'),
    makeMember('lakshmi', 'Lakshmi', 'female', '1970-02-10'),
    makeMember('father', 'Raghavendra', 'male', '1969-10-03'),
    makeMember('mother', 'Sumitra', 'female', '1973-04-12'),
    makeMember('suresh', 'Suresh', 'male', '1974-01-25'),
    makeMember('kavita', 'Kavita', 'female', '1976-06-11'),
    makeMember('prakash', 'Prakash', 'male', '1975-03-30'),
    makeMember('anitha', 'Anitha', 'female', '1978-09-10'),
    makeMember('sneha', 'Sneha', 'female', '1993-02-19'),
    makeMember('arjun', 'Arjun', 'male', '1991-07-04'),
    makeMember('veeresh', 'Veeresh', 'male', '1996-09-12'),
    makeMember('priya', 'Priya', 'female', '1997-05-27'),
    makeMember('fil', 'Mohan Rao', 'male', '1968-01-01'),
    makeMember('karthik', 'Karthik', 'male', '2000-11-08'),
    makeMember('aditya', 'Aditya', 'male', '1995-03-14'),
    makeMember('aarav', 'Aarav', 'male', '2023-04-05'),
    makeMember('ved', 'Ved', 'male', '2022-10-11'),
    // Complex cases
    makeMember('halfSis', 'Divya', 'female', '2004-06-01'),
    makeMember('secondWife', 'Meenakshi', 'female', '1976-01-01'),
    makeMember('stepChild', 'Rohit', 'male', '2001-01-01'),
    makeMember('adoptedSon', 'Kiran', 'male', '2024-01-01', { isAdopted: true }),
    makeMember('isolated', 'Stranger', 'male', '1980-01-01'),
  ];

  const relationships: Relationship[] = [
    makeRel('r1', 'ggf', 'pgf', 'parent_child'),
    makeRel('r2', 'pgf', 'pgm', 'spouse'),
    makeRel('r3', 'mgf', 'mgm', 'spouse'),
    makeRel('r4', 'pgf', 'ramesh', 'parent_child'),
    makeRel('r5', 'pgm', 'ramesh', 'parent_child'),
    makeRel('r6', 'pgf', 'father', 'parent_child'),
    makeRel('r7', 'pgm', 'father', 'parent_child'),
    makeRel('r8', 'pgf', 'suresh', 'parent_child'),
    makeRel('r9', 'pgm', 'suresh', 'parent_child'),
    makeRel('r10', 'pgf', 'kavita', 'parent_child'),
    makeRel('r11', 'pgm', 'kavita', 'parent_child'),
    makeRel('r12', 'mgf', 'mother', 'parent_child'),
    makeRel('r13', 'mgm', 'mother', 'parent_child'),
    makeRel('r14', 'mgf', 'prakash', 'parent_child'),
    makeRel('r15', 'mgm', 'prakash', 'parent_child'),
    makeRel('r16', 'mgf', 'anitha', 'parent_child'),
    makeRel('r17', 'mgm', 'anitha', 'parent_child'),
    makeRel('r18', 'ramesh', 'lakshmi', 'spouse'),
    makeRel('r19', 'ramesh', 'aditya', 'parent_child'),
    makeRel('r20', 'lakshmi', 'aditya', 'parent_child'),
    makeRel('r21', 'father', 'mother', 'spouse'),
    makeRel('r22', 'father', 'sneha', 'parent_child'),
    makeRel('r23', 'mother', 'sneha', 'parent_child'),
    makeRel('r24', 'father', 'veeresh', 'parent_child'),
    makeRel('r25', 'mother', 'veeresh', 'parent_child'),
    makeRel('r26', 'father', 'karthik', 'parent_child'),
    makeRel('r27', 'mother', 'karthik', 'parent_child'),
    makeRel('r28', 'sneha', 'arjun', 'spouse'),
    makeRel('r29', 'sneha', 'ved', 'parent_child'),
    makeRel('r30', 'arjun', 'ved', 'parent_child'),
    makeRel('r31', 'veeresh', 'priya', 'spouse'),
    makeRel('r32', 'fil', 'priya', 'parent_child'),
    makeRel('r33', 'veeresh', 'aarav', 'parent_child'),
    makeRel('r34', 'priya', 'aarav', 'parent_child'),
    // Multiple marriage + half-sibling + step-child + adoptive child
    makeRel('r35', 'father', 'secondWife', 'spouse', 'married'),
    makeRel('r36', 'father', 'halfSis', 'parent_child'),
    makeRel('r37', 'secondWife', 'halfSis', 'parent_child'),
    makeRel('r38', 'secondWife', 'stepChild', 'parent_child'),
    makeRel('r39', 'veeresh', 'adoptedSon', 'parent_child', 'adoptive'),
  ];

  it("identifies father's elder brother (Ramesh) in English and Kannada with exact path", () => {
    const res = calculateRelationship('veeresh', 'ramesh', members, relationships);
    expect(res.determined).toBe(true);
    expect(res.relationKey).toBe('paternal_uncle_elder');
    expect(res.labelEn).toContain("Father's Elder Brother");
    expect(res.labelKn).toBe('ತಂದೆಯ ಅಣ್ಣ');
    expect(res.explanationKn).toBe('Ramesh ಅವರು ನಿಮ್ಮ ತಂದೆಯ ಅಣ್ಣ.');
    expect(res.pathMemberIds).toEqual(['veeresh', 'father', 'ramesh']);
    expect(res.commonAncestors.map((a) => a.id)).toContain('pgf');
  });

  it("supports customizable Kannada kinship terms (e.g. ದೊಡ್ಡಪ್ಪ)", () => {
    const res = calculateRelationship('veeresh', 'ramesh', members, relationships, {
      paternalUncleElder: 'ದೊಡ್ಡಪ್ಪ',
    });
    expect(res.labelKn).toBe('ದೊಡ್ಡಪ್ಪ');
  });

  it("identifies father's younger brother, paternal aunt, and maternal uncle/aunt", () => {
    const suresh = calculateRelationship('veeresh', 'suresh', members, relationships);
    expect(suresh.relationKey).toBe('paternal_uncle_younger');
    expect(suresh.labelKn).toBe('ತಂದೆಯ ತಮ್ಮ');

    const kavita = calculateRelationship('veeresh', 'kavita', members, relationships);
    expect(kavita.relationKey).toBe('paternal_aunt');
    expect(kavita.labelKn).toContain('ಅತ್ತೆ');

    const prakash = calculateRelationship('veeresh', 'prakash', members, relationships);
    expect(prakash.relationKey).toBe('maternal_uncle');
    expect(prakash.labelKn).toContain('ಮಾವ');

    const anitha = calculateRelationship('veeresh', 'anitha', members, relationships);
    expect(anitha.relationKey).toBe('maternal_aunt_younger');
    expect(anitha.labelKn).toContain('ಚಿಕ್ಕಮ್ಮ');
  });

  it('distinguishes elder/younger siblings, cousins, nephews, grandparents, great-grandparents', () => {
    expect(calculateRelationship('veeresh', 'sneha', members, relationships).labelKn).toBe('ಅಕ್ಕ');
    expect(calculateRelationship('veeresh', 'karthik', members, relationships).labelKn).toBe('ತಮ್ಮ');
    expect(calculateRelationship('veeresh', 'aditya', members, relationships).relationKey).toBe('cousin');
    expect(calculateRelationship('veeresh', 'ved', members, relationships).relationKey).toBe('nephew');
    expect(calculateRelationship('veeresh', 'pgf', members, relationships).relationKey).toBe('paternal_grandfather');
    expect(calculateRelationship('veeresh', 'ggf', members, relationships).relationKey).toBe('great_grandfather');
    expect(calculateRelationship('pgf', 'aarav', members, relationships).relationKey).toBe('great_grandson');
  });

  it('handles in-laws, half-siblings, step-parents, adoptive children, and unknown disconnected members', () => {
    expect(calculateRelationship('veeresh', 'fil', members, relationships).relationKey).toBe('father_in_law');
    expect(calculateRelationship('veeresh', 'arjun', members, relationships).relationKey).toBe('brother_in_law');
    expect(calculateRelationship('veeresh', 'halfSis', members, relationships).relationKey).toBe('half_sister');
    expect(calculateRelationship('veeresh', 'secondWife', members, relationships).relationKey).toBe('stepmother');
    expect(calculateRelationship('veeresh', 'adoptedSon', members, relationships).relationKey).toBe('adopted_son');

    const unknown = calculateRelationship('veeresh', 'isolated', members, relationships);
    expect(unknown.determined).toBe(false);
    expect(unknown.labelEn).toBe('Relationship information is incomplete.');
  });

  it('computes generations, common ancestors, missing info, and grounded assistant answers', () => {
    const gens = computeGenerations(members, relationships);
    expect(gens.get('ggf')).toBe(1);
    expect(gens.get('pgf')).toBe(2);
    expect(gens.get('pgm')).toBe(2);
    expect(gens.get('father')).toBe(3);
    expect(gens.get('secondWife')).toBe(3);
    expect(gens.get('lakshmi')).toBe(3);
    expect(gens.get('fil')).toBe(3);
    expect(gens.get('veeresh')).toBe(4);
    expect(gens.get('priya')).toBe(4);
    expect(gens.get('arjun')).toBe(4);
    expect(gens.get('aarav')).toBe(5);

    // Explicit manual generation override is respected
    const manualMembers = members.map((m) => (m.id === 'lakshmi' ? { ...m, generation: 2 } : m));
    expect(computeGenerations(manualMembers, relationships).get('lakshmi')).toBe(2);

    const common = findCommonAncestors('veeresh', 'aditya', members, relationships);
    expect(common.map((c) => c.member.id)).toContain('pgf');

    const issues = detectMissingInformation(members, relationships);
    expect(issues.some((i) => i.memberId === 'priya' && i.issueType === 'missing_mother')).toBe(true);

    const ans = answerFamilyQuestion('How is Ramesh related to me?', 'veeresh', members, relationships, [], []);
    expect(ans.answerKn).toContain('ತಂದೆಯ ಅಣ್ಣ');
  });
});
