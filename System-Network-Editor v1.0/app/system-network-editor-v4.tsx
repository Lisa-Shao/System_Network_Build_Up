"use client";

import { attachedBranches, fitSystemNames, isStandaloneRecursiveEntry, tipOffset } from "./name-layout";
import { beginAlignment, type Guide } from "./alignment";
import {
  Children, createContext, useContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent,
} from "react";
import {
  BookOpen, RotateCcw,
  Hand,
  Braces,
  Copy,
  Download,
  FileDown,
  FilePlus2,
  FolderOpen,
  Grid2X2,
  Link2,
  Maximize2,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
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
import { drawingPdf } from "./drawing-pdf";
import {
  bracePosition, nearestSystemX, MIN_BRACE_SPACING,
  groupInputs, setGroupInputs, groupGeometry, branchStart, braceEdgeX, placeNewBranch, removeConnection,
  isEmptyBranch, isNode, pruneInputs, wouldLoop,
  DEFAULT_PROJECT,
  LEGACY_STORAGE_KEY,
  ROW_HEIGHT,
  STORAGE_KEY,
  approximateTextWidth,
  cloneProject,
  conditionPoint,
  entrySourcePoint,
  featureInputPoint,
  featureLabelPoint,
  featureOutputPoint,
  featureY,
  labelOffset,
  labelSvgStyle,
  makeId,
  makeSystem,
  migrateLegacyProject,
  nodeHeight,
  normalizeProject,
  projectBounds,
  recursiveEndpoints,
  realizationGeometry,
  recursiveWaypoints,
  relationTouchesFeature,
  relationTouchesSystem,
  resolveAnchor,
  shallowBracePath,
  squareBracketPath,
  systemCentreY,
  systemNameFontSize,
  type AnchorRef,
  type Feature,
  type FontFamily,
  type FontStyle,
  type LabelStyle,
  type Point,
  type Project,
  type Relation,
  type Realization,
  type RealizationRule,
  type RelationKind,
  type SimultaneityGroup,
  type SystemNode,
  type Typography,
} from "./network-model";

type LabelRef = {
  systemId: string;
  kind: "entry" | "feature" | "name";
  key: string;
};

type StatementTarget = { ruleId: string } | { systemId: string; featureId: string; statementId: string };

const USER_GUIDE_URL = "/System Network Editor User Manual v1.0.pdf";
const QUICK_REFERENCE_URL = "/quick_ref v1.0.pdf";
const SHARED_REALISATION_OPENING = 40;

function realizationById(project: Project, id: string) {
  for (const system of project.systems) {
    if (system.entryStatement?.id === id) return system.entryStatement;
    for (const feature of system.features) {
      const statement = feature.realizations.find(item => item.id === id);
      if (statement) return statement;
    }
  }
  return project.groups.find(g => g.entryStatement?.id === id)?.entryStatement
    ?? project.realizationRules.find(rule => rule.statement.id === id)?.statement;
}

function findFeatureStatement(project: Project, target: Extract<StatementTarget, { statementId: string }>) {
  return project.systems.find((system) => system.id === target.systemId)
    ?.features.find((feature) => feature.id === target.featureId)
    ?.realizations.find((statement) => statement.id === target.statementId);
}

type ToolKind = Exclude<RelationKind, "conditional"> | "simultaneity";
type InitialKind = "basic" | "simultaneity" | "slanted" | "simul-delicacy";
type ToolState = {
  kind: ToolKind;
  anchors: AnchorRef[];
  systemIds: string[];
  groupId?: string;
};

const TOOL_META: Array<{
  kind: InitialKind | ToolKind;
  name: string;
  description: string;
}> = [
  { kind: "basic", name: "Single System", description: "One entry condition selects two or more features" },
  { kind: "simultaneity", name: "Simultaneous System", description: "Two or more systems share an entry condition" },
  { kind: "slanted", name: "Slanted System", description: "Clined features shown on a slanted branch" },
  { kind: "simul-delicacy", name: "Combined Selection", description: "Features can be selected separately or together" },
  { kind: "conjunction", name: "Conjunctive Entry", description: "All selected features jointly enter a system" },
  { kind: "disjunction", name: "Disjunctive Entry", description: "Any selected feature can enter the system" },
  { kind: "recursive", name: "Recursive System", description: "Choices can be made more than once" },
];

const FONT_FAMILIES: FontFamily[] = ["Arial", "Helvetica", "Times New Roman", "Georgia"];

const TEXT_COLORS = [
  { name: "Black", value: "#111111" },
  { name: "Red", value: "#d13b37" },
  { name: "Orange", value: "#dd7226" },
  { name: "Yellow", value: "#b38b00" },
  { name: "Green", value: "#25824c" },
  { name: "Blue", value: "#2968b3" },
  { name: "Indigo", value: "#6049a9" },
  { name: "Violet", value: "#934a9b" },
];

function TextFormatting({ children, tools, scope, targetKey, typography, style, systemName, statement, onChange }: {
  children?: React.ReactNode;
  tools: React.ReactNode;
  scope: string;
  targetKey: string;
  typography: Typography;
  style?: LabelStyle;
  systemName: boolean;
  statement?: Realization;
  onChange: (updates: Pick<LabelStyle, "fontFamily" | "fontSize" | "color" | "fontWeight" | "fontStyle">) => void;
}) {
  const projectDefaults = targetKey === "project";
  const family = projectDefaults ? typography.fontFamily : style?.fontFamily;
  const size = systemName ? systemNameFontSize(typography, style) : style?.fontSize ?? typography.fontSize;
  const color = projectDefaults ? typography.color : style?.color;
  const effectiveColor = color ?? typography.color ?? (systemName ? "#555555" : "#111111");
  return <div className="sn-text-toolbar" role="group" aria-label={"Text formatting for " + scope}>
    {tools}
    <select aria-label="Font family" title="Font family"
      value={family ?? ""}
      onChange={(event) => onChange({ fontFamily: (event.currentTarget.value || undefined) as FontFamily | undefined })}>
      {!projectDefaults && <option value="">{typography.fontFamily} (default)</option>}
      {FONT_FAMILIES.map((font) => <option key={font}>{font}</option>)}
    </select>
    <input key={`${targetKey}:${size}`} type="number" min="10" max={projectDefaults ? 42 : 48} step="1"
      aria-label="Font size" title="Font size (px)"
      defaultValue={size}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          event.currentTarget.value = String(size);
          event.currentTarget.blur();
        }
      }}
      onBlur={(event) => {
        const input = event.currentTarget;
        if (!input.value && !projectDefaults && style?.fontSize !== undefined) {
          onChange({ fontSize: undefined });
        } else if (Number.isFinite(input.valueAsNumber)) {
          const next = Math.max(10, Math.min(projectDefaults ? 42 : 48, Math.round(input.valueAsNumber)));
          if (next !== size) onChange({ fontSize: next });
        }
        input.value = String(size);
      }} />
    <label className="sn-toolbar-color">
      <span style={{ backgroundColor: effectiveColor }} aria-hidden="true" />
      <select aria-label="Text color" title="Text color" value={color ?? ""}
        onChange={(event) => onChange({ color: event.currentTarget.value || undefined })}>
        <option value="">Default</option>
        {color && !TEXT_COLORS.some((option) => option.value === color) && <option value={color}>{color}</option>}
        {TEXT_COLORS.map((option) => <option key={option.value} value={option.value}>{option.name}</option>)}
      </select>
    </label>
    {(statement || scope === "Example") && <Button size="sm" variant="ghost" aria-label="Italic"
      aria-pressed={style?.fontStyle === "italic"}
      onClick={() => onChange({ fontStyle: style?.fontStyle === "italic" ? "normal" : "italic" })}><i>Italic</i></Button>}
    {projectDefaults && <select aria-label="Default font weight" value={typography.fontWeight}
      onChange={(event) => onChange({ fontWeight: Number(event.currentTarget.value) as Typography["fontWeight"] })}>
      <option value="400">Regular</option><option value="600">Semibold</option><option value="700">Bold</option>
    </select>}
    {children}
  </div>;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function renderDrawing(markup: string, width: number, height: number, resolution: number, opaque: boolean) {
  const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("The SVG could not be rendered"));
      image.src = url;
    });
    const scale = Math.min(resolution, 8192 / Math.max(width, height), Math.sqrt(16_000_000 / (width * height)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(width * scale));
    canvas.height = Math.max(1, Math.floor(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");
    if (opaque) {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function encodeDrawing(canvas: HTMLCanvasElement, mime: string) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The drawing could not be encoded")), mime, 0.99);
  });
}

const PNG_PPI = 600;
const CSS_PIXELS_PER_INCH = 96;

function pngChunk(type: string, bytes: Uint8Array) {
  const result = new Uint8Array(12 + bytes.length);
  const view = new DataView(result.buffer);
  view.setUint32(0, bytes.length);
  result.set(new TextEncoder().encode(type), 4);
  result.set(bytes, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < result.length - 4; i++) {
    crc ^= result[i];
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  view.setUint32(result.length - 4, ~crc);
  return result;
}

// Rasterise the original SVG at print resolution, independent of screen zoom.
// Encode horizontal bands to avoid the single-canvas size limit on large diagrams.
async function publicationPng(markup: string, cssWidth: number, cssHeight: number) {
  const scale = PNG_PPI / CSS_PIXELS_PER_INCH;
  const width = Math.ceil(cssWidth * scale);
  const height = Math.ceil(cssHeight * scale);
  if (!(width > 0 && height > 0) || width * height > 500_000_000 || width > 1_000_000)
    throw new RangeError("Drawing too large for PNG");

  const header = new Uint8Array(13);
  const dimensions = new DataView(header.buffer);
  dimensions.setUint32(0, width);
  dimensions.setUint32(4, height);
  header.set([8, 6], 8); // 8-bit RGBA
  const density = new Uint8Array(9);
  const pixelsPerMetre = Math.round(PNG_PPI / 0.0254);
  new DataView(density.buffer).setUint32(0, pixelsPerMetre);
  new DataView(density.buffer).setUint32(4, pixelsPerMetre);
  density[8] = 1;

  const svg = new DOMParser().parseFromString(markup, "image/svg+xml").documentElement;
  const [x, y] = (svg.getAttribute("viewBox") ?? "").split(/\s+/).map(Number);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is unavailable");
  const bandHeight = Math.min(1024, Math.max(1, Math.floor(2_000_000 / width)));
  const stride = 1 + width * 4;
  const rows = new Uint8Array(bandHeight * stride);
  let top = 0;
  const stream = new ReadableStream<BufferSource>({
    async pull(controller) {
      if (top >= height) return controller.close();
      const h = Math.min(bandHeight, height - top);
      for (let left = 0; left < width; left += 4096) {
        const w = Math.min(4096, width - left);
        // A small overlap keeps anti-aliased strokes intact at tile edges.
        canvas.width = w + 4;
        canvas.height = h + 4;
        svg.setAttribute("width", String(canvas.width));
        svg.setAttribute("height", String(canvas.height));
        svg.setAttribute("viewBox", [x + (left - 2) / scale, y + (top - 2) / scale,
          canvas.width / scale, canvas.height / scale].join(" "));
        const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
        try {
          const image = new Image();
          image.src = url;
          await image.decode();
          ctx.drawImage(image, 0, 0);
          const pixels = ctx.getImageData(2, 2, w, h).data;
          for (let i = 0; i < h; i++)
            rows.set(pixels.subarray(i * w * 4, (i + 1) * w * 4), i * stride + 1 + left * 4);
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      controller.enqueue(rows.slice(0, stride * h)); // first byte of each row is filter 0
      top += h;
    }
  });
  const compressed = await new Response(stream.pipeThrough(new CompressionStream("deflate"))).arrayBuffer();
  const file = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", header), pngChunk("pHYs", density),
    pngChunk("IDAT", new Uint8Array(compressed)), pngChunk("IEND", new Uint8Array())], { type: "image/png" });
  return { file, width, height };
}

function safeFilename(name: string) {
  return name.trim().replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "") || "system-network";
}

function getLabelStyle(system: SystemNode, label: LabelRef): LabelStyle | undefined {
  if (label.kind === "entry") return system.entryTextStyle;
  if (label.kind === "name") return system.nameTextStyle;
  return system.features.find((feature) => feature.id === label.key)?.textStyle;
}

function ensureLabelStyle(system: SystemNode, label: LabelRef): LabelStyle {
  if (label.kind === "entry") {
    system.entryTextStyle ??= {};
    return system.entryTextStyle;
  }
  if (label.kind === "name") {
    system.nameTextStyle ??= {};
    return system.nameTextStyle;
  }
  const feature = system.features.find((item) => item.id === label.key);
  if (!feature) return {};
  feature.textStyle ??= {};
  return feature.textStyle;
}

function relationLabel(kind: RelationKind) {
  return {
    delicacy: "Delicacy",
    conjunction: "Conjunctive entry",
    disjunction: "Disjunctive entry",
    conditional: "Legacy conditional marking",
    recursive: "Recursive system",
  }[kind];
}

function toolInstruction(tool: ToolState | null) {
  if (!tool) return "Choose a convention, then select its anchors on the canvas.";
  if (tool.kind === "simultaneity") {
    const minimum = tool.groupId ? 1 : 2;
    return tool.systemIds.length < minimum
      ? `Click ${minimum - tool.systemIds.length} more system bracket${minimum - tool.systemIds.length === 1 ? "" : "s"} on the canvas.`
      : `${tool.systemIds.length} selected. Click more brackets or Finish grouping.`;
  }
  if (tool.kind === "delicacy") {
    return tool.anchors.length === 0 ? "Choose a source feature." : "Choose the target system bracket.";
  }
  if (tool.kind === "conjunction" || tool.kind === "disjunction") {
    if (tool.anchors.length === 0) return "Choose the first source feature.";
    if (tool.anchors.length === 1) return "Choose the second source feature.";
    return "Choose another feature, a target bracket or a simultaneous brace.";
  }
  return tool.anchors.length === 0 ? "Choose the looping feature (such as go)." : "Choose the entry condition of the same system to loop back, or another target.";
}

function TemplatePreview({ kind }: { kind: InitialKind | ToolKind }) {
  return (
    <svg viewBox="0 0 150 54" role="img" aria-label={`${kind} preview`}>
      <defs>
        <marker id={`mini-arrow-${kind}`} viewBox="0 0 9 9" markerWidth="7" markerHeight="7" refX="8.5" refY="4.5" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M0 0 L9 4.5 L0 9 Z" fill="currentColor" />
        </marker>
      </defs>
      {kind === "slanted" ? (
        <>
          <path d="M75 5 L38 49 M75 5 H84 M56 27 H65 M38 49 H47" className="template-preview-line" />
          <path d="M24 27 H56" className="template-preview-line" markerEnd={`url(#mini-arrow-${kind})`} />
          <text x="89" y="9" className="template-preview-label">high</text><text x="70" y="30" className="template-preview-label">median</text><text x="52" y="51" className="template-preview-label">low</text>
        </>
      ) : kind === "simul-delicacy" ? (
        <>
          <text x="4" y="29" className="template-preview-label">a</text>
          <path d="M18 27 H47" className="template-preview-line" markerEnd={`url(#mini-arrow-${kind})`} />
          <path d={shallowBracePath(65, 3, 51, -1)} className="template-preview-line" />
          <path d="M77 11 H65 V43 H77" className="template-preview-line template-preview-square" />
          <text x="84" y="16" className="template-preview-label">b</text><text x="84" y="47" className="template-preview-label">c</text>
        </>
      ) : kind === "simultaneity" ? (
        <>
          <text x="4" y="29" className="template-preview-label">a</text>
          <path d={shallowBracePath(30, 3, 51, -1)} className="template-preview-line" />
          <path d="M22 15 H68" className="template-preview-line" markerEnd={`url(#mini-arrow-${kind})`} />
          <path d="M22 39 H68" className="template-preview-line" markerEnd={`url(#mini-arrow-${kind})`} />
          <path d="M79 4 H68 V26 H79 M79 28 H68 V50 H79" className="template-preview-line template-preview-square" />
          <text x="85" y="10" className="template-preview-label">b</text><text x="85" y="26" className="template-preview-label">c</text>
          <text x="85" y="36" className="template-preview-label">d</text><text x="85" y="52" className="template-preview-label">e</text>
        </>
      ) : kind === "conjunction" ? (
        <>
          <text x="5" y="15" className="template-preview-label">b</text>
          <text x="5" y="45" className="template-preview-label">c</text>
          <path d="M18 13 L52 21 M18 43 L52 33" className="template-preview-line" />
          <path d={shallowBracePath(50, 8, 46, 1)} className="template-preview-line" />
          <path d="M68 27 H93" className="template-preview-line" markerEnd={`url(#mini-arrow-${kind})`} />
          <path d="M108 8 H97 V46 H108" className="template-preview-line template-preview-square" />
        </>
      ) : kind === "disjunction" ? (
        <>
          <text x="5" y="15" className="template-preview-label">b</text>
          <text x="5" y="45" className="template-preview-label">c</text>
          <path d="M18 13 H39 V13 H55 M18 43 H43 V43 H55 M55 13 H62 V43 H55" className="template-preview-line template-preview-square" />
          <path d="M62 28 H93" className="template-preview-line" markerEnd={`url(#mini-arrow-${kind})`} />
          <path d="M108 8 H97 V46 H108" className="template-preview-line template-preview-square" />
        </>
      ) : kind === "recursive" ? (
        <>
          <text x="6" y="39" className="template-preview-label">a</text>
          <path d="M22 34 H31 M22 17 H31 V34 H22" className="template-preview-line template-preview-square" />
          <path d="M31 26 H60" className="template-preview-line" markerEnd={`url(#mini-arrow-${kind})`} />
          <path d="M75 15 H64 V43 H75" className="template-preview-line template-preview-square" />
          <text x="80" y="18" className="template-preview-label">go</text>
          <text x="80" y="45" className="template-preview-label">other</text>
          <path d="M98 15 C131 15 139 10 130 5 H46 C30 5 22 8 22 17" className="template-preview-line" />
        </>
      ) : (
        <>
          <text x="5" y="30" className="template-preview-label">a</text>
          <path d="M25 27 H57" className="template-preview-line" markerEnd={`url(#mini-arrow-${kind})`} />
          <path d="M73 8 H62 V46 H73" className="template-preview-line template-preview-square" />
          <text x="82" y="18" className="template-preview-label">x</text>
          <text x="82" y="43" className="template-preview-label">y</text>
        </>
      )}
    </svg>
  );
}

type Fanout = { origin: Point; ports: Map<string, Point> };

function fanoutKey(anchor: AnchorRef) {
  return `${anchor.systemId}:${anchor.key}`;
}

function buildFanouts(project: Project): Map<string, Fanout> {
  const participation = new Map<string, { anchor: AnchorRef; relations: Relation[] }>();
  project.relations.filter((relation) => relation.kind === "conjunction" || relation.kind === "disjunction").forEach((relation) => {
    relation.sources.filter((anchor) => anchor.kind === "feature").forEach((anchor) => {
      const key = fanoutKey(anchor);
      const item = participation.get(key) ?? { anchor, relations: [] };
      if (!item.relations.some((candidate) => candidate.id === relation.id)) item.relations.push(relation);
      participation.set(key, item);
    });
  });
  const result = new Map<string, Fanout>();
  const shared = [...participation.values()].filter(item => item.relations.length > 1)
    .map(({anchor}) => resolveAnchor(project, anchor)).filter(point => !!point);
  participation.forEach(({ anchor, relations }, key) => {
    const origin = resolveAnchor(project, anchor);
    if (!origin || relations.length < 2) return;
    const ports = new Map<string, Point>();
    const nearest = Math.min(...shared.filter(p => Math.abs(p.x - origin.x) < 18 && p.y !== origin.y)
      .map(p => Math.abs(p.y - origin.y)));
    const spacing = Math.min(32, Math.max(12, (nearest - 32) / (relations.length - 1)));
    relations.sort((a, b) => (resolveAnchor(project, a.target)?.y ?? 0) - (resolveAnchor(project, b.target)?.y ?? 0) || a.id.localeCompare(b.id))
      .forEach((relation, index) => {
        const y = origin.y + (index - (relations.length - 1) / 2) * spacing;
        ports.set(relation.id, { x: origin.x + (Math.abs(y - origin.y) < 0.5 ? 18 : 28), y });
      });
    result.set(key, { origin, ports });
  });
  return result;
}

function FanoutSvg({ fanout }: { fanout: Fanout }) {
  const ports = [...fanout.ports.values()];
  // Keep both outgoing lines on the inner, straight part of the brace,
  // rather than attaching them to the ends of its top and bottom curves.
  const top = Math.min(...ports.map((port) => port.y)) - 13;
  const bottom = Math.max(...ports.map((port) => port.y)) + 13;
  return <g className="relation-group">
    <path d={`M ${fanout.origin.x} ${fanout.origin.y} H ${fanout.origin.x + 18}`} className="sn-line" />
    <path d={shallowBracePath(fanout.origin.x + 36, top, bottom, -1)} className="sn-line sn-brace" />
  </g>;
}

function angledPath(source: Point, destination: Point) {
  const span = destination.x - source.x;
  const bendX = source.x + span * 0.47;
  const bendY = source.y + (destination.y - source.y) * 0.34;
  return `M ${source.x} ${source.y} L ${bendX} ${bendY} L ${destination.x} ${destination.y}`;
}

function orthogonalPath(source: Point, destination: Point, index: number) {
  if (Math.abs(source.y - destination.y) < 0.5) return `M ${source.x} ${source.y} H ${destination.x}`;
  const midpoint = (source.x + destination.x) / 2;
  const bendX = Math.abs(destination.x - source.x) > 48
    ? midpoint + (index === 0 ? -7 : 7)
    : midpoint;
  return `M ${source.x} ${source.y} H ${bendX} V ${destination.y} H ${destination.x}`;
}

function disjunctionRouting(relation: Relation, sources: Point[], target: Point) {
  if (relation.routing && relation.routing !== "auto") return relation.routing;
  const verticalSpan = Math.max(...sources.map((point) => point.y)) - Math.min(...sources.map((point) => point.y));
  const horizontalRoom = target.x - Math.max(...sources.map((point) => point.x));
  const targetWithinSources = target.y >= Math.min(...sources.map((point) => point.y)) - 12
    && target.y <= Math.max(...sources.map((point) => point.y)) + 12;
  return sources.length >= 2 && verticalSpan >= 55 && horizontalRoom >= 110 && targetWithinSources
    ? "trapezoid" : "orthogonal";
}

function smoothRoute(points: Point[]) {
  const steps = [`M ${points[0].x} ${points[0].y}`];
  for (let index = 0; index < points.length - 1; index += 1) {
    const previous = points[Math.max(0, index - 1)];
    const start = points[index];
    const end = points[index + 1];
    const next = points[Math.min(points.length - 1, index + 2)];
    steps.push(`C ${start.x + (end.x - previous.x) / 6} ${start.y + (end.y - previous.y) / 6}, ${end.x - (next.x - start.x) / 6} ${end.y - (next.y - start.y) / 6}, ${end.x} ${end.y}`);
  }
  return steps.join(" ");
}

function RelationSvg({ relation, project, fanouts, selected, onSelect, onDragRoute }: {
  relation: Relation; project: Project; fanouts: Map<string, Fanout>;
  selected: boolean; onSelect: (id: string) => void;
  onDragRoute: (event: ReactPointerEvent<SVGCircleElement>, relation: Relation, index: 0 | 1, points: [Point, Point]) => void;
}) {
  // Connection order is visual, independent of the order in which features were clicked.
  const sources = relation.sources.map((anchor) => ({
    origin: resolveAnchor(project, anchor),
    port: fanouts.get(fanoutKey(anchor))?.ports.get(relation.id),
  }))
    .filter((item): item is { origin: Point; port: Point | undefined } => Boolean(item.origin))
    .sort((a, b) => a.origin.y - b.origin.y || a.origin.x - b.origin.x)
    .map((item) => item.port ?? item.origin);
  const target = resolveAnchor(project, relation.target, relation.target.kind === "feature");
  if (!sources.length || !target) return null;

  const destinationSystem = project.systems.find(s => s.id === relation.target.systemId);
  const destinationGroup = relation.target.kind === "group"
    ? project.groups.find(g => g.id === relation.target.systemId) : undefined;
  const required = (destinationGroup ?? destinationSystem)?.fit?.required ?? 0;
  const marker = destinationGroup || (destinationSystem && isEmptyBranch(destinationSystem)) ? "" : " sn-arrow";
  if (relation.kind === "delicacy") {
    return <path d={`M ${sources[0].x} ${sources[0].y} L ${target.x} ${target.y}`} className={`sn-line relation-line${marker}`} />;
  }

  if (relation.kind === "conjunction") {
    const half = Math.max(34, (sources.length - 1) * 14 + 13);
    const top = target.y - half;
    const bottom = target.y + half;
    const braceX = target.x - 18 - Math.max(56, required);
    const tipX = braceX + 18;
    return (
      <g className="relation-group" data-logic={relation.kind} data-target={relation.target.kind}>
        {sources.map((source, index) => {
          const attachY = sources.length === 1 ? target.y : top + 13 + index * ((bottom - top - 26) / (sources.length - 1));
          return <path key={index} d={`M ${source.x} ${source.y} L ${braceEdgeX(braceX, top, bottom, 1, attachY)} ${attachY}`} className="sn-line" />;
        })}
        <path d={shallowBracePath(braceX, top, bottom, 1)} className="sn-line sn-brace" />
        <path d={`M ${tipX} ${target.y} L ${target.x} ${target.y}`} className={`sn-line${marker}`} />
      </g>
    );
  }

  if (relation.kind === "disjunction") {
    // Shared sources often lie in the same column. Orthogonal elbows would
    // run on top of one another when several pairs lead to separate targets.
    const shared = relation.sources.some(a => fanouts.has(fanoutKey(a)));
    const route = shared && (!relation.routing || relation.routing === "auto")
      ? "trapezoid" : disjunctionRouting(relation, sources, target);
    const sourceRight = Math.max(...sources.map((point) => point.x));
    const room = Math.max(36, target.x - sourceRight - 20);
    const distance = Math.max(required, Math.min(room, Math.max(36, relation.disjunctionShape?.distance ?? 62)));
    const opening = Math.max(24, Math.min(180, relation.disjunctionShape?.opening ?? Math.max(64, (sources.length - 1) * 24)));
    const mergeX = target.x - distance;
    const top = target.y - opening / 2;
    const bottom = target.y + opening / 2;
    // The first and last source attach to the bracket's two arms; intermediate
    // sources attach to its vertical spine. The bracket and arrow never change
    // when only the source-line routing mode changes.
    return (
      <g className="relation-group" data-logic={relation.kind} data-target={relation.target.kind}>
        {sources.map((source, index) => {
          const destination = sources.length === 1
            ? { x: mergeX, y: target.y }
            : { x: index === 0 || index === sources.length - 1 ? mergeX - 10 : mergeX, y: top + index * (bottom - top) / (sources.length - 1) };
          const shape = route === "trapezoid" ? `M ${source.x} ${source.y} L ${destination.x} ${destination.y}`
            : route === "angled" ? angledPath(source, destination)
            : orthogonalPath(source, destination, index);
          return <path key={index} d={shape} className="sn-line" />;
        })}
        <path d={`M ${mergeX - 10} ${top} H ${mergeX} V ${bottom} H ${mergeX - 10}`} className="sn-line sn-square-junction" />
        <path d={`M ${mergeX} ${target.y} H ${target.x}`} className={`sn-line${marker}`} />
      </g>
    );
  }

  if (relation.kind === "conditional") {
    return <path d={`M ${sources[0].x} ${sources[0].y} L ${target.x} ${target.y}`} className={`sn-line conditional-relation${marker}`} />;
  }

  if (relation.kind === "recursive") {
    const ends = recursiveEndpoints(project, relation);
    if (!ends) return null;
    const waypoints = recursiveWaypoints(relation, ends.source, ends.target, ends.standalone);
    const route = smoothRoute([ends.source, ...waypoints, ends.target]);
    const routeStroke = <>
      <path d={route} className="sn-line recursive-relation" />
      <path d={route} className="sn-recursive-hit" onClick={(event) => { event.stopPropagation(); onSelect(relation.id); }} />
      {selected && waypoints.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r="8"
        className="sn-route-handle" data-route-handle="true"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => onDragRoute(event, relation, index as 0 | 1, waypoints)} />)}
    </>;
    if (!ends.standalone) return <g className="relation-group recursive-relation">{routeStroke}</g>;
    const system = project.systems.find((item) => item.id === relation.target.systemId);
    if (!system) return null;
    const centre = systemCentreY(system);
    const joinX = system.position.x - 55 - (system.fit?.extension ?? 0);
    const upper = centre - 17;
    const lower = centre + 17;
    return <g className="relation-group recursive-relation">
      {routeStroke}
      <path d={`M ${joinX - 10} ${upper} H ${joinX} V ${lower} H ${joinX - 10} M ${joinX - 15} ${lower} H ${joinX - 10}`} className="sn-line sn-square-junction" />
      <path d={`M ${joinX} ${centre} H ${system.position.x + tipOffset(system)}`} className={`sn-line${marker}`} />
    </g>;
  }
  return null;
}

