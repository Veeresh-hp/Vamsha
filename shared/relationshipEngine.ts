import type {
  CustomKinshipTerms,
  FamilyBranch,
  FamilyEvent,
  FamilyMember,
  Gender,
  MissingInfoIssue,
  PathStep,
  Relationship,
  RelationshipResult,
} from './types.js';

interface GraphEdge {
  toId: string;
  edgeType: 'parent' | 'child' | 'spouse' | 'sibling';
  subtype: string;
  weight: number;
}

interface ParentLink {
  id: string;
  subtype: string;
}

export interface FamilyGraph {
  memberMap: Map<string, FamilyMember>;
  parents: Map<string, ParentLink[]>;
  children: Map<string, ParentLink[]>;
  spouses: Map<string, Array<{ id: string; subtype: string; startDate?: string | null }>>;
  siblings: Map<string, Array<{ id: string; subtype: string }>>;
  edges: Map<string, GraphEdge[]>;
}

const DEFAULT_KINSHIP_KN: Required<CustomKinshipTerms> = {
  father: 'ತಂದೆ',
  mother: 'ತಾಯಿ',
  elderBrother: 'ಅಣ್ಣ',
  youngerBrother: 'ತಮ್ಮ',
  elderSister: 'ಅಕ್ಕ',
  youngerSister: 'ತಂಗಿ',
  paternalUncleElder: 'ತಂದೆಯ ಅಣ್ಣ',
  paternalUncleYounger: 'ತಂದೆಯ ತಮ್ಮ',
  maternalUncle: 'ತಾಯಿಯ ಸಹೋದರ / ಮಾವ',
  paternalAunt: 'ತಂದೆಯ ಸಹೋದರಿ / ಅತ್ತೆ',
  maternalAuntElder: 'ತಾಯಿಯ ಅಕ್ಕ / ದೊಡ್ಡಮ್ಮ',
  maternalAuntYounger: 'ತಾಯಿಯ ತಂಗಿ / ಚಿಕ್ಕಮ್ಮ',
  grandfatherPaternal: 'ತಾತ (ತಂದೆಯ ತಂದೆ)',
  grandmotherPaternal: 'ಅಜ್ಜಿ (ತಂದೆಯ ತಾಯಿ)',
  grandfatherMaternal: 'ತಾತ (ತಾಯಿಯ ತಂದೆ)',
  grandmotherMaternal: 'ಅಜ್ಜಿ (ತಾಯಿಯ ತಾಯಿ)',
  son: 'ಮಗ',
  daughter: 'ಮಗಳು',
  husband: 'ಗಂಡ',
  wife: 'ಹೆಂಡತಿ',
  fatherInLaw: 'ಮಾವ',
  motherInLaw: 'ಅತ್ತೆ',
  sonInLaw: 'ಅಳಿಯ',
  daughterInLaw: 'ಸೊಸೆ',
  requireApproval: 'false',
};

export function resolveKinshipTerms(custom?: CustomKinshipTerms): Required<CustomKinshipTerms> {
  return { ...DEFAULT_KINSHIP_KN, ...(custom || {}) };
}

function parseDobSortKey(member?: FamilyMember): { year: number; month: number; day: number; order: number } | null {
  if (!member) return null;
  if (member.dateOfBirth) {
    const match = member.dateOfBirth.trim().match(/^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/);
    if (match) {
      return {
        year: Number(match[1]),
        month: match[2] ? Number(match[2]) : 6,
        day: match[3] ? Number(match[3]) : 15,
        order: member.birthOrder ?? 999,
      };
    }
  }
  if (member.birthOrder !== null && member.birthOrder !== undefined) {
    return { year: 9999, month: 12, day: 31, order: member.birthOrder };
  }
  return null;
}

/**
 * Compares whether person A is elder or younger than person B.
 * Returns 'elder' if A was born before B, 'younger' if after, 'unknown' if insufficient data.
 */
export function compareAge(a?: FamilyMember, b?: FamilyMember): 'elder' | 'younger' | 'unknown' {
  if (!a || !b) return 'unknown';
  if (a.dateOfBirth && b.dateOfBirth) {
    const ka = parseDobSortKey(a)!;
    const kb = parseDobSortKey(b)!;
    if (ka.year !== kb.year) return ka.year < kb.year ? 'elder' : 'younger';
    if (ka.month !== kb.month) return ka.month < kb.month ? 'elder' : 'younger';
    if (ka.day !== kb.day) return ka.day < kb.day ? 'elder' : 'younger';
  }
  if (
    a.birthOrder !== null &&
    a.birthOrder !== undefined &&
    b.birthOrder !== null &&
    b.birthOrder !== undefined &&
    a.birthOrder !== b.birthOrder
  ) {
    return a.birthOrder < b.birthOrder ? 'elder' : 'younger';
  }
  return 'unknown';
}

export function buildFamilyGraph(members: FamilyMember[], relationships: Relationship[]): FamilyGraph {
  const memberMap = new Map<string, FamilyMember>();
  const parents = new Map<string, ParentLink[]>();
  const children = new Map<string, ParentLink[]>();
  const spouses = new Map<string, Array<{ id: string; subtype: string; startDate?: string | null }>>();
  const siblings = new Map<string, Array<{ id: string; subtype: string }>>();
  const edges = new Map<string, GraphEdge[]>();

  for (const m of members) {
    if (m.status === 'rejected') continue;
    memberMap.set(m.id, m);
    parents.set(m.id, []);
    children.set(m.id, []);
    spouses.set(m.id, []);
    siblings.set(m.id, []);
    edges.set(m.id, []);
  }

  const activeRels = relationships.filter(
    (r) => r.status !== 'rejected' && memberMap.has(r.memberAId) && memberMap.has(r.memberBId)
  );

  for (const r of activeRels) {
    if (r.type === 'parent_child') {
      parents.get(r.memberBId)!.push({ id: r.memberAId, subtype: r.subtype || 'biological' });
      children.get(r.memberAId)!.push({ id: r.memberBId, subtype: r.subtype || 'biological' });
    } else if (r.type === 'spouse') {
      spouses.get(r.memberAId)!.push({ id: r.memberBId, subtype: r.subtype || 'married', startDate: r.startDate });
      spouses.get(r.memberBId)!.push({ id: r.memberAId, subtype: r.subtype || 'married', startDate: r.startDate });
    } else if (r.type === 'sibling') {
      siblings.get(r.memberAId)!.push({ id: r.memberBId, subtype: r.subtype || 'full' });
      siblings.get(r.memberBId)!.push({ id: r.memberAId, subtype: r.subtype || 'full' });
    }
  }

  // Derive sibling connections from shared parents so uncle/aunt/cousin/sibling paths stay canonical
  for (const m of memberMap.values()) {
    const myParents = parents.get(m.id) || [];
    if (myParents.length === 0) continue;

    const candidateMap = new Map<string, { sharedCount: number; hasStep: boolean; hasAdoptive: boolean }>();
    for (const p of myParents) {
      const pChildren = children.get(p.id) || [];
      for (const ch of pChildren) {
        if (ch.id === m.id) continue;
        const entry = candidateMap.get(ch.id) || { sharedCount: 0, hasStep: false, hasAdoptive: false };
        entry.sharedCount += 1;
        if (p.subtype === 'step' || ch.subtype === 'step') entry.hasStep = true;
        if (p.subtype === 'adoptive' || ch.subtype === 'adoptive') entry.hasAdoptive = true;
        candidateMap.set(ch.id, entry);
      }
    }

    const existingSiblingIds = new Set((siblings.get(m.id) || []).map((s) => s.id));
    for (const [sibId, info] of candidateMap.entries()) {
      if (existingSiblingIds.has(sibId)) continue;
      const sibParents = parents.get(sibId) || [];
      let subtype = 'full';
      if (info.hasStep) {
        subtype = 'step';
      } else if (info.hasAdoptive) {
        subtype = 'adoptive';
      } else if (info.sharedCount === 1) {
        // Check if both members have 2 known parents and they differ
        if (myParents.length >= 2 && sibParents.length >= 2) {
          subtype = 'half';
        } else {
          subtype = 'full';
        }
      }
      siblings.get(m.id)!.push({ id: sibId, subtype });
    }
  }

  // Build weighted directed edges for shortest-path search
  for (const id of memberMap.keys()) {
    const nodeEdges: GraphEdge[] = [];
    for (const p of parents.get(id) || []) {
      const w = p.subtype === 'step' ? 1.4 : p.subtype === 'adoptive' ? 1.1 : 1.0;
      nodeEdges.push({ toId: p.id, edgeType: 'parent', subtype: p.subtype, weight: w });
    }
    for (const c of children.get(id) || []) {
      const w = c.subtype === 'step' ? 1.4 : c.subtype === 'adoptive' ? 1.1 : 1.0;
      nodeEdges.push({ toId: c.id, edgeType: 'child', subtype: c.subtype, weight: w });
    }
    for (const sib of siblings.get(id) || []) {
      const w = sib.subtype === 'step' ? 1.45 : sib.subtype === 'half' ? 1.15 : 1.05;
      nodeEdges.push({ toId: sib.id, edgeType: 'sibling', subtype: sib.subtype, weight: w });
    }
    for (const sp of spouses.get(id) || []) {
      const w = sp.subtype === 'divorced' || sp.subtype === 'separated' ? 1.6 : 1.1;
      nodeEdges.push({ toId: sp.id, edgeType: 'spouse', subtype: sp.subtype, weight: w });
    }
    edges.set(id, nodeEdges);
  }

  return { memberMap, parents, children, spouses, siblings, edges };
}

