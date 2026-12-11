"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent,
} from "react";
import {
  Copy,
  Download,
  FileDown,
  FilePlus2,
  FolderOpen,
  Grid2X2,
  Link2,
  Maximize2,
  Minus,
  Plus,
  Redo2,
  Save,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Switch } from "@/components/ui/switch";

type SystemType =
  | "basic"
  | "disjunction"
  | "conjunction"
  | "simultaneity"
  | "delicacy"
  | "conditional"
  | "recursive";
type EntryRelation = "single" | "or" | "and";
type Operator = "+" | "()" | "^" | "/" | ":";
type FontFamily = "Arial" | "Helvetica" | "Times New Roman" | "Georgia";
type FontStyle = "normal" | "italic";

type Point = { x: number; y: number };
type View = { offset: Point; zoom: number };
type Realization = { id: string; operator: Operator; operand: string };
type LabelStyle = {
  offset?: Point;
  fontSize?: number;
  fontWeight?: 400 | 600 | 700;
  fontStyle?: FontStyle;
};
type Typography = {
  fontFamily: FontFamily;
  fontSize: number;
  fontWeight: 400 | 600 | 700;
  showSystemNames: boolean;
};
type Feature = {
  id: string;
  label: string;
  realizations: Realization[];
  textStyle?: LabelStyle;
};
type SystemNode = {
  id: string;
  name: string;
  type: SystemType;
  position: Point;
  entryConditions: string[];
  entryRelation: EntryRelation;
  features: Feature[];
  entryTextStyles?: LabelStyle[];
  nameTextStyle?: LabelStyle;
  simultaneousGroups?: number;
  conditionalEnabled?: boolean;
  conditionalFromId?: string;
};
type DelicacyConnection = {
  id: string;
  type?: "delicacy";
  fromSystemId: string;
  fromFeatureId: string;
  toSystemId: string;
};
type AnchorRef = {
  systemId: string;
  kind: "condition" | "feature";
  key: string;
};
type LabelRef = {
  systemId: string;
  kind: "condition" | "feature" | "name";
  key: string;
};
type RecursiveConnection = {
  id: string;
  type: "recursive";
  from: AnchorRef;
  to: AnchorRef;
};
type Connection = DelicacyConnection | RecursiveConnection;
type Project = {
  version: 2;
  name: string;
  systems: SystemNode[];
  connections: Connection[];
  typography: Typography;
  view: View;
  modified: string;
};

const ROW_HEIGHT = 44;
const MIN_NODE_HEIGHT = 86;
const NODE_WIDTH = 282;
const STORAGE_KEY = "system-network-editor-project-v2";

const TYPE_META: Array<{
  type: SystemType;
  name: string;
  zh: string;
  description: string;
}> = [
  { type: "basic", name: "Basic System", zh: "基本系统", description: "One entry condition, two or more features" },
  { type: "disjunction", name: "Disjunctive Entry", zh: "析取入口", description: "Either left-hand feature selects the following system" },
  { type: "conjunction", name: "Conjunctive Entry", zh: "合取入口", description: "Both left-hand features select the following system" },
  { type: "simultaneity", name: "Simultaneous Systems", zh: "同时系统", description: "A curly brace groups systems entered together" },
  { type: "delicacy", name: "Delicacy Ordering", zh: "精细化层次", description: "A selected feature opens a finer system" },
  { type: "conditional", name: "Conditional Marking", zh: "条件标记", description: "One selection marks another feature" },
];

const RECURSIVE_TOOL = {
  name: "Recursive Connection",
  zh: "递归连接线",
  description: "Connect any two conditions or features",
};

const DEFAULT_PROJECT: Project = {
  version: 2,
  name: "Untitled Network",
  systems: [
    {
      id: "welcome-system",
      name: "SYSTEM",
      type: "basic",
      position: { x: 150, y: 140 },
      entryConditions: ["a"],
      entryRelation: "single",
      entryTextStyles: [{}],
      features: [
        { id: "welcome-x", label: "x", realizations: [] },
        { id: "welcome-y", label: "y", realizations: [] },
      ],
    },
  ],
  connections: [],
  typography: {
    fontFamily: "Arial",
    fontSize: 16,
    fontWeight: 400,
    showSystemNames: false,
  },
  view: { offset: { x: 90, y: 60 }, zoom: 1 },
  modified: "2026-08-28T00:00:00.000Z",
};

const cloneProject = (project: Project): Project =>
  JSON.parse(JSON.stringify(project)) as Project;

const makeId = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 9)}`;

function nodeHeight(system: SystemNode) {
  return Math.max(MIN_NODE_HEIGHT, system.features.length * ROW_HEIGHT + 18);
}

function labelOffset(style?: LabelStyle): Point {
  return style?.offset ?? { x: 0, y: 0 };
}

function labelSvgStyle(typography: Typography, style?: LabelStyle) {
  return {
    fontFamily: typography.fontFamily,
    fontSize: style?.fontSize ?? typography.fontSize,
    fontWeight: style?.fontWeight ?? typography.fontWeight,
    fontStyle: style?.fontStyle ?? "normal",
  };
}

function shallowBracePath(x: number, top: number, bottom: number, direction: 1 | -1) {
  const middle = (top + bottom) / 2;
  const shoulder = 9 * direction;
  const depth = 18 * direction;
  const endCurve = Math.min(12, Math.max(7, (bottom - top) * 0.12));
  const waist = Math.min(10, Math.max(6, (bottom - top) * 0.1));
  return [
    `M ${x} ${top}`,
    `C ${x + shoulder} ${top} ${x + shoulder} ${top + endCurve * 0.45} ${x + shoulder} ${top + endCurve}`,
    `L ${x + shoulder} ${middle - waist}`,
    `C ${x + shoulder} ${middle - waist * 0.42} ${x + depth} ${middle - waist * 0.42} ${x + depth} ${middle}`,
    `C ${x + depth} ${middle + waist * 0.42} ${x + shoulder} ${middle + waist * 0.42} ${x + shoulder} ${middle + waist}`,
    `L ${x + shoulder} ${bottom - endCurve}`,
    `C ${x + shoulder} ${bottom - endCurve * 0.45} ${x + shoulder} ${bottom} ${x} ${bottom}`,
  ].join(" ");
}

function makeSystem(type: SystemType, position: Point): SystemNode {
  const first = makeId("feature");
  const second = makeId("feature");
  const base: SystemNode = {
    id: makeId("system"),
    name: TYPE_META.find((item) => item.type === type)?.name.toUpperCase() ?? "SYSTEM",
    type,
    position,
    entryConditions: ["a"],
    entryRelation: "single",
    entryTextStyles: [{}],
    features: [
      { id: first, label: "x", realizations: [] },
      { id: second, label: "y", realizations: [] },
    ],
  };

  if (type === "disjunction") {
    base.entryConditions = ["x", "y"];
    base.entryRelation = "or";
    base.entryTextStyles = [{}, {}];
    base.features[0].label = "x′";
    base.features[1].label = "y′";
  }
  if (type === "conjunction") {
    base.entryConditions = ["x", "y"];
    base.entryRelation = "and";
    base.entryTextStyles = [{}, {}];
    base.features[0].label = "x′";
    base.features[1].label = "y′";
  }
  if (type === "simultaneity") {
    base.features = [
      { id: first, label: "x", realizations: [] },
      { id: second, label: "y", realizations: [] },
      { id: makeId("feature"), label: "m", realizations: [] },
      { id: makeId("feature"), label: "n", realizations: [] },
    ];
    base.simultaneousGroups = 2;
  }
  if (type === "conditional") {
    base.conditionalEnabled = true;
    base.conditionalFromId = first;
  }
  return base;
}

function projectBounds(project: Project) {
  if (!project.systems.length) return { x: 0, y: 0, width: 800, height: 540 };
  const systemOffsets = (system: SystemNode) => [
    ...system.features.map((feature) => labelOffset(feature.textStyle)),
    ...(system.entryTextStyles ?? []).map((style) => labelOffset(style)),
    labelOffset(system.nameTextStyle),
  ];
  const minX = Math.min(...project.systems.map((item) => (
    item.position.x - 90 + Math.min(0, ...systemOffsets(item).map((offset) => offset.x))
  )));
  const minY = Math.min(...project.systems.map((item) => (
    item.position.y - 90 + Math.min(0, ...systemOffsets(item).map((offset) => offset.y))
  )));
  const maxX = Math.max(...project.systems.map((item) => (
    item.position.x + NODE_WIDTH + 100 + Math.max(0, ...systemOffsets(item).map((offset) => offset.x))
  )));
  const maxY = Math.max(
    ...project.systems.map((item) => (
      item.position.y + nodeHeight(item) + 110 + Math.max(0, ...systemOffsets(item).map((offset) => offset.y))
    )),
  );
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function featureY(system: SystemNode, featureId: string) {
  const index = Math.max(0, system.features.findIndex((item) => item.id === featureId));
  return system.position.y + 9 + (index + 0.5) * ROW_HEIGHT;
}

function conditionY(system: SystemNode, conditionIndex: number) {
  const centreY = system.position.y + nodeHeight(system) / 2;
  if (system.entryConditions.length <= 1) return centreY;
  const gap = 24;
  return centreY - ((system.entryConditions.length - 1) * gap) / 2 + conditionIndex * gap;
}

function anchorPoint(project: Project, anchor: AnchorRef): Point | null {
  const system = project.systems.find((item) => item.id === anchor.systemId);
  if (!system) return null;
  if (anchor.kind === "condition") {
    return { x: system.position.x - 12, y: conditionY(system, Number(anchor.key)) };
  }
  return { x: system.position.x + 232, y: featureY(system, anchor.key) };
}

function connectionTouchesSystem(connection: Connection, systemId: string) {
  return connection.type === "recursive"
    ? connection.from.systemId === systemId || connection.to.systemId === systemId
    : connection.fromSystemId === systemId || connection.toSystemId === systemId;
}

function connectionTouchesFeature(connection: Connection, featureId: string) {
  return connection.type === "recursive"
    ? (connection.from.kind === "feature" && connection.from.key === featureId)
      || (connection.to.kind === "feature" && connection.to.key === featureId)
    : connection.fromFeatureId === featureId;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function safeFilename(name: string) {
  return name.trim().replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "") || "system-network";
}

function normalizeProject(raw: Project): Project {
  const project = {
    ...cloneProject(DEFAULT_PROJECT),
    ...cloneProject(raw),
    typography: {
      ...DEFAULT_PROJECT.typography,
      ...(raw.typography ?? {}),
    },
    version: 2 as const,
  };
  project.systems = project.systems.map((system) => ({
    ...system,
    type: system.type === "recursive" ? "basic" : system.type,
    entryTextStyles: system.entryConditions.map((_, index) => system.entryTextStyles?.[index] ?? {}),
    features: system.features.map((feature) => ({ ...feature, textStyle: feature.textStyle ?? {} })),
    conditionalEnabled: system.type === "conditional" ? system.conditionalEnabled !== false : system.conditionalEnabled,
  }));
  return project;
}

function ensureLabelStyle(system: SystemNode, label: LabelRef): LabelStyle {
  if (label.kind === "feature") {
    const feature = system.features.find((item) => item.id === label.key);
    if (!feature) return {};
    feature.textStyle ??= {};
    return feature.textStyle;
  }
  if (label.kind === "condition") {
    const index = Number(label.key);
    system.entryTextStyles ??= [];
    system.entryTextStyles[index] ??= {};
    return system.entryTextStyles[index];
  }
  system.nameTextStyle ??= {};
  return system.nameTextStyle;
}

function TemplatePreview({ type }: { type: SystemType }) {
  const isEntryStructure = type === "disjunction" || type === "conjunction";
  const isSimultaneous = type === "simultaneity";
  return (
    <svg viewBox="0 0 150 54" role="img" aria-label={`${type} preview`}>
      <defs>
        <marker id={`preview-arrow-${type}`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0 0 L6 3 L0 6 Z" fill="currentColor" />
        </marker>
      </defs>
      {isEntryStructure ? (
        <>
          <text x="4" y="18" className="template-preview-label">x</text>
          <text x="4" y="39" className="template-preview-label">y</text>
          {type === "disjunction" ? (
            <path d="M22 8 L31 8 L31 46 L22 46" className="template-preview-accent template-preview-square" />
          ) : (
            <path d={shallowBracePath(22, 6, 48, 1)} className="template-preview-accent" />
          )}
          <path d="M42 27 L65 27" className="template-preview-line" markerEnd={`url(#preview-arrow-${type})`} />
          <path d="M82 8 L73 8 L73 46 L82 46" className="template-preview-line template-preview-square" />
          <text x="89" y="18" className="template-preview-label">x′</text>
          <text x="89" y="40" className="template-preview-label">y′</text>
        </>
      ) : isSimultaneous ? (
        <>
          <text x="4" y="29" className="template-preview-label">a</text>
          <path d="M22 27 L43 27" className="template-preview-line" markerEnd={`url(#preview-arrow-${type})`} />
          <path d={shallowBracePath(63, 4, 50, -1)} className="template-preview-accent" />
          <path d="M81 4 L72 4 L72 24 L81 24 M81 30 L72 30 L72 50 L81 50" className="template-preview-line template-preview-square" />
          <text x="88" y="13" className="template-preview-label">x</text>
          <text x="88" y="23" className="template-preview-label">y</text>
          <text x="88" y="39" className="template-preview-label">m</text>
          <text x="88" y="50" className="template-preview-label">n</text>
        </>
      ) : (
        <>
          <text x="5" y="29" className="template-preview-label">a</text>
          <path d="M29 27 L52 27" className="template-preview-line" markerEnd={`url(#preview-arrow-${type})`} />
          <path d="M69 8 L60 8 L60 46 L69 46" className="template-preview-line template-preview-square" />
          <text x="77" y="19" className="template-preview-label">x</text>
          <text x="77" y="41" className="template-preview-label">y</text>
          {type === "conditional" && (
            <path d="M84 24 L98 38" className="template-preview-accent" markerEnd={`url(#preview-arrow-${type})`} />
          )}
          {type === "delicacy" && <path d="M103 16 C119 16 122 33 140 33" className="template-preview-accent" />}
        </>
      )}
    </svg>
  );
}

