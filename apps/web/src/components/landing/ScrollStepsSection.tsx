"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Accordion, type AccordionItem } from "./Accordion";

const HEADER_OFFSET = 72;
const DESKTOP_MEDIA = "(min-width: 1024px) and (min-height: 620px) and (prefers-reduced-motion: no-preference)";

export function ScrollStepsSection({
  id,
  heading,
  items,
}: {
  id?: string;
  heading: string;
  items: AccordionItem[];
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const lastStepRef = useRef<number>(0);
  const dismissedStepRef = useRef<number | null>(null);
  const lockUntilRef = useRef<number>(0);
  const isScrollModeRef = useRef<boolean>(false);

  const [open, setOpen] = useState<number | null>(0);

  const stepCount = items.length;

  useEffect(() => {
    if (stepCount === 0) return;

    const mq = window.matchMedia(DESKTOP_MEDIA);
    let rafId = 0;

    const updateStep = () => {
      rafId = 0;
      if (!isScrollModeRef.current) return;
      const section = sectionRef.current;
      if (!section) return;

      const rect = section.getBoundingClientRect();
      const scrollable = rect.height - window.innerHeight;
      if (scrollable <= 0) return;

      const progress = Math.max(0, Math.min(1, (HEADER_OFFSET - rect.top) / scrollable));

      if (performance.now() < lockUntilRef.current) return;

      const stepIdx = Math.min(stepCount - 1, Math.floor(progress * stepCount));
      if (stepIdx !== lastStepRef.current) {
        lastStepRef.current = stepIdx;
        dismissedStepRef.current = null;
        setOpen(stepIdx);
      }
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateStep);
    };

    const syncMode = () => {
      isScrollModeRef.current = mq.matches;
      if (mq.matches) {
        schedule();
      } else {
        dismissedStepRef.current = null;
        lockUntilRef.current = 0;
      }
    };

    syncMode();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    mq.addEventListener("change", syncMode);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      mq.removeEventListener("change", syncMode);
    };
  }, [stepCount]);

  const handleManualChange = useCallback(
    (nextIndex: number | null) => {
      if (!isScrollModeRef.current) {
        setOpen(nextIndex);
        return;
      }

      if (nextIndex === null) {
        dismissedStepRef.current = lastStepRef.current;
        setOpen(null);
        return;
      }

      dismissedStepRef.current = null;
      lastStepRef.current = nextIndex;
      setOpen(nextIndex);

      const section = sectionRef.current;
      if (!section || stepCount === 0) return;

      const rect = section.getBoundingClientRect();
      const scrollable = rect.height - window.innerHeight;
      if (scrollable <= 0) return;

      const sectionPageTop = rect.top + window.scrollY;
      const targetTop = sectionPageTop - HEADER_OFFSET + ((nextIndex + 0.5) / stepCount) * scrollable;
      lockUntilRef.current = performance.now() + 550;
      window.scrollTo({ top: targetTop, behavior: "smooth" });
    },
    [stepCount]
  );

  return (
    <section id={id} ref={sectionRef} className="lp-section lp-scroll-steps scroll-mt-20">
      <div className="lp-scroll-steps__sticky">
        <div className="lp-wrap lp-grid gap-y-10 items-start">
          <div className="col-span-12 lg:col-span-4">
            <h2 className="lp-h2" data-reveal>{heading}</h2>
          </div>
          <div className="col-span-12 lg:col-span-8" data-reveal>
            <Accordion items={items} openIndex={open} onOpenChange={handleManualChange} />
          </div>
        </div>
      </div>
    </section>
  );
}