function getAllAncestors(graph: FamilyGraph, memberId: string, maxDepth = 10): Map<string, number> {
  const distances = new Map<string, number>();
  const queue: Array<{ id: string; depth: number }> = [{ id: memberId, depth: 0 }];
  distances.set(memberId, 0);

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.depth >= maxDepth) continue;
    for (const p of graph.parents.get(current.id) || []) {
      if (!distances.has(p.id)) {
        distances.set(p.id, current.depth + 1);
        queue.push({ id: p.id, depth: current.depth + 1 });
      }
    }
  }
  distances.delete(memberId);
  return distances;
}

export function findCommonAncestors(
  memberAId: string,
  memberBId: string,
  members: FamilyMember[],
  relationships: Relationship[]
): Array<{ member: FamilyMember; distA: number; distB: number }> {
  const graph = buildFamilyGraph(members, relationships);
  if (!graph.memberMap.has(memberAId) || !graph.memberMap.has(memberBId)) return [];

  const ancA = getAllAncestors(graph, memberAId);
  const ancB = getAllAncestors(graph, memberBId);

  const common: Array<{ member: FamilyMember; distA: number; distB: number; score: number }> = [];
  for (const [id, distA] of ancA.entries()) {
    const distB = ancB.get(id);
    if (distB !== undefined) {
      const m = graph.memberMap.get(id)!;
      common.push({ member: m, distA, distB, score: distA + distB });
    }
  }

  common.sort((x, y) => x.score - y.score || x.distA - y.distA);
  // Keep nearest generation common ancestors (e.g., both grandparents if equal min score)
  if (common.length === 0) return [];
  const bestScore = common[0].score;
  return common
    .filter((c) => c.score <= bestScore + 1)
    .map(({ member, distA, distB }) => ({ member, distA, distB }));
}

interface SearchStep {
  nodeId: string;
  viaEdge?: GraphEdge;
  prevIndex: number;
  cost: number;
  depth: number;
}

function findBestPath(graph: FamilyGraph, fromId: string, toId: string, maxDepth = 8): SearchStep[] | null {
  const visited = new Map<string, number>();
  const nodes: SearchStep[] = [{ nodeId: fromId, prevIndex: -1, cost: 0, depth: 0 }];
  visited.set(fromId, 0);

  // Simple priority queue via sorted frontier (graph sizes are typically < 5000)
  const frontier: number[] = [0];

  while (frontier.length > 0) {
    frontier.sort((a, b) => nodes[a].cost - nodes[b].cost);
    const idx = frontier.shift()!;
    const current = nodes[idx];

    if (current.nodeId === toId) {
      const path: SearchStep[] = [];
      let curIdx = idx;
      while (curIdx !== -1) {
        path.push(nodes[curIdx]);
        curIdx = nodes[curIdx].prevIndex;
      }
      return path.reverse();
    }

    if (current.depth >= maxDepth) continue;

    for (const edge of graph.edges.get(current.nodeId) || []) {
      // Avoid oscillating immediately back through the exact previous node
      if (current.prevIndex !== -1 && nodes[current.prevIndex].nodeId === edge.toId) continue;

      const nextCost = current.cost + edge.weight;
      const prevBest = visited.get(edge.toId);
      if (prevBest === undefined || nextCost < prevBest) {
        visited.set(edge.toId, nextCost);
        const newIdx = nodes.length;
        nodes.push({
          nodeId: edge.toId,
          viaEdge: edge,
          prevIndex: idx,
          cost: nextCost,
          depth: current.depth + 1,
        });
        frontier.push(newIdx);
      }
    }
  }

  return null;
}

function edgeLabels(
  fromMember: FamilyMember,
  toMember: FamilyMember,
  edge: GraphEdge,
  terms: Required<CustomKinshipTerms>
): { en: string; kn: string } {
  const g = toMember.gender;
  if (edge.edgeType === 'parent') {
    if (edge.subtype === 'adoptive') {
      return g === 'male'
        ? { en: 'Adoptive Father', kn: 'ದತ್ತು ತಂದೆ' }
        : g === 'female'
          ? { en: 'Adoptive Mother', kn: 'ದತ್ತು ತಾಯಿ' }
          : { en: 'Adoptive Parent', kn: 'ದತ್ತು ಪೋಷಕರು' };
    }
    if (edge.subtype === 'step') {
      return g === 'male'
        ? { en: 'Stepfather', kn: 'ಮಲತಂದೆ' }
        : g === 'female'
          ? { en: 'Stepmother', kn: 'ಮಲತಾಯಿ' }
          : { en: 'Stepparent', kn: 'ಮಲಪೋಷಕರು' };
    }
    return g === 'male'
      ? { en: 'Father', kn: terms.father }
      : g === 'female'
        ? { en: 'Mother', kn: terms.mother }
        : { en: 'Parent', kn: 'ಪೋಷಕರು' };
  }

  if (edge.edgeType === 'child') {
    return g === 'male'
      ? { en: 'Son', kn: terms.son }
      : g === 'female'
        ? { en: 'Daughter', kn: terms.daughter }
        : { en: 'Child', kn: 'ಮಗು' };
  }

  if (edge.edgeType === 'spouse') {
    return g === 'male'
      ? { en: 'Husband', kn: terms.husband }
      : g === 'female'
        ? { en: 'Wife', kn: terms.wife }
        : { en: 'Spouse', kn: 'ಸಂಗಾತಿ' };
  }

  // sibling
  const ageRel = compareAge(toMember, fromMember);
  if (g === 'male') {
    if (ageRel === 'elder') return { en: 'Elder Brother', kn: terms.elderBrother };
    if (ageRel === 'younger') return { en: 'Younger Brother', kn: terms.youngerBrother };
    return { en: 'Brother', kn: 'ಸಹೋದರ' };
  }
  if (g === 'female') {
    if (ageRel === 'elder') return { en: 'Elder Sister', kn: terms.elderSister };
    if (ageRel === 'younger') return { en: 'Younger Sister', kn: terms.youngerSister };
    return { en: 'Sister', kn: 'ಸಹೋದರಿ' };
  }
  return { en: 'Sibling', kn: 'ಸಹೋದರ/ಸಹೋದರಿ' };
}

function genderNoun(gender: Gender, male: string, female: string, neutral: string): string {
  if (gender === 'male') return male;
  if (gender === 'female') return female;
  return neutral;
}

function possessiveEn(label: string): string {
  return label.endsWith('s') ? `${label}'` : `${label}'s`;
}

