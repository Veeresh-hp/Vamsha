import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileDown,
  Maximize2,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Scan,
} from 'lucide-react';
import type { FamilyMember, Language, Relationship } from '../../shared/types';
import type { RelativeKind } from './FamilyTreeCanvas';

interface RadialFanChartProps {
  members: FamilyMember[];
  relationships: Relationship[];
  selfMemberId?: string | null;
  selectedMemberId?: string | null;
  highlightedIds?: string[];
  focusMemberId?: string | null;
  focusMode?: boolean;
  lang: Language;
  onSelectMember: (member: FamilyMember) => void;
  onQuickAddRelative?: (member: FamilyMember, kind: RelativeKind) => void;
  onToggleFocusMode?: () => void;
  onExportPng?: () => void;
  onExportPdf?: () => void;
  flowContainerRef?: React.RefObject<HTMLDivElement | null>;
}

interface FanWedge {
  key: string;
  member?: FamilyMember;
  childTarget?: FamilyMember; // Who this missing ancestor/relative connects to
  addKind?: RelativeKind;
  isExpandStub?: boolean;
  expandTarget?: FamilyMember;
  rInner: number;
  rOuter: number;
  startDeg: number;
  endDeg: number;
  rimColor?: string;
  side: 'top' | 'bottom';
  ring: number;
}

