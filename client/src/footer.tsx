import { useEffect, useRef, type ReactNode } from "react";

/**
 * Primary continue / next-step actions live in a footer fixed to the
 * bottom of the screen, so a long page can never push the button out of
 * reach (or under the shell's bottom tab bar): bottom padding clears
 * the host tab bar + safe area, and the in-flow spacer reserves room so the last bit of
 * content can still be scrolled clear of the footer.
 */
export function StickyFooter({
  children,
  spacerClassName = "h-36",
  scrollIntoView = false,
}: {
  children: ReactNode;
  /** Height reserved in flow; grow it when the footer holds more buttons. */
  spacerClassName?: string;
  /** Feedback footers: scroll the just-appeared panel fully into view
   *  above the fixed button instead of leaving it under the tab bar. */
  scrollIntoView?: boolean;
}) {
  const spacerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!scrollIntoView) return;
    const timer = setTimeout(() => {
      const el = spacerRef.current;
      if (!el) return;
      // Scroll only as far as needed for the feedback panel (just above
      // this spacer) to clear the fixed footer + host tab bar; if it is
      // already visible, stay put so the question stays on screen.
      const rect = el.getBoundingClientRect();
      const footerAllowance = 150;
      const desiredTop = window.innerHeight - footerAllowance;
      if (rect.top > desiredTop) {
        window.scrollBy({ top: rect.top - desiredTop, behavior: "smooth" });
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [scrollIntoView]);
  return (
    <>
      <div
        aria-hidden
        ref={spacerRef}
        className={spacerClassName}
        style={{
          scrollMarginBottom:
            "calc(max(var(--bottom-padding, 0px), var(--twsa-safe-area-inset-bottom, 0px)) + 6rem)",
        }}
      />
      <div
        className="fixed inset-x-0 bottom-0 z-40"
        style={{
          // Clear the host's bottom tab bar (reported as --bottom-padding)
          // and the device safe area, whichever is taller, plus a gap.
          paddingBottom:
            "calc(max(var(--bottom-padding, 0px), var(--twsa-safe-area-inset-bottom, 0px), 1.25rem) + 0.75rem)",
        }}
      >
        <div
          className="mx-auto w-full max-w-2xl px-4 pt-3"
          style={{
            background:
              "linear-gradient(to top, var(--bg) 82%, transparent)",
          }}
        >
          {children}
        </div>
      </div>
    </>
  );
}
