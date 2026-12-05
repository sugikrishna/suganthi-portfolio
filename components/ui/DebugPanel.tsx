"use client";

import { button, folder, Leva, useControls } from "leva";
import { useMemo, useRef, useState } from "react";
import AvatarDebug from "@/components/ui/AvatarDebug";
import { cine, defaultCinematics, serializeCinematics, setCineValue } from "@/lib/config/cinematics";
import { jumpToProgress } from "@/lib/timeline";
import { useStore } from "@/lib/store";

type Json = string | number | boolean | Json[] | { [k: string]: Json };

const STEPS: Record<string, number> = { Deg: 0.1, Seconds: 0.01, Vh: 1 };

function stepFor(key: string, v: number): number {
  for (const [suffix, step] of Object.entries(STEPS)) if (key.endsWith(suffix)) return step;
  return Math.abs(v) >= 10 ? 0.5 : Math.abs(v) >= 1 ? 0.01 : 0.001;
}

/** Builds a leva schema for every value in the cinematics config, writing changes into the live copy. */
function buildSchema(node: Record<string, Json>, path: string[], onChange: () => void): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    const p = [...path, key];
    const id = p.join(" / ");
    const write = (v: Json) => {
      setCineValue(p, v);
      onChange();
    };
    if (typeof value === "number") {
      out[id] = { value, step: stepFor(key, value), label: key, onChange: (v: number) => write(v), transient: false };
    } else if (typeof value === "boolean") {
      out[id] = { value, label: key, onChange: (v: boolean) => write(v) };
    } else if (typeof value === "string") {
      out[id] = { value, label: key, onChange: (v: string) => write(v) };
    } else if (Array.isArray(value) && value.every((v) => typeof v === "number") && (value.length === 2 || value.length === 3)) {
      out[id] = { value: [...(value as number[])], label: key, step: 0.01, onChange: (v: number[]) => write([...v]) };
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      out[id] = folder(buildSchema(value as Record<string, Json>, p, onChange) as Parameters<typeof folder>[0], { collapsed: true });
    }
  }
  return out;
}

function CineFolders({ onChange }: { onChange: () => void }) {
  const schema = useMemo(() => buildSchema(defaultCinematics as unknown as Record<string, Json>, [], onChange), [onChange]);
  useControls({ cinematics: folder(schema as Parameters<typeof folder>[0], { collapsed: false }) });
  return null;
}

/** ?debug=1: leva panel with every cinematics value, Copy JSON, a progress scrubber and the avatar overlay. */
export default function DebugPanel() {
  const bump = useStore((st) => st.bumpConfig);
  const timer = useRef<number | null>(null);
  const [copied, setCopied] = useState(false);
  const onChange = useMemo(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(bump, 250);
    },
    [bump],
  );

  useControls(
    "tools",
    {
      progress: { value: 0, min: 0, max: 1, step: 0.001, label: "jump to", onChange: (v: number) => jumpToProgress(v), transient: false },
      "Copy JSON": button(() => {
        navigator.clipboard.writeText(serializeCinematics()).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }),
      "Log JSON": button(() => console.info(serializeCinematics())),
    },
    { order: -1 },
  );

  return (
    <>
      <Leva collapsed={false} titleBar={{ title: copied ? "copied ✓" : `cinematics · ${Object.keys(cine).length} groups` }} />
      <CineFolders onChange={onChange} />
      <AvatarDebug />
    </>
  );
}
