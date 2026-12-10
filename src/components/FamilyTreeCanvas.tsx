import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  BaseEdge,
  Edge,
  EdgeProps,
  Handle,
  Node,
  NodeProps,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getBezierPath,
  useReactFlow,
  useViewport,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileDown,
  Maximize2,
  Minus,
  Plus,
  Printer,
  Rows3,
  Scan,
} from 'lucide-react';
import type { FamilyBranch, FamilyMember, Language, Relationship } from '../../shared/types';
import { calculateRelationship, computeGenerations } from '../../shared/relationshipEngine';
import { RadialFanChart } from './RadialFanChart';
import { Avatar } from './ui';

export type RelativeKind = 'parents' | 'sibling' | 'partner' | 'child';

export interface MemberNodeData extends Record<string, unknown> {
  member: FamilyMember;
  generation: number;
  isHighlighted: boolean;
  isSelected: boolean;
  isSelf: boolean;
  hasChildren: boolean;
  isCollapsed: boolean;
  branchColor?: string;
  direction: 'vertical' | 'horizontal';
  viewMode: 'generation' | 'radial';
  lang: Language;
  kinshipSubline?: string;
  onToggleCollapse: (id: string) => void;
}

export interface GenLabelNodeData extends Record<string, unknown> {
  label: string;
}

interface CustomEdgeData extends Record<string, unknown> {
  anchorX?: number;
  anchorY?: number;
}

const GenLabelNode: React.FC<NodeProps<Node<GenLabelNodeData>>> = ({ data }) => (
  <div className="pointer-events-none select-none font-mono-heritage text-[11px] font-medium tracking-wider uppercase text-[#717975] dark:text-[#8E9B92]">
    {data.label}
  </div>
);

const CoupleChildEdge: React.FC<EdgeProps<Edge<CustomEdgeData>>> = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  data,
}) => {
  const sx = data?.anchorX ?? sourceX;
  const sy = data?.anchorY ?? sourceY;
  const [edgePath] = getBezierPath({
    sourceX: sx,
    sourceY: sy,
    sourcePosition: sourcePosition || Position.Bottom,
    targetX,
    targetY,
    targetPosition: targetPosition || Position.Top,
    curvature: 0.45,
  });
  return <BaseEdge id={id} path={edgePath} style={style} />;
};

const SpouseArcEdge: React.FC<EdgeProps<Edge<CustomEdgeData>>> = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  style,
}) => {
  const midX = (sourceX + targetX) / 2;
  const midY = (sourceY + targetY) / 2 - 14;
  const path = `M ${sourceX} ${sourceY} Q ${midX} ${midY} ${targetX} ${targetY}`;
  return <BaseEdge id={id} path={path} style={style} />;
};