function EntryLabel({
  system,
  typography,
  selectedLabel,
  recursiveToolActive,
  recursiveStart,
  onRecursiveAnchor,
  onLabelSelect,
  onLabelDragStart,
}: {
  system: SystemNode;
  typography: Typography;
  selectedLabel: LabelRef | null;
  recursiveToolActive: boolean;
  recursiveStart: AnchorRef | null;
  onRecursiveAnchor: (anchor: AnchorRef) => void;
  onLabelSelect: (label: LabelRef) => void;
  onLabelDragStart: (event: ReactPointerEvent<SVGTextElement>, label: LabelRef) => void;
}) {
  const conditions = system.entryRelation === "single" ? [system.entryConditions[0] || "a"] : system.entryConditions;
  const entryStructure = system.type === "disjunction" || system.type === "conjunction";
  return (
    <g>
      {conditions.map((condition, index) => {
        const anchor: AnchorRef = { systemId: system.id, kind: "condition", key: String(index) };
        const label: LabelRef = { ...anchor };
        const localStyle = system.entryTextStyles?.[index];
        const offset = labelOffset(localStyle);
        const isStart = recursiveStart?.systemId === anchor.systemId && recursiveStart.kind === anchor.kind && recursiveStart.key === anchor.key;
        const isSelected = selectedLabel?.systemId === label.systemId && selectedLabel.kind === label.kind && selectedLabel.key === label.key;
        return (
        <g key={`${system.id}-entry-${index}`}>
          {isSelected && (
            <rect
              x={(entryStructure ? system.position.x + 24 : system.position.x + 40) + offset.x - 58}
              y={conditionY(system, index) + offset.y - 13}
              width="62"
              height="26"
              rx="3"
              className="text-selection-outline"
            />
          )}
          <text
            x={(entryStructure ? system.position.x + 24 : system.position.x + 40) + offset.x}
            y={conditionY(system, index) + offset.y}
            className="network-label movable-label"
            dominantBaseline="middle"
            textAnchor="end"
            style={labelSvgStyle(typography, localStyle)}
            data-text-label="true"
            onClick={(event) => {
              event.stopPropagation();
              onLabelSelect(label);
            }}
            onPointerDown={(event) => onLabelDragStart(event, label)}
          >
            {condition || String.fromCharCode(97 + index)}
          </text>
          {recursiveToolActive && (
            <circle
              cx={system.position.x - 12}
              cy={conditionY(system, index)}
              r="6"
              className={`recursive-anchor ${isStart ? "is-start" : ""}`}
              data-recursive-anchor="true"
              onPointerDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
              onClick={(event) => {
                event.stopPropagation();
                onRecursiveAnchor(anchor);
              }}
            />
          )}
        </g>
      );})}
    </g>
  );
}

type SystemSvgProps = {
  system: SystemNode;
  typography: Typography;
  selected: boolean;
  selectedFeatureId: string | null;
  selectedLabel: LabelRef | null;
  onSelect: (systemId: string) => void;
  onFeatureSelect: (systemId: string, featureId: string) => void;
  onDragStart: (event: ReactPointerEvent<SVGGElement>, system: SystemNode) => void;
  onConnectStart: (event: ReactPointerEvent<SVGCircleElement>, system: SystemNode, feature: Feature, start: Point) => void;
  onEditFeature: (systemId: string, featureId: string, label: string) => void;
  onLabelSelect: (label: LabelRef) => void;
  onLabelDragStart: (event: ReactPointerEvent<SVGTextElement>, label: LabelRef) => void;
  recursiveToolActive: boolean;
  recursiveStart: AnchorRef | null;
  onRecursiveAnchor: (anchor: AnchorRef) => void;
};