export function calculateRelationship(
  fromMemberId: string,
  toMemberId: string,
  members: FamilyMember[],
  relationships: Relationship[],
  customTerms?: CustomKinshipTerms
): RelationshipResult {
  const terms = resolveKinshipTerms(customTerms);
  const graph = buildFamilyGraph(members, relationships);

  const fromMember = graph.memberMap.get(fromMemberId);
  const toMember = graph.memberMap.get(toMemberId);

  if (!fromMember || !toMember) {
    return {
      found: false,
      determined: false,
      fromMemberId,
      toMemberId,
      relationKey: 'not_found',
      labelEn: 'Member not found',
      labelKn: 'ಸದಸ್ಯರು ಕಂಡುಬಂದಿಲ್ಲ',
      explanationEn: 'Relationship information is incomplete.',
      explanationKn: 'ಸಂಬಂಧದ ಮಾಹಿತಿ ಅಪೂರ್ಣವಾಗಿದೆ.',
      generationDiff: 0,
      commonAncestors: [],
      path: [],
      pathMemberIds: [],
      isDirectBlood: false,
      isInLaw: false,
      isAdoptiveOrStep: false,
    };
  }

  if (fromMemberId === toMemberId) {
    return {
      found: true,
      determined: true,
      fromMemberId,
      toMemberId,
      relationKey: 'self',
      labelEn: 'Self (You)',
      labelKn: 'ನೀವೇ (ಸ್ವಯಂ)',
      explanationEn: `${toMember.fullName} is your own profile.`,
      explanationKn: `${toMember.fullName} ಅವರು ನಿಮ್ಮ ಸ್ವಂತ ಪ್ರೊಫೈಲ್.`,
      generationDiff: 0,
      commonAncestors: [],
      path: [
        {
          memberId: fromMember.id,
          memberName: fromMember.fullName,
          edgeLabelEn: 'You',
          edgeLabelKn: 'ನೀವು',
          edgeType: 'self',
        },
      ],
      pathMemberIds: [fromMember.id],
      isDirectBlood: true,
      isInLaw: false,
      isAdoptiveOrStep: false,
    };
  }

  const rawPath = findBestPath(graph, fromMemberId, toMemberId);
  if (!rawPath) {
    return {
      found: true,
      determined: false,
      fromMemberId,
      toMemberId,
      relationKey: 'incomplete',
      labelEn: 'Relationship information is incomplete.',
      labelKn: 'ಸಂಬಂಧದ ಮಾಹಿತಿ ಅಪೂರ್ಣವಾಗಿದೆ.',
      explanationEn: 'Relationship information is incomplete. No connected path exists between these members yet.',
      explanationKn: 'ಸಂಬಂಧದ ಮಾಹಿತಿ ಅಪೂರ್ಣವಾಗಿದೆ. ಈ ಸದಸ್ಯರ ನಡುವೆ ಸಂಪರ್ಕ ಕೊಂಡಿಗಳು ಇನ್ನೂ ದಾಖಲಾಗಿಲ್ಲ.',
      generationDiff: 0,
      commonAncestors: [],
      path: [],
      pathMemberIds: [],
      isDirectBlood: false,
      isInLaw: false,
      isAdoptiveOrStep: false,
    };
  }

  // Build PathStep[] and signature
  const pathSteps: PathStep[] = [
    {
      memberId: fromMember.id,
      memberName: fromMember.fullName,
      edgeLabelEn: 'You',
      edgeLabelKn: 'ನೀವು',
      edgeType: 'self',
    },
  ];

  let generationDiff = 0;
  let isAdoptiveOrStep = false;
  let hasSpouseHop = false;
  const sigParts: string[] = [];
  const stepNodes: FamilyMember[] = [fromMember];

  for (let i = 1; i < rawPath.length; i++) {
    const step = rawPath[i];
    const prevNode = graph.memberMap.get(rawPath[i - 1].nodeId)!;
    const currNode = graph.memberMap.get(step.nodeId)!;
    const edge = step.viaEdge!;
    stepNodes.push(currNode);

    if (edge.edgeType === 'parent') generationDiff += 1;
    if (edge.edgeType === 'child') generationDiff -= 1;
    if (edge.edgeType === 'spouse') hasSpouseHop = true;
    if (edge.subtype === 'adoptive' || edge.subtype === 'step' || edge.subtype === 'half') {
      isAdoptiveOrStep = true;
    }

    const code =
      edge.edgeType === 'parent'
        ? 'P'
        : edge.edgeType === 'child'
          ? 'C'
          : edge.edgeType === 'spouse'
            ? 'S'
            : 'B';
    sigParts.push(code);

    const lbl = edgeLabels(prevNode, currNode, edge, terms);
    pathSteps.push({
      memberId: currNode.id,
      memberName: currNode.fullName,
      edgeLabelEn: lbl.en,
      edgeLabelKn: lbl.kn,
      edgeType: edge.edgeType,
    });
  }

  const sig = sigParts.join('');
  const pathMemberIds = stepNodes.map((n) => n.id);
  const commonAnc = findCommonAncestors(fromMemberId, toMemberId, members, relationships).map((c) => ({
    id: c.member.id,
    fullName: c.member.fullName,
    photoUrl: c.member.photoUrl,
  }));

  const targetGender = toMember.gender;
  const targetName = toMember.fullName;

  let relationKey = 'extended';
  let labelEn = '';
  let labelKn = '';
  let explanationEn = '';
  let explanationKn = '';
  let determined = true;

  // Pattern matcher for rich, natural English + Kannada kinship terminology
  if (sig === 'P') {
    const edge = rawPath[1].viaEdge!;
    if (edge.subtype === 'adoptive') {
      relationKey = targetGender === 'male' ? 'adoptive_father' : targetGender === 'female' ? 'adoptive_mother' : 'adoptive_parent';
      labelEn = genderNoun(targetGender, 'Adoptive Father', 'Adoptive Mother', 'Adoptive Parent');
      labelKn = genderNoun(targetGender, 'ದತ್ತು ತಂದೆ', 'ದತ್ತು ತಾಯಿ', 'ದತ್ತು ಪೋಷಕರು');
    } else if (edge.subtype === 'step') {
      relationKey = targetGender === 'male' ? 'stepfather' : targetGender === 'female' ? 'stepmother' : 'stepparent';
      labelEn = genderNoun(targetGender, 'Stepfather', 'Stepmother', 'Stepparent');
      labelKn = genderNoun(targetGender, 'ಮಲತಂದೆ', 'ಮಲತಾಯಿ', 'ಮಲಪೋಷಕರು');
    } else {
      relationKey = targetGender === 'male' ? 'father' : targetGender === 'female' ? 'mother' : 'parent';
      labelEn = genderNoun(targetGender, 'Father', 'Mother', 'Parent');
      labelKn = genderNoun(targetGender, terms.father, terms.mother, 'ಪೋಷಕರು');
    }
  } else if (sig === 'C') {
    const edge = rawPath[1].viaEdge!;
    if (edge.subtype === 'adoptive') {
      relationKey = targetGender === 'male' ? 'adopted_son' : targetGender === 'female' ? 'adopted_daughter' : 'adopted_child';
      labelEn = genderNoun(targetGender, 'Adopted Son', 'Adopted Daughter', 'Adopted Child');
      labelKn = genderNoun(targetGender, 'ದತ್ತು ಮಗ', 'ದತ್ತು ಮಗಳು', 'ದತ್ತು ಮಗು');
    } else if (edge.subtype === 'step') {
      relationKey = targetGender === 'male' ? 'stepson' : targetGender === 'female' ? 'stepdaughter' : 'stepchild';
      labelEn = genderNoun(targetGender, 'Stepson', 'Stepdaughter', 'Stepchild');
      labelKn = genderNoun(targetGender, 'ಮಲಮಗ', 'ಮಲಮಗಳು', 'ಮಲಮಗು');
    } else {
      relationKey = targetGender === 'male' ? 'son' : targetGender === 'female' ? 'daughter' : 'child';
      labelEn = genderNoun(targetGender, 'Son', 'Daughter', 'Child');
      labelKn = genderNoun(targetGender, terms.son, terms.daughter, 'ಮಗು');
    }
  } else if (sig === 'S') {
    const edge = rawPath[1].viaEdge!;
    const former = edge.subtype === 'divorced' || edge.subtype === 'separated';
    relationKey = targetGender === 'male' ? 'husband' : targetGender === 'female' ? 'wife' : 'spouse';
    labelEn = former
      ? genderNoun(targetGender, 'Former Husband', 'Former Wife', 'Former Spouse')
      : genderNoun(targetGender, 'Husband', 'Wife', 'Spouse');
    labelKn = former
      ? genderNoun(targetGender, 'ಮಾಜಿ ಗಂಡ', 'ಮಾಜಿ ಹೆಂಡತಿ', 'ಮಾಜಿ ಸಂಗಾತಿ')
      : genderNoun(targetGender, terms.husband, terms.wife, 'ಸಂಗಾತಿ');
  } else if (sig === 'B') {
    const edge = rawPath[1].viaEdge!;
    const age = compareAge(toMember, fromMember);
    const isHalf = edge.subtype === 'half';
    const isStep = edge.subtype === 'step';
    const isAdoptive = edge.subtype === 'adoptive';

    if (isStep) {
      relationKey = targetGender === 'male' ? 'stepbrother' : targetGender === 'female' ? 'stepsister' : 'stepsibling';
      labelEn = genderNoun(targetGender, 'Stepbrother', 'Stepsister', 'Step-sibling');
      labelKn = genderNoun(targetGender, 'ಮಲಸಹೋದರ', 'ಮಲಸಹೋದರಿ', 'ಮಲಸಹೋದರ/ಸಹೋದರಿ');
    } else if (isHalf) {
      relationKey = targetGender === 'male' ? 'half_brother' : targetGender === 'female' ? 'half_sister' : 'half_sibling';
      const baseEn =
        targetGender === 'male'
          ? age === 'elder'
            ? 'Elder Half-Brother'
            : age === 'younger'
              ? 'Younger Half-Brother'
              : 'Half-Brother'
          : targetGender === 'female'
            ? age === 'elder'
              ? 'Elder Half-Sister'
              : age === 'younger'
                ? 'Younger Half-Sister'
                : 'Half-Sister'
            : 'Half-Sibling';
      labelEn = baseEn;
      labelKn = genderNoun(targetGender, 'ಅರ್ಧ ಸಹೋದರ', 'ಅರ್ಧ ಸಹೋದರಿ', 'ಅರ್ಧ ಸಹೋದರ/ಸಹೋದರಿ');
    } else {
      const prefixEn = isAdoptive ? 'Adoptive ' : '';
      const prefixKn = isAdoptive ? 'ದತ್ತು ' : '';
      if (targetGender === 'male') {
        relationKey = age === 'elder' ? 'elder_brother' : age === 'younger' ? 'younger_brother' : 'brother';
        labelEn = prefixEn + (age === 'elder' ? 'Elder Brother' : age === 'younger' ? 'Younger Brother' : 'Brother');
        labelKn = prefixKn + (age === 'elder' ? terms.elderBrother : age === 'younger' ? terms.youngerBrother : 'ಸಹೋದರ');
      } else if (targetGender === 'female') {
        relationKey = age === 'elder' ? 'elder_sister' : age === 'younger' ? 'younger_sister' : 'sister';
        labelEn = prefixEn + (age === 'elder' ? 'Elder Sister' : age === 'younger' ? 'Younger Sister' : 'Sister');
        labelKn = prefixKn + (age === 'elder' ? terms.elderSister : age === 'younger' ? terms.youngerSister : 'ಸಹೋದರಿ');
      } else {
        relationKey = 'sibling';
        labelEn = prefixEn + 'Sibling';
        labelKn = prefixKn + 'ಸಹೋದರ/ಸಹೋದರಿ';
      }
    }
  } else if (sig === 'PP') {
    const parent = stepNodes[1];
    const side = parent.gender === 'male' ? 'Paternal' : parent.gender === 'female' ? 'Maternal' : '';
    relationKey = `${side ? side.toLowerCase() + '_' : ''}${targetGender === 'male' ? 'grandfather' : targetGender === 'female' ? 'grandmother' : 'grandparent'}`;
    labelEn = `${side ? side + ' ' : ''}${genderNoun(targetGender, 'Grandfather', 'Grandmother', 'Grandparent')}`;
    if (parent.gender === 'male') {
      labelKn = genderNoun(targetGender, terms.grandfatherPaternal, terms.grandmotherPaternal, 'ತಂದೆಯ ಪೋಷಕರು');
    } else if (parent.gender === 'female') {
      labelKn = genderNoun(targetGender, terms.grandfatherMaternal, terms.grandmotherMaternal, 'ತಾಯಿಯ ಪೋಷಕರು');
    } else {
      labelKn = genderNoun(targetGender, 'ತಾತ', 'ಅಜ್ಜಿ', 'ಅಜ್ಜ-ಅಜ್ಜಿ');
    }
  } else if (sig === 'PPP') {
    relationKey = targetGender === 'male' ? 'great_grandfather' : targetGender === 'female' ? 'great_grandmother' : 'great_grandparent';
    labelEn = genderNoun(targetGender, 'Great-Grandfather', 'Great-Grandmother', 'Great-Grandparent');
    labelKn = genderNoun(targetGender, 'ಮುತ್ತಾತ', 'ಮುತ್ತಜ್ಜಿ', 'ಮುತ್ತಾತ-ಮುತ್ತಜ್ಜಿ');
  } else if (/^P{4,}$/.test(sig)) {
    const greats = sig.length - 2;
    relationKey = 'ancestor';
    const prefix = greats === 2 ? 'Great-Great-' : `${greats}x Great-`;
    labelEn = `${prefix}${genderNoun(targetGender, 'Grandfather', 'Grandmother', 'Grandparent')}`;
    labelKn = `${greats} ತಲೆಮಾರಿನ ಪೂರ್ವಜರು (${genderNoun(targetGender, 'ಮರಿ ಮುತ್ತಾತ', 'ಮರಿ ಮುತ್ತಜ್ಜಿ', 'ಪೂರ್ವಜರು')})`;
  } else if (sig === 'CC') {
    relationKey = targetGender === 'male' ? 'grandson' : targetGender === 'female' ? 'granddaughter' : 'grandchild';
    labelEn = genderNoun(targetGender, 'Grandson', 'Granddaughter', 'Grandchild');
    labelKn = genderNoun(targetGender, 'ಮೊಮ್ಮಗ', 'ಮೊಮ್ಮಗಳು', 'ಮೊಮ್ಮಗು');
  } else if (sig === 'CCC') {
    relationKey = targetGender === 'male' ? 'great_grandson' : targetGender === 'female' ? 'great_granddaughter' : 'great_grandchild';
    labelEn = genderNoun(targetGender, 'Great-Grandson', 'Great-Granddaughter', 'Great-Grandchild');
    labelKn = genderNoun(targetGender, 'ಮರಿಮಗ', 'ಮರಿಮಗಳು', 'ಮರಿಮಗು');
  } else if (sig === 'PB') {
    const parent = stepNodes[1];
    const uncleAunt = stepNodes[2];
    const ageRel = compareAge(uncleAunt, parent);
    if (parent.gender === 'male') {
      if (uncleAunt.gender === 'male') {
        if (ageRel === 'elder') {
          relationKey = 'paternal_uncle_elder';
          labelEn = "Paternal Uncle (Father's Elder Brother)";
          labelKn = terms.paternalUncleElder;
        } else if (ageRel === 'younger') {
          relationKey = 'paternal_uncle_younger';
          labelEn = "Paternal Uncle (Father's Younger Brother)";
          labelKn = terms.paternalUncleYounger;
        } else {
          relationKey = 'paternal_uncle';
          labelEn = "Paternal Uncle (Father's Brother)";
          labelKn = 'ತಂದೆಯ ಸಹೋದರ';
        }
      } else if (uncleAunt.gender === 'female') {
        relationKey = 'paternal_aunt';
        const ageTxtEn = ageRel === 'elder' ? "Father's Elder Sister" : ageRel === 'younger' ? "Father's Younger Sister" : "Father's Sister";
        labelEn = `Paternal Aunt (${ageTxtEn})`;
        labelKn = terms.paternalAunt;
      } else {
        relationKey = 'paternal_aunt_uncle';
        labelEn = "Father's Sibling";
        labelKn = 'ತಂದೆಯ ಸಹೋದರ/ಸಹೋದರಿ';
      }
    } else if (parent.gender === 'female') {
      if (uncleAunt.gender === 'male') {
        relationKey = 'maternal_uncle';
        const ageTxtEn = ageRel === 'elder' ? "Mother's Elder Brother" : ageRel === 'younger' ? "Mother's Younger Brother" : "Mother's Brother";
        labelEn = `Maternal Uncle (${ageTxtEn})`;
        labelKn = terms.maternalUncle;
      } else if (uncleAunt.gender === 'female') {
        if (ageRel === 'elder') {
          relationKey = 'maternal_aunt_elder';
          labelEn = "Maternal Aunt (Mother's Elder Sister)";
          labelKn = terms.maternalAuntElder;
        } else if (ageRel === 'younger') {
          relationKey = 'maternal_aunt_younger';
          labelEn = "Maternal Aunt (Mother's Younger Sister)";
          labelKn = terms.maternalAuntYounger;
        } else {
          relationKey = 'maternal_aunt';
          labelEn = "Maternal Aunt (Mother's Sister)";
          labelKn = 'ತಾಯಿಯ ಸಹೋದರಿ';
        }
      } else {
        relationKey = 'maternal_aunt_uncle';
        labelEn = "Mother's Sibling";
        labelKn = 'ತಾಯಿಯ ಸಹೋದರ/ಸಹೋದರಿ';
      }
    } else {
      relationKey = uncleAunt.gender === 'male' ? 'uncle' : uncleAunt.gender === 'female' ? 'aunt' : 'aunt_uncle';
      labelEn = genderNoun(uncleAunt.gender, 'Uncle', 'Aunt', 'Aunt/Uncle');
      labelKn = genderNoun(uncleAunt.gender, 'ಮಾವ / ಚಿಕ್ಕಪ್ಪ-ದೊಡ್ಡಪ್ಪ', 'ಅತ್ತೆ / ಚಿಕ್ಕಮ್ಮ-ದೊಡ್ಡಮ್ಮ', 'ಹಿರಿಯ ಸಂಬಂಧಿ');
    }
  } else if (sig === 'PBS') {
    const parent = stepNodes[1];
    const sib = stepNodes[2];
    const ageRel = compareAge(sib, parent);
    if (parent.gender === 'male' && sib.gender === 'male' && targetGender === 'female') {
      relationKey = 'paternal_aunt_by_marriage';
      labelEn =
        ageRel === 'elder'
          ? "Paternal Aunt (Father's Elder Brother's Wife)"
          : ageRel === 'younger'
            ? "Paternal Aunt (Father's Younger Brother's Wife)"
            : "Paternal Aunt (Father's Brother's Wife)";
      labelKn = ageRel === 'elder' ? 'ದೊಡ್ಡಮ್ಮ (ತಂದೆಯ ಅಣ್ಣನ ಹೆಂಡತಿ)' : ageRel === 'younger' ? 'ಚಿಕ್ಕಮ್ಮ (ತಂದೆಯ ತಮ್ಮನ ಹೆಂಡತಿ)' : 'ತಂದೆಯ ಸಹೋದರನ ಹೆಂಡತಿ';
    } else if (parent.gender === 'male' && sib.gender === 'female' && targetGender === 'male') {
      relationKey = 'paternal_uncle_by_marriage';
      labelEn = "Uncle (Father's Sister's Husband)";
      labelKn = 'ಮಾವ (ತಂದೆಯ ಸಹೋದರಿಯ ಗಂಡ)';
    } else if (parent.gender === 'female' && sib.gender === 'male' && targetGender === 'female') {
      relationKey = 'maternal_aunt_by_marriage';
      labelEn = "Aunt (Mother's Brother's Wife)";
      labelKn = 'ಅತ್ತೆ (ಮಾವನ ಹೆಂಡತಿ)';
    } else if (parent.gender === 'female' && sib.gender === 'female' && targetGender === 'male') {
      relationKey = 'maternal_uncle_by_marriage';
      labelEn = "Uncle (Mother's Sister's Husband)";
      labelKn = ageRel === 'elder' ? 'ದೊಡ್ಡಪ್ಪ (ತಾಯಿಯ ಅಕ್ಕನ ಗಂಡ)' : ageRel === 'younger' ? 'ಚಿಕ್ಕಪ್ಪ (ತಾಯಿಯ ತಂಗಿಯ ಗಂಡ)' : 'ತಾಯಿಯ ಸಹೋದರಿಯ ಗಂಡ';
    } else {
      relationKey = targetGender === 'male' ? 'uncle_by_marriage' : 'aunt_by_marriage';
      labelEn = genderNoun(targetGender, 'Uncle (by marriage)', 'Aunt (by marriage)', 'Aunt/Uncle (by marriage)');
      labelKn = genderNoun(targetGender, 'ಮಾವ / ಚಿಕ್ಕಪ್ಪ-ದೊಡ್ಡಪ್ಪ', 'ಅತ್ತೆ / ಚಿಕ್ಕಮ್ಮ-ದೊಡ್ಡಮ್ಮ', 'ವಿವಾಹ ಸಂಬಂಧಿ');
    }
  } else if (sig === 'PBC') {
    const parent = stepNodes[1];
    const uncleAunt = stepNodes[2];
    const ageRel = compareAge(uncleAunt, parent);
    relationKey = 'cousin';
    const childNounEn = genderNoun(targetGender, 'Son', 'Daughter', 'Child');
    const childNounKn = genderNoun(targetGender, 'ಮಗ', 'ಮಗಳು', 'ಮಗು');

    if (parent.gender === 'male' && uncleAunt.gender === 'male') {
      const uEn = ageRel === 'elder' ? "Father's Elder Brother's" : ageRel === 'younger' ? "Father's Younger Brother's" : "Father's Brother's";
      const uKn = ageRel === 'elder' ? 'ದೊಡ್ಡಪ್ಪನ' : ageRel === 'younger' ? 'ಚಿಕ್ಕಪ್ಪನ' : 'ತಂದೆಯ ಸಹೋದರನ';
      labelEn = `Cousin (${uEn} ${childNounEn})`;
      labelKn = `${uKn} ${childNounKn} (ಸಹೋದರ/ಸಹೋದರಿ ಸಂಬಂಧ)`;
    } else if (parent.gender === 'male' && uncleAunt.gender === 'female') {
      labelEn = `Cousin (Father's Sister's ${childNounEn})`;
      labelKn = `ಅತ್ತೆಯ ${childNounKn} (ಸೋದರ ಸಂಬಂಧಿ)`;
    } else if (parent.gender === 'female' && uncleAunt.gender === 'male') {
      labelEn = `Cousin (Mother's Brother's ${childNounEn})`;
      labelKn = `ಮಾವನ ${childNounKn} (ಸೋದರ ಸಂಬಂಧಿ)`;
    } else if (parent.gender === 'female' && uncleAunt.gender === 'female') {
      const aKn = ageRel === 'elder' ? 'ದೊಡ್ಡಮ್ಮನ' : ageRel === 'younger' ? 'ಚಿಕ್ಕಮ್ಮನ' : 'ತಾಯಿಯ ಸಹೋದರಿಯ';
      labelEn = `Cousin (Mother's Sister's ${childNounEn})`;
      labelKn = `${aKn} ${childNounKn} (ಸಹೋದರ/ಸಹೋದರಿ ಸಂಬಂಧ)`;
    } else {
      labelEn = 'First Cousin';
      labelKn = 'ಸೋದರ ಸಂಬಂಧಿ (ಕಸಿನ್)';
    }
  } else if (sig === 'BC') {
    const sib = stepNodes[1];
    const isNephew = targetGender === 'male';
    const isNiece = targetGender === 'female';
    relationKey = isNephew ? 'nephew' : isNiece ? 'niece' : 'nephew_niece';
    const sibLabelEn = sib.gender === 'male' ? "Brother's" : sib.gender === 'female' ? "Sister's" : "Sibling's";
    labelEn = `${genderNoun(targetGender, 'Nephew', 'Niece', 'Nephew/Niece')} (${sibLabelEn} ${genderNoun(targetGender, 'Son', 'Daughter', 'Child')})`;
    if (sib.gender === 'male') {
      labelKn = isNephew ? 'ಸಹೋದರನ ಮಗ' : isNiece ? 'ಸಹೋದರನ ಮಗಳು' : 'ಸಹೋದರನ ಮಗು';
    } else if (sib.gender === 'female') {
      labelKn = isNephew ? 'ಸೋದರಳಿಯ (ಸಹೋದರಿಯ ಮಗ)' : isNiece ? 'ಸೋದರಸೊಸೆ (ಸಹೋದರಿಯ ಮಗಳು)' : 'ಸಹೋದರಿಯ ಮಗು';
    } else {
      labelKn = isNephew ? 'ಸೋದರಳಿಯ / ಸಹೋದರನ ಮಗ' : isNiece ? 'ಸೋದರಸೊಸೆ / ಸಹೋದರನ ಮಗಳು' : 'ಸಹೋದರ/ಸಹೋದರಿಯ ಮಗು';
    }
  } else if (sig === 'BCC') {
    relationKey = targetGender === 'male' ? 'grand_nephew' : targetGender === 'female' ? 'grand_niece' : 'grand_nibling';
    labelEn = genderNoun(targetGender, 'Grand-Nephew', 'Grand-Niece', 'Grand-Nephew/Niece');
    labelKn = genderNoun(targetGender, 'ಸಹೋದರ/ಸಹೋದರಿಯ ಮೊಮ್ಮಗ', 'ಸಹೋದರ/ಸಹೋದರಿಯ ಮೊಮ್ಮಗಳು', 'ಸಹೋದರ/ಸಹೋದರಿಯ ಮೊಮ್ಮಗು');
  } else if (sig === 'SP') {
    relationKey = targetGender === 'male' ? 'father_in_law' : targetGender === 'female' ? 'mother_in_law' : 'parent_in_law';
    labelEn = genderNoun(targetGender, 'Father-in-law', 'Mother-in-law', 'Parent-in-law');
    labelKn = genderNoun(targetGender, terms.fatherInLaw, terms.motherInLaw, 'ಅತ್ತೆ-ಮಾವ');
  } else if (sig === 'CS') {
    relationKey = targetGender === 'male' ? 'son_in_law' : targetGender === 'female' ? 'daughter_in_law' : 'child_in_law';
    labelEn = genderNoun(targetGender, 'Son-in-law', 'Daughter-in-law', 'Child-in-law');
    labelKn = genderNoun(targetGender, terms.sonInLaw, terms.daughterInLaw, 'ಅಳಿಯ/ಸೊಸೆ');
  } else if (sig === 'SB' || sig === 'BS') {
    relationKey = targetGender === 'male' ? 'brother_in_law' : targetGender === 'female' ? 'sister_in_law' : 'sibling_in_law';
    if (sig === 'BS') {
      const sib = stepNodes[1];
      if (sib.gender === 'male' && targetGender === 'female') {
        const ageRel = compareAge(sib, fromMember);
        labelEn = "Sister-in-law (Brother's Wife)";
        labelKn = ageRel === 'elder' ? 'ಅತ್ತಿಗೆ (ಅಣ್ಣನ ಹೆಂಡತಿ)' : ageRel === 'younger' ? 'ನಾದಿನಿ / ತಮ್ಮನ ಹೆಂಡತಿ' : 'ಅತ್ತಿಗೆ / ಸಹೋದರನ ಹೆಂಡತಿ';
      } else if (sib.gender === 'female' && targetGender === 'male') {
        const ageRel = compareAge(sib, fromMember);
        labelEn = "Brother-in-law (Sister's Husband)";
        labelKn = ageRel === 'elder' ? 'ಭಾವ (ಅಕ್ಕನ ಗಂಡ)' : ageRel === 'younger' ? 'ಮೈದುನ / ತಂಗಿಯ ಗಂಡ' : 'ಭಾವ (ಸಹೋದರಿಯ ಗಂಡ)';
      } else {
        labelEn = genderNoun(targetGender, 'Brother-in-law', 'Sister-in-law', 'Sibling-in-law');
        labelKn = genderNoun(targetGender, 'ಭಾವ / ಮೈದುನ', 'ಅತ್ತಿಗೆ / ನಾದಿನಿ', 'ಬಾಂಧವರು');
      }
    } else {
      const spouse = stepNodes[1];
      const ageRel = compareAge(toMember, spouse);
      if (targetGender === 'male') {
        labelEn = "Brother-in-law (Spouse's Brother)";
        labelKn = ageRel === 'elder' ? 'ಭಾವ (ಸಂಗಾತಿಯ ಅಣ್ಣ)' : ageRel === 'younger' ? 'ಮೈದುನ (ಸಂಗಾತಿಯ ತಮ್ಮ)' : 'ಭಾವ / ಮೈದುನ';
      } else if (targetGender === 'female') {
        labelEn = "Sister-in-law (Spouse's Sister)";
        labelKn = ageRel === 'elder' ? 'ಅತ್ತಿಗೆ / ನಾದಿನಿ (ಸಂಗಾತಿಯ ಅಕ್ಕ)' : ageRel === 'younger' ? 'ನಾದಿನಿ (ಸಂಗಾತಿಯ ತಂಗಿ)' : 'ನಾದಿನಿ / ಅತ್ತಿಗೆ';
      } else {
        labelEn = 'Sibling-in-law';
        labelKn = 'ಸಂಗಾತಿಯ ಸಹೋದರ/ಸಹೋದರಿ';
      }
    }
  } else if (sig === 'SBS') {
    relationKey = targetGender === 'male' ? 'co_brother' : targetGender === 'female' ? 'co_sister' : 'in_law';
    labelEn = genderNoun(targetGender, "Co-Brother-in-law (Spouse's Sister's Husband)", "Co-Sister-in-law (Spouse's Brother's Wife)", 'Extended In-Law');
    labelKn = genderNoun(targetGender, 'ಷಡ್ಡಕ', 'ಓರಗಿತ್ತಿ', 'ಬಾಂಧವರು');
  } else if (sig === 'PS') {
    relationKey = targetGender === 'male' ? 'stepfather' : targetGender === 'female' ? 'stepmother' : 'stepparent';
    labelEn = genderNoun(targetGender, "Stepfather (Parent's Spouse)", "Stepmother (Parent's Spouse)", "Stepparent (Parent's Spouse)");
    labelKn = genderNoun(targetGender, 'ಮಲತಂದೆ', 'ಮಲತಾಯಿ', 'ಪೋಷಕರ ಸಂಗಾತಿ');
  } else if (sig === 'PSC') {
    relationKey = targetGender === 'male' ? 'stepbrother' : targetGender === 'female' ? 'stepsister' : 'stepsibling';
    labelEn = genderNoun(targetGender, 'Stepbrother', 'Stepsister', 'Step-sibling');
    labelKn = genderNoun(targetGender, 'ಮಲಸಹೋದರ', 'ಮಲಸಹೋದರಿ', 'ಮಲಸಹೋದರ/ಸಹೋದರಿ');
  } else if (sig === 'SC') {
    relationKey = targetGender === 'male' ? 'stepson' : targetGender === 'female' ? 'stepdaughter' : 'stepchild';
    labelEn = genderNoun(targetGender, "Stepson (Spouse's Son)", "Stepdaughter (Spouse's Daughter)", "Stepchild (Spouse's Child)");
    labelKn = genderNoun(targetGender, 'ಮಲಮಗ', 'ಮಲಮಗಳು', 'ಮಲಮಗು');
  } else if (sig === 'PPB') {
    relationKey = targetGender === 'male' ? 'great_uncle' : targetGender === 'female' ? 'great_aunt' : 'great_aunt_uncle';
    labelEn = genderNoun(targetGender, 'Great-Uncle', 'Great-Aunt', 'Great-Aunt/Uncle');
    labelKn = genderNoun(targetGender, 'ತಾತ/ಅಜ್ಜಿಯ ಸಹೋದರ', 'ತಾತ/ಅಜ್ಜಿಯ ಸಹೋದರಿ', 'ಹಿರಿಯ ತಲೆಮಾರಿನ ಸಂಬಂಧಿ');
  } else if (sig === 'PPBC') {
    relationKey = 'first_cousin_once_removed';
    labelEn = 'First Cousin Once Removed (Parent’s Cousin)';
    labelKn = 'ತಂದೆ/ತಾಯಿಯ ಸೋದರ ಸಂಬಂಧಿ';
  } else if (sig === 'PPBCC') {
    relationKey = 'second_cousin';
    labelEn = 'Second Cousin';
    labelKn = 'ಎರಡನೇ ತಲೆಮಾರಿನ ಸೋದರ ಸಂಬಂಧಿ';
  } else if (sig === 'CSP') {
    relationKey = 'child_parent_in_law';
    labelEn = "Child's Parent-in-law";
    labelKn = 'ಬೀಗರು';
  } else {
    // Descriptive exact chain builder for deeper connected paths (never fabricates!)
    relationKey = 'extended_connected';
    const chainEn = pathSteps.slice(1).map((s) => s.edgeLabelEn);
    const chainKn = pathSteps.slice(1).map((s) => s.edgeLabelKn);
    if (chainEn.length > 0) {
      let composedEn = chainEn[0];
      for (let i = 1; i < chainEn.length; i++) {
        composedEn = `${possessiveEn(composedEn)} ${chainEn[i]}`;
      }
      labelEn = composedEn;
      labelKn = chainKn.join('ರ ');
    } else {
      determined = false;
      labelEn = 'Relationship information is incomplete.';
      labelKn = 'ಸಂಬಂಧದ ಮಾಹಿತಿ ಅಪೂರ್ಣವಾಗಿದೆ.';
    }
  }

  if (determined) {
    explanationEn = `${targetName} is your ${labelEn}.`;
    explanationKn = `${targetName} ಅವರು ನಿಮ್ಮ ${labelKn}.`;
  }

  return {
    found: true,
    determined,
    fromMemberId,
    toMemberId,
    relationKey,
    labelEn,
    labelKn,
    explanationEn,
    explanationKn,
    generationDiff,
    commonAncestors: commonAnc,
    path: pathSteps,
    pathMemberIds,
    isDirectBlood: !hasSpouseHop && !isAdoptiveOrStep,
    isInLaw: hasSpouseHop && !['husband', 'wife', 'spouse'].includes(relationKey),
    isAdoptiveOrStep,
  };
}

