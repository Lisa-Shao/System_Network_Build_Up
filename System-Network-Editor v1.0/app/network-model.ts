export type Point = { x: number; y: number };
export type View = { offset: Point; zoom: number };
export type FontFamily = "Arial" | "Helvetica" | "Times New Roman" | "Georgia";
export type FontStyle = "normal" | "italic";
export type Operator = "+" | "()" | "^" | "/" | ":";

export type LabelStyle = {
  offset?: Point;
  fontFamily?: FontFamily;
  fontSize?: number;
  fontWeight?: 400 | 600 | 700;
  fontStyle?: FontStyle;
  color?: string;
};

export type Typography = {
  fontFamily: FontFamily;
  fontSize: number;
  fontWeight: 400 | 600 | 700;
  color?: string;
  showSystemNames: boolean;
};

export type Realization = LabelStyle & {
  /** Translation relative to the arrow tip, independent of the parent label. */
  textOffset?: Point;
  textLocked?: boolean;
  id: string;
  operator: Operator;
  operand: string;
  /** Offset of the arrow start from its default position. */
  offset?: Point;
  /** Horizontal run and vertical drop of the arrow. */
  dx?: number;
  dy?: number;
  color?: string;
};

export type Feature = {
  locked?: boolean;
  id: string;
  label: string;
  /** Optional feature superscript, such as I or T. */
  superscript?: string;
  realizations: Realization[];
  textStyle?: LabelStyle;
  /** Unlabelled, connectable output used for entry-condition routing. */
  isJunction?: boolean;
};

// The editor derives these values from a copy of the project, never from saved coordinates.
export type NameFit = {
  width: number; lines: number; size: number; required: number;
  run: number; extension: number; shift: number; push: number; dy: number;
};

export type SystemNode = {
  fit?: NameFit;
  /** User-chosen entry run, before adding room for the visible name. */
  entryLength?: number;
  entryStatement?: Realization;
  id: string;
  /** The graphical convention of this system; absent on older projects means delicacy. */
  kind?: "delicacy" | "slanted" | "simul-delicacy";
  name: string;
  /** Whether this system's name is displayed above its entry arrow. */
  showName?: boolean;
  position: Point;
  entryLabel: string;
  /** A connectable blank entry in place of the entry label. */
  entryIsJunction?: boolean;
  /** Optional, independently editable sources for an initial logical entry. */
  entryLogic?: "conjunction" | "disjunction";
  entrySources?: Array<{ id: string; label: string; isJunction?: boolean }>;
  entryTextStyle?: LabelStyle;
  nameTextStyle?: LabelStyle;
  features: Feature[];
  featureSpacing?: number;
};

export type AnchorKind = "feature" | "entry-feature" | "group-entry-feature" | "condition" | "system" | "group";
export type AnchorRef = {
  systemId: string;
  kind: AnchorKind;
  key: string;
};

export type RelationKind =
  | "delicacy"
  | "conjunction"
  | "disjunction"
  | "conditional"
  | "recursive";

export type Relation = {
  id: string;
  kind: RelationKind;
  sources: AnchorRef[];
  target: AnchorRef;
  /** Entry shape chosen automatically unless the user selects a route. */
  routing?: "auto" | "orthogonal" | "trapezoid" | "angled";
  /** Adjustable distance from the target bracket and height of the merging edge. */
  disjunctionShape?: { distance: number; opening: number };
  /** Two editable waypoints, stored relative to the midpoint of the connected anchors. */
  recursiveRoute?: { points: [Point, Point] };
  /** A second blank input was created together with this group return. */
  autoReturn?: boolean;
};

export type SimultaneityGroup = {
  fit?: NameFit;
  braceX?: number;
  entryStatement?: Realization;
  id: string;
  label: string;
  entryIsJunction?: boolean;
  /** Name of the shared initial system, distinct from its entry condition. */
  name?: string;
  showName?: boolean;
  nameTextStyle?: LabelStyle;
  systemIds: string[];
  /** A single connected feature keeps the original .snj representation. */
  entrySource?: AnchorRef;
  /** Incoming graph edges. entrySources below contains free-standing labels only. */
  linkedEntry?: { logic: "conjunction" | "disjunction"; sources: AnchorRef[] };
  /** Logical entry shared by the whole group rather than a child system. */
  entryLogic?: "conjunction" | "disjunction";
  entrySources?: Array<{ id: string; label: string; isJunction?: boolean }>;
  labelStyle?: LabelStyle;
};

export type RealizationRule = {
  id: string;
  sources: AnchorRef[];
  logic: "all" | "any";
  position: Point;
  opening?: number;
  routing?: "orthogonal" | "angled";
  statement: Realization;
};