function SystemSvg({
  system,
  typography,
  selected,
  selectedFeatureId,
  selectedLabel,
  onSelect,
  onFeatureSelect,
  onDragStart,
  onConnectStart,
  onEditFeature,
  onLabelSelect,
  onLabelDragStart,
  recursiveToolActive,
  recursiveStart,
  onRecursiveAnchor,
}: SystemSvgProps) {
  const { x, y } = system.position;
  const height = nodeHeight(system);
  const centreY = y + height / 2;
  const arrowStart = x + 54;
  const bracketX = x + 112;
  const featureStart = system.type === "simultaneity" ? bracketX + 58 : bracketX + 20;
  const featureEnd = x + 226;
  const isEntryStructure = system.type === "disjunction" || system.type === "conjunction";
  const nameOffset = labelOffset(system.nameTextStyle);
  const nameLabel: LabelRef = { systemId: system.id, kind: "name", key: "name" };
  const nameSelected = selectedLabel?.systemId === system.id && selectedLabel.kind === "name";

  return (
    <g
      className={`network-system ${selected ? "is-selected" : ""}`}
      data-system-node="true"
      data-system-id={system.id}
      onPointerDown={(event) => onDragStart(event, system)}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(system.id);
      }}
    >
      <rect
        x={x - 16}
        y={y - 31}
        width={NODE_WIDTH}
        height={height + 50}
        rx="12"
        className="system-hit-area"
      />
      {selected && (
        <rect
          x={x - 16}
          y={y - 31}
          width={NODE_WIDTH}
          height={height + 50}
          rx="12"
          className="selection-outline"
        />
      )}
      {typography.showSystemNames && (
        <>
          {nameSelected && (
            <rect x={x - 7 + nameOffset.x} y={y - 26 + nameOffset.y} width="112" height="19" rx="3" className="text-selection-outline" />
          )}
          <text
            x={x - 2 + nameOffset.x}
            y={y - 13 + nameOffset.y}
            className="system-name-label movable-label"
            style={{
              fontFamily: typography.fontFamily,
              fontSize: system.nameTextStyle?.fontSize ?? Math.max(9, typography.fontSize - 6),
              fontWeight: system.nameTextStyle?.fontWeight ?? 600,
              fontStyle: system.nameTextStyle?.fontStyle ?? "normal",
            }}
            data-text-label="true"
            onClick={(event) => {
              event.stopPropagation();
              onLabelSelect(nameLabel);
            }}
            onPointerDown={(event) => onLabelDragStart(event, nameLabel)}
          >
            {system.name || "SYSTEM"}
          </text>
        </>
      )}
      <EntryLabel
        system={system}
        typography={typography}
        selectedLabel={selectedLabel}
        recursiveToolActive={recursiveToolActive}
        recursiveStart={recursiveStart}
        onRecursiveAnchor={onRecursiveAnchor}
        onLabelSelect={onLabelSelect}
        onLabelDragStart={onLabelDragStart}
      />
      <line
        x1={isEntryStructure ? x + 54 : arrowStart}
        y1={centreY}
        x2={system.type === "simultaneity" ? bracketX - 22 : bracketX - 9}
        y2={centreY}
        className="network-line network-arrow"
      />

      {isEntryStructure && (
        system.type === "disjunction" ? (
          <path
            d={`M ${x + 30} ${y + 7} L ${x + 42} ${y + 7} L ${x + 42} ${y + height - 7} L ${x + 30} ${y + height - 7}`}
            className="network-line square-bracket entry-square-bracket"
          />
        ) : (
          <path
            d={shallowBracePath(x + 28, y + 5, y + height - 5, 1)}
            className="network-line entry-structure-brace"
          />
        )
      )}

      {system.type === "simultaneity" ? (
        <>
          <path
            d={shallowBracePath(bracketX + 4, y + 3, y + height - 3, -1)}
            className="network-line simultaneity-brace"
          />
          {Array.from({ length: Math.min(system.simultaneousGroups ?? 2, system.features.length) }, (_, groupIndex) => {
            const groups = Math.min(system.simultaneousGroups ?? 2, system.features.length);
            const startIndex = Math.floor((groupIndex * system.features.length) / groups);
            const endIndex = Math.max(startIndex, Math.floor(((groupIndex + 1) * system.features.length) / groups) - 1);
            const top = y + 9 + (startIndex + 0.5) * ROW_HEIGHT - 15;
            const bottom = y + 9 + (endIndex + 0.5) * ROW_HEIGHT + 15;
            const groupBracketX = bracketX + 38;
            return (
              <path
                key={groupIndex}
                d={`M ${groupBracketX + 9} ${top} L ${groupBracketX} ${top} L ${groupBracketX} ${bottom} L ${groupBracketX + 9} ${bottom}`}
                className="network-line square-bracket network-bracket"
              />
            );
          })}
        </>
      ) : (
        <path
          d={`M ${bracketX + 8} ${y} L ${bracketX} ${y} L ${bracketX} ${y + height} L ${bracketX + 8} ${y + height}`}
          className="network-line square-bracket network-bracket"
        />
      )}

      {system.features.map((feature, index) => {
        const rowY = y + 9 + (index + 0.5) * ROW_HEIGHT;
        const realization = feature.realizations.map((item) => `${item.operator}${item.operand}`).join("  ");
        const isFeatureSelected = selected && selectedFeatureId === feature.id;
        const localStyle = feature.textStyle;
        const offset = labelOffset(localStyle);
        const label: LabelRef = { systemId: system.id, kind: "feature", key: feature.id };
        const isLabelSelected = selectedLabel?.systemId === system.id && selectedLabel.kind === "feature" && selectedLabel.key === feature.id;
        return (
          <g
            key={feature.id}
            className={`network-feature ${isFeatureSelected ? "is-selected" : ""}`}
            onClick={(event) => {
              event.stopPropagation();
              onFeatureSelect(system.id, feature.id);
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              const next = window.prompt("Edit feature label", feature.label);
              if (next !== null) onEditFeature(system.id, feature.id, next);
            }}
          >
            {(isFeatureSelected || isLabelSelected) && (
              <rect
                x={featureStart - 5 + offset.x}
                y={rowY - 15 + offset.y}
                width="112"
                height="30"
                rx="3"
                className={isLabelSelected ? "text-selection-outline" : "feature-highlight"}
              />
            )}
            <text
              x={featureStart + offset.x}
              y={rowY - (realization ? 4 : 0) + offset.y}
              className="network-label movable-label"
              dominantBaseline="middle"
              style={labelSvgStyle(typography, localStyle)}
              data-text-label="true"
              onPointerDown={(event) => onLabelDragStart(event, label)}
            >
              {feature.label || "feature"}
            </text>
            {realization && (
              <text x={featureStart + offset.x} y={rowY + 13 + offset.y} className="realization-label">
                {realization}
              </text>
            )}
            <circle
              cx={featureEnd + 6}
              cy={rowY}
              r="6"
              className={recursiveToolActive
                ? `recursive-anchor ${recursiveStart?.systemId === system.id && recursiveStart.kind === "feature" && recursiveStart.key === feature.id ? "is-start" : ""}`
                : "connection-handle"}
              data-connection-handle={!recursiveToolActive ? "true" : undefined}
              data-recursive-anchor={recursiveToolActive ? "true" : undefined}
              onPointerDown={(event) => {
                if (recursiveToolActive) {
                  event.preventDefault();
                  event.stopPropagation();
                  onRecursiveAnchor({ systemId: system.id, kind: "feature", key: feature.id });
                } else {
                  onConnectStart(event, system, feature, { x: featureEnd + 6, y: rowY });
                }
              }}
            />
          </g>
        );
      })}

      {system.type === "conditional" && system.conditionalEnabled !== false && (() => {
        const from = system.features.findIndex((item) => item.id === system.conditionalFromId);
        if (from < 0) return null;
        const fromY = y + 9 + (from + 0.5) * ROW_HEIGHT;
        return <path d={`M ${featureStart + 12} ${fromY + 13} L ${featureStart + 34} ${fromY + 35}`} className="network-line conditional-line network-arrow" />;
      })()}
    </g>
  );
}

function ToolButton({
  label,
  children,
  ...props
}: { label: string; children: React.ReactNode } & React.ComponentProps<typeof Button>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8}>{label}</TooltipContent>
    </Tooltip>
  );
}

