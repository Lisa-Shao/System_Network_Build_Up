import {
  bracePosition, branchStart, groupGeometry, groupInputs, labelSvgStyle, resolveAnchor, systemCentreY, systemNameFontSize,
  type LabelStyle, type Project, type Relation, type SimultaneityGroup,
  type SystemNode, type Typography,
} from "./network-model";

// All measurements are in drawing units, independent of the editor zoom.
const NAME_PADDING = 12;
const LETTER_SPACING = 0.08;
let context: CanvasRenderingContext2D | null | undefined;

type Named = Pick<SystemNode, "nameTextStyle" | "showName"> & { name?: string };
function measureName(item: Named, typography: Typography) {
  const size = systemNameFontSize(typography, item.nameTextStyle);
  const style = labelSvgStyle(typography, item.nameTextStyle);
  const lines = (item.name || "SYSTEM").split("\n");
  const ctx = typeof document === "undefined" ? null :
    (context ??= document.createElement("canvas").getContext("2d"));
  if (ctx) ctx.font = [style.fontStyle, "small-caps", style.fontWeight, size + "px", style.fontFamily].join(" ");
  let width = 0;
  for (const line of lines) {
    const n = Array.from(line).length;
    const m = ctx?.measureText(line);
    const w = m ? Math.max(m.width, m.actualBoundingBoxLeft + m.actualBoundingBoxRight || 0) : n * size;
    width = Math.max(width, w + n * LETTER_SPACING * size);
  }
  return { width: Math.ceil(width), lines: lines.length, size };
}

export function tipOffset(system: SystemNode) {
  if (system.features.length < 2) return 0;
  return system.kind === "slanted" ? 21 : system.kind === "simul-delicacy" ? -21 : 0;
}

export function isStandaloneRecursiveEntry(relation: Relation, project: Project) {
  return relation.kind === "recursive" && relation.target.kind === "condition"
    && project.systems.some(s => s.id === relation.target.systemId && !hasLogicalEntry(s))
    && !project.groups.some(g => g.systemIds.includes(relation.target.systemId))
    && !project.relations.some(r => r.target.kind === "system" && r.target.systemId === relation.target.systemId);
}

export function hasLogicalEntry(item: SystemNode | SimultaneityGroup) {
  return !!item.entryLogic && (item.entrySources?.length ?? 0) >= 2;
}

export function initialRun(system: SystemNode, standalone: boolean) {
  return (hasLogicalEntry(system) ? (system.entryLogic === "conjunction" ? 54 : 72)
    : standalone ? 55 : 65) + tipOffset(system);
}