const MemberNodeCard: React.FC<NodeProps<Node<MemberNodeData>>> = ({ data }) => {
  const {
    member,
    generation,
    isHighlighted,
    isSelected,
    isSelf,
    hasChildren,
    isCollapsed,
    direction,
    viewMode,
    lang,
    kinshipSubline,
    onToggleCollapse,
  } = data;

  const birthYear = member.dateOfBirth?.slice(0, 4);
  const deathYear = member.dateOfDeath?.slice(0, 4);
  const yearsText = birthYear ? (deathYear ? `${birthYear}–${deathYear}` : birthYear) : null;

  const defaultSubline = isSelf
    ? ['ನೀವು', birthYear].filter(Boolean).join(' • ')
    : [lang === 'kn' ? `ತಲೆಮಾರು ${generation}` : `Gen ${generation}`, yearsText].filter(Boolean).join(' • ');

  const subline = kinshipSubline || defaultSubline;
  const isHorizontal = viewMode === 'generation' && direction === 'horizontal';

  const displayName =
    isSelf && !member.fullName.includes('(You)') && !member.fullName.includes('(ನೀವು)')
      ? `${member.fullName} (${lang === 'kn' ? 'ನೀವು' : 'You'})`
      : member.fullName;

  return (
    <div className="group relative w-[196px]">
      <div
        className={`relative rounded-2xl border px-3 py-3 text-center transition-all duration-150 ${
          isSelf
            ? 'border-[#193D32] bg-[#193D32] text-white shadow-md'
            : isHighlighted
              ? 'border-[#C4A46A] bg-[#FFEFD7]/55 text-[#252923] ring-2 ring-[#C4A46A]/45 shadow-md dark:bg-[#2A2419] dark:text-white'
              : isSelected
                ? 'border-[#193D32]/65 bg-white text-[#252923] ring-2 ring-[#193D32]/15 shadow-sm dark:border-[#A5B9A5] dark:bg-[#1E2722] dark:text-white'
                : 'border-[#C1C8C3]/80 bg-white text-[#252923] shadow-[0_2px_10px_-3px_rgba(25,61,50,0.06)] hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-white'
        }`}
      >
        <Handle
          type="target"
          position={isHorizontal ? Position.Left : Position.Top}
          className="!h-1.5 !w-1.5 !opacity-0"
        />
        <Handle
          type="source"
          position={isHorizontal ? Position.Right : Position.Bottom}
          className="!h-1.5 !w-1.5 !opacity-0"
        />
        <Handle
          type="source"
          id="spouse-right"
          position={isHorizontal ? Position.Bottom : Position.Right}
          className="!h-1.5 !w-1.5 !opacity-0"
        />
        <Handle
          type="target"
          id="spouse-left"
          position={isHorizontal ? Position.Top : Position.Left}
          className="!h-1.5 !w-1.5 !opacity-0"
        />

        {/* Centered Portrait with Living / Deceased / Self Gold Dot */}
        <div className="relative mx-auto inline-flex">
          <div
            className={`rounded-full ${
              isSelf
                ? 'ring-2 ring-white/25'
                : isHighlighted
                  ? 'ring-2 ring-[#C4A46A]'
                  : 'ring-1 ring-[#C4A46A]/45'
            }`}
          >
            <Avatar name={member.fullName} src={member.photoUrl} gender={member.gender} size="md" />
          </div>
          <span
            title={member.isLiving ? (lang === 'kn' ? 'ಜೀವಂತ' : 'Living') : lang === 'kn' ? 'ನಿಧನ' : 'Deceased'}
            className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ${
              isSelf ? 'ring-[#193D32]' : 'ring-white dark:ring-[#171E1A]'
            } ${
              member.isLiving ? (isSelf ? 'bg-[#C4A46A]' : 'bg-[#193D32]') : 'bg-[#717975]'
            }`}
          />
        </div>

        {/* Member Name & Kinship Subline */}
        <div className="font-editorial mt-2 truncate text-[15px] font-semibold leading-tight">
          {displayName}
        </div>
        <div
          className={`mt-0.5 truncate text-[11px] leading-snug ${
            isSelf ? 'text-[#D3E8D3]' : 'text-[#414845] dark:text-[#A5B9A5]'
          }`}
        >
          {subline}
        </div>
      </div>

      {/* Subtle Collapse/Expand Descendants Control */}
      {hasChildren && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse(member.id);
          }}
          title={isCollapsed ? 'Expand descendants' : 'Collapse descendants'}
          className={`absolute -bottom-2.5 left-1/2 z-10 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full border border-[#C1C8C3] bg-white text-[#193D32] shadow-xs hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#1E2722] dark:text-[#E2F6E1] cursor-pointer transition-opacity ${
            isCollapsed ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      )}
    </div>
  );
};

const nodeTypes = {
  memberNode: MemberNodeCard,
  genLabel: GenLabelNode,
};

const edgeTypes = {
  coupleChild: CoupleChildEdge,
  spouseArc: SpouseArcEdge,
};

interface FamilyTreeCanvasProps {
  members: FamilyMember[];
  relationships: Relationship[];
  branches: FamilyBranch[];
  selfMemberId?: string | null;
  selectedMemberId?: string | null;
  highlightedIds?: string[];
  direction: 'vertical' | 'horizontal';
  viewMode?: 'generation' | 'radial';
  focusMode?: boolean;
  onToggleDirection?: () => void;
  onToggleFocusMode?: () => void;
  onExportPng?: () => void;
  onExportPdf?: () => void;
  lang: Language;
  focusMemberId?: string | null;
  onSelectMember: (member: FamilyMember) => void;
  onQuickAddRelative?: (member: FamilyMember, kind: RelativeKind) => void;
  flowContainerRef?: React.RefObject<HTMLDivElement | null>;
}