const CX = 500;
const CY = 440;
const CENTER_R = 104;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeRingSector(cx: number, cy: number, rInner: number, rOuter: number, startDeg: number, endDeg: number): string {
  const outerStart = polarToCartesian(cx, cy, rOuter, startDeg);
  const outerEnd = polarToCartesian(cx, cy, rOuter, endDeg);
  const innerEnd = polarToCartesian(cx, cy, rInner, endDeg);
  const innerStart = polarToCartesian(cx, cy, rInner, startDeg);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function describeOuterArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const p1 = polarToCartesian(cx, cy, r, startDeg);
  const p2 = polarToCartesian(cx, cy, r, endDeg);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

function formatLifeSpan(m?: FamilyMember): string {
  if (!m) return '';
  const bMatch = m.dateOfBirth?.match(/^(\d{4})/);
  const dMatch = m.dateOfDeath?.match(/^(\d{4})/);
  const by = bMatch ? Number(bMatch[1]) : null;
  const dy = dMatch ? Number(dMatch[1]) : null;
  if (by && dy) {
    return `${by} - ${dy} | ${Math.max(0, dy - by)}`;
  }
  if (by && m.isLiving) {
    const age = Math.max(0, new Date().getFullYear() - by);
    return `${by} | ${age}`;
  }
  if (by) return String(by);
  return m.currentLocation || m.nativePlace || '';
}

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(4, maxChars - 1))}…`;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export const RadialFanChart: React.FC<RadialFanChartProps> = ({
  members,
  relationships,
  selfMemberId,
  selectedMemberId,
  highlightedIds = [],
  focusMemberId,
  focusMode = false,
  lang,
  onSelectMember,
  onQuickAddRelative,
  onToggleFocusMode,
  onExportPng,
  onExportPdf,
  flowContainerRef,
}) => {
  const uid = useId().replace(/:/g, '');
  const [rootMemberId, setRootMemberId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.92);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  // Keep focal root synced to self or focusMemberId initially
  useEffect(() => {
    if (focusMemberId && memberById.has(focusMemberId)) {
      setRootMemberId(focusMemberId);
    } else if (!rootMemberId || !memberById.has(rootMemberId)) {
      const initial =
        (selfMemberId && memberById.has(selfMemberId) ? selfMemberId : null) ||
        (selectedMemberId && memberById.has(selectedMemberId) ? selectedMemberId : null) ||
        members[0]?.id ||
        null;
      setRootMemberId(initial);
    }
  }, [focusMemberId, memberById, selfMemberId, selectedMemberId, members, rootMemberId]);

  const rootMember = rootMemberId ? memberById.get(rootMemberId) : members[0];

  const { parentsMap, childrenMap, spousesMap } = useMemo(() => {
    const pMap = new Map<string, FamilyMember[]>();
    const cMap = new Map<string, FamilyMember[]>();
    const sMap = new Map<string, FamilyMember[]>();

    for (const r of relationships) {
      const a = memberById.get(r.memberAId);
      const b = memberById.get(r.memberBId);
      if (!a || !b) continue;
      if (r.type === 'parent_child') {
        const ps = pMap.get(b.id) || [];
        if (!ps.some((x) => x.id === a.id)) ps.push(a);
        pMap.set(b.id, ps);

        const ch = cMap.get(a.id) || [];
        if (!ch.some((x) => x.id === b.id)) ch.push(b);
        cMap.set(a.id, ch);
      } else if (r.type === 'spouse') {
        const s1 = sMap.get(a.id) || [];
        if (!s1.some((x) => x.id === b.id)) s1.push(b);
        sMap.set(a.id, s1);

        const s2 = sMap.get(b.id) || [];
        if (!s2.some((x) => x.id === a.id)) s2.push(a);
        sMap.set(b.id, s2);
      }
    }
    return { parentsMap: pMap, childrenMap: cMap, spousesMap: sMap };
  }, [memberById, relationships]);

  const getFatherAndMother = useCallback(
    (person?: FamilyMember): { father?: FamilyMember; mother?: FamilyMember } => {
      if (!person) return {};
      const ps = parentsMap.get(person.id) || [];
      let father = ps.find((p) => p.gender === 'male');
      let mother = ps.find((p) => p.gender === 'female');
      for (const p of ps) {
        if (p.id !== father?.id && p.id !== mother?.id) {
          if (!father) father = p;
          else if (!mother) mother = p;
        }
      }
      return { father, mother };
    },
    [parentsMap]
  );

  // Build pedigree ancestor wedges (top semi-circle -185° to +5°) and spouse/children arcs (bottom arc 24° to 156°)
  const { wedges, hasRing3 } = useMemo(() => {
    const list: FanWedge[] = [];
    if (!rootMember) return { wedges: list, hasRing3: false };

    const TOP_RING_RADII = [
      { rInner: 112, rOuter: 200 }, // Ring 1: Parents
      { rInner: 204, rOuter: 288 }, // Ring 2: Grandparents
      { rInner: 292, rOuter: 374 }, // Ring 3: Great-Grandparents
    ];

    let foundRing3 = false;

    const addPedigreeLevel = (
      person: FamilyMember | undefined,
      childRef: FamilyMember | undefined,
      ring: number,
      startDeg: number,
      endDeg: number,
      sideHint: 'paternal' | 'maternal'
    ) => {
      if (ring > 3 || !childRef) return;
      const radii = TOP_RING_RADII[ring - 1];
      const rimColor = sideHint === 'paternal' ? '#81E3CC' : '#FFD19A';

      list.push({
        key: `anc-${ring}-${startDeg}-${endDeg}-${person?.id || 'empty'}`,
        member: person,
        childTarget: person ? undefined : childRef,
        addKind: person ? undefined : 'parents',
        rInner: radii.rInner,
        rOuter: radii.rOuter,
        startDeg,
        endDeg,
        rimColor,
        side: 'top',
        ring,
      });

      if (ring === 3) {
        if (person) {
          foundRing3 = true;
          const { father: gf, mother: gm } = getFatherAndMother(person);
          if (gf || gm) {
            const mid = (startDeg + endDeg) / 2;
            if (gf) {
              list.push({
                key: `stub-${gf.id}`,
                isExpandStub: true,
                expandTarget: person,
                rInner: 378,
                rOuter: 422,
                startDeg,
                endDeg: mid,
                rimColor: '#7BE3E0',
                side: 'top',
                ring: 4,
              });
            }
            if (gm) {
              list.push({
                key: `stub-${gm.id}`,
                isExpandStub: true,
                expandTarget: person,
                rInner: 378,
                rOuter: 422,
                startDeg: mid,
                endDeg,
                rimColor: '#7BE3E0',
                side: 'top',
                ring: 4,
              });
            }
          }
        }
        return;
      }

      if (person) {
        const { father, mother } = getFatherAndMother(person);
        const mid = (startDeg + endDeg) / 2;
        if (ring === 1) {
          addPedigreeLevel(father, person, 2, startDeg, mid, sideHint);
          addPedigreeLevel(mother, person, 2, mid, endDeg, sideHint);
        } else if (ring === 2 && (father || mother)) {
          addPedigreeLevel(father, person, 3, startDeg, mid, sideHint);
          addPedigreeLevel(mother, person, 3, mid, endDeg, sideHint);
        }
      }
    };

    const { father, mother } = getFatherAndMother(rootMember);
    addPedigreeLevel(father, rootMember, 1, -182, -90, 'paternal');
    addPedigreeLevel(mother, rootMember, 1, -90, 2, 'maternal');

    // Bottom Arc: Spouse(s) in Ring 1, Children in Ring 2
    const spouses = spousesMap.get(rootMember.id) || [];
    const children = childrenMap.get(rootMember.id) || [];
    const BOT_START = 24;
    const BOT_END = 156;

    if (spouses.length > 0) {
      const span = (BOT_END - BOT_START) / spouses.length;
      spouses.forEach((sp, idx) => {
        list.push({
          key: `sp-${sp.id}`,
          member: sp,
          rInner: 112,
          rOuter: 198,
          startDeg: BOT_START + idx * span,
          endDeg: BOT_START + (idx + 1) * span,
          rimColor: '#D4B2FA',
          side: 'bottom',
          ring: 1,
        });
      });
    } else {
      list.push({
        key: `sp-empty-${rootMember.id}`,
        childTarget: rootMember,
        addKind: 'partner',
        rInner: 112,
        rOuter: 198,
        startDeg: BOT_START,
        endDeg: BOT_END,
        rimColor: '#D4B2FA',
        side: 'bottom',
        ring: 1,
      });
    }

    if (children.length > 0) {
      const span = (BOT_END - BOT_START) / children.length;
      children.forEach((ch, idx) => {
        list.push({
          key: `ch-${ch.id}`,
          member: ch,
          rInner: 202,
          rOuter: 288,
          startDeg: BOT_START + idx * span,
          endDeg: BOT_START + (idx + 1) * span,
          rimColor: '#B8A2F8',
          side: 'bottom',
          ring: 2,
        });
      });
    } else {
      list.push({
        key: `ch-empty-${rootMember.id}`,
        childTarget: rootMember,
        addKind: 'child',
        rInner: 202,
        rOuter: 288,
        startDeg: BOT_START,
        endDeg: BOT_END,
        rimColor: '#B8A2F8',
        side: 'bottom',
        ring: 2,
      });
    }

    return { wedges: list, hasRing3: foundRing3 };
  }, [rootMember, getFatherAndMother, spousesMap, childrenMap]);

  const highlightSet = useMemo(() => new Set(highlightedIds), [highlightedIds]);

  const resetView = useCallback(() => {
    setZoom(hasRing3 ? 0.8 : 0.94);
    setPan({ x: 0, y: hasRing3 ? 28 : 10 });
  }, [hasRing3]);

  useEffect(() => {
    resetView();
  }, [rootMember?.id, hasRing3, resetView]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setZoom((z) => Math.min(2, Math.max(0.45, Number((z + delta).toFixed(2)))));
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-fan-interactive="true"]')) return;
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy });
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const zoomPercent = Math.round(zoom * 100);

  if (!rootMember) return null;

  return (
    <div
      ref={flowContainerRef}
      onWheel={handleWheel}
      className="relative h-full w-full overflow-hidden bg-[#DCE3EE] dark:bg-[#141B24] select-none"
    >
      {/* Interactive SVG Heritage Wheel */}
      <svg
        viewBox="0 0 1000 840"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`h-full w-full ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        <defs>
          <clipPath id={`clip-center-${uid}`}>
            <circle cx={CX} cy={CY - 18} r={34} />
          </clipPath>
          {wedges.map(
            (w) =>
              w.member && (
                <clipPath key={`clip-${w.key}`} id={`clip-wedge-${uid}-${w.key}`}>
                  <circle cx={0} cy={0} r={14} />
                </clipPath>
              )
          )}
        </defs>

        <g transform={`translate(${500 + pan.x}, ${420 + pan.y}) scale(${zoom}) translate(-500, -420)`}>
          {/* Wedges */}
          {wedges.map((w) => {
            const d = describeRingSector(CX, CY, w.rInner, w.rOuter, w.startDeg, w.endDeg);
            const midDeg = (w.startDeg + w.endDeg) / 2;
            const midR = (w.rInner + w.rOuter) / 2;
            const midPt = polarToCartesian(CX, CY, midR, midDeg);
            const spanDeg = Math.abs(w.endDeg - w.startDeg);

            const isSelected = Boolean(w.member && selectedMemberId === w.member.id);
            const isHighlighted = Boolean(w.member && highlightSet.has(w.member.id));

            // Keep text tangential and always upright
            const textRotateDeg = w.side === 'top' ? midDeg + 90 : midDeg - 90;

            const fillColor = isSelected
              ? '#3D4F65'
              : isHighlighted
                ? '#455A6B'
                : w.member
                  ? '#516379'
                  : '#4A5B70';

            const strokeColor = isSelected
              ? '#FFFFFF'
              : isHighlighted
                ? '#C4A46A'
                : '#E4EAF2';

            const rimStroke = isHighlighted ? '#C4A46A' : w.rimColor;

            // Compute horizontal label width available inside wedge arc
            const arcPx = (midR * spanDeg * Math.PI) / 180;
            const showSideBySide = arcPx >= 115 && w.member;
            const maxChars = Math.max(8, Math.floor((showSideBySide ? arcPx - 46 : arcPx - 12) / 6.5));

            return (
              <g
                key={w.key}
                data-fan-interactive="true"
                onClick={(e) => {
                  e.stopPropagation();
                  if (w.isExpandStub && w.expandTarget) {
                    setRootMemberId(w.expandTarget.id);
                    onSelectMember(w.expandTarget);
                  } else if (w.member) {
                    onSelectMember(w.member);
                  } else if (w.childTarget && w.addKind && onQuickAddRelative) {
                    onQuickAddRelative(w.childTarget, w.addKind);
                  }
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (w.member) {
                    setRootMemberId(w.member.id);
                    onSelectMember(w.member);
                  }
                }}
                className="cursor-pointer group"
              >
                <path
                  d={d}
                  fill={fillColor}
                  stroke={strokeColor}
                  strokeWidth={isSelected ? 2.4 : 1.4}
                  className="transition-colors duration-150 group-hover:fill-[#5E728A]"
                />

                {/* Accent Outer Arc Highlight matching screenshot */}
                {rimStroke && (
                  <path
                    d={describeOuterArc(CX, CY, w.rOuter - 1.5, w.startDeg, w.endDeg)}
                    fill="none"
                    stroke={rimStroke}
                    strokeWidth={3}
                    strokeOpacity={0.92}
                  />
                )}

                {w.isExpandStub ? (
                  <g transform={`translate(${midPt.x}, ${midPt.y}) rotate(${textRotateDeg})`}>
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#FFFFFF"
                      fontSize="12"
                      fontWeight="600"
                    >
                      ▲
                    </text>
                  </g>
                ) : w.member ? (
                  <g transform={`translate(${midPt.x}, ${midPt.y}) rotate(${textRotateDeg})`}>
                    {showSideBySide ? (
                      <>
                        {/* Circular Portrait at left inside tangential wedge */}
                        <g transform={`translate(${-Math.min(72, arcPx / 2 - 24)}, 0)`}>
                          <circle cx={0} cy={0} r={15.5} fill="#DCE3EE" stroke="#FFFFFF" strokeWidth={1.6} />
                          {w.member.photoUrl ? (
                            <image
                              href={w.member.photoUrl}
                              x={-14}
                              y={-14}
                              width={28}
                              height={28}
                              preserveAspectRatio="xMidYMid slice"
                              clipPath={`url(#clip-wedge-${uid}-${w.key})`}
                            />
                          ) : (
                            <text
                              x={0}
                              y={1}
                              textAnchor="middle"
                              dominantBaseline="central"
                              fill="#193D32"
                              fontSize="10"
                              fontWeight="700"
                            >
                              {getInitials(w.member.fullName)}
                            </text>
                          )}
                        </g>

                        {/* Name + Lifespan / Age */}
                        <g transform="translate(14, -4)">
                          <text
                            textAnchor="middle"
                            fill="#FFFFFF"
                            fontSize="12"
                            fontWeight="600"
                            style={{ fontFamily: 'Commissioner, Noto Sans Kannada, sans-serif' }}
                          >
                            {truncateLabel(w.member.fullName, maxChars)}
                          </text>
                          <text
                            y={15}
                            textAnchor="middle"
                            fill="#DDE5F0"
                            fontSize="10.5"
                            style={{ fontFamily: 'Commissioner, sans-serif' }}
                          >
                            {truncateLabel(formatLifeSpan(w.member), maxChars + 2)}
                          </text>
                        </g>
                      </>
                    ) : (
                      /* Narrow wedge (Ring 3 great-grandparents): compact centered stack */
                      <g transform="translate(0, -10)">
                        <text
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="10.5"
                          fontWeight="600"
                          style={{ fontFamily: 'Commissioner, Noto Sans Kannada, sans-serif' }}
                        >
                          {truncateLabel(w.member.fullName, maxChars)}
                        </text>
                        <text y={13} textAnchor="middle" fill="#DDE5F0" fontSize="9.5">
                          {truncateLabel(formatLifeSpan(w.member), maxChars)}
                        </text>
                      </g>
                    )}
                  </g>
                ) : (
                  /* Empty slot -> Clickable "+" to add parent / spouse / child */
                  <g transform={`translate(${midPt.x}, ${midPt.y})`}>
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#FFFFFF"
                      fontSize="18"
                      fontWeight="400"
                      opacity={0.9}
                    >
                      +
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Center Focal Person Circle */}
          <g
            data-fan-interactive="true"
            onClick={() => onSelectMember(rootMember)}
            className="cursor-pointer group"
          >
            <circle
              cx={CX}
              cy={CY}
              r={CENTER_R}
              fill={selectedMemberId === rootMember.id ? '#44576E' : '#516379'}
              stroke={highlightSet.has(rootMember.id) ? '#C4A46A' : '#FFFFFF'}
              strokeWidth={2.2}
              className="transition-colors duration-150 group-hover:fill-[#5E728A]"
            />

            {/* Large Centered Portrait */}
            <circle cx={CX} cy={CY - 18} r={36} fill="#DCE3EE" stroke="#FFFFFF" strokeWidth={2} />
            {rootMember.photoUrl ? (
              <image
                href={rootMember.photoUrl}
                x={CX - 34}
                y={CY - 52}
                width={68}
                height={68}
                preserveAspectRatio="xMidYMid slice"
                clipPath={`url(#clip-center-${uid})`}
              />
            ) : (
              <text
                x={CX}
                y={CY - 16}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#193D32"
                fontSize="20"
                fontWeight="700"
              >
                {getInitials(rootMember.fullName)}
              </text>
            )}

            {/* Center Name & Years | Age */}
            <text
              x={CX}
              y={CY + 36}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="13.5"
              fontWeight="600"
              style={{ fontFamily: 'Commissioner, Noto Sans Kannada, sans-serif' }}
            >
              {truncateLabel(rootMember.fullName, 22)}
            </text>
            <text
              x={CX}
              y={CY + 53}
              textAnchor="middle"
              fill="#DDE5F0"
              fontSize="11"
            >
              {formatLifeSpan(rootMember) || (rootMember.id === selfMemberId ? 'You' : '')}
            </text>
          </g>
        </g>
      </svg>

      {/* Top-Left Clean Focal Hint / Re-center Chip */}
      <div className="no-print absolute top-4 left-5 z-10 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-white/85 px-3 py-1 text-[11px] font-medium text-[#252923] shadow-xs backdrop-blur-xs dark:bg-[#1E2722]/90 dark:text-[#E2F6E1]">
          {lang === 'kn'
            ? `ಕೇಂದ್ರ: ${rootMember.fullName} (ಬದಲಾಯಿಸಲು ಡಬಲ್-ಕ್ಲಿಕ್ ಮಾಡಿ)`
            : `Centered: ${rootMember.fullName} • Double-click any wedge to focus`}
        </span>
        {selfMemberId && rootMember.id !== selfMemberId && (
          <button
            type="button"
            onClick={() => {
              const selfM = memberById.get(selfMemberId);
              setRootMemberId(selfMemberId);
              if (selfM) onSelectMember(selfM);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#193D32] px-3 py-1 text-[11px] font-semibold text-white shadow-xs hover:bg-[#12362C] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            {lang === 'kn' ? 'ನನ್ನ ಕಡೆ ಮರುಹೊಂದಿಸಿ' : 'Center on You'}
          </button>
        )}
      </div>

      {/* Top-Right Zoom Readout (click for PNG / PDF / Print) */}
      <div className="no-print absolute top-4 right-5 z-20">
        <div className="relative">
          <button
            type="button"
            onClick={() => setExportMenuOpen((o) => !o)}
            title="Zoom level • Click for export options"
            className="font-mono-heritage rounded-full bg-white/75 px-2 py-0.5 text-xs font-medium text-[#252923] hover:bg-white cursor-pointer dark:bg-[#1E2722]/85 dark:text-[#E2F6E1]"
          >
            {zoomPercent}%
          </button>
          {exportMenuOpen && (
            <div className="absolute right-0 top-full z-30 mt-1.5 w-44 rounded-2xl border border-[#C1C8C3]/80 bg-white p-1.5 text-xs shadow-xl dark:border-[#2E3A33] dark:bg-[#171E1A]">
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

      {/* Bottom-Right Radial Fan MiniMap Thumbnail matching screenshot */}
      <div className="no-print pointer-events-none absolute right-4 bottom-4 hidden sm:block overflow-hidden rounded-2xl border border-[#C1C8C3]/80 bg-[#E6ECF4]/95 p-2 shadow-md dark:border-[#2E3A33] dark:bg-[#1B2430]/95">
        <svg viewBox="0 0 1000 840" className="h-24 w-28">
          <g>
            {wedges.map((w) => (
              <path
                key={`mini-${w.key}`}
                d={describeRingSector(CX, CY, w.rInner, w.rOuter, w.startDeg, w.endDeg)}
                fill={w.member ? '#516379' : '#4A5B70'}
                stroke="#E4EAF2"
                strokeWidth={4}
              />
            ))}
            <circle cx={CX} cy={CY} r={CENTER_R} fill="#516379" stroke="#FFFFFF" strokeWidth={5} />
          </g>
        </svg>
      </div>

      {/* Bottom-Center Floating Controls Pill */}
      <div className="no-print absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#C1C8C3]/80 bg-white/95 px-2.5 py-1.5 shadow-lg backdrop-blur-xs dark:border-[#2E3A33] dark:bg-[#1E2722]/95">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.12).toFixed(2))))}
          title="Zoom out"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#414845] hover:bg-[#F5F4EF] hover:text-[#193D32] cursor-pointer dark:text-[#C1C8C3] dark:hover:bg-[#2A352E]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2, Number((z + 0.12).toFixed(2))))}
          title="Zoom in"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#414845] hover:bg-[#F5F4EF] hover:text-[#193D32] cursor-pointer dark:text-[#C1C8C3] dark:hover:bg-[#2A352E]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-4 w-px bg-[#C1C8C3]/60 dark:bg-[#2E3A33]" />

        <button
          type="button"
          onClick={resetView}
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