function Lines({ children, ...props }: React.SVGProps<SVGTextElement>) {
  const parts = Children.toArray(children);
  const [label, ...suffix] = parts;
  const lines = String(label ?? "").split("\n");
  const bottom = props.dominantBaseline === "alphabetic";
  return <text {...props} xmlSpace="preserve">
    {lines.map((line, index) => <tspan key={index} x={props.x}
      dy={index ? "1.2em" : bottom ? 0 : (1 - lines.length) * .6 + "em"}>{line || "\u200b"}</tspan>)}
    {suffix}
  </text>;
}

let measureContext: CanvasRenderingContext2D | null;
function measureLine(line: string, style: ReturnType<typeof labelSvgStyle>) {
  if (typeof document !== "undefined") measureContext ??= document.createElement("canvas").getContext("2d");
  if (!measureContext) return { width: approximateTextWidth(line, style.fontSize), actualBoundingBoxDescent: 0 };
  measureContext.font = [style.fontStyle, style.fontWeight, style.fontSize + "px", style.fontFamily].join(" ");
  return measureContext.measureText(line);
}

function entryClearance(statement: Realization | undefined, typography: Typography, space: number, base?: LabelStyle) {
  if (!statement) return 0;
  const style = labelSvgStyle(typography, { ...base, ...statement });
  const width = Math.max(...statement.operand.split("\n").map(line => measureLine(line, style).width));
  return Math.max(0, width + style.fontSize * .75 + 18 - space);
}

const ActiveStatement = createContext<string | undefined>(undefined);

function Statement({ path, end, statement, base, typography, arrowLength = statement.fontSize ? statement.fontSize * .75 : 12 }: {
  arrowLength?: number;
  path: string; end: Point; statement: Realization; base?: LabelStyle; typography: Typography;
}) {
  const style = labelSvgStyle(typography, { ...base, ...statement });
  const active = useContext(ActiveStatement) === statement.id;
  const text = statement.textOffset ?? {x:0, y:0};
  const color = style.fill ?? "#111";
  const tip = style.fontSize * .4;
  const angle = Math.atan2(statement.dy ?? arrowLength, statement.dx ?? arrowLength) * 180 / Math.PI;
  return <>
    <path d={path} fill="none" stroke={color} strokeWidth={style.fontSize / 14} />
    <path transform={"translate(" + end.x + " " + end.y + ") rotate(" + angle + ")"}
      d={"M0 0 L-" + tip + " " + tip / 2 + " v-" + tip + " Z"} fill={color} />
    <path d={path} className="sn-statement-hit" />
    <Lines x={end.x + 4 + text.x} y={end.y + text.y} dominantBaseline="central" data-active={active}
      data-tip-x={end.x} data-tip-y={end.y} data-locked={!!statement.textLocked}
      className="sn-realization-label" style={style}>{statement.operand}</Lines>
  </>;
}

function RealizationRuleSvg({ rule, project, selected, onSelect, onDrag }: {
  rule: RealizationRule;
  project: Project;
  selected: boolean;
  onSelect: () => void;
  onDrag: (event: ReactPointerEvent<SVGGElement>) => void;
}) {
  const sources = rule.sources.map((anchor) => resolveAnchor(project, anchor)).filter((point): point is Point => Boolean(point)).sort((a, b) => a.y - b.y);
  if (sources.length < 2) return null;
  const x = rule.position.x;
  const y = rule.position.y;
  const opening = rule.opening ?? SHARED_REALISATION_OPENING;
  const top = y - opening / 2;
  const bottom = y + opening / 2;
  const start = { x: x + 20 + (rule.statement.offset?.x ?? 0), y: y + (rule.statement.offset?.y ?? 0) };
  const length = rule.statement.fontSize ? rule.statement.fontSize * .75 : 12;
  const end = { x: start.x + (rule.statement.dx ?? length), y: start.y + (rule.statement.dy ?? length) };
  const junctionPath = rule.logic === "all" ? shallowBracePath(x - 14, top, bottom, 1)
    : `M ${x - 24} ${top} H ${x - 14} V ${bottom} H ${x - 24}`;
  const arrowPath = `M ${x + (rule.logic === "all" ? 4 : -14)} ${y} L ${start.x} ${start.y} L ${end.x} ${end.y}`;
  return <g className={`sn-realization-rule ${selected ? "is-selected" : ""}`} data-rule-id={rule.id}>
    {sources.map((source, index) => {
      const attachY = top + 12 + index * ((opening - 24) / (sources.length - 1));
      const destination = { x: x - (rule.logic === "all" ? 6 : 14), y: attachY };
      const path = rule.logic === "all" || rule.routing === "angled"
        ? `M ${source.x} ${source.y} L ${destination.x} ${destination.y}`
        : orthogonalPath(source, destination, index);
      return <path key={index} d={path} className="sn-line sn-rule-source sn-rule-selectable" strokeDasharray="4 3"
        onClick={(event) => { event.stopPropagation(); onSelect(); }} />;
    })}
    <g className="sn-statement-drag" data-realisation={rule.statement.id} onPointerDown={onDrag} onClick={(event) => { event.stopPropagation(); onSelect(); }}>
      <path d={junctionPath} className={`sn-line ${rule.logic === "all" ? "sn-brace" : "sn-square-junction"}`} />
      <path d={junctionPath} className="sn-statement-hit" />
      <Statement path={arrowPath} end={end} statement={rule.statement} base={sharedStatementStyle(project, rule)} typography={project.typography} />
      {selected && <circle cx={x} cy={y} r="5" className="sn-rule-selected-dot" />}
    </g>
  </g>;
}

function sharedStatementStyle(project: Project, rule: RealizationRule) {
  const source = rule.sources[0];
  const system = project.systems.find((item) => item.id === source?.systemId);
  return system?.features.find((feature) => feature.id === source?.key)?.textStyle;
}

function GroupSvg({ group, project, selected, tool, onSelect, onAnchorClick, onDragStart, onEntryTargetClick }: {
  onEntryTargetClick: (id: string) => void;
  group: SimultaneityGroup; project: Project; selected: boolean; tool: ToolState | null;
  onSelect: (id: string, labelKind?: "name" | "entry") => void; onAnchorClick: (anchor: AnchorRef) => void;
  onDragStart: (event: ReactPointerEvent<SVGGElement>, group: SimultaneityGroup) => void;
}) {
  const systems = group.systemIds.map((id) => project.systems.find((system) => system.id === id)).filter((system): system is SystemNode => Boolean(system));
  if (systems.length < 2) return null;
  const { x, top, bottom, middle } = groupGeometry(group, project);
  const linked = groupInputs(group).length > 0;
  const targetReady = tool && (tool.kind === "delicacy" ? tool.anchors.length === 1 :
    (tool.kind === "conjunction" || tool.kind === "disjunction") && tool.anchors.length >= 2);
  const offset = labelOffset(group.labelStyle);
  const extension = group.fit?.extension ?? 0;
  const clearance = entryClearance(group.entryStatement, project.typography, 8, group.labelStyle) + extension;
  const run = group.fit?.run ?? 0;
  const join = x - 18 - run;
  const nameSize = systemNameFontSize(project.typography, group.nameTextStyle);
  const source = group.entrySource ? resolveAnchor(project, group.entrySource) : null;
  const logicalEntry = !linked && group.entryLogic && (group.entrySources?.length ?? 0) >= 2;
  return (
    <g className={`simultaneity-group ${selected ? "is-selected" : ""}`} data-group-node="true" data-group-id={group.id}
      onPointerDown={(event) => onDragStart(event, group)}>
      {source && <path className="sn-line sn-group-link" d={Math.abs(source.y - middle) < .001
        ? `M ${source.x} ${middle} H ${x - 18}`
        : `M ${source.x} ${source.y} H ${join} V ${middle} H ${x - 18}`} />}
      {run > 0 && <path d={`M ${join} ${middle} H ${x - 18}`} className="sn-move-hit"><title>Drag to move the group</title></path>}
      <path d={shallowBracePath(x, top, bottom, -1, middle)} className="sn-line sn-brace sn-group-selectable" onClick={(event) => { event.stopPropagation(); onSelect(group.id); }} />
      <path d={shallowBracePath(x, top, bottom, -1, middle)} className="sn-group-hit" onClick={(event) => { event.stopPropagation(); onSelect(group.id); }} />
      {logicalEntry && (() => {
        const sources = group.entrySources!;
        const bracketX = x - 72 - extension;
        const entryTop = middle - (sources.length - 1) * 24 - (group.entryLogic === "conjunction" ? 13 : 0);
        const entryBottom = middle + (sources.length - 1) * 24 + (group.entryLogic === "conjunction" ? 13 : 0);
        return <g className="sn-logical-entry">
          {sources.map((entry, index) => {
            const point = resolveAnchor(project, { systemId: group.id, kind: "group-entry-feature", key: entry.id })!;
            const attachY = entryTop + 13 + index * ((entryBottom - entryTop - 26) / (sources.length - 1));
            const attachX = braceEdgeX(bracketX, entryTop, entryBottom, 1, attachY);
            return <g key={entry.id}>
              {group.entryLogic === "disjunction" ? (entry.isJunction ? null :
                <Lines x={point.x - 12} y={point.y} textAnchor="end" dominantBaseline="middle" className="sn-label sn-group-selectable"
                  style={labelSvgStyle(project.typography)} onClick={(event) => { event.stopPropagation(); onSelect(group.id); }}>{entry.label || "feature"}</Lines>) : entry.isJunction ? <>
                <path d={`M ${point.x - 20} ${point.y} H ${point.x}`} className="sn-line sn-junction-feature" />
                <path d={`M ${point.x - 20} ${point.y} H ${point.x}`} className="sn-junction-hit" onClick={(event) => { event.stopPropagation(); onSelect(group.id); }} />
              </> : <Lines x={point.x - 10} y={point.y} textAnchor="end" dominantBaseline="middle" className="sn-label sn-group-selectable"
                style={labelSvgStyle(project.typography)} onClick={(event) => { event.stopPropagation(); onSelect(group.id); }}>{entry.label || "feature"}</Lines>}
              {group.entryLogic === "conjunction" && <path d={`M ${point.x} ${point.y} L ${attachX} ${attachY}`} className="sn-line sn-group-selectable" onClick={(event) => { event.stopPropagation(); onSelect(group.id); }} />}
              {tool?.kind === "recursive" && <circle cx={point.x} cy={point.y} r="7" className="sn-anchor" data-anchor="true" onClick={(event) => {
                event.stopPropagation(); onAnchorClick({ systemId: group.id, kind: "group-entry-feature", key: entry.id });
              }} />}
            </g>;
          })}
          {group.entryLogic === "conjunction" ? <path d={shallowBracePath(bracketX, entryTop, entryBottom, 1)} className="sn-line sn-brace sn-group-selectable" onClick={(event) => { event.stopPropagation(); onSelect(group.id); }} />
            : <path d={`M ${bracketX - 13} ${entryTop} H ${bracketX} V ${entryBottom} H ${bracketX - 13}${sources.slice(1, -1).map((_, index) => ` M ${bracketX - 13} ${entryTop + (index + 1) * 48} H ${bracketX}`).join("")}`} className="sn-line sn-square-junction sn-group-selectable" onClick={(event) => { event.stopPropagation(); onSelect(group.id); }} />}
          <path d={`M ${group.entryLogic === "conjunction" ? bracketX + 18 : bracketX} ${middle} H ${x - 18}`} className="sn-line sn-group-selectable" onClick={(event) => { event.stopPropagation(); onSelect(group.id); }} />
        </g>;
      })()}
      {!linked && !logicalEntry && clearance > 0 && <path d={["M", x - 18 - clearance, middle, "H", x - 18].join(" ")} className="sn-line" />}
      {!linked && !logicalEntry && (group.entryIsJunction || !group.label.trim() ? <>
        <path d={`M ${x - 46 - clearance + offset.x} ${middle + offset.y} H ${x - 18 - clearance + offset.x}`} className="sn-line sn-junction-feature" />
        <path d={`M ${x - 46 - clearance + offset.x} ${middle + offset.y} H ${x - 18 - clearance + offset.x}`} className="sn-junction-hit" data-anchor="true" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onSelect(group.id); }} />
      </> : <Lines
        x={x - 26 - clearance + offset.x}
        y={middle + offset.y}
        textAnchor="end"
        dominantBaseline="middle"
        className="sn-label sn-group-selectable"
        style={labelSvgStyle(project.typography, group.labelStyle)}
        onClick={(event) => { event.stopPropagation(); onSelect(group.id, "entry"); }}
      >
        {group.label}
      </Lines>)}
      {targetReady && !linked && <circle cx={x - 18} cy={middle} r="7" className="sn-entry-target"
        data-anchor="true" onPointerDown={event => event.stopPropagation()}
        onClick={event => { event.stopPropagation(); onEntryTargetClick(group.id); }} />}
      {tool?.kind === "recursive" && !linked && !logicalEntry && tool.anchors.length > 0 &&
        <circle className="sn-anchor" data-anchor="true" cx={x - 18 - clearance} cy={middle} r="7"
          onPointerDown={event => event.stopPropagation()}
          onClick={event => { event.stopPropagation(); onAnchorClick({kind: "group", systemId: group.id, key: "entry"}); }} />}
      {group.showName && <Lines
        x={x - 18 - run / 2 + labelOffset(group.nameTextStyle).x}
        y={middle - Math.max(10, nameSize * .32 + 4) - ((group.fit?.lines ?? 1) - 1) * nameSize * .6 + labelOffset(group.nameTextStyle).y}
        textAnchor="middle"
        className="sn-system-name sn-group-selectable"
        style={{ ...labelSvgStyle(project.typography, group.nameTextStyle), fontSize: nameSize }}
        onClick={(event) => { event.stopPropagation(); onSelect(group.id, "name"); }}
      >{group.name || "SYSTEM"}</Lines>}
    </g>
  );
}

type SystemDiagramProps = {
  system: SystemNode;
  typography: Typography;
  selected: boolean;
  selectedFeatureId: string | null;
  selectedLabel: LabelRef | null;
  hasIncoming: boolean;
  hasRecursiveEntry: boolean;
  memberBraceX?: number;
  tool: ToolState | null;
  sourceAnchors: AnchorRef[];
  onSystemClick: (systemId: string) => void;
  onSystemDragStart: (event: ReactPointerEvent<SVGGElement>, system: SystemNode) => void;
  onFeatureClick: (systemId: string, featureId: string, statementId?: string) => void;
  onStatementDrag: (event: ReactPointerEvent<SVGGElement>, target: StatementTarget) => void;
  onAnchorClick: (anchor: AnchorRef) => void;
  onEntryTargetClick: (systemId: string) => void;
  onLabelClick: (label: LabelRef) => void;
  onLabelDragStart: (event: ReactPointerEvent<SVGTextElement>, label: LabelRef) => void;
};