export interface CategorizedRelative {
  categoryKey: string;
  categoryEn: string;
  categoryKn: string;
  member: FamilyMember;
  result: RelationshipResult;
}

export function getAllRelationshipsFrom(
  fromMemberId: string,
  members: FamilyMember[],
  relationships: Relationship[],
  customTerms?: CustomKinshipTerms
): CategorizedRelative[] {
  const results: CategorizedRelative[] = [];

  for (const m of members) {
    if (m.id === fromMemberId || m.status === 'rejected') continue;
    const res = calculateRelationship(fromMemberId, m.id, members, relationships, customTerms);
    if (!res.determined) continue;

    let categoryKey = 'extended';
    let categoryEn = 'Extended Family';
    let categoryKn = 'ವಿಸ್ತೃತ ಕುಟುಂಬ';

    const k = res.relationKey;
    if (['father', 'mother', 'parent', 'adoptive_father', 'adoptive_mother', 'stepfather', 'stepmother'].includes(k)) {
      categoryKey = 'parents';
      categoryEn = 'Your Parents';
      categoryKn = 'ನಿಮ್ಮ ಪೋಷಕರು';
    } else if (['husband', 'wife', 'spouse'].includes(k)) {
      categoryKey = 'spouse';
      categoryEn = 'Your Spouse';
      categoryKn = 'ನಿಮ್ಮ ಸಂಗಾತಿ';
    } else if (k.includes('brother') || k.includes('sister') || k === 'sibling') {
      if (k.includes('in_law') || k.includes('co_')) {
        categoryKey = 'in_laws';
        categoryEn = 'Your In-Laws';
        categoryKn = 'ನಿಮ್ಮ ಬಾಂಧವರು';
      } else {
        categoryKey = 'siblings';
        categoryEn = 'Your Siblings';
        categoryKn = 'ನಿಮ್ಮ ಸಹೋದರ-ಸಹೋದರಿಯರು';
      }
    } else if (['son', 'daughter', 'child', 'adopted_son', 'adopted_daughter', 'stepson', 'stepdaughter'].includes(k)) {
      categoryKey = 'children';
      categoryEn = 'Your Children';
      categoryKn = 'ನಿಮ್ಮ ಮಕ್ಕಳು';
    } else if (k.includes('grandfather') || k.includes('grandmother') || k.includes('grandparent')) {
      categoryKey = 'grandparents';
      categoryEn = 'Your Grandparents';
      categoryKn = 'ನಿಮ್ಮ ಅಜ್ಜ-ಅಜ್ಜಿ';
    } else if (k.includes('grandson') || k.includes('granddaughter') || k.includes('grandchild')) {
      categoryKey = 'grandchildren';
      categoryEn = 'Your Grandchildren';
      categoryKn = 'ನಿಮ್ಮ ಮೊಮ್ಮಕ್ಕಳು';
    } else if (k.includes('uncle')) {
      categoryKey = 'uncles';
      categoryEn = 'Your Uncles';
      categoryKn = 'ನಿಮ್ಮ ಚಿಕ್ಕಪ್ಪ / ದೊಡ್ಡಪ್ಪ / ಮಾವಂದಿರು';
    } else if (k.includes('aunt')) {
      categoryKey = 'aunts';
      categoryEn = 'Your Aunts';
      categoryKn = 'ನಿಮ್ಮ ಅತ್ತೆ / ಚಿಕ್ಕಮ್ಮ / ದೊಡ್ಡಮ್ಮಂದಿರು';
    } else if (k.includes('cousin')) {
      categoryKey = 'cousins';
      categoryEn = 'Your Cousins';
      categoryKn = 'ನಿಮ್ಮ ಸೋದರ ಸಂಬಂಧಿಗಳು';
    } else if (k.includes('nephew') || k.includes('niece')) {
      categoryKey = 'nephews_nieces';
      categoryEn = 'Your Nephews & Nieces';
      categoryKn = 'ನಿಮ್ಮ ಸೋದರಳಿಯ / ಸೋದರಸೊಸೆಯಂದಿರು';
    } else if (res.isInLaw) {
      categoryKey = 'in_laws';
      categoryEn = 'Your In-Laws';
      categoryKn = 'ನಿಮ್ಮ ಬಾಂಧವರು';
    }

    results.push({
      categoryKey,
      categoryEn,
      categoryKn,
      member: m,
      result: res,
    });
  }

  return results;
}