// Calculate a display-only copy from manual positions on every edit. No automatic
// offsets are written to .snj or undo history, so shortening a name is reversible.
export function fitSystemNames(project: Project,
  clearance: (statement: SystemNode["entryStatement"], typography: Typography, space: number, base?: LabelStyle) => number,
) {
  const typography = project.typography;
  const metrics = (item: Named) => {
    const m = item.showName ? measureName(item, typography) : { width: 0, size: 0, lines: 1 };
    return { ...m, required: item.showName ? m.width + NAME_PADDING * 2 : 0,
      extension: 0, run: 0, dy: 0, push: 0, shift: 0 };
  };
  const systems = project.systems.map(s => ({...s, position: {...s.position}, fit: metrics(s)}));
  const groups = project.groups.map(g => ({...g, braceX: bracePosition(g, project), fit: metrics(g)}));
  const scene: Project = {...project, systems, groups};
  const nodes = new Map(systems.map(s => [s.id, s]));
  const byMember = new Map(groups.flatMap(g => g.systemIds.map(id => [id, g] as const)));
  const incoming = new Map<string, Relation[]>();
  const recursive = new Set<string>();
  for (const relation of project.relations) {
    const id = relation.target.systemId;
    if (relation.target.kind === "system" && relation.kind !== "recursive") {
      const list = incoming.get(id) ?? [];
      list.push(relation);
      incoming.set(id, list);
    }
    if (isStandaloneRecursiveEntry(relation, project)) recursive.add(id);
  }

  // Evaluate parents first. Recursive back edges never participate in spacing.
  // Treat a malformed cyclic dependency as a fixed anchor instead of iterating.
  const placed = new Set<string>();
  const placing = new Set<string>();
  function placeGroup(group: typeof groups[number]) {
    if (placed.has(group.id) || placing.has(group.id)) return;
    placing.add(group.id);
    const fit = group.fit;
    const inputs = groupInputs(group);
    if (inputs.length) {
      const shift = Math.max(...inputs.map(a => place(a.systemId)));
      const points = inputs.map(a => resolveAnchor(scene, a)).filter(p => !!p);
      group.braceX += shift;
      if (points.length) {
        const available = group.braceX - 18 - Math.max(...points.map(p => p.x));
        if (group.linkedEntry) {
          const base = group.linkedEntry.logic === "conjunction" ? 56 : 62;
          fit.run = Math.max(base, fit.required);
          fit.push = Math.max(0, fit.run - base, fit.run + 80 - available);
        } else {
          const straight = Math.abs(points[0].y - groupGeometry(group, scene).middle) < .001;
          fit.push = Math.max(0, Math.max(16, fit.required) + (straight ? 0 : 16) - available);
          fit.run = straight ? available + fit.push : Math.max(16, fit.required);
        }
        group.braceX += fit.push;
      }
      fit.shift = shift + fit.push;
    } else {
      const base = hasLogicalEntry(group) ? (group.entryLogic === "conjunction" ? 36 : 54)
        : clearance(group.entryStatement, typography, 8, group.labelStyle);
      fit.run = Math.max(base, fit.required);
      fit.extension = fit.shift = fit.run - base;
      group.braceX += fit.shift;
    }
    placing.delete(group.id);
    placed.add(group.id);
  }

  function place(id: string): number {
    const system = nodes.get(id);
    if (!system || placing.has(id)) return 0;
    if (placed.has(id)) return system.fit.shift;
    placing.add(id);
    const fit = system.fit;
    const group = byMember.get(id);
    const edges = incoming.get(id);
    const tip = system.position.x + tipOffset(system);
    // The slanted bracket approaches the name from the right, above the tip.
    if (fit.required && system.kind === "slanted") fit.required += 32;
    if (edges?.length) {
      let inherited = -Infinity;
      for (const edge of edges) {
        for (const anchor of edge.sources) inherited = Math.max(inherited, place(anchor.systemId));
      }
      if (!Number.isFinite(inherited)) inherited = 0;
      let shift = inherited;
      let left = -Infinity, slopeY = 0;
      for (const edge of edges) {
        const points = edge.sources.map(a => resolveAnchor(scene, a)).filter(p => !!p);
        if (!points.length) continue;
        const isLogic = edge.kind === "conjunction" || edge.kind === "disjunction";
        if (isLogic) {
          const base = edge.kind === "conjunction" ? 56 : Math.max(36, edge.disjunctionShape?.distance ?? 62);
          const run = Math.max(base, fit.required);
          const sourceX = Math.max(...points.map(p => p.x));
          shift = Math.max(shift, inherited + run - base, sourceX + 80 + run - tip);
          fit.run = run;
        } else {
          const source = points[0];
          if (source.x > left) {
            left = source.x;
            slopeY = source.y - systemCentreY(system);
          }
          shift = Math.max(shift, source.x + Math.max(12, fit.required) - tip);
        }
      }
      fit.shift = shift;
      fit.push = shift - inherited;
      if (Number.isFinite(left)) {
        fit.run = tip + shift - left;
        // Keep the lowest line above the highest part of a diagonal arrow under the name.
        fit.dy = slopeY / 2 - Math.abs(slopeY) * Math.min(1, fit.width / Math.max(1, fit.run)) / 2;
      }
    } else if (group) {
      placeGroup(group);
      const base = tip + group.fit.shift - branchStart(group, scene, system);
      fit.push = fit.required ? Math.max(0, fit.required - base) : 0;
      fit.run = base + fit.push;
      fit.shift = group.fit.shift + fit.push;
    } else {
      const base = initialRun(system, recursive.has(id)) +
        (hasLogicalEntry(system) ? 0 : clearance(system.entryStatement, typography, 80, system.entryTextStyle));
      if (system.entryStatement && !hasLogicalEntry(system)) {
        fit.required = Math.max(fit.required, base);
      }
      const preferred = typeof system.entryLength === "number" && Number.isFinite(system.entryLength)
        ? Math.max(30, system.entryLength) : base;
      fit.run = Math.max(fit.required, preferred);
      fit.extension = fit.shift = fit.run - base;
    }
    system.position.x += fit.shift;
    placing.delete(id);
    placed.add(id);
    return fit.shift;
  }
  for (const group of groups) placeGroup(group);
  for (const system of systems) place(system.id);
  // Share exactly the same AND/OR paths and fan-out ports with ordinary systems.
  // Synthetic edges are for drawing only and are never stored in the project.
  scene.relations = [...project.relations];
  for (const g of groups) {
    if (g.linkedEntry) scene.relations.push({
      id: "linked-" + g.id, kind: g.linkedEntry.logic, sources: g.linkedEntry.sources,
      target: { kind: "group", systemId: g.id, key: "entry" },
    });
  }
  scene.realizationRules = (project.realizationRules ?? []).map(rule => {
    const shift = rule.sources.length
      ? Math.max(...rule.sources.map(a => nodes.get(a.systemId)?.fit.shift ?? 0)) : 0;
    return shift ? {...rule, position: {...rule.position, x: rule.position.x + shift}} : rule;
  });
  return scene;
}