export type Example = { id: string; position: Point; text: string; style: LabelStyle };

export type Project = {
  examples?: Example[];
  version: 4;
  name: string;
  systems: SystemNode[];
  relations: Relation[];
  groups: SimultaneityGroup[];
  realizationRules: RealizationRule[];
  typography: Typography;
  view: View;
  modified: string;
};

export const ROW_HEIGHT = 46;
export const MIN_NODE_HEIGHT = 92;
export const STORAGE_KEY = "system-network-editor-project-v4";
export const LEGACY_STORAGE_KEY = "system-network-editor-project-v2";

export const DEFAULT_TYPOGRAPHY: Typography = {
  fontFamily: "Arial",
  fontSize: 16,
  fontWeight: 400,
  showSystemNames: false,
};

export const makeId = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 9)}`;

export const cloneProject = (project: Project): Project =>
  JSON.parse(JSON.stringify(project)) as Project;

export function makeSystem(position: Point, labels = ["x", "y"], kind: SystemNode["kind"] = "delicacy"): SystemNode {
  return {
    id: makeId("system"),
    kind,
    name: "SYSTEM",
    showName: false,
    position,
    featureSpacing: 52,
    entryLabel: "a",
    entryTextStyle: {},
    nameTextStyle: {},
    features: labels.map((label) => ({
      id: makeId("feature"),
      label,
      realizations: [],
      textStyle: {},
    })),
  };
}

export const DEFAULT_PROJECT: Project = {
  version: 4,
  name: "Untitled Network",
  systems: [
    {
      id: "welcome-system",
      name: "SYSTEM",
      showName: false,
      position: { x: 310, y: 150 },
      entryLabel: "a",
      entryTextStyle: {},
      nameTextStyle: {},
      features: [
        { id: "welcome-x", label: "x", realizations: [], textStyle: {} },
        { id: "welcome-y", label: "y", realizations: [], textStyle: {} },
      ],
    },
  ],
  relations: [],
  groups: [],
  realizationRules: [],
  typography: DEFAULT_TYPOGRAPHY,
  view: { offset: { x: 60, y: 45 }, zoom: 1 },
  modified: "2026-09-13T00:00:00.000Z",
};

export function isNode(feature: Feature) {
  return !!feature.isJunction || !feature.label.trim();
}

export function isEmptyBranch(system: SystemNode) {
  return system.features.length === 1 && isNode(system.features[0]);
}

export function nodeHeight(system: SystemNode) {
  return Math.max(36, (system.features.length - 1) * effectiveFeatureSpacing(system));
}

export function effectiveFeatureSpacing(system: SystemNode) {
  const contentMinimum = Math.max(42, ...system.features.map((feature) =>
    (feature.textStyle?.fontSize ?? 16) * (1 + 1.2 * (feature.label.split("\n").length - 1))
    + Math.max(21, statementHeight(feature, feature.realizations.length, 16) + 10)));
  return Math.max(contentMinimum, system.featureSpacing ?? 52);
}

export function systemCentreY(system: SystemNode) {
  return system.position.y + nodeHeight(system) / 2;
}

export function featureY(system: SystemNode, featureId: string) {
  if (system.features.length === 1) return systemCentreY(system);
  const index = Math.max(0, system.features.findIndex((feature) => feature.id === featureId));
  return system.position.y + index * effectiveFeatureSpacing(system);
}

export function labelOffset(style?: LabelStyle): Point {
  return style?.offset ?? { x: 0, y: 0 };
}

export function labelSvgStyle(typography: Typography, style?: LabelStyle) {
  return {
    fontFamily: style?.fontFamily ?? typography.fontFamily,
    fontSize: style?.fontSize ?? typography.fontSize,
    fontWeight: style?.fontWeight ?? typography.fontWeight,
    fontStyle: style?.fontStyle ?? "normal",
    fill: style?.color ?? typography.color,
  };
}

export function systemNameFontSize(typography: Typography, style?: LabelStyle) {
  return style?.fontSize ?? Math.max(11, typography.fontSize - 5);
}

export function approximateTextWidth(text: string, fontSize: number) {
  return Math.max(18, Math.max(...(text || "feature").split("\n").map(line => Array.from(line).length)) * fontSize * 0.56);
}

export function featureLabelPoint(system: SystemNode, feature: Feature, typography: Typography): Point {
  const offset = labelOffset(feature.textStyle);
  const index = system.features.findIndex((item) => item.id === feature.id);
  const slantedShift = system.kind === "slanted" && system.features.length > 1
    ? 42 * (1 - index / (system.features.length - 1)) : 0;
  return {
    x: system.position.x + 24 + slantedShift + offset.x,
    y: featureY(system, feature.id) + offset.y,
  };
}

export function featureOutputPoint(system: SystemNode, feature: Feature, typography: Typography): Point {
  const label = featureLabelPoint(system, feature, typography);
  const size = feature.textStyle?.fontSize ?? typography.fontSize;
  return {
    x: isNode(feature) ? featureInputPoint(system, feature).x + 21 : label.x + approximateTextWidth(feature.label, size) + (feature.superscript ? approximateTextWidth(feature.superscript, size * 0.65) : 0) + 5,
    y: isNode(feature) ? featureY(system, feature.id) : label.y,
  };
}

function statementHeight(feature: Feature, count: number, defaultSize: number) {
  return feature.realizations.slice(0, count).reduce((total, item) =>
    total + Math.max(22, (item.fontSize ?? feature.textStyle?.fontSize ?? defaultSize) * 1.2 * item.operand.split("\n").length + 3), 0);
}

export function realizationGeometry(system: SystemNode, feature: Feature, statement: Realization, index: number, typography: Typography) {
  const output = featureOutputPoint(system, feature, typography);
  const start = { x: output.x + 2 + (statement.offset?.x ?? 0), y: output.y + 2 + (feature.label.split("\n").length - 1) * (feature.textStyle?.fontSize ?? typography.fontSize) * 0.6 + statementHeight(feature, index, typography.fontSize) + (statement.offset?.y ?? 0) };
  const length = statement.fontSize ? statement.fontSize * 0.75 : 12;
  const end = { x: start.x + (statement.dx ?? length), y: start.y + (statement.dy ?? length) };
  return { start, end, text: { x: end.x + 4 + (statement.textOffset?.x ?? 0), y: end.y + (statement.textOffset?.y ?? 0) } };
}

export function featureInputPoint(system: SystemNode, feature: Feature): Point {
  const offset = labelOffset(feature.textStyle);
  const index = system.features.findIndex((item) => item.id === feature.id);
  const slantedShift = system.kind === "slanted" && system.features.length > 1
    ? 42 * (1 - index / (system.features.length - 1)) : 0;
  return {
    x: system.position.x + slantedShift + (isNode(feature) ? (system.features.length === 1 ? 15 : 13) : 15 + offset.x),
    y: featureY(system, feature.id) + (isNode(feature) ? 0 : offset.y),
  };
}

export function conditionPoint(system: SystemNode): Point {
  const offset = labelOffset(system.entryTextStyle);
  return {
    x: system.position.x - 82 - (system.fit?.extension ?? 0) + offset.x,
    y: systemCentreY(system) + offset.y,
  };
}

export function entrySourcePoint(system: SystemNode, id: string, typography: Typography): Point | null {
  const sources = system.entrySources;
  const index = sources?.findIndex((source) => source.id === id) ?? -1;
  if (!sources || index < 0) return null;
  const source = sources[index];
  if (system.entryLogic === "disjunction") return {
    x: system.position.x - 85 - (system.fit?.extension ?? 0),
    y: systemCentreY(system) + (index - (sources.length - 1) / 2) * 48,
  };
  const labelWidth = approximateTextWidth(source.label, typography.fontSize);
  const maxWidth = Math.max(175, ...sources.map((item) => approximateTextWidth(item.label, typography.fontSize) + 115));
  return { x: system.position.x - (system.fit?.extension ?? 0) - maxWidth + labelWidth + 12,
    y: systemCentreY(system) + (index - (sources.length - 1) / 2) * 48 };
}

export const MIN_BRACE_SPACING = 24;
export function nearestSystemX(group: SimultaneityGroup, project: Project) {
  const members = project.systems.filter(item => group.systemIds.includes(item.id));
  return Math.min(...members.map(item => item.position.x));
}

export function bracePosition(group: SimultaneityGroup, project: Project) {
  if (group.braceX != null) return group.braceX;
  return nearestSystemX(group, project) - 52;
}

export function groupInputs(group: SimultaneityGroup): AnchorRef[] {
  return group.linkedEntry?.sources ?? (group.entrySource ? [group.entrySource] : []);
}

export function setGroupInputs(group: SimultaneityGroup, sources: AnchorRef[], logic: "conjunction" | "disjunction" = "conjunction") {
  delete group.entrySource;
  delete group.linkedEntry;
  if (sources.length === 1) group.entrySource = sources[0];
  if (sources.length > 1) group.linkedEntry = { logic, sources: [...sources] };
}

export function groupGeometry(group: SimultaneityGroup, project: Project) {
  const members = project.systems.filter(s => group.systemIds.includes(s.id));
  const x = bracePosition(group, project);
  // The first and last outgoing paths must start on the straight part of the brace.
  const top = Math.min(...members.map(s => s.position.y)) - 13;
  const bottom = Math.max(...members.map(s => s.position.y + nodeHeight(s))) + 13;
  const centres = members.map(systemCentreY);
  const inputs = groupInputs(group).filter(a => a.kind === "feature").map(a => resolveAnchor(project, a)).filter(p => !!p);
  const sourceY = inputs.length ? inputs.reduce((total, p) => total + p.y, 0) / inputs.length : NaN;
  // Align the cusp to the actual feature baseline, even if one member has
  // become a blank node. Preserve an elbow when intentionally moved outside.
  const aligned = sourceY >= Math.min(...centres) && sourceY <= Math.max(...centres);
  const middle = aligned ? sourceY : (top + bottom) / 2;
  return { x, top, bottom, middle };
}

// The brace waist is a cubic Bézier. Attach middle branches to its actual
// outline (also works with three or more incoming features).
export function braceEdgeX(x: number, top: number, bottom: number, dir: 1 | -1, y: number, mid = (top + bottom) / 2) {
  const waist = Math.min(11, Math.max(6, (bottom - top) * .085));
  const d = Math.abs(y - mid);
  if (d >= waist) return x + dir * 8;
  if (d < .001) return x + dir * 18;
  let lo = 0, hi = 1;
  for (let step = 0; step < 14; step++) {
    const t = (lo + hi) / 2;
    if (waist * (1.26 * t * (1 - t) + t ** 3) < d) lo = t;
    else hi = t;
  }
  return x + dir * (18 - 10 * lo * lo * (3 - 2 * lo));
}

export function branchStart(group: SimultaneityGroup, project: Project, member: SystemNode) {
  const {x, top, bottom, middle} = groupGeometry(group, project);
  return braceEdgeX(x, top, bottom, -1, systemCentreY(member), middle);
}

export function resolveAnchor(project: Project, anchor: AnchorRef, input = false): Point | null {
  if (anchor.kind === "group") {
    const group = project.groups.find(g => g.id === anchor.systemId);
    if (!group) return null;
    const {x, middle} = groupGeometry(group, project);
    return {x: x - 18, y: middle};
  }
  if (anchor.kind === "group-entry-feature") {
    const group = project.groups.find((item) => item.id === anchor.systemId);
    const sources = group?.entrySources;
    const index = sources?.findIndex((item) => item.id === anchor.key) ?? -1;
    const members = group?.systemIds.map((id) => project.systems.find((item) => item.id === id)).filter((item): item is SystemNode => Boolean(item)) ?? [];
    if (!sources || index < 0 || members.length < 2) return null;
    const x = bracePosition(group!, project) - (group?.fit?.extension ?? 0);
    const {middle} = groupGeometry(group!, project);
    if (group?.entryLogic === "disjunction") return {
      x: x - 85,
      y: middle + (index - (sources.length - 1) / 2) * 48,
    };
    const width = Math.max(175, ...sources.map((item) => approximateTextWidth(item.label, project.typography.fontSize) + 115));
    return { x: x - width + approximateTextWidth(sources[index].label, project.typography.fontSize) + 12,
      y: middle + (index - (sources.length - 1) / 2) * 48 };
  }
  const system = project.systems.find((item) => item.id === anchor.systemId);
  if (!system) return null;
  if (anchor.kind === "system") return { x: system.position.x + (system.features.length < 2 ? 0 : system.kind === "slanted" ? 21 : system.kind === "simul-delicacy" ? -21 : 0), y: systemCentreY(system) };
  if (anchor.kind === "condition") return conditionPoint(system);
  if (anchor.kind === "entry-feature") return entrySourcePoint(system, anchor.key, project.typography);
  const feature = system.features.find((item) => item.id === anchor.key);
  if (!feature) return null;
  return input
    ? featureInputPoint(system, feature)
    : featureOutputPoint(system, feature, project.typography);
}

export function recursiveEndpoints(project: Project, relation: Relation): { source: Point; target: Point; standalone: boolean } | null {
  const source = relation.sources[0] && resolveAnchor(project, relation.sources[0]);
  const target = resolveAnchor(project, relation.target, relation.target.kind === "feature");
  if (!source || !target) return null;
  const system = project.systems.find((item) => item.id === relation.target.systemId);
  const standalone = relation.kind === "recursive" && relation.target.kind === "condition"
    && !!system && !(system.entryLogic && (system.entrySources?.length ?? 0) >= 2)
    && !project.groups.some((group) => group.systemIds.includes(relation.target.systemId))
    && !project.relations.some((other) => other.target.kind === "system" && other.target.systemId === relation.target.systemId);
  return { source, target: standalone && system
    ? { x: system.position.x - 65 - (system.fit?.extension ?? 0), y: systemCentreY(system) - 17 } : target, standalone };
}

export function recursiveWaypoints(relation: Relation, source: Point, target: Point, standalone = false): [Point, Point] {
  const middle = { x: (source.x + target.x) / 2, y: (source.y + target.y) / 2 };
  if (relation.recursiveRoute?.points?.length === 2) {
    return relation.recursiveRoute.points.map((point) => ({ x: middle.x + point.x, y: middle.y + point.y })) as [Point, Point];
  }
  const routeY = standalone || source.x <= target.x
    ? Math.min(source.y, target.y) - 105 : Math.max(source.y, target.y) + 105;
  return [{ x: source.x + 65, y: routeY }, { x: target.x - 65, y: routeY }];
}

export function squareBracketPath(x: number, top: number, bottom: number, arm = 13) {
  return `M ${x + arm} ${top} H ${x} V ${bottom} H ${x + arm}`;
}

export function shallowBracePath(x: number, top: number, bottom: number, direction: 1 | -1, middle = (top + bottom) / 2) {
  const shoulder = 8 * direction;
  const depth = 18 * direction;
  const endCurve = Math.min(13, Math.max(7, (bottom - top) * 0.1));
  const waist = Math.min(11, Math.max(6, (bottom - top) * 0.085));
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

export function anchorTouchesSystem(anchor: AnchorRef, systemId: string) {
  return anchor.systemId === systemId;
}

export function relationTouchesSystem(relation: Relation, systemId: string) {
  return relation.target.systemId === systemId || relation.sources.some((anchor) => anchor.systemId === systemId);
}

export function relationTouchesFeature(relation: Relation, featureId: string) {
  return ((relation.target.kind === "feature" || relation.target.kind === "entry-feature" || relation.target.kind === "group-entry-feature") && relation.target.key === featureId)
    || relation.sources.some((anchor) => (anchor.kind === "feature" || anchor.kind === "entry-feature" || anchor.kind === "group-entry-feature") && anchor.key === featureId);
}

// A non-recursive connection must never make a system depend on itself.
export function wouldLoop(project: Project, sources: AnchorRef[], targets: string[]) {
  const seen = new Set(targets);
  const queue = [...targets];
  const visit = (id: string) => { if (!seen.has(id)) { seen.add(id); queue.push(id); } };
  while (queue.length) {
    const id = queue.pop()!;
    if (sources.some(a => a.systemId === id)) return true;
    for (const r of project.relations) {
      if (r.kind !== "recursive" && r.sources.some(a => a.systemId === id)) visit(r.target.systemId);
    }
    for (const group of project.groups) {
      if (groupInputs(group).some(a => a.systemId === id)) group.systemIds.forEach(visit);
    }
  }
  return false;
}

// Repair graph links after removing a source. Never leave an invisible input
// behind, and keep a single remaining source as an ordinary delicacy edge.
export function pruneInputs(project: Project) {
  const valid = (a: AnchorRef) => {
    if (a.kind === "group-entry-feature") return project.groups.some(g =>
      g.id === a.systemId && g.entrySources?.some(e => e.id === a.key));
    const system = project.systems.find(s => s.id === a.systemId);
    if (a.kind === "entry-feature") return !!system?.entrySources?.some(e => e.id === a.key);
    if (a.kind === "feature") return !!system?.features.some(f => f.id === a.key);
    return a.kind === "group" ? project.groups.some(g => g.id === a.systemId) : !!system;
  };
  for (const g of project.groups) {
    const inputs = groupInputs(g);
    if (inputs.length) setGroupInputs(g, inputs.filter(valid), g.linkedEntry?.logic);
  }
  const removedReturns: Relation[] = [];
  project.relations = project.relations.filter(r => {
    if (!valid(r.target)) return false;
    r.sources = r.sources.filter(valid);
    if (!r.sources.length && r.autoReturn) removedReturns.push(r);
    if (r.sources.length === 1 && (r.kind === "conjunction" || r.kind === "disjunction")) r.kind = "delicacy";
    return r.sources.length > 0;
  });
  for (const r of removedReturns) removeConnection(project, r);
}

export function removeConnection(project: Project, relation: Relation) {
  project.relations = project.relations.filter(r => r.id !== relation.id);
  if (!relation.autoReturn) return;
  const group = project.groups.find(g => g.id === relation.target.systemId);
  if (!group || group.entryLogic !== "disjunction" || group.entrySources?.length !== 2 ||
      group.entrySources[1].id !== relation.target.key || !group.entrySources[1].isJunction ||
      project.relations.some(r => r.target.systemId === group.id)) return;
  group.label = group.entrySources[0].label;
  group.entryIsJunction = !group.label.trim();
  delete group.entryLogic;
  delete group.entrySources;
}

// Creating the second branch in a delicacy paradigm used to superimpose
// adjacent labels. Space only siblings still aligned to their source feature.
export function spaceSiblings(project: Project, input: AnchorRef) {
  const parent = project.systems.find(s => s.id === input.systemId);
  if (!parent || parent.features.length < 2) return;
  const siblings: { index: number; top: number; bottom: number; nodes: SystemNode[]; group?: SimultaneityGroup }[] = [];
  function consider(a: AnchorRef, nodes: SystemNode[], group?: SimultaneityGroup) {
    if (!nodes.length || a.systemId !== input.systemId) return;
    const index = parent!.features.findIndex(f => f.id === a.key);
    const source = resolveAnchor(project, a);
    if (index < 0 || !source) return;
    const top = Math.min(...nodes.map(s => s.position.y));
    const bottom = Math.max(...nodes.map(s => s.position.y + nodeHeight(s)));
    const centre = group ? groupGeometry(group, project).middle : (top + bottom) / 2;
    if (Math.abs(centre - source.y) > .01) return;
    siblings.push({index, nodes, group, top: top - source.y, bottom: bottom - source.y});
  }
  for (const r of project.relations) {
    if (r.kind === "delicacy" && r.sources.length === 1)
      consider(r.sources[0], project.systems.filter(s => s.id === r.target.systemId));
  }
  for (const g of project.groups) {
    if (g.entrySource) consider(g.entrySource, project.systems.filter(s => g.systemIds.includes(s.id)), g);
  }
  if (siblings.length < 2) return;
  siblings.sort((a,b) => a.index - b.index);
  // Only align auto-placed columns. A manually shortened or extended branch
  // must retain its length when a different feature gains a child.
  const columns = siblings.filter(s => {
    const source = featureOutputPoint(parent, parent.features[s.index], project.typography);
    return s.nodes.every(node => Math.abs(node.position.x - source.x - 185) < .01);
  });
  if (columns.length > 1) {
    const x = Math.max(...columns.map(s => s.nodes[0].position.x));
    for (const col of columns) {
      const shift = x - col.nodes[0].position.x;
      if (col.group?.braceX != null) col.group.braceX += shift;
      for (const node of col.nodes) node.position.x = x;
    }
  }
  const spacing = effectiveFeatureSpacing(parent);
  let needed = spacing;
  for (let i = 1; i < siblings.length; i++) {
    const a = siblings[i - 1], b = siblings[i];
    if (a.index === b.index) continue;
    const gap = (a.group || b.group) ? 44 : 24;
    const offsets = labelOffset(parent.features[a.index].textStyle).y - labelOffset(parent.features[b.index].textStyle).y;
    needed = Math.max(needed, Math.ceil((a.bottom - b.top + gap + offsets) / (b.index - a.index)));
  }
  if (needed === spacing) return;
  parent.featureSpacing = needed;
  // Keep the parent's own entry centred.
  const mid = (parent.features.length - 1) / 2;
  parent.position.y -= mid * (needed - spacing);
  for (const sibling of siblings) {
    for (const s of sibling.nodes) s.position.y += (sibling.index - mid) * (needed - spacing);
  }
}

// Different pairs (for instance b+e and c+d) can have exactly the same
// centre. Reserve room for the whole result, not only its first bracket.
// Move only the newly created result to the nearest free slot in its column.
export function placeNewBranch(project: Project, sources: AnchorRef[], added: SystemNode[]) {
  if (sources.length === 1) spaceSiblings(project, sources[0]);
  const occupied: {top: number; bottom: number}[] = [];
  const grouped = new Set(project.groups.flatMap(g => g.systemIds));
  const logical = new Set(project.relations.filter(r => r.sources.length > 1).map(r => r.target.systemId));
  const bounds = (nodes: SystemNode[]) => {
    const margin = nodes.length > 1 || logical.has(nodes[0].id) ? 22 : 12;
    return {
      top: Math.min(...nodes.map(s => s.position.y)) - margin,
      bottom: Math.max(...nodes.map(s => s.position.y + nodeHeight(s))) + margin,
    };
  };
  const near = (s: SystemNode) => !added.includes(s) && Math.abs(s.position.x - added[0].position.x) < 114;
  for (const s of project.systems) {
    if (!grouped.has(s.id) && near(s)) occupied.push(bounds([s]));
  }
  for (const group of project.groups) {
    const nodes = project.systems.filter(s => group.systemIds.includes(s.id));
    if (nodes.some(near)) occupied.push(bounds(nodes));
  }
  const {top, bottom} = bounds(added);
  const free = (dy: number) => occupied.every(slot => bottom + dy <= slot.top || top + dy >= slot.bottom);
  if (free(0)) return;
  const shift = occupied.flatMap(slot => [slot.bottom - top, slot.top - bottom])
    .sort((a,b) => Math.abs(a) - Math.abs(b)).find(free);
  if (shift !== undefined) for (const node of added) node.position.y += shift;
}

export function projectBounds(project: Project) {
  if (!project.systems.length) return { x: 0, y: 0, width: 900, height: 600 };
  const routePoints = project.relations.filter((relation) => relation.kind === "recursive").flatMap((relation) => {
    const ends = recursiveEndpoints(project, relation);
    return ends ? recursiveWaypoints(relation, ends.source, ends.target, ends.standalone) : [];
  });
  const rulePoints = (project.realizationRules ?? []).flatMap((rule) => {
    const start = { x: rule.position.x + 20 + (rule.statement.offset?.x ?? 0), y: rule.position.y + (rule.statement.offset?.y ?? 0) };
    const sourceSystem = project.systems.find((system) => system.id === rule.sources[0]?.systemId);
    const sourceFeature = sourceSystem?.features.find((feature) => feature.id === rule.sources[0]?.key);
    const fontSize = rule.statement.fontSize ?? sourceFeature?.textStyle?.fontSize ?? project.typography.fontSize;
    return [
      { x: rule.position.x - 25, y: rule.position.y - (rule.opening ?? 64) / 2 - 10 },
      { x: start.x + (rule.statement.dx ?? 12) + (rule.statement.textOffset?.x ?? 0) + approximateTextWidth(rule.statement.operand, fontSize) + 20, y: start.y + (rule.statement.dy ?? 12) + (rule.statement.textOffset?.y ?? 0) + 25 },
    ];
  });
  const statementPoints = project.systems.flatMap((system) => system.features.flatMap((feature) => feature.realizations.flatMap((statement, index) => {
    const geometry = realizationGeometry(system, feature, statement, index, project.typography);
    return [geometry.start, geometry.end, { x: geometry.text.x + approximateTextWidth(statement.operand, statement.fontSize ?? feature.textStyle?.fontSize ?? project.typography.fontSize), y: geometry.text.y }];
  })));
  const groupLeftEdges = project.groups.flatMap((group) => {
    const members = group.systemIds.map((id) => project.systems.find((item) => item.id === id)).filter((item): item is SystemNode => Boolean(item));
    return members.length && group.entrySources?.length ? [bracePosition(group, project) - Math.max(200, ...group.entrySources.map((source) => approximateTextWidth(source.label, project.typography.fontSize) + 145))] : [];
  });
  const groupTopEdges = project.groups.flatMap((group) => {
    const members = group.systemIds.map((id) => project.systems.find((item) => item.id === id)).filter((item): item is SystemNode => Boolean(item));
    if (members.length < 2 || !group.entrySources?.length) return [];
    const middle = (Math.min(...members.map((item) => item.position.y)) + Math.max(...members.map((item) => item.position.y + nodeHeight(item)))) / 2;
    return [middle - (group.entrySources.length - 1) * 24 - 50];
  });
  const groupBottomEdges = project.groups.flatMap((group) => {
    const members = group.systemIds.map((id) => project.systems.find((item) => item.id === id)).filter((item): item is SystemNode => Boolean(item));
    if (members.length < 2 || !group.entrySources?.length) return [];
    const middle = (Math.min(...members.map((item) => item.position.y)) + Math.max(...members.map((item) => item.position.y + nodeHeight(item)))) / 2;
    return [middle + (group.entrySources.length - 1) * 24 + 50];
  });
  const minX = Math.min(...project.systems.map((system) => system.position.x - Math.max(195, ...(system.entrySources ?? []).map((source) => approximateTextWidth(source.label, project.typography.fontSize) + 145))), ...groupLeftEdges, ...routePoints.map((point) => point.x - 60), ...rulePoints.map((point) => point.x - 30), ...statementPoints.map((point) => point.x - 30));
  const minY = Math.min(...project.systems.map((system) => Math.min(system.position.y - 105, systemCentreY(system) - ((system.entrySources?.length ?? 1) - 1) * 24 - 45)), ...groupTopEdges, ...routePoints.map((point) => point.y - 60), ...rulePoints.map((point) => point.y - 30), ...statementPoints.map((point) => point.y - 30));
  const maxX = Math.max(...project.systems.map((system) => {
    const featureMax = Math.max(...system.features.map((feature) => featureOutputPoint(system, feature, project.typography).x));
    const statementMax = system.features.flatMap((feature) => feature.realizations.map((statement, index) => {
      const geometry = realizationGeometry(system, feature, statement, index, project.typography);
      return geometry.text.x + approximateTextWidth(statement.operand, statement.fontSize ?? feature.textStyle?.fontSize ?? project.typography.fontSize);
    }));
    return Math.max(system.position.x + 180, featureMax + 80, ...statementMax);
  }), ...routePoints.map((point) => point.x + 60), ...rulePoints.map((point) => point.x + 30));
  const maxY = Math.max(...project.systems.map((system) => Math.max(system.position.y + nodeHeight(system) + 115, ...system.features.flatMap((feature) => feature.realizations.map((statement, index) => realizationGeometry(system, feature, statement, index, project.typography).end.y + 20)))), ...groupBottomEdges, ...routePoints.map((point) => point.y + 60), ...rulePoints.map((point) => point.y + 30));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function normalizeProject(raw: unknown): Project {
  const candidate = raw as Partial<Project> | null;
  if (!candidate || candidate.version !== 4 || !Array.isArray(candidate.systems)) {
    throw new Error("This is not a version 4 System Network project");
  }
  const project = {
    ...cloneProject(DEFAULT_PROJECT),
    ...candidate,
    version: 4,
    systems: candidate.systems.map((system) => ({
      ...system,
      showName: system.showName ?? candidate.typography?.showSystemNames ?? false,
      entryIsJunction: system.entryIsJunction ?? !system.entryLabel?.trim(),
      entryTextStyle: system.entryTextStyle ?? {},
      nameTextStyle: system.nameTextStyle ?? {},
      features: (system.features ?? []).map((feature) => ({
        ...feature,
        realizations: feature.realizations ?? [],
        textStyle: feature.textStyle ?? {},
      })),
    })),
    relations: Array.isArray(candidate.relations) ? candidate.relations : [],
    groups: Array.isArray(candidate.groups) ? candidate.groups.map((group) => ({
      ...group,
      entryIsJunction: group.entryIsJunction ?? (!group.label?.trim() && !group.entrySource && !group.entryLogic),
    })) : [],
    realizationRules: Array.isArray(candidate.realizationRules) ? candidate.realizationRules : [],
    typography: { ...DEFAULT_TYPOGRAPHY, ...(candidate.typography ?? {}) },
    view: candidate.view ?? DEFAULT_PROJECT.view,
    modified: candidate.modified ?? new Date().toISOString(),
  } as Project;
  pruneInputs(project);
  return project;
}

export function migrateLegacyProject(raw: unknown): Project {
  const legacy = raw as {
    name?: string;
    systems?: Array<{
      id: string;
      name?: string;
      position: Point;
      entryConditions?: string[];
      entryTextStyles?: LabelStyle[];
      nameTextStyle?: LabelStyle;
      features?: Feature[];
    }>;
    connections?: Array<{
      id: string;
      type?: "delicacy" | "recursive";
      fromSystemId?: string;
      fromFeatureId?: string;
      toSystemId?: string;
      from?: AnchorRef;
      to?: AnchorRef;
    }>;
    typography?: Typography;
    view?: View;
  };
  if (!Array.isArray(legacy.systems)) throw new Error("Invalid legacy project");
  const systems: SystemNode[] = legacy.systems.map((system) => ({
    id: system.id,
    name: system.name ?? "SYSTEM",
    showName: legacy.typography?.showSystemNames ?? false,
    position: { x: system.position.x + 112, y: system.position.y },
    entryLabel: system.entryConditions?.[0] ?? "a",
    entryTextStyle: system.entryTextStyles?.[0] ?? {},
    nameTextStyle: system.nameTextStyle ?? {},
    features: (system.features ?? []).map((feature) => ({ ...feature, textStyle: feature.textStyle ?? {} })),
  }));
  const relations: Relation[] = (legacy.connections ?? []).flatMap<Relation>((connection) => {
    if (connection.type === "recursive" && connection.from && connection.to) {
      return [{ id: connection.id, kind: "recursive" as const, sources: [connection.from], target: connection.to }];
    }
    if (connection.fromSystemId && connection.fromFeatureId && connection.toSystemId) {
      return [{
        id: connection.id,
        kind: "delicacy" as const,
        sources: [{ systemId: connection.fromSystemId, kind: "feature" as const, key: connection.fromFeatureId }],
        target: { systemId: connection.toSystemId, kind: "system" as const, key: "entry" },
      }];
    }
    return [];
  });
  return {
    ...cloneProject(DEFAULT_PROJECT),
    name: legacy.name ?? "Migrated Network",
    systems,
    relations,
    typography: { ...DEFAULT_TYPOGRAPHY, ...(legacy.typography ?? {}) },
    view: legacy.view ?? DEFAULT_PROJECT.view,
    modified: new Date().toISOString(),
  };
}