/**
 * Computes consistent generation levels (0 = oldest ancestor level) for layout.
 */
export function computeGenerations(members: FamilyMember[], relationships: Relationship[]): Map<string, number> {
  const graph = buildFamilyGraph(members, relationships);
  const gens = new Map<string, number>();

  const activeIds = Array.from(graph.memberMap.keys());
  if (activeIds.length === 0) return gens;

  // Explicit manual generation pins set by Admin/Editor
  const pinnedGens = new Map<string, number>();
  for (const id of activeIds) {
    const m = graph.memberMap.get(id)!;
    if (typeof m.generation === 'number' && Number.isFinite(m.generation) && m.generation >= 1) {
      pinnedGens.set(id, Math.round(m.generation));
    }
  }

  // Compute longest downward depth (children/descendants) so deepest ancestral roots anchor first
  const depthMemo = new Map<string, number>();
  const visiting = new Set<string>();
  const getDownwardDepth = (id: string): number => {
    if (depthMemo.has(id)) return depthMemo.get(id)!;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    let maxChild = 0;
    for (const c of graph.children.get(id) || []) {
      maxChild = Math.max(maxChild, 1 + getDownwardDepth(c.id));
    }
    visiting.delete(id);
    depthMemo.set(id, maxChild);
    return maxChild;
  };
  for (const id of activeIds) getDownwardDepth(id);

  // Propagate structural generation offsets (+1 child, -1 parent, 0 spouse/sibling) within each component
  const propagateFrom = (seeds: string[], normalizeToOne: boolean) => {
    const componentIds: string[] = [];
    const seenInRun = new Set<string>();
    const q = [...seeds];
    for (const s of q) {
      if (!seenInRun.has(s)) {
        seenInRun.add(s);
        componentIds.push(s);
      }
    }

    while (q.length > 0) {
      const u = q.shift()!;
      const gu = gens.get(u)!;

      const relax = (targetId: string, candidateGen: number, allowBumpDownward = false) => {
        const cur = gens.get(targetId);
        if (cur === undefined || (allowBumpDownward && cur < candidateGen)) {
          gens.set(targetId, candidateGen);
          if (!seenInRun.has(targetId)) {
            seenInRun.add(targetId);
            componentIds.push(targetId);
          }
          q.push(targetId);
        }
      };

      for (const c of graph.children.get(u) || []) {
        relax(c.id, gu + 1, true);
      }
      for (const s of graph.spouses.get(u) || []) {
        relax(s.id, gu, false);
      }
      for (const sib of graph.siblings.get(u) || []) {
        relax(sib.id, gu, false);
      }
      for (const p of graph.parents.get(u) || []) {
        relax(p.id, gu - 1, false);
      }
    }

    if (normalizeToOne && componentIds.length > 0) {
      const seedPinned = seeds.some((id) => pinnedGens.has(id));
      let minG = Infinity;
      for (const id of componentIds) {
        const g = gens.get(id)!;
        if (g < minG) minG = g;
      }
      if (minG !== Infinity && (minG < 1 || (!seedPinned && minG !== 1))) {
        const shift = 1 - minG;
        for (const id of componentIds) {
          gens.set(id, gens.get(id)! + shift);
        }
      }
    }
  };

  // 1. Anchor each unvisited component at the parentless ancestor with deepest descendant chain
  const roots = activeIds
    .filter((id) => (graph.parents.get(id) || []).length === 0)
    .sort((a, b) => (depthMemo.get(b) || 0) - (depthMemo.get(a) || 0));

  for (const id of roots) {
    if (!gens.has(id)) {
      gens.set(id, pinnedGens.get(id) ?? 1);
      propagateFrom([id], true);
    }
  }

  // 2. Fallback if cycle or all remaining nodes have parents
  for (const id of activeIds) {
    if (!gens.has(id)) {
      gens.set(id, pinnedGens.get(id) ?? 1);
      propagateFrom([id], true);
    }
  }

  // 3. Apply explicit manual Admin/Editor generation pins without distorting unrelated branches
  for (const [id, g] of pinnedGens.entries()) {
    gens.set(id, g);
  }

  return gens;
}

