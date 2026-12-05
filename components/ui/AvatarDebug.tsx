"use client";

import { useStore } from "@/lib/store";

/** ?debug=1 overlay: current clip, frame, foot-contact markers and anchor point. */
export default function AvatarDebug() {
  const info = useStore((st) => st.avatarDebug);
  const s = useStore((st) => st.s);
  if (!info) return null;
  return (
    <div className="fixed left-4 top-24 z-[90] w-72 rounded-md bg-black/80 p-3 font-body text-[11px] text-white">
      <div>
        clip <b>{info.clip}</b> · {info.source}
      </div>
      <div>
        frame {info.frame + 1} / {info.frameCount}
      </div>
      <div>
        blend → {info.blendClip} {(info.blend * 100).toFixed(0)}%
      </div>
      <div>
        anchor px [{info.anchor[0]}, {info.anchor[1]}] · s {s.toFixed(1)}vh
      </div>
      <div className="relative mt-2 h-4 w-full bg-white/10">
        {info.contacts.map((c) => (
          <span key={c} className="absolute top-0 h-4 w-0.5 bg-emerald-400" style={{ left: `${(c / info.frameCount) * 100}%` }} title={`contact ${c}`} />
        ))}
        <span className="absolute top-0 h-4 w-1 bg-rose-500" style={{ left: `${(info.frame / info.frameCount) * 100}%` }} />
      </div>
      <div className="mt-1 opacity-60">green = foot contacts · red = current frame</div>
    </div>
  );
}