export function SystemNetworkEditor() {
  const [project, setProject] = useState<Project>(() => cloneProject(DEFAULT_PROJECT));
  const [history, setHistory] = useState<Project[]>([]);
  const [future, setFuture] = useState<Project[]>([]);
  const [selectedSystemId, setSelectedSystemId] = useState<string | null>("welcome-system");
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [selectedLabel, setSelectedLabel] = useState<LabelRef | null>(null);
  const [status, setStatus] = useState("Ready");
  const [hydrated, setHydrated] = useState(false);
  const [connectionDraft, setConnectionDraft] = useState<{
    fromSystemId: string;
    fromFeatureId: string;
    start: Point;
    end: Point;
  } | null>(null);
  const [recursiveToolActive, setRecursiveToolActive] = useState(false);
  const [recursiveStart, setRecursiveStart] = useState<AnchorRef | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const projectRef = useRef(project);
  const viewRef = useRef(project.view);

  const selectedSystem = useMemo(
    () => project.systems.find((system) => system.id === selectedSystemId) ?? null,
    [project.systems, selectedSystemId],
  );
  const selectedFeature = useMemo(
    () => selectedSystem?.features.find((feature) => feature.id === selectedFeatureId) ?? null,
    [selectedFeatureId, selectedSystem],
  );
  const selectedLabelStyle = useMemo(() => {
    if (!selectedSystem || !selectedLabel || selectedLabel.systemId !== selectedSystem.id) return null;
    if (selectedLabel.kind === "feature") {
      return selectedSystem.features.find((feature) => feature.id === selectedLabel.key)?.textStyle ?? {};
    }
    if (selectedLabel.kind === "condition") {
      return selectedSystem.entryTextStyles?.[Number(selectedLabel.key)] ?? {};
    }
    return selectedSystem.nameTextStyle ?? {};
  }, [selectedLabel, selectedSystem]);

  const announce = useCallback((message: string) => {
    setStatus(message);
    window.setTimeout(() => setStatus("Ready"), 2200);
  }, []);

  const commit = useCallback((mutator: (draft: Project) => void) => {
    const before = cloneProject(projectRef.current);
    const next = cloneProject(before);
    mutator(next);
    next.modified = new Date().toISOString();
    setHistory((items) => [...items, before].slice(-80));
    setFuture([]);
    projectRef.current = next;
    setProject(next);
  }, []);

  const updateLive = useCallback((mutator: (draft: Project) => void) => {
    const next = cloneProject(projectRef.current);
    mutator(next);
    projectRef.current = next;
    setProject(next);
  }, []);

  const undo = useCallback(() => {
    setHistory((items) => {
      if (!items.length) return items;
      const previous = cloneProject(items[items.length - 1]);
      setFuture((nextItems) => [cloneProject(projectRef.current), ...nextItems].slice(0, 80));
      projectRef.current = previous;
      setProject(previous);
      setSelectedFeatureId(null);
      setSelectedLabel(null);
      announce("Undid last change");
      return items.slice(0, -1);
    });
  }, [announce]);

  const redo = useCallback(() => {
    setFuture((items) => {
      if (!items.length) return items;
      const next = cloneProject(items[0]);
      setHistory((previousItems) => [...previousItems, cloneProject(projectRef.current)].slice(-80));
      projectRef.current = next;
      setProject(next);
      setSelectedFeatureId(null);
      setSelectedLabel(null);
      announce("Redid change");
      return items.slice(1);
    });
  }, [announce]);

  useEffect(() => {
    projectRef.current = project;
    viewRef.current = project.view;
  }, [project]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Project;
          if (parsed.version === 2 && Array.isArray(parsed.systems)) {
            const normalized = normalizeProject(parsed);
            projectRef.current = normalized;
            setProject(normalized);
            setSelectedSystemId(normalized.systems[0]?.id ?? null);
          }
        }
      } catch {
        setStatus("Saved project could not be opened");
      }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
      } catch {
        setStatus("Browser storage is unavailable");
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [hydrated, project]);

  const addSystem = useCallback((type: SystemType, position?: Point) => {
    const fallbackIndex = projectRef.current.systems.length;
    const system = makeSystem(type, position ?? {
      x: 110 + (fallbackIndex % 3) * 330,
      y: 100 + Math.floor(fallbackIndex / 3) * 210,
    });
    commit((draft) => {
      draft.systems.push(system);
    });
    setSelectedSystemId(system.id);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setSelectedLabel(null);
    announce(`${TYPE_META.find((item) => item.type === type)?.name ?? "System"} added`);
  }, [announce, commit]);

  const removeSystem = useCallback((systemId: string) => {
    commit((draft) => {
      draft.systems = draft.systems.filter((system) => system.id !== systemId);
      draft.connections = draft.connections.filter((connection) => !connectionTouchesSystem(connection, systemId));
    });
    setSelectedSystemId(null);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    announce("System deleted");
  }, [announce, commit]);

  const duplicateSystem = useCallback((systemId: string) => {
    const source = projectRef.current.systems.find((system) => system.id === systemId);
    if (!source) return;
    const copy = cloneProject({ ...DEFAULT_PROJECT, systems: [source] }).systems[0];
    const featureIds = new Map<string, string>();
    copy.id = makeId("system");
    copy.name = `${source.name} COPY`;
    copy.position = { x: source.position.x + 38, y: source.position.y + 38 };
    copy.features = copy.features.map((feature) => {
      const id = makeId("feature");
      featureIds.set(feature.id, id);
      return {
        ...feature,
        id,
        realizations: feature.realizations.map((item) => ({ ...item, id: makeId("realization") })),
      };
    });
    if (copy.conditionalFromId) copy.conditionalFromId = featureIds.get(copy.conditionalFromId);
    commit((draft) => draft.systems.push(copy));
    setSelectedSystemId(copy.id);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    announce("System duplicated");
  }, [announce, commit]);

  const createConnection = useCallback((fromSystemId: string, fromFeatureId: string, toSystemId: string) => {
    if (fromSystemId === toSystemId) return;
    const exists = projectRef.current.connections.some(
      (connection) => connection.type !== "recursive" && connection.fromSystemId === fromSystemId && connection.fromFeatureId === fromFeatureId && connection.toSystemId === toSystemId,
    );
    if (exists) {
      announce("That connection already exists");
      return;
    }
    commit((draft) => {
      draft.connections.push({ id: makeId("connection"), fromSystemId, fromFeatureId, toSystemId });
    });
    announce("Delicacy connection created");
  }, [announce, commit]);

  const handleRecursiveAnchor = useCallback((anchor: AnchorRef) => {
    if (!recursiveToolActive) return;
    if (!recursiveStart) {
      setRecursiveStart(anchor);
      announce("Recursive source selected — choose a target condition or feature");
      return;
    }
    const sameAnchor = recursiveStart.systemId === anchor.systemId
      && recursiveStart.kind === anchor.kind
      && recursiveStart.key === anchor.key;
    if (sameAnchor) {
      setRecursiveStart(null);
      announce("Recursive source cleared");
      return;
    }
    commit((draft) => {
      draft.connections.push({
        id: makeId("recursive"),
        type: "recursive",
        from: recursiveStart,
        to: anchor,
      });
    });
    setRecursiveStart(null);
    setRecursiveToolActive(false);
    announce("Recursive connection created");
  }, [announce, commit, recursiveStart, recursiveToolActive]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditing = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.getAttribute("role") === "combobox";
      if (isEditing) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(projectRef.current));
        announce("Saved in this browser");
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "d" && selectedSystemId) {
        event.preventDefault();
        duplicateSystem(selectedSystemId);
      }
      if (selectedLabel && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        event.preventDefault();
        const amount = event.shiftKey ? 10 : 1;
        const delta = {
          x: event.key === "ArrowLeft" ? -amount : event.key === "ArrowRight" ? amount : 0,
          y: event.key === "ArrowUp" ? -amount : event.key === "ArrowDown" ? amount : 0,
        };
        commit((draft) => {
          const system = draft.systems.find((item) => item.id === selectedLabel.systemId);
          if (!system) return;
          const style = ensureLabelStyle(system, selectedLabel);
          const current = labelOffset(style);
          style.offset = { x: current.x + delta.x, y: current.y + delta.y };
        });
      }
      if ((event.key === "Delete" || event.key === "Backspace") && selectedSystemId) {
        event.preventDefault();
        removeSystem(selectedSystemId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [announce, commit, duplicateSystem, redo, removeSystem, selectedLabel, selectedSystemId, undo]);

  const eventToWorld = useCallback((clientX: number, clientY: number) => {
    const rectangle = svgRef.current?.getBoundingClientRect();
    const view = viewRef.current;
    if (!rectangle) return { x: 0, y: 0 };
    return {
      x: (clientX - rectangle.left - view.offset.x) / view.zoom,
      y: (clientY - rectangle.top - view.offset.y) / view.zoom,
    };
  }, []);

  const startSystemDrag = useCallback((event: ReactPointerEvent<SVGGElement>, system: SystemNode) => {
    if ((event.target as Element).closest("[data-connection-handle], [data-recursive-anchor], [data-text-label]")) return;
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedSystemId(system.id);
    setSelectedFeatureId(null);
    const before = cloneProject(projectRef.current);
    const start = { x: event.clientX, y: event.clientY };
    const origin = { ...system.position };

    const onMove = (moveEvent: PointerEvent) => {
      const zoom = viewRef.current.zoom;
      updateLive((draft) => {
        const target = draft.systems.find((item) => item.id === system.id);
        if (target) {
          target.position = {
            x: origin.x + (moveEvent.clientX - start.x) / zoom,
            y: origin.y + (moveEvent.clientY - start.y) / zoom,
          };
        }
      });
    };
    const onUp = () => {
      const after = cloneProject(projectRef.current);
      after.modified = new Date().toISOString();
      projectRef.current = after;
      setProject(after);
      setHistory((items) => [...items, before].slice(-80));
      setFuture([]);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }, [updateLive]);

  const startLabelDrag = useCallback((event: ReactPointerEvent<SVGTextElement>, label: LabelRef) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedSystemId(label.systemId);
    setSelectedLabel(label);
    if (label.kind === "feature") setSelectedFeatureId(label.key);
    else setSelectedFeatureId(null);

    const before = cloneProject(projectRef.current);
    const sourceSystem = projectRef.current.systems.find((system) => system.id === label.systemId);
    if (!sourceSystem) return;
    const sourceStyle = label.kind === "feature"
      ? sourceSystem.features.find((feature) => feature.id === label.key)?.textStyle
      : label.kind === "condition"
        ? sourceSystem.entryTextStyles?.[Number(label.key)]
        : sourceSystem.nameTextStyle;
    const original = { ...labelOffset(sourceStyle) };
    const start = { x: event.clientX, y: event.clientY };

    const onMove = (moveEvent: PointerEvent) => {
      const zoom = viewRef.current.zoom;
      updateLive((draft) => {
        const system = draft.systems.find((item) => item.id === label.systemId);
        if (!system) return;
        const style = ensureLabelStyle(system, label);
        style.offset = {
          x: original.x + (moveEvent.clientX - start.x) / zoom,
          y: original.y + (moveEvent.clientY - start.y) / zoom,
        };
      });
    };
    const onUp = () => {
      const after = cloneProject(projectRef.current);
      after.modified = new Date().toISOString();
      projectRef.current = after;
      setProject(after);
      setHistory((items) => [...items, before].slice(-80));
      setFuture([]);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }, [updateLive]);

  const startConnection = useCallback((
    event: ReactPointerEvent<SVGCircleElement>,
    system: SystemNode,
    feature: Feature,
    start: Point,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    setSelectedSystemId(system.id);
    setSelectedFeatureId(feature.id);
    setConnectionDraft({ fromSystemId: system.id, fromFeatureId: feature.id, start, end: start });

    const onMove = (moveEvent: PointerEvent) => {
      const end = eventToWorld(moveEvent.clientX, moveEvent.clientY);
      setConnectionDraft({ fromSystemId: system.id, fromFeatureId: feature.id, start, end });
    };
    const onUp = (upEvent: PointerEvent) => {
      const element = document.elementFromPoint(upEvent.clientX, upEvent.clientY);
      const target = element?.closest<SVGGElement>("[data-system-node]");
      const targetSystemId = target?.dataset.systemId;
      if (targetSystemId && targetSystemId !== system.id) {
        createConnection(system.id, feature.id, targetSystemId);
      } else {
        announce("Drop the connector on another system");
      }
      setConnectionDraft(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }, [announce, createConnection, eventToWorld]);

  const startCanvasPan = useCallback((event: ReactPointerEvent<SVGRectElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    event.preventDefault();
    setSelectedSystemId(null);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    const start = { x: event.clientX, y: event.clientY };
    const origin = { ...viewRef.current.offset };
    const onMove = (moveEvent: PointerEvent) => {
      updateLive((draft) => {
        draft.view.offset = {
          x: origin.x + moveEvent.clientX - start.x,
          y: origin.y + moveEvent.clientY - start.y,
        };
      });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }, [updateLive]);

  const handleWheel = useCallback((event: WheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    const rectangle = svgRef.current?.getBoundingClientRect();
    if (!rectangle) return;
    const oldView = viewRef.current;
    const pointerX = event.clientX - rectangle.left;
    const pointerY = event.clientY - rectangle.top;
    const nextZoom = Math.max(0.2, Math.min(3, oldView.zoom * Math.exp(-event.deltaY * 0.001)));
    const scale = nextZoom / oldView.zoom;
    updateLive((draft) => {
      draft.view.zoom = nextZoom;
      draft.view.offset = {
        x: pointerX - (pointerX - oldView.offset.x) * scale,
        y: pointerY - (pointerY - oldView.offset.y) * scale,
      };
    });
  }, [updateLive]);

  const fitView = useCallback(() => {
    const container = canvasRef.current;
    if (!container || !projectRef.current.systems.length) return;
    const bounds = projectBounds(projectRef.current);
    const zoom = Math.max(0.25, Math.min(1.6, Math.min(
      (container.clientWidth - 100) / bounds.width,
      (container.clientHeight - 100) / bounds.height,
    )));
    updateLive((draft) => {
      draft.view.zoom = zoom;
      draft.view.offset = {
        x: (container.clientWidth - bounds.width * zoom) / 2 - bounds.x * zoom,
        y: (container.clientHeight - bounds.height * zoom) / 2 - bounds.y * zoom,
      };
    });
    announce("Fitted network to canvas");
  }, [announce, updateLive]);

  const autoLayout = useCallback(() => {
    commit((draft) => {
      const depth = new Map(draft.systems.map((system) => [system.id, 0]));
      for (let pass = 0; pass < draft.systems.length; pass += 1) {
        draft.connections.forEach((connection) => {
          if (connection.type === "recursive") return;
          const next = Math.max(depth.get(connection.toSystemId) ?? 0, (depth.get(connection.fromSystemId) ?? 0) + 1);
          depth.set(connection.toSystemId, next);
        });
      }
      const groups = new Map<number, SystemNode[]>();
      draft.systems.forEach((system) => {
        const level = Math.min(depth.get(system.id) ?? 0, 8);
        groups.set(level, [...(groups.get(level) ?? []), system]);
      });
      [...groups.entries()].forEach(([level, systems]) => {
        let y = 100;
        systems.forEach((system) => {
          system.position = { x: 110 + level * 360, y };
          y += nodeHeight(system) + 90;
        });
      });
    });
    window.setTimeout(fitView, 0);
    announce("Network automatically arranged");
  }, [announce, commit, fitView]);

  const saveBrowser = useCallback(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(projectRef.current));
    announce("Saved in this browser");
  }, [announce]);

  const exportProject = useCallback(() => {
    const content = JSON.stringify(projectRef.current, null, 2);
    downloadBlob(new Blob([content], { type: "application/json" }), `${safeFilename(projectRef.current.name)}.snj`);
    announce("Project file downloaded");
  }, [announce]);

  const importProject = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Project;
        if (!Array.isArray(parsed.systems) || !Array.isArray(parsed.connections)) throw new Error("Invalid project");
        const next = normalizeProject(parsed);
        projectRef.current = next;
        setProject(next);
        setHistory([]);
        setFuture([]);
        setSelectedSystemId(next.systems[0]?.id ?? null);
        setSelectedFeatureId(null);
        setSelectedLabel(null);
        announce("Project opened");
      } catch {
        announce("This project file is not valid");
      }
    };
    reader.readAsText(file);
  }, [announce]);

  const prepareSvg = useCallback(() => {
    if (!svgRef.current || !projectRef.current.systems.length) return null;
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll(".canvas-background, .selection-outline, .text-selection-outline, .feature-highlight, .system-hit-area, .connection-handle, .recursive-anchor, .draft-connection").forEach((element) => element.remove());
    clone.querySelector(".canvas-viewport")?.removeAttribute("transform");
    const bounds = projectBounds(projectRef.current);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("viewBox", `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`);
    clone.setAttribute("width", String(Math.ceil(bounds.width)));
    clone.setAttribute("height", String(Math.ceil(bounds.height)));
    const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
    style.textContent = `
      .network-line{fill:none;stroke:#151515;stroke-width:1.35;stroke-linecap:round;stroke-linejoin:round}
      .square-bracket{stroke-linecap:butt;stroke-linejoin:miter}
      .network-arrow{marker-end:url(#network-arrowhead)}
      .network-label{fill:#151515}
      .entry-separator{fill:#151515;font:600 13px ui-monospace,monospace}
      .system-name-label{fill:#776f63;font:600 9px Arial,sans-serif;letter-spacing:.12em}
      .realization-label{fill:#6f675b;font:10px ui-monospace,monospace}
      .simultaneity-divider{fill:none;stroke:#151515;stroke-width:1}
      .recursive-connection{stroke:#151515}
    `;
    clone.insertBefore(style, clone.firstChild);
    return new XMLSerializer().serializeToString(clone);
  }, []);

  const exportSvg = useCallback(() => {
    const markup = prepareSvg();
    if (!markup) return announce("Add a system before exporting");
    downloadBlob(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }), `${safeFilename(projectRef.current.name)}.svg`);
    announce("SVG exported");
  }, [announce, prepareSvg]);

  const exportPng = useCallback(() => {
    const markup = prepareSvg();
    if (!markup) return announce("Add a system before exporting");
    const bounds = projectBounds(projectRef.current);
    const blob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(bounds.width * scale);
      canvas.height = Math.ceil(bounds.height * scale);
      const context = canvas.getContext("2d");
      if (!context) return;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((png) => {
        if (png) downloadBlob(png, `${safeFilename(projectRef.current.name)}.png`);
        URL.revokeObjectURL(url);
        announce("PNG exported");
      }, "image/png");
    };
    image.src = url;
  }, [announce, prepareSvg]);

  const updateSystem = useCallback((systemId: string, updater: (system: SystemNode) => void) => {
    commit((draft) => {
      const system = draft.systems.find((item) => item.id === systemId);
      if (system) updater(system);
    });
  }, [commit]);

  const updateSelectedLabelStyle = useCallback((updater: (style: LabelStyle) => void) => {
    if (!selectedLabel) return;
    commit((draft) => {
      const system = draft.systems.find((item) => item.id === selectedLabel.systemId);
      if (!system) return;
      updater(ensureLabelStyle(system, selectedLabel));
    });
  }, [commit, selectedLabel]);

  const resetProject = useCallback(() => {
    const next = cloneProject(DEFAULT_PROJECT);
    next.modified = new Date().toISOString();
    projectRef.current = next;
    setProject(next);
    setHistory([]);
    setFuture([]);
    setSelectedSystemId(next.systems[0].id);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setRecursiveToolActive(false);
    setRecursiveStart(null);
    announce("New project created");
  }, [announce]);

  const changeZoom = useCallback((factor: number) => {
    updateLive((draft) => {
      draft.view.zoom = Math.max(0.2, Math.min(3, draft.view.zoom * factor));
    });
  }, [updateLive]);

  return (
    <TooltipProvider delayDuration={300}>
      <main className="editor-shell">
        <header className="editor-toolbar">
          <div className="brand-lockup" aria-label="System Network Editor">
            <span className="brand-mark" aria-hidden="true"><span>→</span><b>[</b></span>
            <div>
              <span className="brand-title">System Network</span>
              <span className="brand-subtitle">Visual editor</span>
            </div>
          </div>

          <input
            className="project-title-input"
            value={project.name}
            onChange={(event) => commit((draft) => { draft.name = event.target.value; })}
            aria-label="Project name"
          />

          <div className="toolbar-divider" />
          <div className="toolbar-group">
            <AlertDialog>
              <Tooltip>
                <TooltipTrigger asChild>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label="New project"><FilePlus2 /></Button>
                  </AlertDialogTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={8}>New project</TooltipContent>
              </Tooltip>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Create a new project?</AlertDialogTitle>
                  <AlertDialogDescription>
                    The current network will remain in this browser only if it has been saved or downloaded.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={resetProject}>Create project</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <ToolButton label="Open .snj project" onClick={() => fileInputRef.current?.click()}><FolderOpen /></ToolButton>
            <ToolButton label="Save in this browser" onClick={saveBrowser}><Save /></ToolButton>
            <ToolButton label="Download project file" onClick={exportProject}><FileDown /></ToolButton>
            <input
              ref={fileInputRef}
              type="file"
              accept=".snj,.json,application/json"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) importProject(file);
                event.target.value = "";
              }}
            />
          </div>

          <div className="toolbar-divider" />
          <div className="toolbar-group">
            <ToolButton label="Undo" onClick={undo} disabled={!history.length}><Undo2 /></ToolButton>
            <ToolButton label="Redo" onClick={redo} disabled={!future.length}><Redo2 /></ToolButton>
            <ToolButton label="Auto layout" onClick={autoLayout}><Grid2X2 /></ToolButton>
            <ToolButton label="Fit view" onClick={fitView}><Maximize2 /></ToolButton>
            <ToolButton label="Zoom out" onClick={() => changeZoom(0.85)}><ZoomOut /></ToolButton>
            <span className="zoom-readout">{Math.round(project.view.zoom * 100)}%</span>
            <ToolButton label="Zoom in" onClick={() => changeZoom(1.18)}><ZoomIn /></ToolButton>
          </div>

          <div className="toolbar-spacer" />
          <div className="export-group">
            <Button variant="outline" size="sm" onClick={exportPng}><Download /> PNG</Button>
            <Button size="sm" onClick={exportSvg}><Download /> SVG</Button>
          </div>
        </header>

        <aside className="template-panel" aria-label="System relation templates">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">Structure library</span>
              <h2>System relations</h2>
            </div>
            <span className="panel-count">7</span>
          </div>
          <div className="template-scroll">
            {TYPE_META.map((template, index) => (
              <button
                key={template.type}
                type="button"
                className="template-card"
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData("application/x-system-type", template.type);
                  event.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => addSystem(template.type)}
              >
                <span className="template-index">{String(index + 1).padStart(2, "0")}</span>
                <span className="template-preview"><TemplatePreview type={template.type} /></span>
                <span className="template-copy">
                  <strong>{template.name}</strong>
                  <em>{template.zh}</em>
                  <small>{template.description}</small>
                </span>
              </button>
            ))}
            <button
              type="button"
              className={`template-card recursive-tool-card ${recursiveToolActive ? "is-active" : ""}`}
              onClick={() => {
                const next = !recursiveToolActive;
                setRecursiveToolActive(next);
                setRecursiveStart(null);
                announce(next ? "Choose a source condition or feature" : "Recursive connection tool closed");
              }}
            >
              <span className="template-index">07</span>
              <span className="recursive-tool-icon"><Link2 /></span>
              <span className="template-copy">
                <strong>{RECURSIVE_TOOL.name}</strong>
                <em>{RECURSIVE_TOOL.zh}</em>
                <small>{RECURSIVE_TOOL.description}</small>
              </span>
              <span className="recursive-tool-instruction">
                {recursiveToolActive
                  ? recursiveStart ? "Now choose the target anchor" : "Choose the first anchor"
                  : "Activate connection mode"}
              </span>
            </button>
          </div>
          <div className="panel-tip">
            <span>Tip</span>
            Add a structure, or activate Recursive Connection to join two anchors.
          </div>
        </aside>

        <section
          ref={canvasRef}
          className="canvas-panel"
          aria-label="System network drawing canvas"
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes("application/x-system-type")) event.preventDefault();
          }}
          onDrop={(event: DragEvent<HTMLElement>) => {
            event.preventDefault();
            const type = event.dataTransfer.getData("application/x-system-type") as SystemType;
            if (TYPE_META.some((item) => item.type === type)) {
              addSystem(type, eventToWorld(event.clientX, event.clientY));
            }
          }}
        >
          <div className="canvas-ruler canvas-ruler-top" aria-hidden="true" />
          <div className="canvas-ruler canvas-ruler-left" aria-hidden="true" />
          <svg
            ref={svgRef}
            className="network-canvas"
            onWheel={handleWheel}
            onClick={() => {
              setSelectedSystemId(null);
              setSelectedFeatureId(null);
              setSelectedLabel(null);
            }}
          >
            <defs>
              <pattern id="paper-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="1" cy="1" r="0.8" fill="#c9c3b7" />
              </pattern>
              <marker id="network-arrowhead" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="strokeWidth">
                <path d="M0 0 L7 3.5 L0 7 Z" fill="#171717" />
              </marker>
              <marker id="draft-arrowhead" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="strokeWidth">
                <path d="M0 0 L7 3.5 L0 7 Z" fill="#4b7185" />
              </marker>
            </defs>
            <rect
              className="canvas-background"
              x="0"
              y="0"
              width="100%"
              height="100%"
              fill="url(#paper-grid)"
              onPointerDown={startCanvasPan}
            />
            <g className="canvas-viewport" transform={`translate(${project.view.offset.x} ${project.view.offset.y}) scale(${project.view.zoom})`}>
              {project.connections.map((connection) => {
                if (connection.type === "recursive") {
                  const start = anchorPoint(project, connection.from);
                  const end = anchorPoint(project, connection.to);
                  if (!start || !end) return null;
                  const routeY = Math.max(start.y, end.y) + 82;
                  const outward = start.x <= end.x ? 42 : -42;
                  return (
                    <path
                      key={connection.id}
                      d={`M ${start.x} ${start.y} C ${start.x + outward} ${start.y}, ${start.x + outward} ${routeY}, ${(start.x + end.x) / 2} ${routeY} C ${end.x - outward} ${routeY}, ${end.x - outward} ${end.y}, ${end.x} ${end.y}`}
                      className="network-line recursive-connection network-arrow"
                    />
                  );
                }
                const source = project.systems.find((system) => system.id === connection.fromSystemId);
                const target = project.systems.find((system) => system.id === connection.toSystemId);
                if (!source || !target) return null;
                const start = { x: source.position.x + 232, y: featureY(source, connection.fromFeatureId) };
                const end = { x: target.position.x + 54, y: target.position.y + nodeHeight(target) / 2 };
                return (
                  <path
                    key={connection.id}
                    d={`M ${start.x} ${start.y} L ${end.x} ${end.y}`}
                    className="network-line delicacy-connection network-arrow"
                  />
                );
              })}
              {project.systems.map((system) => (
                <SystemSvg
                  key={system.id}
                  system={system}
                  typography={project.typography}
                  selected={selectedSystemId === system.id}
                  selectedFeatureId={selectedSystemId === system.id ? selectedFeatureId : null}
                  selectedLabel={selectedLabel}
                  onSelect={(systemId) => {
                    setSelectedSystemId(systemId);
                    setSelectedFeatureId(null);
                    setSelectedLabel(null);
                  }}
                  onFeatureSelect={(systemId, featureId) => {
                    setSelectedSystemId(systemId);
                    setSelectedFeatureId(featureId);
                    setSelectedLabel({ systemId, kind: "feature", key: featureId });
                  }}
                  onLabelSelect={(label) => {
                    setSelectedSystemId(label.systemId);
                    setSelectedLabel(label);
                    setSelectedFeatureId(label.kind === "feature" ? label.key : null);
                  }}
                  onLabelDragStart={startLabelDrag}
                  onDragStart={startSystemDrag}
                  onConnectStart={startConnection}
                  recursiveToolActive={recursiveToolActive}
                  recursiveStart={recursiveStart}
                  onRecursiveAnchor={handleRecursiveAnchor}
                  onEditFeature={(systemId, featureId, label) => updateSystem(systemId, (system) => {
                    const feature = system.features.find((item) => item.id === featureId);
                    if (feature) feature.label = label;
                  })}
                />
              ))}
              {connectionDraft && (() => {
                return (
                  <path
                    d={`M ${connectionDraft.start.x} ${connectionDraft.start.y} L ${connectionDraft.end.x} ${connectionDraft.end.y}`}
                    className="draft-connection"
                  />
                );
              })()}
            </g>
          </svg>
          <div className="canvas-note">
            <span className="canvas-note-dot" />
            {recursiveToolActive
              ? recursiveStart ? "Recursive mode: choose the target anchor" : "Recursive mode: choose a condition or feature"
              : "Drag text to fine-tune its position · Drag the paper to pan · Scroll to zoom"}
          </div>
          <div className="canvas-coordinates">
            {project.systems.length} system{project.systems.length === 1 ? "" : "s"} · {project.connections.length} connection{project.connections.length === 1 ? "" : "s"}
          </div>
        </section>

        <aside className="properties-panel" aria-label="Selected system properties">
          <div className="panel-heading properties-heading">
            <div>
              <span className="panel-kicker">Inspector</span>
              <h2>{selectedSystem ? "System properties" : "Nothing selected"}</h2>
            </div>
            {selectedSystem && <span className="type-chip">{selectedSystem.type}</span>}
          </div>

          {selectedSystem ? (
            <div className="properties-scroll">
              <section className="property-section">
                <div className="property-section-title"><span>01</span> Identity</div>
                <label className="field-label">
                  System name
                  <input
                    className="field-input"
                    value={selectedSystem.name}
                    onFocus={() => {
                      setSelectedFeatureId(null);
                      setSelectedLabel({ systemId: selectedSystem.id, kind: "name", key: "name" });
                    }}
                    onChange={(event) => updateSystem(selectedSystem.id, (system) => { system.name = event.target.value; })}
                  />
                </label>
                <label className="field-label">
                  Relation type
                  <Select
                    value={selectedSystem.type}
                    onValueChange={(value: SystemType) => updateSystem(selectedSystem.id, (system) => {
                      system.type = value;
                      if (value === "conditional") {
                        system.conditionalEnabled ??= true;
                        system.conditionalFromId ??= system.features[0]?.id;
                      }
                      if (value === "simultaneity") system.simultaneousGroups ??= 2;
                    })}
                  >
                    <SelectTrigger className="field-select"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {TYPE_META.map((item) => <SelectItem key={item.type} value={item.type}>{item.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </label>
              </section>

              <section className="property-section typography-section">
                <div className="property-section-title"><span>02</span> Typography</div>
                <div className="two-column-fields">
                  <label className="field-label">
                    Font family
                    <Select
                      value={project.typography.fontFamily}
                      onValueChange={(value: FontFamily) => commit((draft) => { draft.typography.fontFamily = value; })}
                    >
                      <SelectTrigger className="field-select"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Arial">Arial</SelectItem>
                        <SelectItem value="Helvetica">Helvetica</SelectItem>
                        <SelectItem value="Times New Roman">Times New Roman</SelectItem>
                        <SelectItem value="Georgia">Georgia</SelectItem>
                      </SelectContent>
                    </Select>
                  </label>
                  <label className="field-label">
                    Default size
                    <input
                      className="field-input"
                      type="number"
                      min="9"
                      max="36"
                      value={project.typography.fontSize}
                      onChange={(event) => commit((draft) => {
                        draft.typography.fontSize = Math.max(9, Math.min(36, Number(event.target.value) || 16));
                      })}
                    />
                  </label>
                </div>
                <div className="two-column-fields">
                  <label className="field-label">
                    Default weight
                    <Select
                      value={String(project.typography.fontWeight)}
                      onValueChange={(value) => commit((draft) => { draft.typography.fontWeight = Number(value) as 400 | 600 | 700; })}
                    >
                      <SelectTrigger className="field-select"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="400">Regular</SelectItem>
                        <SelectItem value="600">Semibold</SelectItem>
                        <SelectItem value="700">Bold</SelectItem>
                      </SelectContent>
                    </Select>
                  </label>
                  <div className="compact-switch-field">
                    <span>System names</span>
                    <Switch
                      checked={project.typography.showSystemNames}
                      onCheckedChange={(checked) => commit((draft) => { draft.typography.showSystemNames = checked; })}
                      aria-label="Show system names"
                    />
                  </div>
                </div>

                {selectedLabel && selectedLabel.systemId === selectedSystem.id ? (
                  <div className="label-adjuster">
                    <div className="label-adjuster-heading">
                      <div>
                        <strong>Selected text</strong>
                        <small>{selectedLabel.kind === "condition" ? "Entry condition" : selectedLabel.kind === "feature" ? "Feature" : "System name"}</small>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => updateSelectedLabelStyle((style) => {
                          delete style.offset;
                          delete style.fontSize;
                          delete style.fontWeight;
                          delete style.fontStyle;
                        })}
                      >Reset</Button>
                    </div>
                    <div className="position-fields">
                      <label>
                        X
                        <input
                          type="number"
                          step="1"
                          value={Math.round(selectedLabelStyle?.offset?.x ?? 0)}
                          onChange={(event) => updateSelectedLabelStyle((style) => {
                            style.offset = { x: Number(event.target.value) || 0, y: style.offset?.y ?? 0 };
                          })}
                        />
                      </label>
                      <label>
                        Y
                        <input
                          type="number"
                          step="1"
                          value={Math.round(selectedLabelStyle?.offset?.y ?? 0)}
                          onChange={(event) => updateSelectedLabelStyle((style) => {
                            style.offset = { x: style.offset?.x ?? 0, y: Number(event.target.value) || 0 };
                          })}
                        />
                      </label>
                      <label>
                        Size
                        <input
                          type="number"
                          min="9"
                          max="48"
                          value={selectedLabelStyle?.fontSize ?? project.typography.fontSize}
                          onChange={(event) => updateSelectedLabelStyle((style) => {
                            style.fontSize = Math.max(9, Math.min(48, Number(event.target.value) || project.typography.fontSize));
                          })}
                        />
                      </label>
                    </div>
                    <div className="two-column-fields label-style-fields">
                      <label className="field-label">
                        Weight
                        <Select
                          value={String(selectedLabelStyle?.fontWeight ?? project.typography.fontWeight)}
                          onValueChange={(value) => updateSelectedLabelStyle((style) => { style.fontWeight = Number(value) as 400 | 600 | 700; })}
                        >
                          <SelectTrigger className="field-select"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="400">Regular</SelectItem>
                            <SelectItem value="600">Semibold</SelectItem>
                            <SelectItem value="700">Bold</SelectItem>
                          </SelectContent>
                        </Select>
                      </label>
                      <label className="field-label">
                        Style
                        <Select
                          value={selectedLabelStyle?.fontStyle ?? "normal"}
                          onValueChange={(value: FontStyle) => updateSelectedLabelStyle((style) => { style.fontStyle = value; })}
                        >
                          <SelectTrigger className="field-select"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="normal">Normal</SelectItem>
                            <SelectItem value="italic">Italic</SelectItem>
                          </SelectContent>
                        </Select>
                      </label>
                    </div>
                    <p className="field-help">Drag this text directly on the canvas, or enter an exact X/Y offset.</p>
                  </div>
                ) : (
                  <p className="field-help">Click any condition, feature or visible system name to adjust it individually.</p>
                )}
              </section>

              <section className="property-section">
                <div className="property-section-title"><span>03</span> Entry condition</div>
                <label className="field-label">
                  Logical relation
                  <Select
                    value={selectedSystem.entryRelation}
                    onValueChange={(value: EntryRelation) => updateSystem(selectedSystem.id, (system) => {
                      system.entryRelation = value;
                      if (value === "single") {
                        system.entryConditions = [system.entryConditions[0] || "a"];
                        system.entryTextStyles = [system.entryTextStyles?.[0] ?? {}];
                      } else if (system.entryConditions.length < 2) {
                        system.entryConditions.push("b");
                        system.entryTextStyles ??= [];
                        system.entryTextStyles.push({});
                      }
                    })}
                  >
                    <SelectTrigger className="field-select"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="single">Single</SelectItem>
                      <SelectItem value="or">OR / disjunction</SelectItem>
                      <SelectItem value="and">AND / conjunction</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
                <div className="stack-list">
                  {selectedSystem.entryConditions.map((condition, index) => (
                    <div className="inline-field" key={`${selectedSystem.id}-condition-${index}`}>
                      <span className="inline-symbol">{index === 0 ? "→" : selectedSystem.entryRelation === "or" ? "/" : "&"}</span>
                      <input
                        className="field-input"
                        value={condition}
                        aria-label={`Entry condition ${index + 1}`}
                        onFocus={() => {
                          setSelectedFeatureId(null);
                          setSelectedLabel({ systemId: selectedSystem.id, kind: "condition", key: String(index) });
                        }}
                        onChange={(event) => updateSystem(selectedSystem.id, (system) => {
                          system.entryConditions[index] = event.target.value;
                        })}
                      />
                      {selectedSystem.entryConditions.length > 1 && (
                        <Button variant="ghost" size="icon-xs" aria-label="Remove condition" onClick={() => updateSystem(selectedSystem.id, (system) => {
                          system.entryConditions.splice(index, 1);
                          system.entryTextStyles?.splice(index, 1);
                          if (system.entryConditions.length === 1) system.entryRelation = "single";
                        })}><Minus /></Button>
                      )}
                    </div>
                  ))}
                </div>
                {selectedSystem.entryRelation !== "single" && (
                  <Button variant="outline" size="sm" className="wide-action" onClick={() => updateSystem(selectedSystem.id, (system) => {
                    system.entryConditions.push(String.fromCharCode(97 + system.entryConditions.length));
                    system.entryTextStyles ??= [];
                    system.entryTextStyles.push({});
                  })}><Plus /> Add condition</Button>
                )}
              </section>

              <section className="property-section">
                <div className="property-section-title"><span>04</span> Features</div>
                <div className="feature-editor-list">
                  {selectedSystem.features.map((feature, index) => (
                    <div key={feature.id} className={`feature-editor-row ${selectedFeatureId === feature.id ? "is-active" : ""}`}>
                      <button
                        type="button"
                        className="feature-order"
                        onClick={() => {
                          setSelectedFeatureId(feature.id);
                          setSelectedLabel({ systemId: selectedSystem.id, kind: "feature", key: feature.id });
                        }}
                        aria-label={`Select feature ${feature.label}`}
                      >
                        {String(index + 1).padStart(2, "0")}
                      </button>
                      <input
                        className="feature-name-input"
                        value={feature.label}
                        onFocus={() => {
                          setSelectedFeatureId(feature.id);
                          setSelectedLabel({ systemId: selectedSystem.id, kind: "feature", key: feature.id });
                        }}
                        onChange={(event) => updateSystem(selectedSystem.id, (system) => {
                          const item = system.features.find((candidate) => candidate.id === feature.id);
                          if (item) item.label = event.target.value;
                        })}
                      />
                      <button
                        type="button"
                        className="icon-plain"
                        aria-label={`Connect from ${feature.label}`}
                        title="Select this feature, then use Quick connect below"
                        onClick={() => {
                          setSelectedFeatureId(feature.id);
                          setSelectedLabel({ systemId: selectedSystem.id, kind: "feature", key: feature.id });
                        }}
                      ><Link2 /></button>
                      <button
                        type="button"
                        className="icon-plain danger"
                        aria-label={`Delete ${feature.label}`}
                        onClick={() => {
                          updateSystem(selectedSystem.id, (system) => {
                            if (system.features.length <= 1) return;
                            system.features = system.features.filter((candidate) => candidate.id !== feature.id);
                          });
                          commit((draft) => {
                            draft.connections = draft.connections.filter((connection) => !connectionTouchesFeature(connection, feature.id));
                          });
                          setSelectedFeatureId(null);
                          setSelectedLabel(null);
                        }}
                      ><Trash2 /></button>
                    </div>
                  ))}
                </div>
                <Button variant="outline" size="sm" className="wide-action" onClick={() => {
                  const feature: Feature = { id: makeId("feature"), label: "feature", realizations: [] };
                  updateSystem(selectedSystem.id, (system) => system.features.push(feature));
                  setSelectedFeatureId(feature.id);
                  setSelectedLabel({ systemId: selectedSystem.id, kind: "feature", key: feature.id });
                }}><Plus /> Add feature</Button>
              </section>

              {selectedSystem.type === "conditional" && (
                <section className="property-section accent-section">
                  <div className="property-section-title"><span>05</span> Conditional marking</div>
                  <div className="switch-field">
                    <div>
                      <strong>Show conditional marker</strong>
                      <small>Optional 45° arrow beneath a feature</small>
                    </div>
                    <Switch
                      checked={selectedSystem.conditionalEnabled !== false}
                      onCheckedChange={(checked) => updateSystem(selectedSystem.id, (system) => { system.conditionalEnabled = checked; })}
                      aria-label="Show conditional marker"
                    />
                  </div>
                  {selectedSystem.conditionalEnabled !== false && <label className="field-label">
                    Place beneath
                    <Select
                      value={selectedSystem.conditionalFromId ?? selectedSystem.features[0]?.id}
                      onValueChange={(value) => updateSystem(selectedSystem.id, (system) => { system.conditionalFromId = value; })}
                    >
                      <SelectTrigger className="field-select"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {selectedSystem.features.map((feature) => <SelectItem key={feature.id} value={feature.id}>{feature.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </label>}
                </section>
              )}

              {selectedSystem.type === "simultaneity" && (
                <section className="property-section accent-section">
                  <div className="property-section-title"><span>05</span> Simultaneity</div>
                  <label className="field-label">
                    Parallel groups
                    <Select
                      value={String(selectedSystem.simultaneousGroups ?? 2)}
                      onValueChange={(value) => updateSystem(selectedSystem.id, (system) => { system.simultaneousGroups = Number(value); })}
                    >
                      <SelectTrigger className="field-select"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="2">2 groups</SelectItem>
                        <SelectItem value="3">3 groups</SelectItem>
                        <SelectItem value="4">4 groups</SelectItem>
                      </SelectContent>
                    </Select>
                  </label>
                </section>
              )}

              <section className="property-section">
                <div className="property-section-title"><span>{selectedSystem.type === "basic" || selectedSystem.type === "disjunction" || selectedSystem.type === "conjunction" || selectedSystem.type === "delicacy" ? "05" : "06"}</span> Realization</div>
                {selectedFeature ? (
                  <>
                    <p className="selected-feature-note">Statements for <strong>{selectedFeature.label}</strong></p>
                    <div className="realization-editor-list">
                      {selectedFeature.realizations.map((realization) => (
                        <div className="realization-editor-row" key={realization.id}>
                          <Select
                            value={realization.operator}
                            onValueChange={(value: Operator) => updateSystem(selectedSystem.id, (system) => {
                              const feature = system.features.find((item) => item.id === selectedFeature.id);
                              const statement = feature?.realizations.find((item) => item.id === realization.id);
                              if (statement) statement.operator = value;
                            })}
                          >
                            <SelectTrigger className="operator-select"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="+">+ insert</SelectItem>
                              <SelectItem value="()">() expand</SelectItem>
                              <SelectItem value="^">^ order</SelectItem>
                              <SelectItem value="/">/ conflate</SelectItem>
                              <SelectItem value=":">: preselect</SelectItem>
                            </SelectContent>
                          </Select>
                          <input
                            className="field-input"
                            value={realization.operand}
                            placeholder="operand"
                            onChange={(event) => updateSystem(selectedSystem.id, (system) => {
                              const feature = system.features.find((item) => item.id === selectedFeature.id);
                              const statement = feature?.realizations.find((item) => item.id === realization.id);
                              if (statement) statement.operand = event.target.value;
                            })}
                          />
                          <Button variant="ghost" size="icon-xs" aria-label="Remove realization statement" onClick={() => updateSystem(selectedSystem.id, (system) => {
                            const feature = system.features.find((item) => item.id === selectedFeature.id);
                            if (feature) feature.realizations = feature.realizations.filter((item) => item.id !== realization.id);
                          })}><Trash2 /></Button>
                        </div>
                      ))}
                    </div>
                    <Button variant="outline" size="sm" className="wide-action" onClick={() => updateSystem(selectedSystem.id, (system) => {
                      const feature = system.features.find((item) => item.id === selectedFeature.id);
                      feature?.realizations.push({ id: makeId("realization"), operator: "+", operand: "" });
                    })}><Plus /> Add statement</Button>
                    <div className="operator-key"><b>+</b> insert <b>()</b> expand <b>^</b> order <b>/</b> conflate <b>:</b> preselect</div>
                  </>
                ) : (
                  <p className="empty-property">Select a feature above to add a realization statement.</p>
                )}
              </section>

              <section className="property-section">
                <div className="property-section-title"><span>{selectedSystem.type === "basic" || selectedSystem.type === "disjunction" || selectedSystem.type === "conjunction" || selectedSystem.type === "delicacy" ? "06" : "07"}</span> Connections</div>
                {selectedFeature && project.systems.some((system) => system.id !== selectedSystem.id) ? (
                  <div className="quick-connect-list">
                    <p>Connect from <strong>{selectedFeature.label}</strong> to:</p>
                    {project.systems.filter((system) => system.id !== selectedSystem.id).map((system) => (
                      <Button key={system.id} variant="outline" size="sm" onClick={() => createConnection(selectedSystem.id, selectedFeature.id, system.id)}>
                        <Link2 /> {system.name || "Unnamed system"}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <p className="empty-property">Select a feature, then drag its blue handle to another system.</p>
                )}
                {project.connections.filter((connection) => connectionTouchesSystem(connection, selectedSystem.id)).map((connection) => {
                  let description = "Recursive connection";
                  if (connection.type === "recursive") {
                    const sourceSystem = project.systems.find((system) => system.id === connection.from.systemId);
                    const targetSystem = project.systems.find((system) => system.id === connection.to.systemId);
                    const sourceLabel = connection.from.kind === "feature"
                      ? sourceSystem?.features.find((item) => item.id === connection.from.key)?.label
                      : sourceSystem?.entryConditions[Number(connection.from.key)];
                    const targetLabel = connection.to.kind === "feature"
                      ? targetSystem?.features.find((item) => item.id === connection.to.key)?.label
                      : targetSystem?.entryConditions[Number(connection.to.key)];
                    description = `recursive: ${sourceLabel ?? "anchor"} ↺ ${targetLabel ?? "anchor"}`;
                  } else {
                    const source = project.systems.find((system) => system.id === connection.fromSystemId);
                    const target = project.systems.find((system) => system.id === connection.toSystemId);
                    const feature = source?.features.find((item) => item.id === connection.fromFeatureId);
                    description = `${source?.name} / ${feature?.label} → ${target?.name}`;
                  }
                  return (
                    <div className="connection-list-row" key={connection.id}>
                      <span>{description}</span>
                      <Button variant="ghost" size="icon-xs" aria-label="Delete connection" onClick={() => commit((draft) => {
                        draft.connections = draft.connections.filter((item) => item.id !== connection.id);
                      })}><Trash2 /></Button>
                    </div>
                  );
                })}
              </section>
            </div>
          ) : (
            <div className="properties-empty">
              <div className="empty-glyph">[</div>
              <h3>Select a system</h3>
              <p>Choose a structure on the canvas to edit its entry conditions, features and relations.</p>
            </div>
          )}

          {selectedSystem && (
            <div className="property-actions">
              <Button variant="outline" size="sm" onClick={() => duplicateSystem(selectedSystem.id)}><Copy /> Duplicate</Button>
              <Button variant="ghost" size="sm" className="delete-action" onClick={() => removeSystem(selectedSystem.id)}><Trash2 /> Delete</Button>
            </div>
          )}
        </aside>

        <footer className="editor-statusbar">
          <span><i className="status-light" />{status}</span>
          <span className="status-help">Click or drag a label to style and position it · ⌘/Ctrl+Z to undo · ⌘/Ctrl+S to save</span>
          <span>Local-first · SVG</span>
        </footer>
      </main>
    </TooltipProvider>
  );
}