function SystemDiagram({
  system,
  typography,
  selected,
  selectedFeatureId,
  selectedLabel,
  hasIncoming,
  hasRecursiveEntry,
  memberBraceX,
  tool,
  sourceAnchors,
  onSystemClick,
  onSystemDragStart,
  onFeatureClick,
  onStatementDrag,
  onAnchorClick,
  onEntryTargetClick,
  onLabelClick,
  onLabelDragStart,
}: SystemDiagramProps) {
  const x = system.position.x;
  const y = system.position.y;
  const height = nodeHeight(system);
  const centreY = systemCentreY(system);
  const showOwnEntry = !hasIncoming;
  const simultaneousMember = memberBraceX !== undefined;
  const logicalEntry = showOwnEntry && !simultaneousMember && system.entryLogic && (system.entrySources?.length ?? 0) >= 2;
  const showEntryLabel = showOwnEntry && !simultaneousMember && !logicalEntry;
  const entryY = centreY + (hasRecursiveEntry ? 17 : 0);
  const showEntryTarget = !hasIncoming && !simultaneousMember && tool && ["delicacy", "conjunction", "disjunction"].includes(tool.kind)
    && (tool.kind === "delicacy" ? tool.anchors.length === 1 : tool.anchors.length >= 2);
  const nameOffset = labelOffset(system.nameTextStyle);
  const entryOffset = labelOffset(system.entryTextStyle);
  const extension = system.fit?.extension ?? 0;
  const clearance = entryClearance(system.entryStatement, typography, 80, system.entryTextStyle) + extension;
  const entryLabelRef: LabelRef = { systemId: system.id, kind: "entry", key: "entry" };
  const nameLabelRef: LabelRef = { systemId: system.id, kind: "name", key: "name" };
  const entrySelected = selectedLabel?.systemId === system.id && selectedLabel.kind === "entry";
  const nameSelected = selectedLabel?.systemId === system.id && selectedLabel.kind === "name";
  const nameSize = systemNameFontSize(typography, system.nameTextStyle);
  const tip = x + tipOffset(system);
  const run = system.fit?.run ?? 65;
  const nameWidth = (system.fit?.width ?? 0) + 10;
  const lineSpan = ((system.fit?.lines ?? 1) - 1) * nameSize * 1.2;
  const nameX = tip - run / 2 + nameOffset.x;
  const nameY = centreY + (system.fit?.dy ?? 0) - Math.max(10, nameSize * .32 + 4) - lineSpan / 2 + nameOffset.y;
  const root = showOwnEntry && !simultaneousMember;
  const arrow = `M ${memberBraceX ?? (x - 65 - clearance)} ${centreY} H ${tip}`;
  const entryClass = isEmptyBranch(system) ? "sn-line sn-entry-arrow sn-node-branch" : "sn-line sn-entry-arrow sn-arrow";

  return (
    <g
      className={`sn-system ${selected ? "is-selected" : ""}`}
      data-system-node="true"
      data-system-id={system.id}
      onPointerDown={(event) => onSystemDragStart(event, system)}
      onClick={(event) => {
        event.stopPropagation();
        onSystemClick(system.id);
      }}
    >
      <rect x={x - 18} y={y - 24} width="190" height={height + 48} rx="8" className="sn-system-hit" />
      {selected && <rect x={x - 22} y={y - 28} width="198" height={height + 56} rx="8" className="sn-system-selection" />}

      {system.showName && (
        <>
          {nameSelected && <rect x={nameX - nameWidth / 2} y={nameY - lineSpan / 2 - nameSize - 3} width={nameWidth} height={lineSpan + nameSize * 1.3 + 6} rx="3" className="sn-text-selection" />}
          <Lines
            x={nameX}
            y={nameY}
            textAnchor="middle"
            className="sn-system-name sn-movable-label"
            style={{ ...labelSvgStyle(typography, system.nameTextStyle), fontSize: nameSize }}
            data-text-label="true"
            onClick={(event) => {
              event.stopPropagation();
              onLabelClick(nameLabelRef);
            }}
            onPointerDown={(event) => onLabelDragStart(event, nameLabelRef)}
          >
            {system.name || "SYSTEM"}
          </Lines>
        </>
      )}

      {logicalEntry && (() => {
        const sources = system.entrySources!;
        const top = centreY - (sources.length - 1) * 24 - (system.entryLogic === "conjunction" ? 13 : 0);
        const bottom = centreY + (sources.length - 1) * 24 + (system.entryLogic === "conjunction" ? 13 : 0);
        const bracketX = x - 72 - extension;
        return <g className="sn-logical-entry">
          {sources.map((source, index) => {
            const point = entrySourcePoint(system, source.id, typography)!;
            const selectedSource = sourceAnchors.some((anchor) => anchor.systemId === system.id && anchor.kind === "entry-feature" && anchor.key === source.id);
            const endY = top + 13 + index * ((bottom - top - 26) / (sources.length - 1));
            const endX = braceEdgeX(bracketX, top, bottom, 1, endY);
            return <g key={source.id}>
              {system.entryLogic === "disjunction" ? (source.isJunction ? null :
                <Lines x={point.x - 12} y={point.y} textAnchor="end" dominantBaseline="middle" className="sn-label" style={labelSvgStyle(typography)} onClick={(event) => { event.stopPropagation(); onSystemClick(system.id); }}>{source.label || "feature"}</Lines>) : source.isJunction ? <>
                <path d={`M ${point.x - 20} ${point.y} H ${point.x}`} className="sn-line sn-junction-feature" />
                <path d={`M ${point.x - 20} ${point.y} H ${point.x}`} className="sn-junction-hit" onClick={(event) => { event.stopPropagation(); onSystemClick(system.id); }} />
              </> :
                <Lines x={point.x - 10} y={point.y} textAnchor="end" dominantBaseline="middle" className="sn-label" style={labelSvgStyle(typography)} onClick={(event) => { event.stopPropagation(); onSystemClick(system.id); }}>{source.label || "feature"}</Lines>}
              {system.entryLogic === "conjunction" && <path d={`M ${point.x} ${point.y} L ${endX} ${endY}`} className="sn-line" onClick={(event) => { event.stopPropagation(); onSystemClick(system.id); }} />}
              {tool && <circle cx={point.x} cy={point.y} r="7" className={`sn-anchor ${selectedSource ? "is-source" : ""}`} data-anchor="true"
                onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); }}
                onClick={(event) => { event.stopPropagation(); onAnchorClick({ systemId: system.id, kind: "entry-feature", key: source.id }); }} />}
            </g>;
          })}
          {system.entryLogic === "conjunction"
            ? <path d={shallowBracePath(bracketX, top, bottom, 1)} className="sn-line sn-brace" />
            : <path d={`M ${bracketX - 13} ${top} H ${bracketX} V ${bottom} H ${bracketX - 13}${sources.slice(1, -1).map((_, index) => ` M ${bracketX - 13} ${top + (index + 1) * 48} H ${bracketX}`).join("")}`} className="sn-line sn-square-junction" />}
          <path d={`M ${system.entryLogic === "conjunction" ? bracketX + 18 : bracketX} ${centreY} H ${tip}`} className={entryClass} />
        </g>;
      })()}
      {showEntryLabel && (
        <>
          {entrySelected && <rect x={x - 118 - clearance + entryOffset.x} y={entryY - 14 + entryOffset.y} width="60" height="28" rx="3" className="sn-text-selection" />}
          {(system.entryIsJunction || !system.entryLabel.trim()) ? <>
            <path d={`M ${x - 100 - clearance + entryOffset.x} ${entryY + entryOffset.y} H ${x - 65 - clearance + entryOffset.x}`} className="sn-line sn-junction-feature" />
            <path d={`M ${x - 100 - clearance + entryOffset.x} ${entryY + entryOffset.y} H ${x - 65 - clearance + entryOffset.x}`} className="sn-junction-hit" data-anchor="true" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => {
              event.stopPropagation();
              if (tool?.kind === "recursive") onAnchorClick({ systemId: system.id, kind: "condition", key: "entry" });
              else onLabelClick(entryLabelRef);
            }} />
          </> : <Lines
            x={x - 80 - clearance + entryOffset.x}
            y={entryY + entryOffset.y}
            textAnchor="end"
            dominantBaseline="middle"
            className="sn-label sn-movable-label"
            style={labelSvgStyle(typography, system.entryTextStyle)}
            data-text-label="true"
            onClick={(event) => {
              event.stopPropagation();
              if (tool?.kind === "recursive") onAnchorClick({ systemId: system.id, kind: "condition", key: "entry" });
              else onLabelClick(entryLabelRef);
            }}
            onPointerDown={(event) => onLabelDragStart(event, entryLabelRef)}
          >
            {system.entryLabel}
          </Lines>}
        </>
      )}

      {showOwnEntry && !hasRecursiveEntry && !logicalEntry && <path d={arrow} className={entryClass} />}
      {root && <path className="sn-move-hit" d={`M ${tip - run} ${centreY} H ${tip}`}>
        <title>Drag to move this system and its branches</title>
      </path>}
      {system.features.length === 1 ? (
        <path d={`M ${x} ${centreY} H ${x + 15}`} className="sn-line sn-junction-feature" />
      ) : system.kind === "slanted" ? (
        <path d={`M ${x + 42} ${y} L ${x} ${y + height}`} className="sn-line sn-slanted-branch" />
      ) : <>
        {system.kind === "simul-delicacy" && <path d={shallowBracePath(x - 3, y - 18, y + height + 18, -1)} className="sn-line sn-brace" />}
        <path d={squareBracketPath(x, y, y + height)} className="sn-line sn-square-bracket" />
      </>}
      {system.kind !== "slanted" && system.features.slice(1, -1).map((feature) => (
        <path key={`arm-${feature.id}`} d={`M ${x} ${featureY(system, feature.id)} H ${x + 13}`} className="sn-line sn-square-bracket" />
      ))}

      {root && <path className="sn-resize-hit" d={system.features.length === 1
        ? `M ${x} ${centreY} h 15`
        : system.kind === "slanted" ? `M ${x + 42} ${y} L ${x} ${y + height}`
        : squareBracketPath(x, y, y + height)}>
        <title>Drag sideways to resize the arrow, or vertically to move the system</title>
      </path>}
      {system.features.map((feature) => {
        const point = featureLabelPoint(system, feature, typography);
        const output = featureOutputPoint(system, feature, typography);
        const selectedFeature = selected && selectedFeatureId === feature.id;
        const labelSelected = selectedLabel?.systemId === system.id && selectedLabel.kind === "feature" && selectedLabel.key === feature.id;
        const sourceSelected = sourceAnchors.some((anchor) => anchor.systemId === system.id && anchor.kind === "feature" && anchor.key === feature.id);
        const label: LabelRef = { systemId: system.id, kind: "feature", key: feature.id };
        const showAnchor = tool?.kind !== "simultaneity" && (Boolean(tool) || selectedFeature);
        return (
          <g key={feature.id} className="sn-feature">
            {system.kind === "slanted" && system.features.length > 1 && <path d={`M ${point.x - 24 - labelOffset(feature.textStyle).x} ${featureY(system, feature.id)} H ${point.x - 11 - labelOffset(feature.textStyle).x}`} className="sn-line sn-slanted-arm" />}
            {(selectedFeature || labelSelected) && <rect x={point.x - 5} y={point.y - 15} width={isNode(feature) ? 24 : 126} height="30" rx="3" className={labelSelected ? "sn-text-selection" : "sn-feature-selection"} />}
            {isNode(feature) ? <>
              <path d={`M ${featureInputPoint(system, feature).x} ${featureY(system, feature.id)} H ${output.x}`} className="sn-line sn-junction-feature" />
              <path d={`M ${featureInputPoint(system, feature).x} ${featureY(system, feature.id)} H ${output.x}`} className="sn-junction-hit" data-anchor="true"
                onPointerDown={(event) => event.stopPropagation()} onClick={(event) => {
                  event.stopPropagation();
                  if (tool && tool.kind !== "simultaneity") onAnchorClick({systemId: system.id, kind: "feature", key: feature.id});
                  else onFeatureClick(system.id, feature.id);
                }} />
            </> : <Lines
              x={point.x}
              y={point.y}
              dominantBaseline="middle"
              className="sn-label sn-movable-label"
              style={labelSvgStyle(typography, feature.textStyle)}
              data-text-label="true"
              onClick={(event) => {
                event.stopPropagation();
                onFeatureClick(system.id, feature.id);
              }}
              onDoubleClick={(event) => {
                event.stopPropagation();
                document.querySelector<HTMLTextAreaElement>(".feature-edit")?.focus();
              }}
              onPointerDown={(event) => onLabelDragStart(event, label)}
            >
              {feature.label || "feature"}{feature.superscript && <tspan baselineShift="super" fontSize="65%">
                {feature.superscript.split("\n").map((line, index) => <tspan key={index}
                  x={index ? output.x - approximateTextWidth(feature.superscript!, (feature.textStyle?.fontSize ?? typography.fontSize) * .65) - 10 : undefined}
                  dy={index ? "1.2em" : 0}>{line}</tspan>)}
              </tspan>}
            </Lines>}
            {feature.realizations.map((statement, index) => {
              const geometry = realizationGeometry(system, feature, statement, index, typography);
              const arrowPath = `M ${geometry.start.x} ${geometry.start.y} L ${geometry.end.x} ${geometry.end.y}`;
              return <g key={statement.id} data-realisation={statement.id} className="sn-feature-realisation sn-statement-drag"
                onPointerDown={(event) => onStatementDrag(event, { systemId: system.id, featureId: feature.id, statementId: statement.id })}
                onClick={(event) => { event.stopPropagation(); onFeatureClick(system.id, feature.id, statement.id); }}>
                <Statement path={arrowPath} end={geometry.end} statement={statement} base={feature.textStyle} typography={typography} />
              </g>;
            })}
            {showAnchor && (
              <circle
                cx={output.x}
                cy={output.y}
                r="6"
                className={`sn-anchor ${sourceSelected ? "is-source" : ""}`}
                data-anchor="true"
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  onAnchorClick({ systemId: system.id, kind: "feature", key: feature.id });
                }}
              />
            )}
          </g>
        );
      })}

      {tool?.kind === "recursive" && showEntryLabel && (
        <circle
          cx={conditionPoint(system).x - 12}
          cy={conditionPoint(system).y}
          r="6"
          className={`sn-anchor ${sourceAnchors.some((anchor) => anchor.systemId === system.id && anchor.kind === "condition") ? "is-source" : ""}`}
          data-anchor="true"
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onClick={(event) => {
            event.stopPropagation();
            onAnchorClick({ systemId: system.id, kind: "condition", key: "entry" });
          }}
        />
      )}

      {showEntryTarget && (
        <circle
          cx={tip}
          cy={centreY}
          r="7"
          className="sn-entry-target"
          data-anchor="true"
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onClick={(event) => {
            event.stopPropagation();
            onEntryTargetClick(system.id);
          }}
        />
      )}
    </g>
  );
}

function ToolButton({ label, children, ...props }: { label: string; children: React.ReactNode } & React.ComponentProps<typeof Button>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={label} {...props}>{children}</Button></TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8}>{label}</TooltipContent>
    </Tooltip>
  );
}

function BrandTitle() {
  const title = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const box = title.current;
    const text = box?.firstElementChild as HTMLElement | null;
    if (!box || !text) return;
    function fit() {
      if (!box || !text || !box.clientWidth) return;
      let low = 0, high = 32;
      while (high - low > 0.05) {
        const size = (low + high) / 2;
        text.style.fontSize = size + "px";
        if (text.getBoundingClientRect().width <= box.clientWidth) low = size;
        else high = size;
      }
      text.style.fontSize = low + "px";
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    document.fonts.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fit);
    };
  }, []);
  return <span className="brand-title" ref={title}><span>System Network Editor</span></span>;
}