const InnerTree: React.FC<FamilyTreeCanvasProps> = ({
  members,
  relationships,
  branches,
  selfMemberId,
  selectedMemberId,
  highlightedIds = [],
  direction,
  viewMode = 'generation',
  focusMode = false,
  onToggleDirection,
  onToggleFocusMode,
  onExportPng,
  onExportPdf,
  lang,
  focusMemberId,
  onSelectMember,
  flowContainerRef,
}) => {
  const { fitView, setCenter, zoomIn, zoomOut } = useReactFlow();
  const { zoom } = useViewport();
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const toggleCollapse = useCallback((id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const branchColorMap = useMemo(() => {
    const map = new Map<string, string>();
    branches.forEach((b) => map.set(b.id, b.color));
    return map;
  }, [branches]);

  const { nodes, edges } = useMemo(() => {
    const memberById = new Map(members.map((m) => [m.id, m]));
    const gens = computeGenerations(members, relationships);

    const childrenMap = new Map<string, string[]>();
    const parentsMap = new Map<string, string[]>();
    const spousesMap = new Map<string, string[]>();

    for (const r of relationships) {
      if (!memberById.has(r.memberAId) || !memberById.has(r.memberBId)) continue;
      if (r.type === 'parent_child') {
        const ch = childrenMap.get(r.memberAId) || [];
        ch.push(r.memberBId);
        childrenMap.set(r.memberAId, ch);

        const pa = parentsMap.get(r.memberBId) || [];
        pa.push(r.memberAId);
        parentsMap.set(r.memberBId, pa);
      } else if (r.type === 'spouse') {
        const s1 = spousesMap.get(r.memberAId) || [];
        s1.push(r.memberBId);
        spousesMap.set(r.memberAId, s1);
        const s2 = spousesMap.get(r.memberBId) || [];
        s2.push(r.memberAId);
        spousesMap.set(r.memberBId, s2);
      }
    }

    const hiddenIds = new Set<string>();
    const hideDescendants = (parentId: string) => {
      const queue = [...(childrenMap.get(parentId) || [])];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        if (hiddenIds.has(cur)) continue;
        const curParents = parentsMap.get(cur) || [];
        const hasOtherVisibleParent = curParents.some((p) => p !== parentId && !collapsedIds.has(p) && !hiddenIds.has(p));
        if (!hasOtherVisibleParent) {
          hiddenIds.add(cur);
          for (const ch of childrenMap.get(cur) || []) queue.push(ch);
        }
      }
    };
    for (const cid of collapsedIds) {
      hideDescendants(cid);
    }

    const visibleMembers = members.filter((m) => !hiddenIds.has(m.id));
    const genBuckets = new Map<number, FamilyMember[]>();
    for (const m of visibleMembers) {
      const g = gens.get(m.id) ?? m.generation ?? 1;
      const list = genBuckets.get(g) || [];
      list.push(m);
      genBuckets.set(g, list);
    }

    const sortedGens = Array.from(genBuckets.keys()).sort((a, b) => a - b);

    const posX = new Map<string, number>();
    const posY = new Map<string, number>();
    const CARD_W = 196;
    const CARD_H = 112;
    const GAP_X = 64;
    const GAP_SPOUSE = 56;
    const GEN_STEP = direction === 'vertical' ? 182 : 290;
    const SIB_STEP = direction === 'vertical' ? CARD_W + GAP_X : CARD_H + 46;

    const genYCoords = new Map<number, number>();
    let globalMinX = Number.MAX_SAFE_INTEGER;

    if (viewMode === 'radial') {
      const centerId =
        (selfMemberId && !hiddenIds.has(selfMemberId) ? selfMemberId : null) ||
        (selectedMemberId && !hiddenIds.has(selectedMemberId) ? selectedMemberId : null) ||
        visibleMembers[0]?.id;

      const focalGen = centerId ? (gens.get(centerId) ?? 1) : 1;
      if (centerId) {
        posX.set(centerId, -CARD_W / 2);
        posY.set(centerId, -CARD_H / 2);
      }

      const ringBuckets = new Map<number, FamilyMember[]>();
      for (const m of visibleMembers) {
        if (m.id === centerId) continue;
        const g = gens.get(m.id) ?? m.generation ?? 1;
        const delta = g - focalGen;
        const ring = Math.max(1, Math.abs(delta));
        const list = ringBuckets.get(ring) || [];
        list.push(m);
        ringBuckets.set(ring, list);
      }

      for (const [ring, list] of ringBuckets.entries()) {
        list.sort((a, b) => {
          const ga = (gens.get(a.id) ?? 1) - focalGen;
          const gb = (gens.get(b.id) ?? 1) - focalGen;
          if (ga !== gb) return ga - gb;
          return (a.dateOfBirth || '9999').localeCompare(b.dateOfBirth || '9999');
        });
        const radius = ring * 260;
        const count = list.length;
        list.forEach((m, idx) => {
          const gDelta = (gens.get(m.id) ?? 1) - focalGen;
          let angle = (idx / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
          if (ring === 1) {
            const sameSide = list.filter((x) => Math.sign((gens.get(x.id) ?? 1) - focalGen) === Math.sign(gDelta));
            const sIdx = sameSide.findIndex((x) => x.id === m.id);
            const spread = Math.min(Math.PI * 0.78, sameSide.length * 0.62);
            const frac = sameSide.length === 1 ? 0 : sIdx / (sameSide.length - 1) - 0.5;
            if (gDelta < 0) angle = -Math.PI / 2 + frac * spread;
            else if (gDelta > 0) angle = Math.PI / 2 + frac * spread;
            else angle = sIdx % 2 === 0 ? 0.08 * (sIdx + 1) : Math.PI - 0.08 * sIdx;
          }
          posX.set(m.id, Math.cos(angle) * radius - CARD_W / 2);
          posY.set(m.id, Math.sin(angle) * (radius * 0.78) - CARD_H / 2);
        });
      }
    } else {
      for (const g of sortedGens) {
        const bucket = genBuckets.get(g) || [];
        bucket.sort((a, b) => {
          const pa = (parentsMap.get(a.id) || []).map((id) => posX.get(id)).filter((v): v is number => v !== undefined);
          const pb = (parentsMap.get(b.id) || []).map((id) => posX.get(id)).filter((v): v is number => v !== undefined);
          const avgA = pa.length ? pa.reduce((s, v) => s + v, 0) / pa.length : Number.MAX_SAFE_INTEGER;
          const avgB = pb.length ? pb.reduce((s, v) => s + v, 0) / pb.length : Number.MAX_SAFE_INTEGER;
          if (avgA !== avgB) return avgA - avgB;
          return (a.dateOfBirth || '9999').localeCompare(b.dateOfBirth || '9999');
        });

        const placed = new Set<string>();
        const orderedUnits: FamilyMember[][] = [];
        for (const m of bucket) {
          if (placed.has(m.id)) continue;
          placed.add(m.id);
          const unit = [m];
          for (const spId of spousesMap.get(m.id) || []) {
            const sp = memberById.get(spId);
            if (sp && !placed.has(sp.id) && (gens.get(sp.id) ?? sp.generation ?? 1) === g && !hiddenIds.has(sp.id)) {
              placed.add(sp.id);
              unit.push(sp);
            }
          }
          orderedUnits.push(unit);
        }

        let cursor = 0;
        const positionsInRow: Array<{ id: string; coord: number }> = [];
        for (const unit of orderedUnits) {
          for (let idx = 0; idx < unit.length; idx++) {
            const m = unit[idx];
            positionsInRow.push({ id: m.id, coord: cursor });
            cursor += idx < unit.length - 1 ? (direction === 'vertical' ? CARD_W + GAP_SPOUSE : CARD_H + 26) : SIB_STEP;
          }
        }

        const totalSpan = cursor - SIB_STEP + (direction === 'vertical' ? CARD_W : CARD_H);
        const offset = totalSpan / 2;
        const genCoord = (g - 1) * GEN_STEP;
        genYCoords.set(g, genCoord);

        for (const item of positionsInRow) {
          const mainCoord = item.coord - offset;
          if (direction === 'vertical') {
            posX.set(item.id, mainCoord);
            posY.set(item.id, genCoord);
            if (mainCoord < globalMinX) globalMinX = mainCoord;
          } else {
            posX.set(item.id, genCoord);
            posY.set(item.id, mainCoord);
            if (genCoord < globalMinX) globalMinX = genCoord;
          }
        }
      }
    }

    const highlightSet = new Set(highlightedIds);

    const rfNodes: Node[] = visibleMembers.map((m) => {
      let kinshipSubline: string | undefined;
      if (selfMemberId && m.id !== selfMemberId) {
        const rel = calculateRelationship(selfMemberId, m.id, members, relationships);
        if (rel.determined) {
          const yr = m.dateOfBirth?.slice(0, 4);
          const shortKn = rel.labelKn.split(' (')[0].trim();
          const shortEn = rel.labelEn.split(' (')[0].trim();
          const labelPart =
            lang === 'kn'
              ? shortKn
              : shortEn.length <= 16
                ? `${shortEn} (${shortKn})`
                : shortKn;
          kinshipSubline = [labelPart, yr].filter(Boolean).join(' • ');
        }
      }

      return {
        id: m.id,
        type: 'memberNode',
        position: { x: posX.get(m.id) || 0, y: posY.get(m.id) || 0 },
        data: {
          member: m,
          generation: gens.get(m.id) ?? m.generation ?? 1,
          isHighlighted: highlightSet.has(m.id),
          isSelected: selectedMemberId === m.id,
          isSelf: selfMemberId === m.id,
          hasChildren: (childrenMap.get(m.id)?.length || 0) > 0,
          isCollapsed: collapsedIds.has(m.id),
          branchColor: m.branchId ? branchColorMap.get(m.id) : undefined,
          direction,
          viewMode,
          lang,
          kinshipSubline,
          onToggleCollapse: toggleCollapse,
        } satisfies MemberNodeData,
      };
    });

    // GEN 1, GEN 2... left-edge row markers
    if (viewMode === 'generation' && direction === 'vertical' && globalMinX !== Number.MAX_SAFE_INTEGER) {
      sortedGens.forEach((g, idx) => {
        const y = genYCoords.get(g) ?? (g - 1) * GEN_STEP;
        rfNodes.push({
          id: `gen-label-${g}`,
          type: 'genLabel',
          position: { x: globalMinX - 115, y: y + 48 },
          draggable: false,
          selectable: false,
          focusable: false,
          data: {
            label: lang === 'kn' ? `ತಲೆಮಾರು ${idx + 1}` : `GEN ${idx + 1}`,
          } satisfies GenLabelNodeData,
        });
      });
    }

    const rfEdges: Edge[] = [];
    const emittedCoupleChildKeys = new Set<string>();

    for (const r of relationships) {
      if (hiddenIds.has(r.memberAId) || hiddenIds.has(r.memberBId)) continue;
      if (!memberById.has(r.memberAId) || !memberById.has(r.memberBId)) continue;

      const onPath = highlightSet.has(r.memberAId) && highlightSet.has(r.memberBId);

      if (r.type === 'parent_child') {
        const parentId = r.memberAId;
        const childId = r.memberBId;

        // Deduplicate two co-parent spouse lines into one clean midpoint curve in vertical generation view
        const childParents = (parentsMap.get(childId) || []).filter((pid) => !hiddenIds.has(pid));
        const partnerParent = childParents.find(
          (pid) => pid !== parentId && (spousesMap.get(parentId) || []).includes(pid)
        );

        if (partnerParent && viewMode === 'generation' && direction === 'vertical') {
          const pairKey = `${[parentId, partnerParent].sort().join('_')}->${childId}`;
          if (emittedCoupleChildKeys.has(pairKey)) continue;
          emittedCoupleChildKeys.add(pairKey);

          const ax = (posX.get(parentId) ?? 0) + CARD_W / 2;
          const bx = (posX.get(partnerParent) ?? 0) + CARD_W / 2;
          const ay = posY.get(parentId) ?? 0;
          const by = posY.get(partnerParent) ?? 0;

          if (Math.abs(ay - by) < 20) {
            const anchorX = (ax + bx) / 2;
            const anchorY = ay + 52;
            const coupleOnPath =
              onPath || (highlightSet.has(partnerParent) && highlightSet.has(childId));

            rfEdges.push({
              id: `couple-${pairKey}`,
              source: parentId,
              target: childId,
              type: 'coupleChild',
              data: { anchorX, anchorY },
              style: {
                stroke: coupleOnPath ? '#C4A46A' : '#193D32',
                strokeOpacity: coupleOnPath ? 1 : 0.78,
                strokeWidth: coupleOnPath ? 2.8 : 1.75,
              },
            });
            continue;
          }
        }

        rfEdges.push({
          id: r.id,
          source: parentId,
          target: childId,
          type: 'default',
          style: {
            stroke: onPath ? '#C4A46A' : r.subtype === 'adoptive' ? '#414845' : '#193D32',
            strokeOpacity: onPath ? 1 : 0.75,
            strokeWidth: onPath ? 2.8 : 1.75,
            strokeDasharray: r.subtype === 'step' || r.subtype === 'adoptive' ? '6 4' : undefined,
          },
          label: r.subtype !== 'biological' ? r.subtype : undefined,
          labelStyle: { fontSize: 10, fill: '#414845' },
        });
      } else if (r.type === 'spouse') {
        const ax = posX.get(r.memberAId) ?? 0;
        const bx = posX.get(r.memberBId) ?? 0;
        const [leftId, rightId] = ax <= bx ? [r.memberAId, r.memberBId] : [r.memberBId, r.memberAId];
        rfEdges.push({
          id: r.id,
          source: leftId,
          sourceHandle: 'spouse-right',
          target: rightId,
          targetHandle: 'spouse-left',
          type: viewMode === 'generation' && direction === 'vertical' ? 'spouseArc' : 'default',
          style: {
            stroke: '#C4A46A',
            strokeWidth: onPath ? 2.8 : 1.6,
            strokeDasharray: r.subtype === 'divorced' ? '3 5' : '4 4',
          },
          label: r.subtype === 'divorced' ? 'former' : undefined,
          labelStyle: { fontSize: 10, fill: '#9A7A3E' },
        });
      } else if (r.type === 'sibling') {
        rfEdges.push({
          id: r.id,
          source: r.memberAId,
          target: r.memberBId,
          type: 'straight',
          style: {
            stroke: onPath ? '#C4A46A' : '#A5B9A5',
            strokeWidth: onPath ? 2.5 : 1.5,
            strokeDasharray: '4 4',
          },
        });
      }
    }

    return { nodes: rfNodes, edges: rfEdges };
  }, [
    members,
    relationships,
    collapsedIds,
    direction,
    viewMode,
    highlightedIds,
    selectedMemberId,
    selfMemberId,
    branchColorMap,
    lang,
    toggleCollapse,
  ]);

  useEffect(() => {
    if (!focusMemberId) return;
    const node = nodes.find((n) => n.id === focusMemberId);
    if (node) {
      setCenter(node.position.x + 98, node.position.y + 56, { zoom: 1, duration: 450 });
    }
  }, [focusMemberId, nodes, setCenter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!focusMemberId) fitView({ padding: 0.16, duration: 300 });
    }, 80);
    return () => clearTimeout(timer);
  }, [direction, viewMode, members.length, fitView, focusMemberId]);

  const zoomPercent = Math.round((zoom || 1) * 100);

  return (
    <div ref={flowContainerRef} className="relative h-full w-full bg-white dark:bg-[#141B17]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodeClick={(_e, node) => {
          if (node.type === 'memberNode') {
            onSelectMember((node.data as MemberNodeData).member);
          }
        }}
        fitView
        minZoom={0.2}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={32} size={1} color="#EBE9E2" className="dark:opacity-15" />
      </ReactFlow>

      {/* Top-Left Legend Strip */}
      <div className="no-print pointer-events-none absolute top-4 left-5 z-10 hidden flex-wrap items-center gap-4 text-[11px] font-medium text-[#414845] sm:flex dark:text-[#C1C8C3]">
        <span className="flex items-center gap-1.5">
          <span className="h-[1.5px] w-3.5 bg-[#193D32] dark:bg-[#A5B9A5]" />
          {lang === 'kn' ? 'ಪೋಷಕ–ಮಗು' : 'Parent–Child'}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0 w-3.5 border-t-[1.5px] border-dashed border-[#C4A46A]" />
          {lang === 'kn' ? 'ದಾಂಪತ್ಯ' : 'Spouse Link'}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#193D32] dark:bg-[#A5B9A5]" />
          {lang === 'kn' ? 'ಜೀವಂತ' : 'Living'}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#717975]" />
          {lang === 'kn' ? 'ನಿಧನ' : 'Deceased'}
        </span>
      </div>

      {/* Top-Right Live Zoom Percentage (click for layout/export menu) */}
      <div className="no-print absolute top-4 right-5 z-20">
        <div className="relative">
          <button
            type="button"
            onClick={() => setExportMenuOpen((o) => !o)}
            title="Zoom level • Click for tree layout & export options"
            className="font-mono-heritage rounded-full px-1.5 py-0.5 text-xs font-medium text-[#414845] hover:bg-[#F5F4EF] hover:text-[#193D32] cursor-pointer dark:text-[#A5B9A5] dark:hover:bg-[#1E2722]"
          >
            {zoomPercent}%
          </button>
          {exportMenuOpen && (
            <div className="absolute right-0 top-full z-30 mt-1.5 w-44 rounded-2xl border border-[#C1C8C3]/80 bg-white p-1.5 text-xs shadow-xl dark:border-[#2E3A33] dark:bg-[#171E1A]">
              {onToggleDirection && viewMode === 'generation' && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleDirection();
                    setExportMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[#F5F4EF] dark:hover:bg-[#1E2722] cursor-pointer"
                >
                  <Rows3 className="h-3.5 w-3.5 text-[#193D32]" />
                  {direction === 'vertical' ? 'Horizontal Layout' : 'Vertical Layout'}
                </button>
              )}
              {onExportPng && (
                <button
                  type="button"
                  onClick={() => {
                    onExportPng();
                    setExportMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[#F5F4EF] dark:hover:bg-[#1E2722] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[#193D32]" />
                  Export PNG
                </button>
              )}
              {onExportPdf && (
                <button
                  type="button"
                  onClick={() => {
                    onExportPdf();
                    setExportMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[#F5F4EF] dark:hover:bg-[#1E2722] cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5 text-[#193D32]" />
                  Export PDF
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen(false);
                  window.print();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[#F5F4EF] dark:hover:bg-[#1E2722] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5 text-[#193D32]" />
                Print Tree
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom-Center Floating Controls Pill */}
      <div className="no-print absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#C1C8C3]/80 bg-white/95 px-2.5 py-1.5 shadow-lg backdrop-blur-xs dark:border-[#2E3A33] dark:bg-[#1E2722]/95">
        <button
          type="button"
          onClick={() => zoomOut({ duration: 200 })}
          title="Zoom out"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#414845] hover:bg-[#F5F4EF] hover:text-[#193D32] cursor-pointer dark:text-[#C1C8C3] dark:hover:bg-[#2A352E]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => zoomIn({ duration: 200 })}
          title="Zoom in"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#414845] hover:bg-[#F5F4EF] hover:text-[#193D32] cursor-pointer dark:text-[#C1C8C3] dark:hover:bg-[#2A352E]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-4 w-px bg-[#C1C8C3]/60 dark:bg-[#2E3A33]" />

        <button
          type="button"
          onClick={() => fitView({ padding: 0.16, duration: 300 })}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-[#252923] hover:bg-[#F5F4EF] cursor-pointer dark:text-[#F5F4EF] dark:hover:bg-[#2A352E]"
        >
          <Maximize2 className="h-3.5 w-3.5 text-[#414845] dark:text-[#A5B9A5]" />
          {lang === 'kn' ? 'ಪರದೆಗೆ ಹೊಂದಿಸಿ' : 'Fit to Screen'}
        </button>

        {onToggleFocusMode && (
          <>
            <span className="mx-1 h-4 w-px bg-[#C1C8C3]/60 dark:bg-[#2E3A33]" />
            <button
              type="button"
              onClick={onToggleFocusMode}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                focusMode
                  ? 'bg-[#E2F6E1] text-[#12362C]'
                  : 'text-[#252923] hover:bg-[#F5F4EF] dark:text-[#F5F4EF] dark:hover:bg-[#2A352E]'
              }`}
            >
              <Scan className="h-3.5 w-3.5 text-[#414845] dark:text-[#A5B9A5]" />
              {lang === 'kn' ? 'ಫೋಕಸ್ ಮೋಡ್' : 'Focus Mode'}
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export const FamilyTreeCanvas: React.FC<FamilyTreeCanvasProps> = (props) => {
  if (props.viewMode === 'radial') {
    return (
      <RadialFanChart
        members={props.members}
        relationships={props.relationships}
        selfMemberId={props.selfMemberId}
        selectedMemberId={props.selectedMemberId}
        highlightedIds={props.highlightedIds}
        focusMemberId={props.focusMemberId}
        focusMode={props.focusMode}
        lang={props.lang}
        onSelectMember={props.onSelectMember}
        onQuickAddRelative={props.onQuickAddRelative}
        onToggleFocusMode={props.onToggleFocusMode}
        onExportPng={props.onExportPng}
        onExportPdf={props.onExportPdf}
        flowContainerRef={props.flowContainerRef}
      />
    );
  }
  return (
    <ReactFlowProvider>
      <InnerTree {...props} />
    </ReactFlowProvider>
  );
};