export function detectMissingInformation(
  members: FamilyMember[],
  relationships: Relationship[]
): MissingInfoIssue[] {
  const graph = buildFamilyGraph(members, relationships);
  const gens = computeGenerations(members, relationships);
  const issues: MissingInfoIssue[] = [];

  for (const m of graph.memberMap.values()) {
    const gen = gens.get(m.id) ?? 1;
    const pLinks = graph.parents.get(m.id) || [];
    const parentMembers = pLinks.map((p) => graph.memberMap.get(p.id)).filter(Boolean) as FamilyMember[];
    const hasFather = parentMembers.some((p) => p.gender === 'male');
    const hasMother = parentMembers.some((p) => p.gender === 'female');

    if (gen > 1 && parentMembers.length === 0) {
      issues.push({
        memberId: m.id,
        memberName: m.fullName,
        issueType: 'missing_parents',
        severity: 'high',
        messageEn: `${m.fullName} has no father or mother linked.`,
        messageKn: `${m.fullName} ಅವರ ತಂದೆ ಮತ್ತು ತಾಯಿಯ ವಿವರಗಳು ಸೇರಿಲ್ಲ.`,
      });
    } else if (gen > 1) {
      if (!hasFather) {
        issues.push({
          memberId: m.id,
          memberName: m.fullName,
          issueType: 'missing_father',
          severity: 'medium',
          messageEn: `${m.fullName}'s father details are not added.`,
          messageKn: `${m.fullName} ಅವರ ತಂದೆಯ ವಿವರಗಳನ್ನು ಸೇರಿಸಿಲ್ಲ.`,
        });
      }
      if (!hasMother) {
        issues.push({
          memberId: m.id,
          memberName: m.fullName,
          issueType: 'missing_mother',
          severity: 'medium',
          messageEn: `${m.fullName}'s mother details are not added.`,
          messageKn: `${m.fullName} ಅವರ ತಾಯಿಯ ವಿವರಗಳನ್ನು ಸೇರಿಸಿಲ್ಲ.`,
        });
      }
    }

    if (!m.dateOfBirth) {
      issues.push({
        memberId: m.id,
        memberName: m.fullName,
        issueType: 'missing_dob',
        severity: 'low',
        messageEn: `${m.fullName} is missing a date of birth.`,
        messageKn: `${m.fullName} ಅವರ ಜನ್ಮ ದಿನಾಂಕ ದಾಖಲಾಗಿಲ್ಲ.`,
      });
    }

    if (m.gender === 'unknown') {
      issues.push({
        memberId: m.id,
        memberName: m.fullName,
        issueType: 'unknown_gender',
        severity: 'medium',
        messageEn: `${m.fullName} has unspecified gender (affects relationship terms).`,
        messageKn: `${m.fullName} ಅವರ ಲಿಂಗ ಮಾಹಿತಿ ಇಲ್ಲ (ಸಂಬಂಧ ಪದಗಳಿಗೆ ಅಗತ್ಯ).`,
      });
    }
  }

  return issues;
}

