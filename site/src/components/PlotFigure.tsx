import * as Plot from "@observablehq/plot";
import { useEffect, useRef, useState } from "react";

interface Props {
  /** Builds Plot options for the current container width. */
  build: (width: number) => Plot.PlotOptions;
  ariaLabel: string;
  minWidth?: number;
  /** Called with the rendered chart, e.g. to attach click handlers. */
  onRender?: (chart: Element) => void;
}

/** Renders an Observable Plot chart that resizes with its container. */
export function PlotFigure({ build, ariaLabel, minWidth = 280, onRender }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setWidth(Math.max(minWidth, Math.floor(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [minWidth]);

  useEffect(() => {
    const el = ref.current;
    if (!el || width === 0) return;
    const chart = Plot.plot({
      style: { fontFamily: "inherit", fontSize: "12px", background: "transparent", overflow: "visible" },
      ...build(width),
      width,
    });
    chart.setAttribute("role", "img");
    chart.setAttribute("aria-label", ariaLabel);
    el.replaceChildren(chart);
    onRender?.(chart);
    return () => chart.remove();
  }, [build, width, ariaLabel, onRender]);

  return <div ref={ref} className="plot" />;
}
