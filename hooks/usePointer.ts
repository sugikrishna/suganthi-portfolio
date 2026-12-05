"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cine } from "@/lib/config/cinematics";
import { clamp } from "@/lib/math";
import { useStore } from "@/lib/store";

interface OrientationEventCtor {
  requestPermission?: () => Promise<"granted" | "denied">;
}

/**
 * Pointer normalised to -1..1 (y up). On touch devices the gyroscope drives the same value
 * at 50% amplitude once the user grants permission.
 */
export function usePointer(): { needsGyroPermission: boolean; enableGyro: () => void } {
  const [needsGyroPermission, setNeeds] = useState(false);
  const gyroOn = useRef(false);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const x = (e.clientX / window.innerWidth) * 2 - 1;
      const y = -((e.clientY / window.innerHeight) * 2 - 1);
      useStore.getState().setPointer(x, y, false);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (touch) {
      const ctor = (window as unknown as { DeviceOrientationEvent?: OrientationEventCtor }).DeviceOrientationEvent;
      // Permission must be requested from a tap; show the button only when the API asks for it.
      const t = window.setTimeout(() => setNeeds(Boolean(ctor && typeof ctor.requestPermission === "function")), 0);
      return () => {
        window.clearTimeout(t);
        window.removeEventListener("pointermove", onMove);
      };
    }
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  const attach = useCallback(() => {
    if (gyroOn.current) return;
    gyroOn.current = true;
    const g = cine.pointer.gyro;
    window.addEventListener("deviceorientation", (e: DeviceOrientationEvent) => {
      const x = clamp((e.gamma ?? 0) / g.rangeDeg, -1, 1) * g.amplitude;
      const y = clamp(((e.beta ?? 45) - 45) / g.rangeDeg, -1, 1) * g.amplitude;
      useStore.getState().setPointer(x, -y, true);
    });
  }, []);

  useEffect(() => {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const ctor = (window as unknown as { DeviceOrientationEvent?: OrientationEventCtor }).DeviceOrientationEvent;
    if (touch && ctor && typeof ctor.requestPermission !== "function") attach();
  }, [attach]);

  const enableGyro = useCallback(() => {
    const ctor = (window as unknown as { DeviceOrientationEvent?: OrientationEventCtor }).DeviceOrientationEvent;
    if (ctor?.requestPermission) {
      ctor
        .requestPermission()
        .then((r) => {
          if (r === "granted") attach();
          setNeeds(false);
        })
        .catch(() => setNeeds(false));
    } else {
      attach();
      setNeeds(false);
    }
  }, [attach]);

  return { needsGyroPermission, enableGyro };
}