export interface AssistantAnswer {
  answerEn: string;
  answerKn: string;
  matchedMembers: Array<{ id: string; fullName: string; detail?: string }>;
}

/**
 * Verified Family History Smart Assistant: answers strictly from actual family graph data.
 */
export function answerFamilyQuestion(
  question: string,
  perspectiveMemberId: string | null,
  members: FamilyMember[],
  relationships: Relationship[],
  events: FamilyEvent[],
  branches: FamilyBranch[],
  customTerms?: CustomKinshipTerms
): AssistantAnswer {
  const q = question.trim().toLowerCase();
  const activeMembers = members.filter((m) => m.status !== 'rejected');
  const gens = computeGenerations(activeMembers, relationships);
  const graph = buildFamilyGraph(activeMembers, relationships);

  if (!q) {
    return {
      answerEn: 'Please ask a question about your family tree, generations, ancestors, or relationships.',
      answerKn: 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ಕುಟುಂಬ ವೃಕ್ಷ, ತಲೆಮಾರುಗಳು, ಪೂರ್ವಜರು ಅಥವಾ ಸಂಬಂಧಗಳ ಕುರಿತು ಪ್ರಶ್ನೆ ಕೇಳಿ.',
      matchedMembers: [],
    };
  }

  // 1. How many generations?
  if (q.includes('generation') || q.includes('ತಲೆಮಾರು')) {
    const uniqueGens = new Set(gens.values());
    const count = uniqueGens.size;
    return {
      answerEn: `There are currently ${count} recorded generation${count === 1 ? '' : 's'} across ${activeMembers.length} family members.`,
      answerKn: `ಪ್ರಸ್ತುತ ${activeMembers.length} ಕುಟುಂಬ ಸದಸ್ಯರಲ್ಲಿ ${count} ತಲೆಮಾರುಗಳು ದಾಖಲಾಗಿವೆ.`,
      matchedMembers: [],
    };
  }

  // 2. Oldest recorded member
  if (q.includes('oldest') || q.includes('ಹಿರಿಯ')) {
    const withDob = activeMembers
      .filter((m) => m.dateOfBirth && /^\d{4}/.test(m.dateOfBirth))
      .sort((a, b) => (a.dateOfBirth! < b.dateOfBirth! ? -1 : 1));
    if (withDob.length === 0) {
      return {
        answerEn: 'Birth dates are not recorded yet to determine the oldest member accurately.',
        answerKn: 'ಅತ್ಯಂತ ಹಿರಿಯ ಸದಸ್ಯರನ್ನು ನಿಖರವಾಗಿ ತಿಳಿಯಲು ಜನ್ಮ ದಿನಾಂಕಗಳು ದಾಖಲಾಗಿಲ್ಲ.',
        matchedMembers: [],
      };
    }
    const oldest = withDob[0];
    return {
      answerEn: `The oldest recorded member is ${oldest.fullName} (born ${oldest.dateOfBirth}).`,
      answerKn: `ದಾಖಲಾದ ಅತ್ಯಂತ ಹಿರಿಯ ಸದಸ್ಯರು ${oldest.fullName} (ಜನನ: ${oldest.dateOfBirth}).`,
      matchedMembers: [{ id: oldest.id, fullName: oldest.fullName, detail: oldest.dateOfBirth || undefined }],
    };
  }

  // 3. Descendants of X (or grandfather)
  if (q.includes('descendant') || q.includes('ವಂಶಸ್ಥರು')) {
    let target = activeMembers.find((m) => q.includes(m.fullName.toLowerCase()));
    if (!target && (q.includes('grandfather') || q.includes('ತಾತ')) && perspectiveMemberId) {
      const rels = getAllRelationshipsFrom(perspectiveMemberId, activeMembers, relationships, customTerms);
      const gf = rels.find((r) => r.result.relationKey.includes('grandfather'));
      if (gf) target = gf.member;
    }
    if (target) {
      const descIds = new Set<string>();
      const queue = [target.id];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const ch of graph.children.get(cur) || []) {
          if (!descIds.has(ch.id)) {
            descIds.add(ch.id);
            queue.push(ch.id);
          }
        }
      }
      const list = Array.from(descIds).map((id) => graph.memberMap.get(id)!);
      return {
        answerEn:
          list.length > 0
            ? `${target.fullName} has ${list.length} recorded descendant(s): ${list.map((l) => l.fullName).join(', ')}.`
            : `${target.fullName} has no recorded descendants yet.`,
        answerKn:
          list.length > 0
            ? `${target.fullName} ಅವರಿಗೆ ${list.length} ದಾಖಲಾದ ವಂಶಸ್ಥರಿದ್ದಾರೆ: ${list.map((l) => l.fullName).join(', ')}.`
            : `${target.fullName} ಅವರಿಗೆ ಇನ್ನೂ ವಂಶಸ್ಥರು ದಾಖಲಾಗಿಲ್ಲ.`,
        matchedMembers: list.map((l) => ({ id: l.id, fullName: l.fullName })),
      };
    }
  }

  // 4. Father's elder brother / specific kinship query from perspective
  if (perspectiveMemberId) {
    const allRels = getAllRelationshipsFrom(perspectiveMemberId, activeMembers, relationships, customTerms);
    if (q.includes("father's elder brother") || q.includes('ತಂದೆಯ ಅಣ್ಣ') || q.includes('ದೊಡ್ಡಪ್ಪ')) {
      const hits = allRels.filter((r) => r.result.relationKey === 'paternal_uncle_elder');
      if (hits.length > 0) {
        return {
          answerEn: `Your father's elder brother(s): ${hits.map((h) => h.member.fullName).join(', ')}.`,
          answerKn: `ನಿಮ್ಮ ತಂದೆಯ ಅಣ್ಣ: ${hits.map((h) => h.member.fullName).join(', ')}.`,
          matchedMembers: hits.map((h) => ({ id: h.member.id, fullName: h.member.fullName, detail: h.result.labelEn })),
        };
      }
    }

    // 5. "How is <Name> related to me?"
    const mentioned = activeMembers.filter(
      (m) => m.id !== perspectiveMemberId && (q.includes(m.fullName.toLowerCase()) || (m.nickname && q.includes(m.nickname.toLowerCase())))
    );
    if (mentioned.length > 0) {
      const target = mentioned[0];
      const res = calculateRelationship(perspectiveMemberId, target.id, activeMembers, relationships, customTerms);
      return {
        answerEn: res.explanationEn,
        answerKn: res.explanationKn,
        matchedMembers: [{ id: target.id, fullName: target.fullName, detail: res.labelEn }],
      };
    }
  }

  // 6. Summary fallback based on verified data
  return {
    answerEn: `Your family tree currently records ${activeMembers.length} members, ${branches.length} branch(es), and ${events.length} historical event(s). Try asking "How many generations are recorded?", "Who is the oldest recorded member?", or "How is [Name] related to me?".`,
    answerKn: `ನಿಮ್ಮ ಕುಟುಂಬ ವೃಕ್ಷದಲ್ಲಿ ಪ್ರಸ್ತುತ ${activeMembers.length} ಸದಸ್ಯರು, ${branches.length} ಶಾಖೆಗಳು ಮತ್ತು ${events.length} ಘಟನೆಗಳು ದಾಖಲಾಗಿವೆ. "How many generations are recorded?" ಅಥವಾ "How is [Name] related to me?" ಎಂದು ಕೇಳಿ.`,
    matchedMembers: [],
  };
}
