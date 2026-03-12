import { useEffect, useRef, useState } from "react";

export function OverlayPage(): JSX.Element {
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";

    const cleanupReset = window.overlayApi.onReset?.(() => {
      clearTimeout(timerRef.current);
      setVisible(false);
    });

    const cleanupAnimate = window.overlayApi.onAnimateIn?.(() => {
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setVisible(true), 16);
    });

    return () => {
      clearTimeout(timerRef.current);
      cleanupReset?.();
      cleanupAnimate?.();
    };
  }, []);

  const handleRecord = async (): Promise<void> => {
    await window.overlayApi.record();
  };

  return (
    <div className="w-full h-full flex items-center justify-center">
      <button
        onClick={handleRecord}
        className={`flex items-center justify-center gap-1 px-2 py-1 text-s font-semibold text-white bg-indigo-500 hover:bg-indigo-600 rounded-full shadow-lg ${
          visible ? "opacity-100 scale-100" : "opacity-0 scale-75"
        }`}
        style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
      >
        ⚡
      </button>
    </div>
  );
}