// Only move branches supplied entirely by this root. A system that also takes
// input from a different root retains its own location.
export function attachedBranches(project: Project, root: SystemNode | SimultaneityGroup) {
  const members = new Set("systemIds" in root ? root.systemIds : [root.id]);
  const groups = new Set("systemIds" in root ? [root.id] : []);
  const edges = new Map<string, string[]>();
  for (const r of project.relations) {
    if (r.kind === "recursive" || r.target.kind !== "system") continue;
    const list = edges.get(r.target.systemId) ?? [];
    list.push(...r.sources.map(a => a.systemId));
    edges.set(r.target.systemId, list);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, sources] of edges) {
      if (!members.has(id) && sources.length && sources.every(source => members.has(source))) {
        members.add(id);
        changed = true;
      }
    }
    for (const group of project.groups) {
      const inputs = groupInputs(group);
      if (!groups.has(group.id) && inputs.length && inputs.every(a => members.has(a.systemId))) {
        group.systemIds.forEach(id => members.add(id));
        groups.add(group.id);
        changed = true;
      }
    }
  }
  const rules = new Set(project.realizationRules.filter(rule =>
    rule.sources.length && rule.sources.every(a => members.has(a.systemId))).map(rule => rule.id));
  // Keep all positions relative to the start of the gesture, even when snapping.
  function translate(draft: Project, delta: {x: number; y: number}) {
    const move = (point: {x: number; y: number}) => ({x: point.x + delta.x, y: point.y + delta.y});
    draft.systems.forEach((s, i) => {
      if (members.has(s.id)) s.position = move(project.systems[i].position);
    });
    draft.groups.forEach((g, i) => {
      if (groups.has(g.id)) g.braceX = bracePosition(project.groups[i], project) + delta.x;
    });
    draft.realizationRules.forEach((r, i) => {
      if (rules.has(r.id)) r.position = move(project.realizationRules[i].position);
    });
  }
  return {members, groups, rules, translate};
}