export function SystemNetworkEditorV4() {
  const [project, setProject] = useState<Project>(() => cloneProject(DEFAULT_PROJECT));
  const [history, setHistory] = useState<Project[]>([]);
  const [future, setFuture] = useState<Project[]>([]);
  const [selectedSystemId, setSelectedSystemId] = useState<string | null>("welcome-system");
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [selectionBox, setSelectionBox] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [mergeSelection, setMergeSelection] = useState<string[]>([]);
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [selectedStatementId, setSelectedStatementId] = useState<string | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [ruleSources, setRuleSources] = useState<AnchorRef[]>([]);
  useEffect(() => {
    setRuleSources(previous => previous.every(a => resolveAnchor(project, a)) ? previous :
      previous.filter(a => resolveAnchor(project, a)));
  }, [project.systems]);
  const [ruleLogic, setRuleLogic] = useState<"all" | "any">("all");
  const [ruleFeatures, setRuleFeatures] = useState("x, y");
  const [spacingDraft, setSpacingDraft] = useState("52");
  const [selectedLabel, setSelectedLabel] = useState<LabelRef | null>(null);
  const [selectedRelationId, setSelectedRelationId] = useState<string | null>(null);
  const [selectedRealizationRuleId, setSelectedRealizationRuleId] = useState<string | null>(null);
  const [realizationSources, setRealizationSources] = useState<AnchorRef[]>([]);
  const [realizationLogic, setRealizationLogic] = useState<"all" | "any">("all");
  const [realizationOperand, setRealizationOperand] = useState("");
  const [tool, setTool] = useState<ToolState | null>(null);
  const [status, setStatus] = useState("Ready");
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [leftMode, setLeftMode] = useState<"conventions" | "build">("conventions");
  const [panMode, setPanMode] = useState(false);
  const [hideFormat, setHideFormat] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const projectRef = useRef(project);
  const viewRef = useRef(project.view);
  const suppressCanvasClickRef = useRef(false);

  const selectedSystem = useMemo(
    () => project.systems.find((system) => system.id === selectedSystemId) ?? null,
    [project.systems, selectedSystemId],
  );
  const selectedGroup = useMemo(() => project.groups.find((group) => group.id === selectedGroupId) ?? null, [project.groups, selectedGroupId]);
  const selectedRelation = useMemo(() => project.relations.find((relation) => relation.id === selectedRelationId) ?? null, [project.relations, selectedRelationId]);
  const selectedRealizationRule = useMemo(() => (project.realizationRules ?? []).find((rule) => rule.id === selectedRealizationRuleId) ?? null, [project.realizationRules, selectedRealizationRuleId]);
  useEffect(() => {
    setSpacingDraft(String(selectedSystem?.featureSpacing ?? 52));
  }, [selectedSystemId, selectedSystem?.featureSpacing]);
  const selectedFeature = useMemo(
    () => selectedSystem?.features.find((feature) => feature.id === selectedFeatureId) ?? null,
    [selectedFeatureId, selectedSystem],
  );
  const example = project.examples?.find(item => item.id === selectedSystemId);
  const entryOwner = selectedGroup ?? selectedSystem;
  const entrySelected = !selectedFeature && !selectedRelation && !!entryOwner?.entryStatement && entryOwner.entryStatement.id === selectedStatementId;
  const selectedStatement = entrySelected ? entryOwner.entryStatement : selectedRealizationRule?.statement
    ?? selectedFeature?.realizations.find((statement) => statement.id === selectedStatementId);
  const textSystem = selectedRelation || selectedStatement ? null : selectedSystem;
  const textLabel = textSystem && (selectedFeature
    ? {systemId: textSystem.id, kind: "feature" as const, key: selectedFeature.id}
    : selectedLabel?.systemId === textSystem.id
    ? selectedLabel
    : { systemId: textSystem.id, kind: "name" as const, key: "name" });
  const groupEntrySelected = Boolean(selectedGroup && selectedLabel?.systemId === selectedGroup.id && selectedLabel.kind === "entry");
  const inheritedStyle = entrySelected ? selectedGroup?.labelStyle ?? selectedSystem?.entryTextStyle : selectedRealizationRule ? sharedStatementStyle(project, selectedRealizationRule)
    : selectedStatement ? selectedFeature?.textStyle
    : selectedGroup ? (groupEntrySelected ? selectedGroup.labelStyle : selectedGroup.nameTextStyle)
    : textSystem && textLabel ? getLabelStyle(textSystem, textLabel) : undefined;
  const textStyle = example ? example.style : selectedStatement ? { ...inheritedStyle, ...selectedStatement } : inheritedStyle;
  const activeLength = selectedStatement && (entrySelected || selectedStatement.fontSize)
    ? (textStyle?.fontSize ?? project.typography.fontSize) * .75 : 12;
  const formatSystemName = !selectedStatement && (textLabel?.kind === "name" || Boolean(selectedGroup && !groupEntrySelected));
  const formatScope = example ? "Example" : selectedStatement ? "Realisation text"
    : formatSystemName ? "System name"
    : textLabel?.kind === "feature" ? "Feature"
    : textLabel?.kind === "entry" || groupEntrySelected ? "Entry condition"
    : "Project defaults";
  const formatKey = example?.id ?? selectedStatement?.id
    ?? (selectedGroup ? `${selectedGroup.id}:${formatScope}`
      : textLabel ? `${textLabel.systemId}:${textLabel.key}` : "project");
  const incomingSystemIds = useMemo(() => new Set(
    project.relations.filter((relation) => relation.target.kind === "system").map((relation) => relation.target.systemId),
  ), [project.relations]);
  const [fontRevision, setFontRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setFontRevision(n => n + 1);
    document.fonts?.addEventListener("loadingdone", refresh);
    return () => document.fonts?.removeEventListener("loadingdone", refresh);
  }, []);
  const scene = useMemo(() => fitSystemNames(project, entryClearance), [project, fontRevision]);
  const ruleShift = selectedRealizationRule
    ? (scene.realizationRules.find(r => r.id === selectedRealizationRule.id)?.position.x ?? selectedRealizationRule.position.x) - selectedRealizationRule.position.x
    : 0;
  const sceneRef = useRef(scene);
  useEffect(() => { sceneRef.current = scene; }, [scene]);
  const memberBraces = useMemo(() => {
    const positions = new Map<string, number>();
    for (const group of scene.groups) {
      for (const member of scene.systems.filter(s => group.systemIds.includes(s.id))) {
        positions.set(member.id, branchStart(group, scene, member));
      }
    }
    return positions;
  }, [scene]);
  const recursiveEntrySystemIds = useMemo(() => new Set(project.relations.filter((relation) => isStandaloneRecursiveEntry(relation, project)).map((relation) => relation.target.systemId)), [project]);
  const fanouts = useMemo(() => buildFanouts(scene), [scene]);
  const canMergeSelection = mergeSelection.length === 2 && !tool && !selectedSystemId && !selectedGroupId;

  const announce = useCallback((message: string) => {
    setStatus(message);
    window.setTimeout(() => setStatus("Ready"), 2400);
  }, []);

  const commit = useCallback((mutator: (draft: Project) => void) => {
    const before = cloneProject(projectRef.current);
    const next = cloneProject(before);
    mutator(next);
    next.modified = new Date().toISOString();
    projectRef.current = next;
    setProject(next);
    setHistory((items) => [...items, before].slice(-100));
    setFuture([]);
    setMergeSelection([]);
  }, []);

  function changeStatement(id: string, changes: Partial<Realization>) {
    commit(draft => {
      const item = realizationById(draft, id);
      if (item) Object.assign(item, structuredClone(changes));
    });
  }

  // A feature with one statement can be locked directly from the feature panel.
  const lockTarget = selectedStatement ??
    (selectedFeature?.realizations.length === 1 ? selectedFeature.realizations[0] : undefined);
  const statementLock = (
    <label className="compact-switch-field statement-lock"
      title={lockTarget ? undefined : selectedFeature?.realizations.length ? "Select a statement to lock" : "Add a statement first"}>
      Lock text to arrow
      <Switch aria-label="Lock text to arrow" disabled={!lockTarget} checked={!!lockTarget?.textLocked}
        onCheckedChange={textLocked => {
          if (lockTarget) changeStatement(lockTarget.id, { textLocked });
        }} />
    </label>
  );

  const initialSystem = selectedSystem && !incomingSystemIds.has(selectedSystem.id) && !memberBraces.has(selectedSystem.id)
    ? scene.systems.find(s => s.id === selectedSystem.id) : undefined;
  const braceOwner = selectedGroup ?? (selectedSystem && project.groups.find(g => g.systemIds.includes(selectedSystem.id)));
  const spacingMember = selectedGroup ? null : scene.systems.find(s => s.id === selectedSystem?.id);
  const drawnBrace = scene.groups.find(group => group.id === braceOwner?.id);
  const braceGap = drawnBrace && ((spacingMember?.position.x ?? nearestSystemX(drawnBrace, scene)) - bracePosition(drawnBrace, scene));
  const braceControl = braceOwner && braceGap != null && Number.isFinite(braceGap) && (
    <label title={spacingMember ? "Distance from the brace to this system" : "Distance from the brace to the nearest system"}>
      Brace spacing
      <input key={braceOwner.id + ":" + (spacingMember?.id ?? "group") + ":" + braceGap}
        type="number" min={MIN_BRACE_SPACING} step="1" defaultValue={Math.round(braceGap)}
        onKeyDown={event => {
          if (event.key === "Escape") event.currentTarget.value = String(Math.round(braceGap));
          if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
        }}
        onBlur={event => {
          const field = event.currentTarget;
          const value = Number.isFinite(field.valueAsNumber)
            ? Math.max(MIN_BRACE_SPACING, Math.round(field.valueAsNumber)) : Math.round(braceGap);
          field.value = String(value);
          if (value === Math.round(braceGap)) return;
          commit(draft => {
            const group = draft.groups.find(g => g.id === braceOwner.id);
            if (!group) return;
            if (spacingMember) {
              const member = draft.systems.find(system => system.id === spacingMember.id);
              if (!member) return;
              // Pin legacy groups before moving the leftmost member.
              group.braceX = bracePosition(group, draft);
              const minimum = (spacingMember.fit?.required ?? 0) - 8 - tipOffset(spacingMember);
              field.value = String(Math.max(minimum, value));
              member.position.x = group.braceX + Math.max(minimum, value);
            } else {
              const minimum = Math.min(...scene.systems.filter(s => group.systemIds.includes(s.id))
                .map(s => (s.fit?.required ?? 0) - 8 - tipOffset(s)));
              field.value = String(Math.max(minimum, value));
              group.braceX = nearestSystemX(group, draft) - Math.max(minimum, value);
            }
          });
        }} />
    </label>
  );

  const updateLive = useCallback((mutator: (draft: Project) => void) => {
    const next = cloneProject(projectRef.current);
    mutator(next);
    projectRef.current = next;
    setProject(next);
  }, []);

  // Branch spacing can extend both above and below the parent. Only adjust
  // the viewport if the new drawing would be clipped, without a new undo step.
  const revealBranches = useCallback(() => {
    requestAnimationFrame(() => {
      const svg = svgRef.current;
      if (!svg || svg.clientWidth < 60 || svg.clientHeight < 60) return;
      const {zoom, offset} = projectRef.current.view;
      let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
      svg.querySelectorAll<SVGGraphicsElement>(".sn-line,.sn-label,.sn-system-name,.sn-realization-label").forEach(el => {
        const box = el.getBBox();
        x = Math.min(x, box.x);
        y = Math.min(y, box.y);
        right = Math.max(right, box.x + box.width);
        bottom = Math.max(bottom, box.y + box.height);
      });
      const width = svg.clientWidth, height = svg.clientHeight;
      if (x * zoom + offset.x >= 0 && y * zoom + offset.y >= 0 &&
          right * zoom + offset.x <= width && bottom * zoom + offset.y <= height) return;
      const scale = Math.max(.25, Math.min(zoom, (width - 48) / (right - x), (height - 48) / (bottom - y)));
      updateLive(draft => {
        draft.view = { zoom: scale, offset: {
          x: Math.min(width - 24 - right * scale, Math.max(24 - x * scale, offset.x)),
          y: Math.min(height - 24 - bottom * scale, Math.max(24 - y * scale, offset.y)),
        }};
      });
    });
  }, [updateLive]);

  useEffect(() => {
    projectRef.current = project;
    viewRef.current = project.view;
  }, [project]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
        const restored = saved
          ? normalizeProject(JSON.parse(saved))
          : legacy
            ? migrateLegacyProject(JSON.parse(legacy))
            : cloneProject(DEFAULT_PROJECT);
        projectRef.current = restored;
        setProject(restored);
        setSelectedSystemId(restored.systems[0]?.id ?? null);
      } catch {
        setStatus("The saved project could not be opened");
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
    }, 400);
    return () => window.clearTimeout(timer);
  }, [hydrated, project]);

  const undo = useCallback(() => {
    const snapshot = history.at(-1);
    if (!snapshot) return;
    const previous = cloneProject(snapshot);
    const current = cloneProject(projectRef.current);
    setFuture((items) => [current, ...items].slice(0, 100));
    setHistory(history.slice(0, -1));
    projectRef.current = previous;
    setProject(previous);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setMergeSelection([]);
  }, [history]);

  const redo = useCallback(() => {
    const snapshot = future[0];
    if (!snapshot) return;
    const next = cloneProject(snapshot);
    const current = cloneProject(projectRef.current);
    setHistory((items) => [...items, current].slice(-100));
    setFuture(future.slice(1));
    projectRef.current = next;
    setProject(next);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setMergeSelection([]);
  }, [future]);

  const eventToWorld = useCallback((clientX: number, clientY: number) => {
    const rectangle = svgRef.current?.getBoundingClientRect();
    const view = viewRef.current;
    if (!rectangle) return { x: 0, y: 0 };
    return {
      x: (clientX - rectangle.left - view.offset.x) / view.zoom,
      y: (clientY - rectangle.top - view.offset.y) / view.zoom,
    };
  }, []);

  const visiblePosition = useCallback((x: number, y: number) => {
    const viewport = svgRef.current!.getBoundingClientRect();
    const { offset, zoom } = viewRef.current;
    const visibleX = x * zoom + offset.x;
    const visibleY = y * zoom + offset.y;
    if (visibleX > 100 && visibleX < viewport.width - 100 && visibleY > 40 && visibleY < viewport.height - 120) return { x, y };
    const point = eventToWorld(viewport.left + viewport.width / 2, viewport.top + viewport.height / 3);
    while (projectRef.current.systems.some(item => Math.abs(item.position.x - point.x) < 100 && Math.abs(item.position.y - point.y) < 95)) point.x += 160;
    return point;
  }, [eventToWorld]);

  const addSystem = useCallback((position?: Point, kind: SystemNode["kind"] = "delicacy") => {
    const index = projectRef.current.systems.length;
    const labels = kind === "slanted" ? ["high", "median", "low"] : kind === "simul-delicacy" ? ["a", "b"] : ["x", "y"];
    const system = makeSystem(position ?? visiblePosition(300 + (index % 3) * 340, 120 + Math.floor(index / 3) * 220), labels, kind);
    commit((draft) => draft.systems.push(system));
    setSelectedSystemId(system.id);
    setSelectedGroupId(null);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setTool(null);
    announce(`${kind === "simul-delicacy" ? "Combined selection" : kind === "slanted" ? "Slanted" : "Delicacy"} system added`);
  }, [announce, commit, visiblePosition]);

  const addSimultaneousSystem = useCallback(() => {
    const index = projectRef.current.systems.length;
    const { x, y } = visiblePosition(330 + (index % 3) * 340, 135 + Math.floor(index / 3) * 300);
    const upper = makeSystem({ x, y }, ["b", "c"]);
    const lower = makeSystem({ x, y: y + 205 }, ["d", "e"]);
    const group: SimultaneityGroup = { id: makeId("group"), label: "a", systemIds: [upper.id, lower.id], labelStyle: {} };
    commit((draft) => { draft.systems.push(upper, lower); draft.groups.push(group); });
    setSelectedSystemId(null);
    setSelectedGroupId(group.id);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setTool(null);
    announce("Simultaneous system added");
  }, [announce, commit, visiblePosition]);

  function entrySummary(group: SimultaneityGroup) {
    const names = groupInputs(group).map(a => project.systems.find(s => s.id === a.systemId)
      ?.features.find(f => f.id === a.key)?.label.trim() || "○ node");
    return names.join(group.linkedEntry?.logic === "disjunction" ? " OR " : " AND ");
  }

  const addSystemToGroup = useCallback((groupId: string, empty = false) => {
    const group = projectRef.current.groups.find((item) => item.id === groupId);
    if (!group) return;
    const members = group.systemIds.map((id) => projectRef.current.systems.find((item) => item.id === id))
      .filter((item): item is SystemNode => Boolean(item));
    if (!members.length) return;
    const x = Math.min(...members.map((item) => item.position.x));
    const y = Math.max(...members.map((item) => item.position.y + nodeHeight(item))) + 100;
    const system = makeSystem({ x, y }, empty ? [""] : ["x", "y"]);
    if (empty) system.features[0].isJunction = true;
    commit((draft) => {
      draft.systems.push(system);
      draft.groups.find((item) => item.id === groupId)?.systemIds.push(system.id);
    });
    setSelectedSystemId(system.id);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setSelectedGroupId(null);
    revealBranches();
    announce(empty ? "Empty node added" : "System added to simultaneous group");
  }, [announce, commit, revealBranches]);

  const finishGrouping = useCallback((systemIds: string[], groupId?: string, arrangePair = false) => {
    if (systemIds.length < (groupId ? 1 : 2)) return;
    const current = projectRef.current;
    if (groupId && !current.groups.some((group) => group.id === groupId)) return announce("Group no longer exists");
    if (current.groups.some((group) => group.systemIds.some((id) => systemIds.includes(id)))) {
      return announce("One of these systems already belongs to a simultaneous group");
    }
    const members = current.systems.filter((system) => systemIds.includes(system.id));
    if (members.length !== systemIds.length) return announce("A selected system is no longer available");
    if (current.relations.some(r => systemIds.includes(r.target.systemId))) {
      return announce("Disconnect the existing entry before grouping these systems");
    }
    const destination = current.groups.find(g => g.id === groupId);
    if (destination && wouldLoop(current, groupInputs(destination), systemIds)) return announce("This would connect the group back to itself");
    const id = groupId ?? makeId("group");
    const [upper, lower] = members.sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
    commit((draft) => {
      if (groupId) {
        const owner = draft.groups.find(group => group.id === groupId)!;
        owner.braceX = bracePosition(owner, draft);
        for (const system of draft.systems) {
          if (systemIds.includes(system.id)) system.position.x = Math.max(system.position.x, owner.braceX + MIN_BRACE_SPACING);
        }
        owner.systemIds.push(...systemIds);
        return;
      }
      const group: SimultaneityGroup = { id, label: "a", systemIds, labelStyle: {} };
      if (arrangePair) {
        const x = Math.min(upper.position.x, lower.position.x);
        const lowerY = Math.max(lower.position.y, upper.position.y + nodeHeight(upper) + 72);
        for (const system of draft.systems) {
          if (system.id === upper.id) system.position = { x, y: upper.position.y };
          if (system.id === lower.id) system.position = { x, y: lowerY };
        }
        group.systemIds = [upper.id, lower.id];
        group.label = upper.entryLabel;
        if (upper.entryLogic && upper.entrySources) {
          group.entryLogic = upper.entryLogic;
          group.entrySources = upper.entrySources.map(a => ({ ...a, id: makeId("entry") }));
        }
        if (upper.entryStatement) group.entryStatement = { ...structuredClone(upper.entryStatement), id: makeId("realization") };
        group.entryIsJunction = upper.entryIsJunction || !upper.entryLabel.trim();
        group.labelStyle = { ...upper.entryTextStyle };
      }
      draft.groups.push(group);
    });
    setSelectedGroupId(id);
    setSelectedSystemId(null);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setSelectedRelationId(null);
    setSelectedRealizationRuleId(null);
    setTool(null);
    announce(groupId ? "Systems added to simultaneous group" : "Simultaneous system created");
  }, [announce, commit]);

  const removeSystem = useCallback((systemId: string) => {
    commit((draft) => {
      draft.systems = draft.systems.filter((system) => system.id !== systemId);
      draft.relations = draft.relations.filter(r => r.target.systemId !== systemId);
      pruneInputs(draft);
      draft.realizationRules = (draft.realizationRules ?? []).filter((rule) => !rule.sources.some((source) => source.systemId === systemId));
      for (const group of draft.groups) {
        if (!group.systemIds.includes(systemId)) continue;
        group.systemIds = group.systemIds.filter(id => id !== systemId);
        if (group.systemIds.length !== 1) continue;
        const last = draft.systems.find(s => s.id === group.systemIds[0]);
        if (!last) continue;
        const inputs = groupInputs(group);
        if (inputs.length) {
          draft.relations.push({ id: makeId("relation"), kind: group.linkedEntry?.logic ?? "delicacy",
            sources: inputs, target: { systemId: last.id, kind: "system", key: "entry" } });
        } else {
          last.entryLabel = group.label;
          last.entryIsJunction = group.entryIsJunction;
          last.entryTextStyle = group.labelStyle;
          last.entryLogic = group.entryLogic;
          last.entrySources = group.entrySources;
          last.entryStatement = group.entryStatement;
          for (const r of draft.relations) {
            if (r.target.systemId === group.id && r.target.kind === "group-entry-feature") {
              r.target = { ...r.target, systemId: last.id, kind: "entry-feature" };
              delete r.autoReturn;
            }
          }
        }
      }
      draft.groups = draft.groups.filter(group => group.systemIds.length >= 2);
      pruneInputs(draft);
    });
    setSelectedSystemId(null);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    announce("System deleted");
  }, [announce, commit]);

  function removeGroup(group: SimultaneityGroup) {
    const ids = new Set([group.id, ...group.systemIds]);
    commit(draft => {
      draft.systems = draft.systems.filter(item => !ids.has(item.id));
      draft.groups = draft.groups.filter(item => item.id !== group.id);
      draft.relations = draft.relations.filter(item => !ids.has(item.target.systemId));
      pruneInputs(draft);
      draft.realizationRules = (draft.realizationRules ?? []).filter(rule =>
        !rule.sources.some(anchor => ids.has(anchor.systemId)));
    });
    setSelectedGroupId(null);
    setSelectedSystemId(null);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setSelectedStatementId(null);
    setMergeSelection([]);
    setTool(null);
    announce("Simultaneous system deleted");
  }

  function duplicateGroup(group: SimultaneityGroup) {
    const members = project.systems.filter(item => group.systemIds.includes(item.id));
    const shift = Math.max(...members.map(item => item.position.y + nodeHeight(item)))
      - Math.min(...members.map(item => item.position.y)) + 88;
    const ids = new Map<string, string>();
    function renew(item: { id: string }) {
      const id = makeId(item.id.split("-")[0]);
      ids.set(item.id, id);
      item.id = id;
    }
    const copy = structuredClone(group);
    renew(copy);
    copy.entrySources?.forEach(renew);
    if (copy.entryStatement) renew(copy.entryStatement);
    const children = structuredClone(members);
    for (const child of children) {
      renew(child);
      child.position.y += shift;
      child.entrySources?.forEach(renew);
      if (child.entryStatement) renew(child.entryStatement);
      for (const feature of child.features) {
        renew(feature);
        feature.realizations.forEach(renew);
      }
    }
    copy.systemIds = group.systemIds.map(id => ids.get(id)!);
    const inside = (anchor: AnchorRef) => ids.has(anchor.systemId);
    const remap = (anchor: AnchorRef) => ({ ...anchor, systemId: ids.get(anchor.systemId)!, key: ids.get(anchor.key) ?? anchor.key });
    commit(draft => {
      draft.groups.push(copy);
      draft.systems.push(...children);
      for (const relation of project.relations.filter(r => inside(r.target) && r.sources.every(inside))) {
        draft.relations.push({ ...structuredClone(relation), id: makeId("relation"),
          sources: relation.sources.map(remap), target: remap(relation.target) });
      }
      for (const rule of project.realizationRules.filter(r => r.sources.every(inside))) {
        const next = structuredClone(rule);
        next.id = makeId("rule");
        next.statement.id = makeId("realization");
        next.position.y += shift;
        next.sources = rule.sources.map(remap);
        draft.realizationRules.push(next);
      }
    });
    setSelectedGroupId(copy.id);
    setSelectedSystemId(null);
    setSelectedLabel(null);
    requestAnimationFrame(() => fitView());
  }

  function selectObject(id: string, group = false, statementId: string | null = null) {
    setSelectedGroupId(group ? id : null);
    setSelectedSystemId(group ? null : id);
    setSelectedFeatureId(null);
    setSelectedStatementId(statementId);
    setSelectedLabel(null);
    setSelectedRelationId(null);
    setSelectedRealizationRuleId(null);
    setTool(null);
    setPanMode(false);
  }

  function addExample() {
    const rect = svgRef.current!.getBoundingClientRect();
    const position = eventToWorld(rect.left + rect.width * .65, rect.top + rect.height * .55);
    const id = makeId("example");
    commit(draft => {
      const boxes = draft.examples ??= [];
      while (boxes.some(item => item.position.x === position.x && item.position.y === position.y)) position.y += 48;
      boxes.push({ id, position, text: "Example", style: {} });
    });
    selectObject(id);
    setRightCollapsed(false);
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>(".example-input")?.select());
  }

  function editEntry(updates: Partial<Realization> | null) {
    if (!entryOwner) return;
    const id = entryOwner.entryStatement?.id ?? makeId("realization");
    commit(draft => {
      const owner = [...draft.groups, ...draft.systems].find(item => item.id === entryOwner.id)!;
      owner.entryStatement = updates ? { id, operator: "+", operand: "", ...owner.entryStatement, ...updates } : undefined;
    });
    setSelectedStatementId(updates ? id : null);
    setSelectedLabel(null);
  }

  const entryEditor = entryOwner?.entryStatement ? <div className="sn-statement-editor">
    <label className="field-label">Entry realisation
      <textarea aria-label="Entry realisation" rows={2} className="field-input" value={entryOwner.entryStatement.operand}
        onFocus={() => setSelectedStatementId(entryOwner.entryStatement!.id)}
        onChange={event => editEntry({ operand: event.target.value })} />
    </label>
    <Button variant="ghost" size="sm" onClick={() => editEntry(null)}>Remove realisation</Button>
  </div> : <Button className="wide-action" variant="outline" onClick={() => editEntry({ operand: "Statement" })}>Add realisation</Button>;

  // Take one geometry snapshot per gesture. Dragging the label edits its own
  // offset until locked. Dragging the arrow always moves the pair.
  const statementMotion = useCallback((event: ReactPointerEvent<SVGGElement>, item?: Realization) => {
    const group = event.currentTarget;
    const label = group.querySelector<SVGTextElement>(".sn-realization-label");
    const textOnly = !!item && !item.textLocked && !!label?.contains(event.target as Node);
    const anchor = label ?? group.querySelector<SVGRectElement>("rect") ?? group;
    const tip = textOnly && label ? { x: Number(label.dataset.tipX), y: Number(label.dataset.tipY) } : undefined;
    const snap = beginAlignment(anchor, viewRef.current.zoom, setGuides, [group], tip);
    return {textOnly, snap};
  }, []);

  function dragObject(event: ReactPointerEvent<SVGGElement>, owner: SystemNode | SimultaneityGroup | NonNullable<Project["examples"]>[number]) {
    event.stopPropagation();
    if (event.button !== 0) return;
    const before = cloneProject(projectRef.current);
    const statement = "text" in owner ? undefined : owner.entryStatement;
    selectObject(owner.id, "systemIds" in owner, statement?.id);
    const {textOnly, snap} = statementMotion(event, statement);
    const key = textOnly ? "textOffset" : "offset";
    const origin = "text" in owner ? owner.position : statement?.[key] ?? { x: 0, y: 0 };
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    let moved = false;
    function move(pointer: PointerEvent) {
      const dx = pointer.clientX - event.clientX;
      const dy = pointer.clientY - event.clientY;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      const delta = snap({x: dx / before.view.zoom, y: dy / before.view.zoom});
      const point = { x: origin.x + delta.x, y: origin.y + delta.y };
      updateLive(draft => {
        if (statement) {
          const item = [...draft.systems, ...draft.groups].find(item => item.id === owner.id);
          if (item?.entryStatement) item.entryStatement[key] = point;
        } else {
          const box = draft.examples?.find(item => item.id === owner.id);
          if (box) box.position = point;
        }
      });
    }
    target.addEventListener("pointermove", move);
    target.addEventListener("lostpointercapture", () => {
      setGuides([]);
      target.removeEventListener("pointermove", move);
      if (moved) {
        setHistory(items => [...items, before].slice(-100));
        setFuture([]);
      }
    }, { once: true });
  }

  const duplicateSystem = useCallback((systemId: string) => {
    const source = projectRef.current.systems.find((system) => system.id === systemId);
    if (!source) return;
    const copy: SystemNode = JSON.parse(JSON.stringify(source));
    copy.id = makeId("system");
    copy.entrySources?.forEach(entry => { entry.id = makeId("entry"); });
    if (copy.entryStatement) copy.entryStatement.id = makeId("realization");
    copy.name = `${source.name} COPY`;
    copy.position = { x: source.position.x + 42, y: source.position.y + 42 };
    copy.features = copy.features.map((feature) => ({
      ...feature,
      id: makeId("feature"),
      realizations: feature.realizations.map((statement) => ({ ...statement, id: makeId("realization") })),
    }));
    commit((draft) => draft.systems.push(copy));
    setSelectedSystemId(copy.id);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    announce("System duplicated");
  }, [announce, commit]);

  const updateSystem = useCallback((systemId: string, updater: (system: SystemNode) => void) => {
    commit((draft) => {
      const system = draft.systems.find((item) => item.id === systemId);
      if (system) updater(system);
    });
  }, [commit]);

  const updateSelectedRealization = useCallback((statementId: string, updater: (statement: Realization) => void) => {
    if (!selectedSystem || !selectedFeature) return;
    updateSystem(selectedSystem.id, (system) => {
      const statement = system.features.find((feature) => feature.id === selectedFeature.id)?.realizations.find((item) => item.id === statementId);
      if (statement) updater(statement);
    });
  }, [selectedSystem, selectedFeature, updateSystem]);

  const updateRealizationRule = useCallback((updater: (rule: RealizationRule) => void) => {
    if (!selectedRealizationRuleId) return;
    commit((draft) => {
      const rule = draft.realizationRules.find((item) => item.id === selectedRealizationRuleId);
      if (rule) updater(rule);
    });
  }, [commit, selectedRealizationRuleId]);

  const selectSharedRealisation = useCallback((ruleId: string) => {
    setSelectedRealizationRuleId(ruleId);
    setSelectedSystemId(null);
    setSelectedGroupId(null);
    setSelectedRelationId(null);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
  }, []);

  const startStatementDrag = useCallback((event: ReactPointerEvent<SVGGElement>, target: StatementTarget) => {
    event.stopPropagation();
    if (event.button !== 0 || !event.isPrimary || tool) return;
    event.preventDefault();
    const before = projectRef.current;
    let origin: Point;
    if ("ruleId" in target) {
      const rule = before.realizationRules.find((item) => item.id === target.ruleId);
      if (!rule) return;
      origin = rule.position;
      selectSharedRealisation(rule.id);
    } else {
      const statement = findFeatureStatement(before, target);
      if (!statement) return;
      origin = statement.offset ?? { x: 0, y: 0 };
      setSelectedSystemId(target.systemId);
      setSelectedGroupId(null);
      setSelectedRelationId(null);
      setSelectedRealizationRuleId(null);
      setSelectedFeatureId(target.featureId);
      setSelectedStatementId(target.statementId);
      setSelectedLabel({ systemId: target.systemId, kind: "feature", key: target.featureId });
    }

    const active = "ruleId" in target
      ? before.realizationRules.find(rule => rule.id === target.ruleId)?.statement
      : findFeatureStatement(before, target);
    if (!active) return;
    const {textOnly, snap} = statementMotion(event, active);
    if (textOnly) origin = active.textOffset ?? {x:0,y:0};
    const pointerId = event.pointerId;
    const start = { x: event.clientX, y: event.clientY };
    const zoom = viewRef.current.zoom;
    const handle = event.currentTarget;
    handle.setPointerCapture(pointerId);
    let moved = false;
    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const dx = moveEvent.clientX - start.x;
      const dy = moveEvent.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      moved = true;
      const delta = snap({x: dx / zoom, y: dy / zoom});
      const next = { x: origin.x + delta.x, y: origin.y + delta.y };
      updateLive((draft) => {
        if (textOnly) {
          const item = realizationById(draft, active.id);
          if (item) item.textOffset = next;
        } else if ("ruleId" in target) {
          const rule = draft.realizationRules.find((item) => item.id === target.ruleId);
          if (rule) rule.position = next;
        } else {
          const statement = findFeatureStatement(draft, target);
          if (statement) statement.offset = next;
        }
      });
    };
    const cleanup = () => {
      setGuides([]);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
    const onUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      onMove(upEvent);
      cleanup();
      if (!moved) return;
      updateLive((draft) => { draft.modified = new Date().toISOString(); });
      setHistory((items) => [...items, before].slice(-100));
      setFuture([]);
      setMergeSelection([]);
    };
    const onCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== pointerId) return;
      cleanup();
      if (moved) {
        projectRef.current = before;
        setProject(before);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  }, [selectSharedRealisation, tool, updateLive, statementMotion]);

  const updateTextFormatting = (updates: Pick<LabelStyle, "fontFamily" | "fontSize" | "color" | "fontWeight" | "fontStyle">) => {
    if (example) return commit(draft => Object.assign(draft.examples!.find(item => item.id === example.id)!.style, updates));
    if (entrySelected) return editEntry(updates);
    if (selectedStatement) {
      if (selectedRealizationRule) updateRealizationRule(rule => Object.assign(rule.statement, updates));
      else updateSelectedRealization(selectedStatement.id, statement => Object.assign(statement, updates));
      return;
    }
    if (selectedGroup) {
      commit((draft) => {
        const group = draft.groups.find((item) => item.id === selectedGroup.id);
        if (!group) return;
        const styleKey = groupEntrySelected ? "labelStyle" : "nameTextStyle";
        group[styleKey] = { ...group[styleKey], ...updates };
      });
      return;
    }
    if (textSystem && textLabel) {
      updateSystem(textSystem.id, (system) => { Object.assign(ensureLabelStyle(system, textLabel), updates); });
      return;
    }
    commit((draft) => {
      if (updates.fontFamily) draft.typography.fontFamily = updates.fontFamily;
      if (updates.fontSize) draft.typography.fontSize = updates.fontSize;
      if (updates.fontWeight) draft.typography.fontWeight = updates.fontWeight;
      if ("color" in updates) draft.typography.color = updates.color;
    });
  };

  const createRealizationRule = useCallback(() => {
    if (realizationSources.length < 2 || !realizationOperand.trim()) return;
    const points = realizationSources.map((anchor) => resolveAnchor(projectRef.current, anchor));
    if (points.some((point) => !point)) return announce("A selected feature is no longer available");
    const valid = points as Point[];
    const x = Math.max(...valid.map((point) => point.x)) + 95;
    let y = valid.reduce((sum, point) => sum + point.y, 0) / valid.length;
    const neighbours = projectRef.current.realizationRules
      .filter((rule) => Math.abs(rule.position.x - x) < 140)
      .toSorted((left, right) => left.position.y - right.position.y);
    for (const neighbour of neighbours) {
      const clearance = (SHARED_REALISATION_OPENING + (neighbour.opening ?? SHARED_REALISATION_OPENING)) / 2 + 14;
      if (Math.abs(neighbour.position.y - y) < clearance) y = neighbour.position.y + clearance;
    }
    const rule: RealizationRule = {
      id: makeId("realization-rule"), sources: [...realizationSources], logic: realizationLogic,
      position: { x, y },
      statement: { id: makeId("realization"), operator: "+", operand: realizationOperand.trim() },
    };
    commit((draft) => { draft.realizationRules ??= []; draft.realizationRules.push(rule); });
    selectSharedRealisation(rule.id);
    setRealizationSources([]);
    setRealizationOperand("");
    announce("Shared realisation created");
  }, [announce, commit, realizationSources, realizationLogic, realizationOperand, selectSharedRealisation]);

  const updateSelectedLabelStyle = useCallback((updater: (style: LabelStyle) => void) => {
    if (!selectedLabel) return;
    commit((draft) => {
      const system = draft.systems.find((item) => item.id === selectedLabel.systemId);
      if (system) return updater(ensureLabelStyle(system, selectedLabel));
      const group = draft.groups.find(item => item.id === selectedLabel.systemId);
      if (group) {
        const key = selectedLabel.kind === "entry" ? "labelStyle" : "nameTextStyle";
        updater(group[key] ??= {});
      }
    });
  }, [commit, selectedLabel]);

  const createRelation = useCallback((kind: RelationKind, sources: AnchorRef[], target: AnchorRef) => {
    const relation: Relation = { id: makeId("relation"), kind, sources, target };
    commit((draft) => draft.relations.push(relation));
    setTool(null);
    revealBranches();
    announce(`${relationLabel(kind)} created`);
  }, [announce, commit, revealBranches]);

  const toggleRuleSource = useCallback((anchor: AnchorRef) => {
    setRuleSources((current) => current.some((item) => item.systemId === anchor.systemId && item.key === anchor.key)
      ? current.filter((item) => item.systemId !== anchor.systemId || item.key !== anchor.key)
      : [...current, anchor]);
  }, []);

  const createRuleSystem = useCallback(() => {
    if (!ruleSources.length) return announce("Select at least one source feature");
    const labels = ruleFeatures.split(/[,，]/).map((label) => label.trim()).filter(Boolean);
    if (labels.length < 2) return announce("Enter at least two target features");
    const current = projectRef.current;
    const points = ruleSources.map((anchor) => resolveAnchor(current, anchor)).filter((point): point is Point => Boolean(point));
    if (points.length !== ruleSources.length) return announce("A source feature is no longer available");
    const system = makeSystem({ x: Math.max(...points.map(point => point.x)) + 185, y: 0 }, labels);
    system.position.y = points.reduce((sum, point) => sum + point.y, 0) / points.length - nodeHeight(system) / 2;
    const names = ruleSources.map((anchor) => current.systems.find((item) => item.id === anchor.systemId)?.features.find((item) => item.id === anchor.key)?.label ?? "feature");
    system.entryLabel = names.join(ruleLogic === "all" ? " & " : " / ");
    const relation: Relation = {
      id: makeId("relation"),
      kind: ruleSources.length === 1 ? "delicacy" : ruleLogic === "all" ? "conjunction" : "disjunction",
      sources: [...ruleSources],
      target: { systemId: system.id, kind: "system", key: "entry" },
    };
    commit((draft) => {
      draft.systems.push(system);
      draft.relations.push(relation);
      placeNewBranch(draft, ruleSources, [system]);
    });
    selectObject(system.id);
    setRuleSources([]);
    revealBranches();
    announce("Entry rule and next system created");
  }, [announce, commit, ruleFeatures, ruleLogic, ruleSources, revealBranches]);

  const createSimultaneousRule = useCallback(() => {
    if (!ruleSources.length) return announce("Select at least one source feature");
    const current = projectRef.current;
    const points = ruleSources.map(a => resolveAnchor(current, a)).filter(p => !!p);
    if (points.length !== ruleSources.length) return announce("A source feature is no longer available");
    const labels = (ruleFeatures.trim() || "x, y").split(/[,，]/).map(label => label.trim()).filter(Boolean);
    if (labels.length < 2) return announce("Enter at least two features for the first system");
    const centre = points.reduce((sum, point) => sum + point.y, 0) / points.length;
    const x = Math.max(...points.map(point => point.x)) + (points.length > 1 ? 275 : 185);
    const upper = makeSystem({ x, y: 0 }, labels);
    const lower = makeSystem({ x, y: 0 }, ["m", "n"]);
    const gap = 72;
    upper.position.y = centre - gap - nodeHeight(upper);
    lower.position.y = centre + gap;
    const group: SimultaneityGroup = {
      id: makeId("group"), label: "", systemIds: [upper.id, lower.id], labelStyle: {}, braceX: x - 52,
    };
    setGroupInputs(group, ruleSources, ruleLogic === "all" ? "conjunction" : "disjunction");
    commit(draft => {
      draft.systems.push(upper, lower);
      draft.groups.push(group);
      placeNewBranch(draft, ruleSources, [upper, lower]);
    });
    setRuleSources([]);
    selectObject(group.id, true);
    revealBranches();
    announce("Simultaneous system created");
  }, [announce, commit, ruleSources, ruleFeatures, ruleLogic, revealBranches]);

  const handleAnchorClick = useCallback((anchor: AnchorRef) => {
    if (!tool) return;
    if (tool.kind === "simultaneity") return;
    if (tool.kind === "recursive") {
      if (!tool.anchors.length) {
        if (anchor.kind !== "feature") return announce("Start at a feature or an empty node");
        setTool({ ...tool, anchors: [anchor] });
        return announce("Now choose the re-entry target");
      }
      if (tool.anchors[0].systemId === anchor.systemId && tool.anchors[0].kind === anchor.kind && tool.anchors[0].key === anchor.key) return;
      if (anchor.kind === "group") {
        // Make the two arms of the initial OR explicit. The return attaches to
        // the second (blank) one, never to a labelled feature or to the brace.
        commit(draft => {
          const group = draft.groups.find(g => g.id === anchor.systemId)!;
          const input = { id: makeId("entry"), label: "", isJunction: true };
          group.entryLogic = "disjunction";
          group.entrySources = [{ id: makeId("entry"), label: group.label, isJunction: group.entryIsJunction }, input];
          draft.relations.push({ id: makeId("relation"), kind: "recursive", sources: [tool.anchors[0]],
            target: { kind: "group-entry-feature", systemId: group.id, key: input.id }, autoReturn: true });
        });
        selectObject(anchor.systemId, true);
        revealBranches();
        return announce("Recursive system created");
      }
      if (projectRef.current.relations.some(r => r.kind === "recursive" && r.target.systemId === anchor.systemId &&
        r.target.kind === anchor.kind && r.target.key === anchor.key)) return announce("Choose a separate empty entry node for each return");
      createRelation("recursive", [tool.anchors[0]], anchor);
      return;
    }
    if (anchor.kind !== "feature") return announce("Choose a feature as the source");
    const exists = tool.anchors.some((item) => item.systemId === anchor.systemId && item.key === anchor.key);
    if (exists) return setTool({ ...tool, anchors: tool.anchors.filter(a => a.systemId !== anchor.systemId || a.key !== anchor.key) });
    if (tool.kind === "delicacy" && tool.anchors.length) return announce("Choose a target bracket or brace");
    const anchors = [...tool.anchors, anchor];
    setTool({ ...tool, anchors });
    announce(tool.kind === "delicacy" || anchors.length >= 2
      ? "Choose a target bracket or brace" : "Choose one more source feature");
  }, [announce, commit, createRelation, tool, revealBranches]);

  const handleEntryTargetClick = useCallback((systemId: string) => {
    if (!tool || !["delicacy", "conjunction", "disjunction"].includes(tool.kind)) return;
    const required = tool.kind === "delicacy" ? 1 : 2;
    if (tool.anchors.length < required) return;
    const project = projectRef.current;
    const group = project.groups.find(g => g.id === systemId);
    const targets = group?.systemIds ?? [systemId];
    if (wouldLoop(project, tool.anchors, targets)) return announce("Choose a downstream target or use Recursive System");
    if (group) {
      if (groupInputs(group).length) return announce("This group already has a linked entry");
      if (project.relations.some(r => r.target.systemId === group.id)) return announce("Remove the recursive entry before reconnecting this group");
      commit(draft => setGroupInputs(draft.groups.find(g => g.id === group.id)!, tool.anchors,
        tool.kind === "disjunction" ? "disjunction" : "conjunction"));
      selectObject(group.id, true);
      revealBranches();
      return announce("Simultaneous system linked");
    }
    if (project.relations.some(r => r.target.systemId === systemId)) return announce("This system already has an entry connection");
    createRelation(tool.kind as RelationKind, tool.anchors, { systemId, kind: "system", key: "entry" });
  }, [announce, commit, createRelation, tool, revealBranches]);

  const handleSystemClick = useCallback((systemId: string) => {
    if (tool?.kind === "simultaneity") {
      if (tool.systemIds.includes(systemId)) {
        setTool({ ...tool, systemIds: tool.systemIds.filter((id) => id !== systemId) });
        return;
      }
      if (projectRef.current.groups.some((group) => group.systemIds.includes(systemId))) {
        announce("This system already belongs to a simultaneous group");
        return;
      }
      setTool({ ...tool, systemIds: [...tool.systemIds, systemId] });
      return;
    }
    setSelectedSystemId(systemId);
    setSelectedGroupId(null);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setSelectedRelationId(null);
    setSelectedRealizationRuleId(null);
  }, [announce, tool]);

  function draggedElements(root: SVGGElement, attached: ReturnType<typeof attachedBranches>) {
    const elements: Element[] = [root];
    for (const node of root.ownerSVGElement!.querySelectorAll<SVGGElement>(".sn-system, .simultaneity-group, .sn-realization-rule")) {
      if (attached.members.has(node.dataset.systemId ?? "") || attached.groups.has(node.dataset.groupId ?? "")
        || attached.rules.has(node.dataset.ruleId ?? "")) elements.push(node);
    }
    return elements;
  }

  const startGroupDrag = useCallback((event: ReactPointerEvent<SVGGElement>, group: SimultaneityGroup) => {
    if (event.button !== 0 || tool || (event.target as Element).closest("[data-anchor]")) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedGroupId(group.id);
    setSelectedSystemId(null);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setSelectedRelationId(null);
    setSelectedRealizationRuleId(null);
    const before = cloneProject(projectRef.current);
    const attached = attachedBranches(before, group);
    const start = { x: event.clientX, y: event.clientY };
    const membersOnCanvas = draggedElements(event.currentTarget, attached);
    const snap = beginAlignment(event.currentTarget.querySelector(".sn-group-hit") ?? event.currentTarget,
      viewRef.current.zoom, setGuides, membersOnCanvas);
    let moved = false;
    const onMove = (moveEvent: PointerEvent) => {
      if (Math.hypot(moveEvent.clientX - start.x, moveEvent.clientY - start.y) < 3 && !moved) return;
      moved = true;
      const zoom = viewRef.current.zoom;
      const delta = snap({x:(moveEvent.clientX - start.x) / zoom, y:(moveEvent.clientY - start.y) / zoom});
      updateLive(draft => attached.translate(draft, delta));
    };
    const onUp = () => {
      setGuides([]);
      window.removeEventListener("pointercancel", onUp);
      if (moved) {
        const after = cloneProject(projectRef.current);
        after.modified = new Date().toISOString();
        projectRef.current = after;
        setProject(after);
        setHistory((items) => [...items, before].slice(-100));
        setFuture([]);
        suppressCanvasClickRef.current = true;
        window.setTimeout(() => { suppressCanvasClickRef.current = false; }, 0);
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }, [tool, updateLive]);

  const startSystemDrag = useCallback((event: ReactPointerEvent<SVGGElement>, system: SystemNode) => {
    if (tool?.kind === "simultaneity") return;
    if ((event.target as Element).closest("[data-anchor], [data-text-label]")) return;
    if (event.button !== 0) return;
    const group = projectRef.current.groups.find(item => item.systemIds.includes(system.id));
    const fixedX = group && bracePosition(group, projectRef.current);
    event.preventDefault();
    event.stopPropagation();
    setSelectedSystemId(system.id);
    setSelectedGroupId(null);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setSelectedRelationId(null);
    setSelectedStatementId(null);
    setSelectedRealizationRuleId(null);
    const before = cloneProject(projectRef.current);
    const start = { x: event.clientX, y: event.clientY };
    const original = before.systems.find(s => s.id === system.id)!;
    const origin = original.position;
    const hit = event.target as Element;
    const onBracket = !!hit.closest(".sn-resize-hit");
    let resizing = false;
    const whole = !!event.currentTarget.querySelector(".sn-move-hit");
    const attached = whole ? attachedBranches(before, system) : null;
    const ignored = attached ? draggedElements(event.currentTarget, attached) : [event.currentTarget];
    const snap = beginAlignment(event.currentTarget.querySelector(".sn-square-bracket,.sn-slanted-branch,.sn-junction-feature") ?? event.currentTarget,
      viewRef.current.zoom, setGuides, ignored);
    let moved = false;
    const onMove = (moveEvent: PointerEvent) => {
      if (!moved && Math.hypot(moveEvent.clientX - start.x, moveEvent.clientY - start.y) < 4) return;
      if (!moved) resizing = onBracket && Math.abs(moveEvent.clientX - start.x) >= Math.abs(moveEvent.clientY - start.y);
      moved = true;
      const zoom = viewRef.current.zoom;
      const delta = snap({x:(moveEvent.clientX - start.x) / zoom, y:(moveEvent.clientY - start.y) / zoom});
      updateLive((draft) => {
        const target = draft.systems.find((item) => item.id === system.id);
        if (!target) return;
        if (resizing && system.fit) {
          const min = Math.max(30, system.fit.required);
          const desired = system.fit.run + delta.x;
          if (desired <= min && system.fit.run <= min) {
            if (original.entryLength === undefined) delete target.entryLength;
            else target.entryLength = original.entryLength;
          } else target.entryLength = Math.max(min, desired);
          return;
        }
        if (attached) return attached.translate(draft, delta);
        const owner = draft.groups.find(item => item.id === group?.id);
        if (owner) owner.braceX = fixedX;
        const pushed = delta.x > 0 ? system.fit?.push ?? 0 : 0;
        target.position = {
          x: Math.max(fixedX == null ? -Infinity : fixedX + MIN_BRACE_SPACING, origin.x + pushed + delta.x),
          y: origin.y + delta.y,
        };
      });
    };
    const onUp = () => {
      setGuides([]);
      window.removeEventListener("pointercancel", onUp);
      if (!moved) {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        return;
      }
      const after = cloneProject(projectRef.current);
      after.modified = new Date().toISOString();
      projectRef.current = after;
      setProject(after);
      setHistory((items) => [...items, before].slice(-100));
      setFuture([]);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }, [tool, updateLive]);

  const startLabelDrag = useCallback((event: ReactPointerEvent<SVGTextElement>, label: LabelRef) => {
    if (event.button !== 0 || tool) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedGroupId(null);
    setSelectedSystemId(label.systemId);
    setSelectedLabel(label);
    setSelectedStatementId(null);
    setSelectedFeatureId(label.kind === "feature" ? label.key : null);
    setSelectedRealizationRuleId(null);
    const before = cloneProject(projectRef.current);
    const system = projectRef.current.systems.find((item) => item.id === label.systemId);
    if (!system) return;
    if (label.kind === "feature" && system.features.find(item => item.id === label.key)?.locked) {
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    const origin = { ...labelOffset(getLabelStyle(system, label)) };
    const start = { x: event.clientX, y: event.clientY };
    const snap = beginAlignment(event.currentTarget, viewRef.current.zoom, setGuides,
      [event.currentTarget.closest(".sn-feature") ?? event.currentTarget]);
    let moved = false;
    const onMove = (moveEvent: PointerEvent) => {
      if (!moved && Math.hypot(moveEvent.clientX - start.x, moveEvent.clientY - start.y) < 4) return;
      moved = true;
      const zoom = viewRef.current.zoom;
      const delta = snap({x:(moveEvent.clientX - start.x) / zoom, y:(moveEvent.clientY - start.y) / zoom});
      updateLive((draft) => {
        const target = draft.systems.find((item) => item.id === label.systemId);
        if (!target) return;
        const style = ensureLabelStyle(target, label);
        style.offset = { x: origin.x + delta.x, y: origin.y + delta.y };
      });
    };
    const onUp = () => {
      setGuides([]);
      window.removeEventListener("pointercancel", onUp);
      if (!moved) {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        return;
      }
      const after = cloneProject(projectRef.current);
      after.modified = new Date().toISOString();
      projectRef.current = after;
      setProject(after);
      setHistory((items) => [...items, before].slice(-100));
      setFuture([]);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }, [tool, updateLive]);

  const startRecursiveRouteDrag = useCallback((event: ReactPointerEvent<SVGCircleElement>, relation: Relation, index: 0 | 1, points: [Point, Point]) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedRelationId(relation.id);
    setSelectedSystemId(relation.target.kind === "group-entry-feature" ? relation.sources[0].systemId : relation.target.systemId);
    const before = cloneProject(projectRef.current);
    const start = { x: event.clientX, y: event.clientY };
    const original = points.map((point) => ({ ...point })) as [Point, Point];
    const onMove = (moveEvent: PointerEvent) => {
      const zoom = viewRef.current.zoom;
      updateLive((draft) => {
        const item = draft.relations.find((candidate) => candidate.id === relation.id);
        if (!item) return;
        const ends = recursiveEndpoints(sceneRef.current, item);
        if (!ends) return;
        const midpoint = { x: (ends.source.x + ends.target.x) / 2, y: (ends.source.y + ends.target.y) / 2 };
        const next = original.map((point) => ({ ...point })) as [Point, Point];
        next[index] = {
          x: original[index].x + (moveEvent.clientX - start.x) / zoom,
          y: original[index].y + (moveEvent.clientY - start.y) / zoom,
        };
        item.recursiveRoute = { points: next.map((point) => ({ x: point.x - midpoint.x, y: point.y - midpoint.y })) as [Point, Point] };
      });
    };
    const onUp = () => {
      const next = cloneProject(projectRef.current);
      next.modified = new Date().toISOString();
      projectRef.current = next;
      setProject(next);
      setHistory((items) => [...items, before].slice(-100));
      setFuture([]);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }, [updateLive]);


  const startCanvasPan = useCallback((event: ReactPointerEvent<SVGRectElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY };
    if (event.button === 0 && !event.shiftKey && !panMode) {
      const rectangle = svgRef.current?.getBoundingClientRect();
      if (!rectangle) return;
      const local = { x: start.x - rectangle.left, y: start.y - rectangle.top };
      let moved = false;
      const pointerId = event.pointerId;
      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        if (Math.hypot(moveEvent.clientX - start.x, moveEvent.clientY - start.y) < 5 && !moved) return;
        moved = true;
        setSelectionBox({ x: Math.min(local.x, moveEvent.clientX - rectangle.left), y: Math.min(local.y, moveEvent.clientY - rectangle.top),
          width: Math.abs(moveEvent.clientX - start.x), height: Math.abs(moveEvent.clientY - start.y) });
      };
      const cleanup = () => {
        setSelectionBox(null);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
      };
      const onCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId === pointerId) cleanup();
      };
      const onUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        cleanup();
        if (moved) {
          const a = eventToWorld(start.x, start.y);
          const b = eventToWorld(upEvent.clientX, upEvent.clientY);
          const left = Math.min(a.x, b.x), right = Math.max(a.x, b.x);
          const top = Math.min(a.y, b.y), bottom = Math.max(a.y, b.y);
          const current = sceneRef.current;
          const included = current.systems.filter((system) =>
            system.position.x >= left && system.position.x <= right && systemCentreY(system) >= top && systemCentreY(system) <= bottom);
          const includedIds = new Set(included.map((system) => system.id));
          const group = [...current.groups].sort((first, second) => second.systemIds.length - first.systemIds.length)
            .find((item) => item.systemIds.length >= 2 && item.systemIds.every((id) => includedIds.has(id)));
          const groupedIds = new Set(current.groups.flatMap((item) => item.systemIds));
          const canMerge = !tool && included.length === 2 &&
            included.every((system) => (system.kind ?? "delicacy") === "delicacy" && !groupedIds.has(system.id));
          setMergeSelection(canMerge ? [...includedIds] : []);
          setSelectedGroupId(group?.id ?? null);
          setSelectedSystemId(group || canMerge ? null : included[0]?.id ?? null);
          setSelectedFeatureId(null);
          setSelectedLabel(null);
          setSelectedRelationId(null);
          setSelectedRealizationRuleId(null);
          suppressCanvasClickRef.current = true;
          window.setTimeout(() => { suppressCanvasClickRef.current = false; }, 0);
        }
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
      return;
    }
    const origin = { ...viewRef.current.offset };
    const onMove = (moveEvent: PointerEvent) => updateLive((draft) => {
      draft.view.offset = { x: origin.x + moveEvent.clientX - start.x, y: origin.y + moveEvent.clientY - start.y };
    });
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }, [eventToWorld, tool, updateLive, panMode]);

  const handleWheel = useCallback((event: WheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    const rectangle = svgRef.current?.getBoundingClientRect();
    if (!rectangle) return;
    const old = viewRef.current;
    const pointerX = event.clientX - rectangle.left;
    const pointerY = event.clientY - rectangle.top;
    const zoom = Math.max(0.25, Math.min(3, old.zoom * Math.exp(-event.deltaY * 0.001)));
    const scale = zoom / old.zoom;
    updateLive((draft) => {
      draft.view.zoom = zoom;
      draft.view.offset = { x: pointerX - (pointerX - old.offset.x) * scale, y: pointerY - (pointerY - old.offset.y) * scale };
    });
  }, [updateLive]);

  const setZoom = useCallback((requested: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !Number.isFinite(requested)) return;
    const zoom = Math.max(0.25, Math.min(3, requested));
    if (zoom === projectRef.current.view.zoom) return;
    const centre = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
    updateLive((draft) => {
      const ratio = zoom / draft.view.zoom;
      draft.view.offset = {
        x: centre.x - (centre.x - draft.view.offset.x) * ratio,
        y: centre.y - (centre.y - draft.view.offset.y) * ratio,
      };
      draft.view.zoom = zoom;
    });
  }, [updateLive]);

  const drawingBounds = useCallback(() => {
    const bounds = projectBounds(sceneRef.current);
    let left = bounds.x, top = bounds.y;
    let right = left + bounds.width, bottom = top + bounds.height;
    svgRef.current?.querySelectorAll<SVGGraphicsElement>(".sn-system-name,.sn-statement-drag,.sn-label,.sn-example,.simultaneity-group,.sn-line").forEach((element) => {
      const box = element.getBBox();
      left = Math.min(left, box.x - 12);
      top = Math.min(top, box.y - 12);
      right = Math.max(right, box.x + box.width + 12);
      bottom = Math.max(bottom, box.y + box.height + 12);
    });
    return { x: left, y: top, width: right - left, height: bottom - top };
  }, []);

  const fitView = useCallback(() => {
    const container = canvasRef.current;
    if (!container || (!projectRef.current.systems.length && !projectRef.current.examples?.length)) return;
    const bounds = drawingBounds();
    const zoom = Math.max(0.25, Math.min(1.7, Math.min((container.clientWidth - 90) / bounds.width, (container.clientHeight - 90) / bounds.height)));
    updateLive((draft) => {
      draft.view.zoom = zoom;
      draft.view.offset = { x: (container.clientWidth - bounds.width * zoom) / 2 - bounds.x * zoom, y: (container.clientHeight - bounds.height * zoom) / 2 - bounds.y * zoom };
    });
  }, [drawingBounds, updateLive]);

  const centerView = useCallback(() => {
    const container = canvasRef.current;
    if (!container || (!projectRef.current.systems.length && !projectRef.current.examples?.length)) return;
    const bounds = drawingBounds();
    updateLive((draft) => {
      const zoom = draft.view.zoom;
      draft.view.offset = {
        x: container.clientWidth / 2 - (bounds.x + bounds.width / 2) * zoom,
        y: container.clientHeight / 2 - (bounds.y + bounds.height / 2) * zoom,
      };
    });
    announce("Drawing centered; layout unchanged");
  }, [announce, drawingBounds, updateLive]);

  const saveBrowser = useCallback(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(projectRef.current));
    announce("Saved in this browser");
  }, [announce]);

  const exportProject = useCallback(() => {
    downloadBlob(new Blob([JSON.stringify(projectRef.current, null, 2)], { type: "application/json" }), `${safeFilename(projectRef.current.name)}.snj`);
    announce("Project file downloaded");
  }, [announce]);

  const importProject = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result));
        const next = raw.version === 4 ? normalizeProject(raw) : migrateLegacyProject(raw);
        projectRef.current = next;
        setProject(next);
        setHistory([]);
        setFuture([]);
        setMergeSelection([]);
        setSelectedStatementId(null);
        setSelectedRealizationRuleId(null);
        setSelectedRelationId(null);
        setSelectedSystemId(next.systems[0]?.id ?? null);
        setSelectedGroupId(null);
        setSelectedFeatureId(null);
        setSelectedLabel(null);
        setTool(null);
        setRuleSources([]);
        setRealizationSources([]);
        announce("Project opened");
      } catch {
        announce("This project file is not valid");
      }
    };
    reader.readAsText(file);
  }, [announce]);

  const prepareSvg = useCallback(() => {
    if (!svgRef.current || (!projectRef.current.systems.length && !projectRef.current.examples?.length)) return null;
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll(".sn-resize-hit,.sn-move-hit,.sn-guides,.sn-canvas-background,.sn-selection-box,.sn-group-hit,.sn-system-hit,.sn-system-selection,.sn-feature-selection,.sn-text-selection,.sn-anchor,.sn-entry-target,.sn-route-handle,.sn-recursive-hit,.sn-statement-hit,.sn-rule-selected-dot").forEach((element) => element.remove());
    clone.querySelectorAll(".sn-realization-label").forEach(element => {
      for (const name of ["data-tip-x", "data-tip-y", "data-active", "data-locked"]) element.removeAttribute(name);
    });
    clone.querySelectorAll(".simultaneity-group.is-selected").forEach((element) => element.classList.remove("is-selected"));
    clone.querySelector(".sn-canvas-viewport")?.removeAttribute("transform");
    const bounds = drawingBounds();
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("viewBox", `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`);
    clone.setAttribute("width", String(Math.ceil(bounds.width)));
    clone.setAttribute("height", String(Math.ceil(bounds.height)));
    const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
    style.textContent = `.sn-line{fill:none;stroke:#111;stroke-width:1.35;stroke-linecap:round;stroke-linejoin:round}.sn-square-bracket,.sn-square-junction{stroke-linecap:butt;stroke-linejoin:miter}.sn-arrow{marker-end:url(#sn-arrowhead)}.sn-label{fill:#111}.sn-system-name{fill:#555;letter-spacing:.08em;font-variant:small-caps}.sn-realization-label{fill:#111}.sn-realization-arrow{stroke-width:1.2}`;
    clone.insertBefore(style, clone.firstChild);
    return { markup: new XMLSerializer().serializeToString(clone), bounds };
  }, [drawingBounds]);

  const exportSvg = useCallback(() => {
    const drawing = prepareSvg();
    if (!drawing) return announce("Add a system before exporting");
    downloadBlob(new Blob([drawing.markup], { type: "image/svg+xml;charset=utf-8" }), `${safeFilename(projectRef.current.name)}.svg`);
    announce("SVG exported");
  }, [announce, prepareSvg]);

  const exportRenderedDrawing = useCallback(async (format: "PNG" | "PDF") => {
    await document.fonts.ready;
    const drawing = prepareSvg();
    if (!drawing) return announce("Add a system before exporting");
    const filename = `${safeFilename(projectRef.current.name)}.${format.toLowerCase()}`;
    try {
      if (format === "PNG") {
        announce(`Rendering PNG at ${PNG_PPI} ppi…`);
        const { file, width, height } = await publicationPng(drawing.markup, drawing.bounds.width, drawing.bounds.height);
        downloadBlob(file, filename);
        announce(`PNG exported · ${PNG_PPI} ppi · ${width} × ${height} px`);
        return;
      }
      const canvas = await renderDrawing(drawing.markup, Math.ceil(drawing.bounds.width), Math.ceil(drawing.bounds.height), 3, true);
      const blob = await encodeDrawing(canvas, "image/jpeg");
      downloadBlob(drawingPdf(await blob.arrayBuffer(), canvas, drawing.bounds), filename);
      announce("PDF exported");
    } catch (error) {
      announce(format === "PNG" && error instanceof RangeError
        ? "Too large for 600 ppi PNG. Export SVG or split the diagram."
        : `Could not export ${format}. Try SVG instead.`);
    }
  }, [announce, prepareSvg]);

  const resetProject = useCallback(() => {
    const next = cloneProject(DEFAULT_PROJECT);
    next.modified = new Date().toISOString();
    projectRef.current = next;
    setProject(next);
    setHistory([]);
    setFuture([]);
    setMergeSelection([]);
    setSelectedSystemId(next.systems[0]?.id ?? null);
    setSelectedGroupId(null);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setTool(null);
    setRuleSources([]);
    announce("New project created");
  }, [announce]);

  const startSingleProject = useCallback((kind: SystemNode["kind"]) => {
    const next = cloneProject(DEFAULT_PROJECT);
    const labels = kind === "slanted" ? ["high", "median", "low"] : kind === "simul-delicacy" ? ["a", "b"] : ["x", "y"];
    const system = makeSystem({ x: 310, y: 150 }, labels, kind);
    next.systems = [system];
    next.relations = [];
    next.groups = [];
    next.modified = new Date().toISOString();
    projectRef.current = next;
    setProject(next);
    setHistory([]);
    setFuture([]);
    setMergeSelection([]);
    setSelectedSystemId(system.id);
    setSelectedGroupId(null);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setRuleSources([]);
    setTool(null);
    announce("New project created");
  }, [announce]);

  const startSimultaneousProject = useCallback(() => {
    const next = cloneProject(DEFAULT_PROJECT);
    const first = makeSystem({ x: 330, y: 135 }, ["b", "c"]);
    const second = makeSystem({ x: 330, y: 340 }, ["d", "e"]);
    next.systems = [first, second];
    next.groups = [{ id: makeId("group"), label: "a", systemIds: [first.id, second.id], labelStyle: {} }];
    next.modified = new Date().toISOString();
    projectRef.current = next;
    setProject(next);
    setHistory([]);
    setFuture([]);
    setMergeSelection([]);
    setSelectedSystemId(null);
    setSelectedGroupId(next.groups[0].id);
    setSelectedFeatureId(null);
    setSelectedLabel(null);
    setTool(null);
    setRuleSources([]);
    announce("New simultaneous system created");
  }, [announce]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.tagName === "SELECT" || target?.getAttribute("role") === "combobox") return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveBrowser();
      }
      if (event.key === "Escape") {
        setPanMode(false);
        setTool(null);
        setMergeSelection([]);
      }
      if (selectedStatement && ["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key)) {
        event.preventDefault();
        const amount = event.shiftKey ? 10 : 1;
        const key = selectedStatement.textLocked ? "offset" : "textOffset";
        commit(draft => {
          const item = realizationById(draft, selectedStatement.id);
          if (!item) return;
          const origin = item[key] ?? {x:0, y:0};
          item[key] = {
            x: origin.x + (event.key === "ArrowLeft" ? -amount : event.key === "ArrowRight" ? amount : 0),
            y: origin.y + (event.key === "ArrowUp" ? -amount : event.key === "ArrowDown" ? amount : 0)
          };
        });
        return;
      }
      if (!selectedFeature?.locked && selectedLabel && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        event.preventDefault();
        const amount = event.shiftKey ? 10 : 1;
        updateSelectedLabelStyle((style) => {
          const offset = labelOffset(style);
          style.offset = {
            x: offset.x + (event.key === "ArrowLeft" ? -amount : event.key === "ArrowRight" ? amount : 0),
            y: offset.y + (event.key === "ArrowUp" ? -amount : event.key === "ArrowDown" ? amount : 0),
          };
        });
      }
      if ((event.key === "Delete" || event.key === "Backspace") && selectedSystemId && selectedLabel?.kind === "entry" && selectedLabel.systemId === selectedSystemId) {
        event.preventDefault();
        updateSystem(selectedSystemId, (system) => { system.entryLabel = ""; system.entryIsJunction = true; });
        announce("Entry cleared to an unlabelled node");
      } else if ((event.key === "Delete" || event.key === "Backspace") && selectedSystemId) {
        event.preventDefault();
        if (example) commit(draft => { draft.examples = draft.examples?.filter(item => item.id !== example.id); });
        else if (entrySelected) editEntry(null);
        else if (!selectedFeature && !selectedRelation && !selectedRealizationRule) removeSystem(selectedSystemId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [announce, commit, selectedStatement, redo, removeSystem, saveBrowser, example, entrySelected, selectedFeature, selectedRelation, selectedRealizationRule, selectedLabel, selectedSystemId, undo, updateSelectedLabelStyle, updateSystem]);

  return (
    <TooltipProvider delayDuration={300}>
      <main
        onPasteCapture={event => {
          const box = event.target;
          if (!(box instanceof HTMLTextAreaElement) || box.readOnly || box.disabled) return;
          const text = event.clipboardData.getData("text/plain");
          // Only transform the pasted fragment. Do not reinterpret existing content.
          const next = text.replace(/\uF0E0/g, "→").replace(/<-->|\uF0F3/g, "↔");
          if (next === text) return;
          event.preventDefault();
          box.setRangeText(next, box.selectionStart, box.selectionEnd, "end");
          box.dispatchEvent(new Event("input", { bubbles: true }));
        }}
        className={`editor-shell sn-editor-shell ${hideFormat ? "hide-format" : ""} ${leftCollapsed ? "is-left-collapsed" : ""} ${rightCollapsed ? "is-right-collapsed" : ""}`}>
        <header className="editor-toolbar">
          <div className="brand-lockup" aria-label="System Network Editor">
            <span className="brand-mark" aria-hidden="true"><span>→</span><b>[</b></span>
            <div><BrandTitle /></div>
          </div>
          <textarea rows={1} className="project-title-input" value={project.name} onChange={(event) => commit((draft) => { draft.name = event.target.value; })} aria-label="Project name" />
          <Button size="sm" title="Toggle formatting and layout" variant="ghost" aria-expanded={!hideFormat}
            onClick={() => setHideFormat(!hideFormat)}>Aa {hideFormat ? "▾" : "▴"}</Button>
          {!hideFormat && <TextFormatting tools={selectedStatement && (
            <div className="sn-drawing-tools">
              <button type="button" aria-label="Reset text position" title="Reset text position to arrow centre"
                disabled={selectedStatement.textLocked || !selectedStatement.textOffset}
                onClick={() => changeStatement(selectedStatement.id, {textOffset: undefined})}><RotateCcw /></button>
            </div>
          )} scope={formatScope} targetKey={formatKey} typography={project.typography} style={textStyle}
            systemName={formatSystemName} statement={selectedStatement} onChange={updateTextFormatting}>

            {selectedStatement ? <div className={selectedRealizationRule ? "layout-tools sn-shared-tools" : "layout-tools"} role="group" aria-label="Realisation layout">
              {(["x","y"] as const).map(axis => <label key={axis}>Text {axis.toUpperCase()}
                <input type="number" step="any" disabled={selectedStatement.textLocked}
                  value={Number((selectedStatement.textOffset?.[axis] ?? 0).toFixed(2))}
                  onChange={event => changeStatement(selectedStatement.id, {textOffset: {...(selectedStatement.textOffset ?? {x:0, y:0}), [axis]: Number(event.target.value)}})} />
              </label>)}
              {(["x","y"] as const).map(axis => <label key={axis}>Start {axis.toUpperCase()}
                <input type="number" step="any" value={Number((selectedStatement.offset?.[axis] ?? 0).toFixed(2))}
                  onChange={event => changeStatement(selectedStatement.id, {offset: {...(selectedStatement.offset ?? {x:0, y:0}), [axis]: Number(event.target.value)}})} />
              </label>)}
              {(["dx","dy"] as const).map(key => <label key={key}>{key === "dx" ? "Run ↘" : "Drop ↘"}
                <input type="number" min="4" max="200" value={selectedStatement[key] ?? activeLength}
                  onChange={event => changeStatement(selectedStatement.id, {[key]: Math.max(4, Math.min(200, Number(event.target.value) || 12))})} />
              </label>)}
              {selectedRealizationRule && <>
              <label className="field-label">Source line shape<Select value={selectedRealizationRule.routing ?? "orthogonal"} onValueChange={(routing: "orthogonal" | "angled") => updateRealizationRule((rule) => { rule.routing = routing; })}><SelectTrigger className="field-select"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="orthogonal">Right angle</SelectItem><SelectItem value="angled">Straight to shared entry</SelectItem></SelectContent></Select></label>
              <>
                <label>Entry X<input type="number" value={selectedRealizationRule.position.x + ruleShift} onChange={(event) => updateRealizationRule((rule) => { rule.position.x = (Number(event.target.value) || 0) - ruleShift; })} /></label>
                <label>Entry Y<input type="number" value={selectedRealizationRule.position.y} onChange={(event) => updateRealizationRule((rule) => { rule.position.y = Number(event.target.value) || 0; })} /></label>
                <label>Opening<input type="number" min="24" max="180" value={selectedRealizationRule.opening ?? SHARED_REALISATION_OPENING} onChange={(event) => updateRealizationRule((rule) => { rule.opening = Math.max(24, Math.min(180, Number(event.target.value) || SHARED_REALISATION_OPENING)); })} /></label>
              </>
              </>}
            </div> : selectedRelation ? [selectedRelation].map(relation => <div className="layout-tools" key={relation.id}>
                    {relation.kind === "disjunction" && <><label >Entry shape
                      <Select value={relation.routing ?? "auto"} onValueChange={(value: "auto" | "orthogonal" | "trapezoid" | "angled") => commit((draft) => {
                        const item = draft.relations.find((candidate) => candidate.id === relation.id);
                        if (item) item.routing = value;
                      })}>
                        <SelectTrigger className="field-select"><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="auto">Auto (follow next system)</SelectItem><SelectItem value="orthogonal">Right-angle bracket</SelectItem><SelectItem value="trapezoid">Open trapezoid</SelectItem><SelectItem value="angled">Angled polyline</SelectItem></SelectContent>
                      </Select>
                    </label>
                    {(relation.routing === undefined || relation.routing === "auto" || relation.routing === "trapezoid") && <>
                      <label >Distance<input  type="number" min="36" max="300" value={relation.disjunctionShape?.distance ?? 62} onChange={(event) => commit((draft) => {
                        const item = draft.relations.find((candidate) => candidate.id === relation.id);
                        if (item) item.disjunctionShape = { distance: Math.max(36, Math.min(300, Number(event.target.value) || 62)), opening: item.disjunctionShape?.opening ?? 64 };
                      })} /></label>
                      <label >Opening<input  type="number" min="24" max="180" value={relation.disjunctionShape?.opening ?? 64} onChange={(event) => commit((draft) => {
                        const item = draft.relations.find((candidate) => candidate.id === relation.id);
                        if (item) item.disjunctionShape = { distance: item.disjunctionShape?.distance ?? 62, opening: Math.max(24, Math.min(180, Number(event.target.value) || 64)) };
                      })} /></label>
                    </>}</>}

              {relation.kind === "recursive" && <>
                      {relation.recursiveRoute && <Button variant="ghost" size="sm" className="wide-action" onClick={() => commit((draft) => {
                        const item = draft.relations.find((candidate) => candidate.id === relation.id);
                        if (item) delete item.recursiveRoute;
                      })}>Reset route</Button>}

              </>}
            </div>) : example ? <div className="layout-tools">
              {(["x","y"] as const).map(axis => <label key={axis}>{axis.toUpperCase()}
                <input type="number" value={Number(example.position[axis].toFixed(2))}
                  onChange={event => commit(draft => {
                    const box = draft.examples?.find(item => item.id === example.id);
                    if (box) box.position[axis] = Number(event.target.value);
                  })} />
              </label>)}
            </div> : (selectedSystem || selectedGroup) ? <div className="layout-tools">
              {!selectedFeature && braceControl}
              {initialSystem?.fit && !selectedFeature && !selectedLabel && <>
                <label title="Drag the arrow to move the system. Drag the bracket to resize.">
                  Arrow length
                  <input key={initialSystem.id + initialSystem.fit.run} type="number"
                    min={Math.max(30, initialSystem.fit.required)} step={1}
                    defaultValue={Math.round(initialSystem.fit.run)}
                    onKeyDown={e => {
                      if (e.key === "Escape") e.currentTarget.value = String(Math.round(initialSystem.fit!.run));
                      if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
                    }}
                    onBlur={e => {
                      const field = e.currentTarget;
                      const n = field.valueAsNumber;
                      const current = Math.round(initialSystem.fit!.run);
                      if (!Number.isFinite(n) || Math.round(n) === current) { field.value = String(current); return; }
                      const length = Math.max(30, Math.round(n));
                      field.value = String(Math.max(length, initialSystem.fit!.required));
                      updateSystem(initialSystem.id, item => { item.entryLength = length; });
                    }} />
                </label>
                {initialSystem.entryLength !== undefined && <Button variant="ghost" size="sm"
                  title="Return to automatic arrow length" aria-label="Reset arrow length"
                  onClick={() => updateSystem(initialSystem.id, s => { delete s.entryLength; })}>
                  <RotateCcw aria-hidden="true" />
                </Button>}
              </>}
              {selectedSystem && !selectedFeature && (
                <label title="Feature spacing in pixels">Feature spacing
                  <input  type="number" min="42" step="1" value={spacingDraft}
                    onChange={(event) => setSpacingDraft(event.target.value)}
                    onBlur={() => {
                      const value = Math.max(42, Number(spacingDraft) || 52);
                      setSpacingDraft(String(value));
                      if (value !== (selectedSystem.featureSpacing ?? 52)) updateSystem(selectedSystem.id, (system) => { system.featureSpacing = value; });
                    }}
                    onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
                </label>

              )}
              {selectedLabel && selectedLabel.systemId === (selectedGroup?.id ?? selectedSystem?.id) && <>
                {(["x","y"] as const).map(axis => <label key={axis}>{axis.toUpperCase()}
                  <input type="number" step="any" disabled={!!selectedFeature?.locked}
                    value={Number((textStyle?.offset?.[axis] ?? 0).toFixed(2))}
                    onChange={event => updateSelectedLabelStyle(style => {
                      style.offset = {...labelOffset(style), [axis]: Number(event.target.value)};
                    })} />
                </label>)}
                <label>Weight<select aria-label="Weight" value={textStyle?.fontWeight ?? project.typography.fontWeight}
                  onChange={event => updateTextFormatting({fontWeight: Number(event.target.value) as 400 | 600 | 700})}>
                  <option value="400">Regular</option><option value="600">Semibold</option><option value="700">Bold</option>
                </select></label>
                <label>Style<select aria-label="Style" value={textStyle?.fontStyle ?? "normal"}
                  onChange={event => updateTextFormatting({fontStyle: event.target.value as FontStyle})}>
                  <option value="normal">Normal</option><option value="italic">Italic</option>
                </select></label>
                <Button variant="ghost" size="sm" title={selectedFeature?.locked ? "Reset weight and style" : "Reset position, weight and style"}
                  onClick={() => updateSelectedLabelStyle(style => {
                    if (!selectedFeature?.locked) delete style.offset;
                    delete style.fontWeight;
                    delete style.fontStyle;
                  })}>Reset</Button>
              </>}
            </div> : null}
          </TextFormatting>}
          <div className="toolbar-divider" />
          <div className="toolbar-group">
            <AlertDialog>
              <Tooltip>
                <TooltipTrigger asChild><AlertDialogTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="New project"><FilePlus2 /></Button></AlertDialogTrigger></TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={8}>New project</TooltipContent>
              </Tooltip>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>Create a new project?</AlertDialogTitle><AlertDialogDescription>Download the current project first if you want to keep a separate copy.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter className="new-project-options"><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={resetProject}>Start single system</AlertDialogAction><AlertDialogAction onClick={startSimultaneousProject}>Start simultaneous system</AlertDialogAction><AlertDialogAction onClick={() => startSingleProject("slanted")}>Start slanted system</AlertDialogAction><AlertDialogAction onClick={() => startSingleProject("simul-delicacy")}>Start combined selection</AlertDialogAction></AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <ToolButton label="Open .snj project" onClick={() => fileInputRef.current?.click()}><FolderOpen /></ToolButton>
            <ToolButton label="Save in this browser" onClick={saveBrowser}><Save /></ToolButton>
            <ToolButton label="Download project file" onClick={exportProject}><FileDown /></ToolButton>
            <input ref={fileInputRef} type="file" accept=".snj,.json,application/json" hidden onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) importProject(file);
              event.target.value = "";
            }} />
          </div>
          <div className="toolbar-divider" />
          <div className="toolbar-group">
            <ToolButton label="Undo" onClick={undo} disabled={!history.length}><Undo2 /></ToolButton>
            <ToolButton label="Redo" onClick={redo} disabled={!future.length}><Redo2 /></ToolButton>
            <ToolButton label="Drag canvas" aria-pressed={panMode} onClick={() => setPanMode(!panMode)}><Hand /></ToolButton>
            <ToolButton label="Auto center (keep layout and zoom)" onClick={centerView}><Grid2X2 /></ToolButton>
            <ToolButton label="Fit view" onClick={fitView}><Maximize2 /></ToolButton>
            <ToolButton label="Zoom out" onClick={() => setZoom(project.view.zoom * 0.85)}><ZoomOut /></ToolButton>
            <input className="sn-zoom-input" key={project.view.zoom} inputMode="decimal"
              aria-label="Zoom percentage" title="Zoom percentage (25–300%)"
              defaultValue={`${Math.round(project.view.zoom * 100)}%`}
              onFocus={(event) => event.currentTarget.select()}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
                if (event.key === "Escape") {
                  event.currentTarget.value = `${Math.round(project.view.zoom * 100)}%`;
                  event.currentTarget.blur();
                }
              }}
              onBlur={(event) => {
                const input = event.currentTarget;
                const percentage = input.value.trim().replace(/\s*%$/, "");
                const shown = Math.round(project.view.zoom * 100);
                if (/^\d+(?:\.\d+)?$/.test(percentage) && Number(percentage) !== shown) setZoom(Number(percentage) / 100);
                input.value = `${shown}%`;
              }} />
            <ToolButton label="Zoom in" onClick={() => setZoom(project.view.zoom * 1.18)}><ZoomIn /></ToolButton>
          </div>
          <div className="toolbar-spacer" />
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="ghost" size="sm"><BookOpen /> How to use</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>How to use</AlertDialogTitle>
                <AlertDialogDescription>Choose a guide to get started. Contact developer: 202309057@uibe.edu.cn</AlertDialogDescription>
              </AlertDialogHeader>
              <div style={{ display: "grid", gap: "12px" }}>
                <Button asChild><a href={USER_GUIDE_URL} download><Download /> Download the User Manual</a></Button>
                <Button variant="outline" asChild><a href={QUICK_REFERENCE_URL} download><Download /> Download the Quick Reference</a></Button>
                <p style={{fontSize:"14px", color:"#737373", marginTop:"4px"}}>Video walkthrough: TBD</p>
              </div>
              <AlertDialogFooter><AlertDialogCancel>Close</AlertDialogCancel></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <div className="export-group">
            <Button variant="outline" size="sm" title={`Transparent PNG ${PNG_PPI} pixels per inch`} onClick={() => exportRenderedDrawing("PNG")}><Download /> PNG </Button>
            <Button variant="outline" size="sm" onClick={() => exportRenderedDrawing("PDF")}><Download /> PDF</Button>
            <Button size="sm" onClick={exportSvg}><Download /> SVG</Button>
          </div>
        </header>

        <aside className="template-panel" aria-label="Systemic conventions">
          <button type="button" className="panel-toggle panel-toggle-left" aria-label={leftCollapsed ? "Expand conventions sidebar" : "Collapse conventions sidebar"} title={leftCollapsed ? "Expand conventions" : "Collapse conventions"} aria-expanded={!leftCollapsed} onClick={() => setLeftCollapsed((value) => !value)}>
            {leftCollapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
            {leftCollapsed && <span>Conventions</span>}
          </button>
          <div className="panel-heading"><div><span className="panel-kicker">Systemic conventions</span><h2>{leftMode === "build" ? "Build from features" : "Structures & relations"}</h2></div><span className="panel-count">{TOOL_META.length}</span></div>
          <div className="left-mode-tabs" role="group" aria-label="Left panel mode">
            <button type="button" className={leftMode === "conventions" ? "is-active" : ""} aria-pressed={leftMode === "conventions"} onClick={() => setLeftMode("conventions")}>Conventions</button>
            <button type="button" className={leftMode === "build" ? "is-active" : ""} aria-pressed={leftMode === "build"} onClick={() => { setTool(null); setLeftMode("build"); }}>Build from features</button>
          </div>
          {leftMode === "conventions" ? <>
          <div className="template-scroll">
            {TOOL_META.map((item, index) => {
              const active = !["basic", "simultaneity", "slanted", "simul-delicacy"].includes(item.kind) && tool?.kind === item.kind;
              return (
                <button
                  key={item.kind}
                  type="button"
                  className={`template-card ${active ? "is-active" : ""}`}
                  onClick={() => {
                    setPanMode(false);
                    if (item.kind === "basic") return addSystem();
                    if (item.kind === "simultaneity") return addSimultaneousSystem();
                    if (item.kind === "slanted" || item.kind === "simul-delicacy") return addSystem(undefined, item.kind);
                    setMergeSelection([]);
                    setTool(active ? null : { kind: item.kind, anchors: [], systemIds: [] });
                    setSelectedFeatureId(null);
                    setSelectedLabel(null);
                  }}
                >
                  <span className="template-index">{String(index + 1).padStart(2, "0")}</span>
                  <span className="template-preview"><TemplatePreview kind={item.kind} /></span>
                  <span className="template-copy"><strong>{item.name}</strong><small>{item.description}</small></span>
                </button>
              );
            })}
          </div>
          <div className={`convention-instruction ${tool ? "is-active" : ""}`}>
            <Braces aria-hidden="true" />
            <div><strong>{tool ? TOOL_META.find((item) => item.kind === tool.kind)?.name : "How to build"}</strong><span>{toolInstruction(tool)}</span></div>
            {tool?.kind === "simultaneity" && <Button variant="outline" size="sm" disabled={tool.systemIds.length < (tool.groupId ? 1 : 2)} onClick={() => finishGrouping(tool.systemIds, tool.groupId)}>Finish grouping</Button>}
            {tool && <Button variant="ghost" size="sm" onClick={() => setTool(null)}>Cancel</Button>}
          </div>
          <Button className="wide-action add-example" onClick={addExample}>+ Add example box</Button>
          </> : <div className="left-build-scroll">
          <section className="rule-builder">
            <h3>Build from features</h3>
            <p>Select features. Separate new labels with commas.</p>
            <div className="rule-source-list">
              {project.systems.flatMap((system) => system.features.map((feature) => {
                const active = ruleSources.some((source) => source.systemId === system.id && source.key === feature.id);
                return <button type="button" key={feature.id} aria-pressed={active} className={active ? "rule-source is-active" : "rule-source"} onClick={() => toggleRuleSource({ systemId: system.id, kind: "feature", key: feature.id })}>{isNode(feature) ? "○ node" : feature.label}<small>{system.name}</small></button>;
              }))}
            </div>
            <div className="rule-logic" role="group" aria-label="Entry condition logic">
              <button type="button" aria-pressed={ruleLogic === "all"} className={ruleLogic === "all" ? "is-active" : ""} onClick={() => setRuleLogic("all")}>All selected (AND)</button>
              <button type="button" aria-pressed={ruleLogic === "any"} className={ruleLogic === "any" ? "is-active" : ""} onClick={() => setRuleLogic("any")}>Any selected (OR)</button>
            </div>
            <label className="field-label">Next system features<textarea rows={1} className="field-input" value={ruleFeatures} onChange={(event) => setRuleFeatures(event.target.value)} placeholder="x, y" /></label>
            <Button size="sm" className="wide-action primary-next" onClick={createRuleSystem} disabled={!ruleSources.length}>Create next system</Button>
            <Button variant="outline" size="sm" className="wide-action" onClick={createSimultaneousRule} disabled={!ruleSources.length}>Create simultaneous system</Button>
          </section>
          </div>}
        </aside>

        <section ref={canvasRef} className="canvas-panel sn-canvas-panel" aria-label="System network drawing canvas">
          <svg
            ref={svgRef}
            className={panMode ? "network-canvas pan-active" : "network-canvas"}
            onWheel={handleWheel}
            onPointerDownCapture={(event) => {
              setSelectedStatementId(null);
              if (event.button === 0 && !event.shiftKey) setMergeSelection([]);
            }}
            onDoubleClick={(event) => {
              if ((event.target as Element).closest("[data-system-node], [data-group-node], [data-realisation]")) return;
              if (!panMode) addSystem(eventToWorld(event.clientX, event.clientY));
            }}
            onClick={() => {
              if (suppressCanvasClickRef.current) { suppressCanvasClickRef.current = false; return; }
              if (!tool) {
                setSelectedSystemId(null);
                setSelectedGroupId(null);
                setSelectedFeatureId(null);
                setSelectedLabel(null);
                setSelectedRelationId(null);
                setSelectedRealizationRuleId(null);
              }
            }}
          >
            <defs>
              <pattern id="sn-paper-grid" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.65" fill="#d8d8d5" /></pattern>
              <marker id="sn-arrowhead" viewBox="0 0 9 9" markerWidth="9" markerHeight="9" refX="8.8" refY="4.5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 L9 4.5 L0 9 Z" fill="#111" /></marker>
            </defs>
            <rect className="sn-canvas-background" x="0" y="0" width="100%" height="100%" fill="url(#sn-paper-grid)" onPointerDown={startCanvasPan} />
            <ActiveStatement.Provider value={selectedStatement?.id}>
            <g className="sn-canvas-viewport" transform={`translate(${project.view.offset.x} ${project.view.offset.y}) scale(${project.view.zoom})`}>
              {[...fanouts.values()].map((fanout, index) => <FanoutSvg key={index} fanout={fanout} />)}
              {scene.relations.map((relation) => <RelationSvg key={relation.id} relation={relation} project={scene} fanouts={fanouts}
                selected={selectedRelationId === relation.id}
                onSelect={(id) => { setSelectedGroupId(null); setSelectedRelationId(id); setSelectedRealizationRuleId(null); setSelectedSystemId(relation.target.kind === "group-entry-feature" ? relation.sources[0].systemId : relation.target.systemId); setSelectedFeatureId(null); setSelectedLabel(null); }}
                onDragRoute={startRecursiveRouteDrag} />)}
              {scene.realizationRules.map((rule) => <RealizationRuleSvg key={rule.id} rule={rule} project={scene} selected={selectedRealizationRuleId === rule.id}
                onSelect={() => selectSharedRealisation(rule.id)} onDrag={(event) => startStatementDrag(event, { ruleId: rule.id })} />)}
              {scene.systems.map((system) => (
                <SystemDiagram
                  key={system.id}
                  system={system}
                  typography={project.typography}
                  selected={selectedSystemId === system.id || Boolean(selectedGroup?.systemIds.includes(system.id))
                    || (canMergeSelection && mergeSelection.includes(system.id))
                    || (tool?.kind === "simultaneity" && tool.systemIds.includes(system.id))}
                  selectedFeatureId={!selectedStatement && selectedSystemId === system.id ? selectedFeatureId : null}
                  selectedLabel={selectedStatement ? null : selectedLabel}
                  hasIncoming={incomingSystemIds.has(system.id)}
                  hasRecursiveEntry={recursiveEntrySystemIds.has(system.id)}
                  memberBraceX={memberBraces.get(system.id)}
                  tool={tool}
                  sourceAnchors={tool?.anchors ?? []}
                  onSystemClick={handleSystemClick}
                  onSystemDragStart={startSystemDrag}
                  onStatementDrag={startStatementDrag}
                  onFeatureClick={(systemId, featureId, statementId) => {
                    setSelectedGroupId(null);
                    setSelectedRelationId(null);
                    setSelectedRealizationRuleId(null);
                    if (tool?.kind === "simultaneity") {
                      handleSystemClick(systemId);
                    } else if (tool) {
                      handleAnchorClick({ systemId, kind: "feature", key: featureId });
                    } else {
                      setSelectedSystemId(systemId);
                      setSelectedFeatureId(featureId);
                      setSelectedStatementId(statementId ?? null);
                      setSelectedLabel({ systemId, kind: "feature", key: featureId });
                    }
                  }}
                  onAnchorClick={handleAnchorClick}
                  onEntryTargetClick={handleEntryTargetClick}
                  onLabelClick={(label) => {
                    if (tool?.kind === "simultaneity") return handleSystemClick(label.systemId);
                    setSelectedGroupId(null);
                    setSelectedRelationId(null);
                    setSelectedRealizationRuleId(null);
                    setSelectedSystemId(label.systemId);
                    setSelectedFeatureId(label.kind === "feature" ? label.key : null);
                    setSelectedStatementId(null);
                    setSelectedLabel(label);
                  }}
                  onLabelDragStart={startLabelDrag}
                />
              ))}
              {scene.groups.map((group) => <GroupSvg key={group.id} group={group} project={scene} selected={selectedGroupId === group.id} tool={tool}
                onSelect={(id, kind) => { setSelectedGroupId(id); setSelectedSystemId(null); setSelectedFeatureId(null); setSelectedLabel(kind ? { systemId: id, kind, key: kind } : null); setSelectedRelationId(null); setSelectedRealizationRuleId(null); }}
                onAnchorClick={handleAnchorClick} onDragStart={startGroupDrag} onEntryTargetClick={handleEntryTargetClick} />)}
              {[...scene.systems, ...scene.groups].map(owner => {
                const statement = owner.entryStatement;
                if (!statement) return null;
                let anchor: Point;
                let style: LabelStyle | undefined;
                if ("systemIds" in owner) {
                  if (groupInputs(owner).length) return null;
                  const members = scene.systems.filter(item => owner.systemIds.includes(item.id));
                  if (!members.length) return null;
                  style = owner.labelStyle;
                  const {middle} = groupGeometry(owner, scene);
                  anchor = { x: bracePosition(owner, scene) - 26 - (owner.fit?.extension ?? 0) - entryClearance(statement, project.typography, 8, style) + labelOffset(style).x, y: middle + labelOffset(style).y };
                } else {
                  if (incomingSystemIds.has(owner.id) || memberBraces.has(owner.id)) return null;
                  style = owner.entryTextStyle;
                  anchor = conditionPoint(owner);
                  anchor.x -= entryClearance(statement, project.typography, 80, style);
                  if (recursiveEntrySystemIds.has(owner.id)) anchor.y += 17;
                }
                const x = anchor.x + (statement.offset?.x ?? 0);
                const label = "systemIds" in owner ? owner.label : owner.entryLabel;
                const y = anchor.y + 5 + (label.split("\n").length - 1) * .6 * (style?.fontSize ?? project.typography.fontSize) + (statement.offset?.y ?? 0);
                const length = (statement.fontSize ?? style?.fontSize ?? project.typography.fontSize) * .75;
                const end = { x: x + (statement.dx ?? length), y: y + (statement.dy ?? length) };
                return <g key={statement.id} data-realisation={statement.id} className="sn-statement-drag" data-system-node="true"
                  onPointerDown={event => dragObject(event, owner)} onClick={event => event.stopPropagation()}>
                  <Statement path={["M", x, y, "L", end.x, end.y].join(" ")} end={end} statement={statement} arrowLength={length} typography={project.typography} base={style} />
                </g>;
              })}
              {project.examples?.map(box => {
                const style = labelSvgStyle(project.typography, box.style);
                const lines = box.text.split("\n");
                const width = Math.max(60, ...lines.map(line => measureLine(line, style).width + 24));
                const height = lines.length * style.fontSize * 1.2 + 16;
                const { x, y } = box.position;
                return <g key={box.id} className="sn-example" data-system-node="true"
                  onPointerDown={event => dragObject(event, box)} onClick={event => event.stopPropagation()}>
                  <rect x={x - width / 2} y={y - height / 2} width={width} height={height} fill="transparent" stroke="#111" />
                  {box.id === example?.id && <rect className="sn-text-selection" x={x - width / 2 - 4} y={y - height / 2 - 4} width={width + 8} height={height + 8} />}
                  <Lines x={x} y={y} style={style} textAnchor="middle" dominantBaseline="middle">{box.text}</Lines>
                </g>;
              })}
              {guides.length > 0 && <g className="sn-guides" pointerEvents="none" aria-hidden="true">
                {guides.map(({axis,at,from,to}) => <line key={axis} vectorEffect="non-scaling-stroke"
                  x1={axis === "x" ? at : from} x2={axis === "x" ? at : to}
                  y1={axis === "y" ? at : from} y2={axis === "y" ? at : to} />)}
              </g>}
            </g>
            </ActiveStatement.Provider>
            {selectionBox && <rect className="sn-selection-box" x={selectionBox.x} y={selectionBox.y} width={selectionBox.width} height={selectionBox.height} />}
          </svg>
          {canMergeSelection && <div className="sn-merge-selection" role="group" aria-label="Two single systems selected">
            <Button size="sm" onClick={() => finishGrouping(mergeSelection, undefined, true)}>Merge into simultaneous system</Button>
            <Button size="sm" variant="outline" onClick={() => setMergeSelection([])}>Cancel</Button>
          </div>}
          {tool && <div className="canvas-note"><span className="canvas-note-dot" />{toolInstruction(tool)}</div>}
          <div className="canvas-coordinates">{project.systems.length} systems · {project.relations.length + project.groups.filter(g => groupInputs(g).length).length} relations</div>
        </section>

        <aside className="properties-panel" aria-label="Properties"
          onFocusCapture={event => {
            if ((event.target as Element).matches("textarea") && !(event.target as Element).closest(".sn-statement-editor")) setSelectedStatementId(null);
          }}>
          <button type="button" className="panel-toggle panel-toggle-right" aria-label={rightCollapsed ? "Expand properties sidebar" : "Collapse properties sidebar"} title={rightCollapsed ? "Expand properties" : "Collapse properties"} aria-expanded={!rightCollapsed} onClick={() => setRightCollapsed((value) => !value)}>
            {rightCollapsed ? <PanelRightOpen aria-hidden="true" /> : <PanelRightClose aria-hidden="true" />}
            {rightCollapsed && <span>Properties</span>}
          </button>
          <div className="panel-heading properties-heading"><div><span className="panel-kicker">Inspector</span><h2>{example ? "Example box" : selectedRealizationRule ? "Shared realisation" : selectedGroup ? "Simultaneous system entry" : selectedRelation ? "Relation properties" : selectedFeature ? "Feature properties" : selectedSystem ? "System properties" : canMergeSelection ? "Two systems selected" : "Nothing selected"}</h2></div>{(selectedRealizationRule || selectedGroup || selectedSystem) && <span className="type-chip">{selectedRealizationRule ? "realisation" : selectedGroup ? "group" : selectedRelation ? "relation" : selectedFeature ? "feature" : "system"}</span>}</div>
          {example ? <div className="properties-scroll">
            <section className="property-section">
              <label className="field-label">Example text
                <textarea className="field-input example-input" rows={5} value={example.text}
                  onChange={event => commit(draft => { draft.examples!.find(item => item.id === example.id)!.text = event.target.value; })} />
              </label>
              <Button variant="outline" onClick={() => {
                commit(draft => { draft.examples = draft.examples?.filter(item => item.id !== example.id); });
                setSelectedSystemId(null);
              }}>Delete example</Button>
            </section>
          </div> : selectedRealizationRule ? <div className="properties-scroll">
            <section className="property-section">
              <div className="property-section-title"><span>01</span> Shared entry</div>
              <p className="empty-property">{selectedRealizationRule.sources.map((source) => project.systems.find((system) => system.id === source.systemId)?.features.find((feature) => feature.id === source.key)?.label || "feature").join(selectedRealizationRule.logic === "all" ? " & " : " / ")}</p>
              <label className="field-label">Entry logic<Select value={selectedRealizationRule.logic} onValueChange={(logic: "all" | "any") => updateRealizationRule((rule) => { rule.logic = logic; })}><SelectTrigger className="field-select"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Conjunctive (AND)</SelectItem><SelectItem value="any">Disjunctive (OR)</SelectItem></SelectContent></Select></label>
            </section>
            <section className="property-section">
              <div className="property-section-title"><span>02</span> Realisation statement</div>
              {statementLock}
              <label className="field-label">Statement text<textarea rows={1} className="field-input" value={selectedRealizationRule.statement.operand} onChange={(event) => updateRealizationRule((rule) => { rule.statement.operand = event.target.value; })} /></label>

              <Button variant="ghost" size="sm" className="wide-action delete-action" onClick={() => { commit((draft) => { draft.realizationRules = draft.realizationRules.filter((rule) => rule.id !== selectedRealizationRule.id); }); setSelectedRealizationRuleId(null); }}><Trash2 /> Delete shared realisation</Button>
            </section>
          </div> : selectedGroup ? (
            <div className="properties-scroll">
              <section className="property-section">
                <div className="property-section-title"><span>01</span> Shared entry condition</div>
                {entrySelected && statementLock}
                <div className="name-row"><span>System name</span><Switch checked={selectedGroup.showName ?? false} onCheckedChange={(checked) => commit((draft) => {
                  const group = draft.groups.find((item) => item.id === selectedGroup.id);
                  if (group) group.showName = checked;
                })} aria-label="Show this simultaneous system’s name" /></div>
                <textarea aria-label="System name" rows={1} className="field-input" value={selectedGroup.name ?? ""} placeholder="SYSTEM" onFocus={() => setSelectedLabel({ systemId: selectedGroup.id, kind: "name", key: "name" })} onChange={(event) => commit((draft) => {
                    const group = draft.groups.find((item) => item.id === selectedGroup.id);
                    if (group) group.name = event.target.value;
                  })} />

                {groupInputs(selectedGroup).length ? <>
                  <p className="field-label" style={{overflowWrap:"anywhere"}}>{entrySummary(selectedGroup)}</p>
                  {selectedGroup.linkedEntry && <div className="rule-logic" role="group" aria-label="Linked entry logic">
                    {(["conjunction", "disjunction"] as const).map(logic =>
                      <button type="button" key={logic} aria-pressed={selectedGroup.linkedEntry?.logic === logic}
                        className={selectedGroup.linkedEntry?.logic === logic ? "is-active" : ""}
                        onClick={() => commit(draft => {
                          const input = draft.groups.find(g => g.id === selectedGroup.id)?.linkedEntry;
                          if (input) input.logic = logic;
                        })}>{logic === "conjunction" ? "All selected (AND)" : "Any selected (OR)"}</button>)}
                  </div>}
                  <Button variant="outline" size="sm" className="wide-action" onClick={() => commit(draft => {
                    const group = draft.groups.find(g => g.id === selectedGroup.id);
                    if (group) setGroupInputs(group, []);
                  })}>Disconnect entry</Button>
                </> : <>
                  {!selectedGroup.entryLogic && <label className="field-label">Entry label
                    <textarea rows={1} className="field-input" value={selectedGroup.label} placeholder="Unlabelled node" onFocus={() => setSelectedLabel({ systemId: selectedGroup.id, kind: "entry", key: "entry" })} onChange={(event) => commit((draft) => {
                      const group = draft.groups.find((item) => item.id === selectedGroup.id);
                      if (group) { group.label = event.target.value; group.entryIsJunction = !event.target.value.trim(); }
                    })} />
                  </label>}
                  <label className="field-label">Entry logic
                    <Select value={selectedGroup.entryLogic ?? "single"} onValueChange={(value: "single" | "conjunction" | "disjunction") => commit((draft) => {
                      const group = draft.groups.find((item) => item.id === selectedGroup.id);
                      if (!group) return;
                      if (value === "single") {
                        if (group.entrySources?.[0]) { group.label = group.entrySources[0].label; group.entryIsJunction = Boolean(group.entrySources[0].isJunction || !group.label.trim()); }
                        const ids = new Set(group.entrySources?.map((item) => item.id) ?? []);
                        draft.relations = draft.relations.filter((relation) => ![...relation.sources, relation.target].some((anchor) => anchor.kind === "group-entry-feature" && anchor.systemId === group.id && ids.has(anchor.key)));
                        group.entryLogic = undefined;
                        group.entrySources = undefined;
                      } else {
                        group.entrySources ??= [{ id: makeId("entry"), label: group.label, isJunction: group.entryIsJunction }, { id: makeId("entry"), label: "feature" }];
                        group.entryLogic = value;
                      }
                    })}>
                      <SelectTrigger className="field-select"><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="single">Single entry</SelectItem><SelectItem value="conjunction">Conjunctive entry (AND)</SelectItem><SelectItem value="disjunction">Disjunctive entry (OR)</SelectItem></SelectContent>
                    </Select>
                  </label>
                  {selectedGroup.entryLogic && <>
                    <p className="empty-property">Each line below is an independent feature or connectable blank node of the shared entry.</p>
                    <div className="feature-editor-list">{selectedGroup.entrySources?.map((source, index) => <div className="feature-editor-row" key={source.id}>
                      <span className="feature-order">{String(index + 1).padStart(2, "0")}</span>
                      <textarea rows={1} className="feature-name-input" value={source.label} placeholder={source.isJunction ? "Unlabelled node" : "entry feature"} onChange={(event) => commit((draft) => {
                        const item = draft.groups.find((group) => group.id === selectedGroup.id)?.entrySources?.find((entry) => entry.id === source.id);
                        if (item) { item.label = event.target.value; item.isJunction = !item.label.trim(); }
                      })} />
                      <button type="button" className="icon-plain danger" aria-label={`Remove shared entry source ${index + 1}`} onClick={() => commit((draft) => {
                        const group = draft.groups.find((item) => item.id === selectedGroup.id);
                        if (!group?.entrySources) return;
                        group.entrySources = group.entrySources.filter((item) => item.id !== source.id);
                        draft.relations = draft.relations.filter((relation) => !relationTouchesFeature(relation, source.id));
                        if (group.entrySources.length < 2) {
                          group.label = group.entrySources[0]?.label ?? "";
                          group.entryIsJunction = Boolean(group.entrySources[0]?.isJunction || !group.label.trim());
                          group.entryLogic = undefined;
                          group.entrySources = undefined;
                          pruneInputs(draft);
                        }
                      })}><Trash2 /></button>
                    </div>)}</div>
                    <Button variant="outline" size="sm" className="wide-action" onClick={() => commit((draft) => {
                      draft.groups.find((item) => item.id === selectedGroup.id)?.entrySources?.push({ id: makeId("entry"), label: "feature" });
                    })}><Plus /> Add entry feature</Button>
                    <Button variant="outline" size="sm" className="wide-action" onClick={() => commit((draft) => {
                      draft.groups.find((item) => item.id === selectedGroup.id)?.entrySources?.push({ id: makeId("entry"), label: "", isJunction: true });
                    })}><Plus /> Add entry node (no label)</Button>
                  </>}
                </>}
                {!groupInputs(selectedGroup).length && entryEditor}
              </section>
              <section className="property-section">
                <div className="property-section-title"><span>02</span> Systems in this group</div>
                <p className="empty-property">{selectedGroup.systemIds.length} systems share this entry condition.</p>
                <Button variant="outline" size="sm" className="wide-action group-add" onClick={() => addSystemToGroup(selectedGroup.id)}><Plus /> Add system</Button>
                <Button variant="outline" size="sm" className="wide-action group-add" onClick={() => addSystemToGroup(selectedGroup.id, true)}><Plus /> Add empty node</Button>
                <Button variant="ghost" size="sm" className="wide-action group-add" onClick={() => setTool({ kind: "simultaneity", anchors: [], systemIds: [], groupId: selectedGroup.id })}><Plus /> Add existing system</Button>
              </section>
            </div>
          ) : selectedSystem ? (
            <div className="properties-scroll">
              {(selectedRelation || selectedFeature) && <button type="button" className="inspector-back" onClick={() => { setSelectedRelationId(null); setSelectedFeatureId(null); setSelectedLabel(null); }}>← System properties</button>}
              {!selectedRelation && !selectedFeature && <section className="property-section">
                <div className="property-section-title"><span>01</span> System</div>
                {entrySelected && statementLock}
                <label className="field-label">System convention
                  <Select value={selectedSystem.kind ?? "delicacy"} onValueChange={(value: NonNullable<SystemNode["kind"]>) => updateSystem(selectedSystem.id, (system) => { system.kind = value; })}>
                    <SelectTrigger className="field-select"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="delicacy">Single system</SelectItem><SelectItem value="slanted">Slanted system</SelectItem><SelectItem value="simul-delicacy">Combined selection</SelectItem></SelectContent>
                  </Select>
                </label>
                <div className="name-row"><span>System name</span><Switch checked={selectedSystem.showName ?? false} onCheckedChange={(checked) => updateSystem(selectedSystem.id, (system) => { system.showName = checked; })} aria-label="Show this system’s name" /></div>
                <textarea aria-label="System name" rows={1} className="field-input" value={selectedSystem.name} onFocus={() => setSelectedLabel({ systemId: selectedSystem.id, kind: "name", key: "name" })} onChange={(event) => updateSystem(selectedSystem.id, (system) => { system.name = event.target.value; })} />
                {!selectedSystem.entryLogic && !memberBraces.has(selectedSystem.id) && !incomingSystemIds.has(selectedSystem.id) &&
                  <label className="field-label">Entry condition<textarea rows={1} className="field-input" value={selectedSystem.entryLabel} placeholder="Unlabelled node" onFocus={() => { setSelectedFeatureId(null); setSelectedLabel({ systemId: selectedSystem.id, kind: "entry", key: "entry" }); }} onChange={(event) => updateSystem(selectedSystem.id, (system) => { system.entryLabel = event.target.value; system.entryIsJunction = !event.target.value.trim(); })} /></label>
                }
                {!incomingSystemIds.has(selectedSystem.id) && !memberBraces.has(selectedSystem.id) && <div className="simultaneous-group-editor">
                  <label className="field-label">Initial entry logic
                    <Select value={selectedSystem.entryLogic ?? "single"} onValueChange={(value: "single" | "conjunction" | "disjunction") => {
                      commit((draft) => {
                        const system = draft.systems.find((item) => item.id === selectedSystem.id);
                        if (!system) return;
                        if (value === "single") {
                          if (system.entrySources?.[0]) { system.entryLabel = system.entrySources[0].label; system.entryIsJunction = Boolean(system.entrySources[0].isJunction || !system.entryLabel.trim()); }
                          const ids = new Set(system.entrySources?.map((source) => source.id) ?? []);
                          draft.relations = draft.relations.filter((relation) => ![...relation.sources, relation.target].some((anchor) => anchor.systemId === system.id && anchor.kind === "entry-feature" && ids.has(anchor.key)));
                          system.entryLogic = undefined;
                          system.entrySources = undefined;
                        } else {
                          system.entrySources ??= [
                            { id: makeId("entry"), label: system.entryLabel, isJunction: system.entryIsJunction },
                            { id: makeId("entry"), label: "b" },
                          ];
                          system.entryLogic = value;
                        }
                      });
                      setSelectedLabel(null);
                    }}>
                      <SelectTrigger className="field-select"><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="single">Single entry</SelectItem><SelectItem value="conjunction">Conjunctive entry (AND)</SelectItem><SelectItem value="disjunction">Disjunctive entry (OR)</SelectItem></SelectContent>
                    </Select>
                  </label>
                  {selectedSystem.entryLogic && <>
                    <p className="empty-property">Each source is an independent feature or blank node. Drag the whole system to reposition the entry.</p>
                    <div className="feature-editor-list">{selectedSystem.entrySources?.map((source, index) => <div key={source.id} className="feature-editor-row">
                      <span className="feature-order">{String(index + 1).padStart(2, "0")}</span>
                      <textarea rows={1} className="feature-name-input" value={source.label} placeholder={source.isJunction ? "Unlabelled node" : "entry feature"} onChange={(event) => updateSystem(selectedSystem.id, (system) => {
                        const item = system.entrySources?.find((candidate) => candidate.id === source.id);
                        if (item) { item.label = event.target.value; item.isJunction = !item.label.trim(); }
                      })} />
                      <button type="button" className="icon-plain danger" aria-label={`Remove entry source ${index + 1}`} onClick={() => commit((draft) => {
                        const system = draft.systems.find((item) => item.id === selectedSystem.id);
                        if (!system?.entrySources) return;
                        system.entrySources = system.entrySources.filter((item) => item.id !== source.id);
                        draft.relations = draft.relations.filter((relation) => !relationTouchesFeature(relation, source.id));
                        if (system.entrySources.length < 2) {
                          system.entryLabel = system.entrySources[0]?.label ?? "";
                          system.entryIsJunction = Boolean(system.entrySources[0]?.isJunction || !system.entryLabel.trim());
                          system.entryLogic = undefined;
                          system.entrySources = undefined;
                          pruneInputs(draft);
                        }
                      })}><Trash2 /></button>
                    </div>)}</div>
                    <Button variant="outline" size="sm" className="wide-action" onClick={() => updateSystem(selectedSystem.id, (system) => { system.entrySources?.push({ id: makeId("entry"), label: "feature" }); })}><Plus /> Add entry feature</Button>
                    <Button variant="outline" size="sm" className="wide-action" onClick={() => updateSystem(selectedSystem.id, (system) => { system.entrySources?.push({ id: makeId("entry"), label: "", isJunction: true }); })}><Plus /> Add entry node (no label)</Button>
                  </>}
                </div>}
                {!memberBraces.has(selectedSystem.id) && !incomingSystemIds.has(selectedSystem.id) && entryEditor}
                {project.groups.filter((group) => group.systemIds.includes(selectedSystem.id)).map((group) => (
                  <div className="shared-entry-fields" key={group.id}>
                    {groupInputs(group).length || group.entryLogic ?
                      <button className="inspector-link" type="button" onClick={() => selectObject(group.id, true)}>
                        {entrySummary(group) || "Shared entry condition"} →</button> :
                    <label className="field-label">Shared entry condition
                      <textarea rows={1} className="field-input" value={group.label} placeholder="Unlabelled node" onChange={(event) => commit((draft) => {
                        const item = draft.groups.find((candidate) => candidate.id === group.id);
                        if (item) { item.label = event.target.value; item.entryIsJunction = !event.target.value.trim(); }
                      })} />
                    </label>}
                    <p className="empty-property">Simultaneous system · {group.systemIds.length} systems</p>
                    <Button variant="outline" size="sm" className="wide-action group-add" onClick={() => addSystemToGroup(group.id)}><Plus /> Add system</Button>
                <Button variant="outline" size="sm" className="wide-action group-add" onClick={() => addSystemToGroup(group.id, true)}><Plus /> Add empty node</Button>
                    <Button variant="ghost" size="sm" className="wide-action group-add" onClick={() => setTool({ kind: "simultaneity", anchors: [], systemIds: [], groupId: group.id })}><Plus /> Add existing system</Button>
                  </div>
                ))}
              </section>}

              {!selectedRelation && !selectedFeature && <section className="property-section">
                <div className="property-section-title"><span>02</span> Connections</div>
                {project.relations.filter((relation) => relationTouchesSystem(relation, selectedSystem.id)).map((relation) => <button type="button" className="inspector-link" key={relation.id} onClick={() => { setSelectedRelationId(relation.id); setSelectedFeatureId(null); setSelectedLabel(null); }}>{relationLabel(relation.kind)} →</button>)}
                {(project.realizationRules ?? []).filter((rule) => rule.sources.some((source) => source.systemId === selectedSystem.id)).map((rule) => <button type="button" className="inspector-link" key={rule.id} onClick={() => { setSelectedRealizationRuleId(rule.id); setSelectedSystemId(null); }}>Shared realisation → {rule.statement.operand}</button>)}
                {project.groups.filter(group => group.systemIds.includes(selectedSystem.id) || groupInputs(group).some(a => a.systemId === selectedSystem.id)).map((group) => <button type="button" className="inspector-link" key={group.id} onClick={() => { setSelectedGroupId(group.id); setSelectedSystemId(null); setSelectedRelationId(null); }}>Simultaneous system →</button>)}
                {!project.relations.some((relation) => relationTouchesSystem(relation, selectedSystem.id)) && !(project.realizationRules ?? []).some((rule) => rule.sources.some((source) => source.systemId === selectedSystem.id)) && !project.groups.some((group) => group.systemIds.includes(selectedSystem.id)) && <p className="empty-property">Use a convention on the left to connect systems.</p>}
              </section>}

              {!selectedRelation && !selectedFeature && <details className="property-section advanced-property">
                <summary>Create shared realisation from features</summary>
                <p className="empty-property">Select two or more features, then create a direct AND/OR entry to a realisation statement.</p>
                <div className="rule-source-list">
                  {project.systems.flatMap((system) => system.features.map((feature) => {
                    const active = realizationSources.some((source) => source.systemId === system.id && source.key === feature.id);
                    return <button type="button" key={feature.id} aria-pressed={active} className={active ? "rule-source is-active" : "rule-source"} onClick={() => setRealizationSources((current) => active ? current.filter((source) => source.systemId !== system.id || source.key !== feature.id) : [...current, { systemId: system.id, kind: "feature", key: feature.id }])}>{isNode(feature) ? "○ node" : feature.label}<small>{system.name}</small></button>;
                  }))}
                </div>
                <div className="rule-logic" role="group" aria-label="Shared realisation entry logic"><button type="button" className={realizationLogic === "all" ? "is-active" : ""} aria-pressed={realizationLogic === "all"} onClick={() => setRealizationLogic("all")}>AND</button><button type="button" className={realizationLogic === "any" ? "is-active" : ""} aria-pressed={realizationLogic === "any"} onClick={() => setRealizationLogic("any")}>OR</button></div>
                <label className="field-label">Statement text<textarea rows={1} className="field-input" value={realizationOperand} onChange={(event) => setRealizationOperand(event.target.value)} placeholder="realisation" /></label>
                <Button size="sm" className="wide-action" disabled={realizationSources.length < 2 || !realizationOperand.trim()} onClick={createRealizationRule}>Create shared realisation</Button>
              </details>}

              {selectedFeature && !selectedRelation && <section className="property-section">
                <div className="property-section-title"><span>01</span> Selected feature</div>
                <label className="compact-switch-field">Lock feature position
                  <Switch aria-label="Lock feature position" checked={!!selectedFeature.locked}
                    onCheckedChange={locked => updateSystem(selectedSystem.id, item => {
                      const feature = item.features.find(f => f.id === selectedFeature.id);
                      if (feature) feature.locked = locked;
                    })} />
                </label>
                <label className="field-label">Feature text<textarea rows={1} className="field-input feature-edit" value={selectedFeature.label} onChange={(event) => updateSystem(selectedSystem.id, (system) => { const feature = system.features.find((item) => item.id === selectedFeature.id); if (feature) { feature.label = event.target.value; feature.isJunction = !feature.label.trim(); } })} /></label>
                <label className="field-label">Superscript (e.g. I or T)<textarea rows={1} className="field-input" value={selectedFeature.superscript ?? ""} placeholder="I / T" onChange={(event) => updateSystem(selectedSystem.id, (system) => { const feature = system.features.find((item) => item.id === selectedFeature.id); if (feature) feature.superscript = event.target.value; })} /></label>
              </section>}

              {!selectedRelation && <section className="property-section">
                <div className="property-section-title"><span>{selectedFeature ? "02" : "03"}</span> Features</div>
                <div className="feature-editor-list">
                  {selectedSystem.features.map((feature, index) => (
                    <div key={feature.id} className={`feature-editor-row ${selectedFeatureId === feature.id ? "is-active" : ""}`}>
                      <button type="button" className="feature-order" onClick={() => { setSelectedStatementId(null); setSelectedFeatureId(feature.id); setSelectedLabel({ systemId: selectedSystem.id, kind: "feature", key: feature.id }); }}>{String(index + 1).padStart(2, "0")}</button>
                      <textarea rows={1} className="feature-name-input" value={feature.label} placeholder={feature.isJunction ? "Unlabelled node" : "feature"} onFocus={() => { setSelectedFeatureId(feature.id); setSelectedStatementId(null); setSelectedLabel({ systemId: selectedSystem.id, kind: "feature", key: feature.id }); }} onChange={(event) => updateSystem(selectedSystem.id, (system) => { const item = system.features.find((candidate) => candidate.id === feature.id); if (item) { item.label = event.target.value; item.isJunction = !item.label.trim(); } })} />
                      <button type="button" className="icon-plain" aria-label={`Use ${feature.label} as a relation source`} onClick={() => { setSelectedStatementId(null); setSelectedFeatureId(feature.id); setSelectedLabel({ systemId: selectedSystem.id, kind: "feature", key: feature.id }); }}><Link2 /></button>
                      <button type="button" className="icon-plain danger" aria-label={selectedSystem.features.length === 1 ? "Clear feature to empty node" : `Delete ${feature.label}`} onClick={() => {
                        commit((draft) => {
                          const system = draft.systems.find((item) => item.id === selectedSystem.id);
                          if (!system) return;
                          if (system.features.length === 1) {
                            // Keep the anchor ID, so recursive links to this node do not break.
                            system.features[0] = { ...system.features[0], label: "", superscript: "", isJunction: true, realizations: [], textStyle: {} };
                            return;
                          }
                          system.features = system.features.filter((item) => item.id !== feature.id);
                          pruneInputs(draft);
                          draft.realizationRules = (draft.realizationRules ?? []).filter((rule) => !rule.sources.some((source) => source.key === feature.id));
                          if (system.features.length === 1) {
                            const remaining = system.features[0];
                            const connected = draft.relations.some(relation => relationTouchesFeature(relation, remaining.id)) ||
                              draft.groups.some(g => groupInputs(g).some(a => a.key === remaining.id)) ||
                              draft.realizationRules.some(r => r.sources.some(a => a.key === remaining.id));
                            if (!connected && !remaining.realizations.length) {
                              remaining.label = "";
                              remaining.superscript = "";
                              remaining.isJunction = true;
                              remaining.textStyle = {};
                            }
                          }
                        });
                        setSelectedFeatureId(null);
                        setSelectedLabel(null);
                      }}><Trash2 /></button>
                    </div>
                  ))}
                </div>
                <Button variant="outline" size="sm" className="wide-action" onClick={() => {
                  const feature: Feature = { id: makeId("feature"), label: "feature", realizations: [], textStyle: {} };
                  updateSystem(selectedSystem.id, (system) => {
                    if (system.features.length === 1) {
                      system.kind = "delicacy";
                      const existing = system.features[0];
                      if (existing.isJunction || !existing.label.trim()) {
                        existing.label = "feature 1";
                        existing.isJunction = false;
                        feature.label = "feature 2";
                      }
                    }
                    system.features.push(feature);
                  });
                  setSelectedFeatureId(feature.id);
                  setSelectedLabel({ systemId: selectedSystem.id, kind: "feature", key: feature.id });
                }}><Plus /> Add feature</Button>
                <Button variant="outline" size="sm" className="wide-action" onClick={() => {
                  const feature: Feature = { id: makeId("feature"), label: "", isJunction: true, realizations: [], textStyle: {} };
                  updateSystem(selectedSystem.id, (system) => system.features.push(feature));
                  setSelectedFeatureId(feature.id);
                  setSelectedLabel(null);
                }}><Plus /> Add node (no label)</Button>
              </section>}


              {selectedFeature && !selectedRelation && <section className="property-section">
                <div className="property-section-title"><span>03</span> Realisation statements</div>
                {selectedFeature ? (
                  <>
                    {statementLock}

                    <div className="realization-editor-list">
                      {selectedFeature.realizations.map((statement) => (
                        <div className="sn-statement-editor" key={statement.id} data-active={selectedFeature.realizations.length > 1 && statement.id === selectedStatement?.id}><div className="realization-editor-row sn-statement-text-row">
                          <textarea rows={1} className="field-input" value={statement.operand} placeholder="Statement text" onFocus={() => setSelectedStatementId(statement.id)} onChange={(event) => updateSystem(selectedSystem.id, (system) => { const item = system.features.find((feature) => feature.id === selectedFeature.id)?.realizations.find((entry) => entry.id === statement.id); if (item) item.operand = event.target.value; })} />
                          <Button variant="ghost" size="icon-xs" aria-label="Remove statement" onClick={() => updateSystem(selectedSystem.id, (system) => { const feature = system.features.find((item) => item.id === selectedFeature.id); if (feature) feature.realizations = feature.realizations.filter((item) => item.id !== statement.id); })}><Trash2 /></Button>
                        </div>
                        </div>
                      ))}
                    </div>
                    <Button variant="outline" size="sm" className="wide-action" onClick={() => {
                      const id = makeId("realization");
                      updateSystem(selectedSystem.id, system => {
                        system.features.find(feature => feature.id === selectedFeature.id)?.realizations.push({ id, operator: "+", operand: "" });
                      });
                      setSelectedStatementId(id);
                      requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>(".realization-editor-list .sn-statement-editor:last-child textarea")?.focus());
                    }}><Plus /> Add statement</Button>
                  </>
                ) : null}
              </section>}

              {selectedRelation && <section className="property-section">
                <div className="property-section-title"><span>01</span> Relation</div>
                {project.relations.filter((relation) => relation.id === selectedRelation.id).map((relation) => (
                  <div className={`relation-editor ${selectedRelationId === relation.id ? "is-active" : ""}`} key={relation.id}>
                    <div className="connection-list-row"><span>{relationLabel(relation.kind)}</span><Button variant="ghost" size="icon-xs" aria-label="Delete relation" onClick={() => { commit((draft) => { removeConnection(draft, relation); }); setSelectedRelationId(null); }}><Trash2 /></Button></div>
                    {relation.kind === "recursive" && <>
                      <p className="empty-property">Select this connection, then drag either round handle on the canvas to route it around other systems.</p>
                      <Button variant="outline" size="sm" className="wide-action" onClick={() => {
                        setSelectedRelationId(relation.id);
                        setSelectedSystemId(relation.target.kind === "group-entry-feature" ? relation.sources[0].systemId : relation.target.systemId);
                      }}>Edit recursive route</Button>
                    </>}
                  </div>
                ))}
              </section>}
            </div>
          ) : canMergeSelection ? (
            <div className="properties-empty"><p>Use the canvas action to give these systems a shared entry condition.</p></div>
          ) : (
            <div className="properties-empty"><div className="empty-glyph">[</div><h3>Select a system</h3><p>Choose a square bracket on the canvas to edit its condition and features.</p></div>
          )}
          {selectedGroup && !selectedRealizationRule && !example && <div className="property-actions">
            <Button variant="outline" size="sm" title="Duplicate simultaneous system" onClick={() => duplicateGroup(selectedGroup)}><Copy /> Duplicate</Button>
            <Button variant="ghost" size="sm" title="Delete simultaneous system" className="delete-action" onClick={() => removeGroup(selectedGroup)}><Trash2 /> Delete</Button>
          </div>}
          {!selectedGroup && !selectedRealizationRule && selectedSystem && !selectedRelation && !selectedFeature && <div className="property-actions"><Button variant="outline" size="sm" onClick={() => duplicateSystem(selectedSystem.id)}><Copy /> Duplicate</Button><Button variant="ghost" size="sm" className="delete-action" onClick={() => removeSystem(selectedSystem.id)}><Trash2 /> Delete</Button></div>}
        </aside>

        <footer className="editor-statusbar"><span><i className="status-light" />{status}</span><span className="status-help">{!tool && initialSystem && !selectedFeature && !selectedLabel
          ? "Drag the arrow to move the system · Drag the bracket sideways to resize"
          : "Esc cancels a relation tool · ⌘/Ctrl+S saves"}</span><span>v6.7</span></footer>
      </main>
    </TooltipProvider>
  );
}
