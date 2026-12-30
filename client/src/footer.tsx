import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

/**
 * Primary continue / next-step actions live in a footer fixed to the
 * bottom of the screen, so a long page can never push the button out of
 * reach (or under the shell's bottom tab bar): bottom padding clears
 * the host tab bar + safe area, and the in-flow spacer reserves room so
 * the last bit of content can still be scrolled clear of the footer.
 *
 * The spacer height is measured from the actual footer, not guessed
 * from a class: a guessed spacer that is shorter than the footer lets
 * the fixed footer overlap (and half-cover) the content above it —
 * that is what hid the chat result subtitle behind its cards.
 * `spacerClassName` is only the pre-measure fallback.
 */
export function StickyFooter({
  children,
  spacerClassName = "h-36",
  scrollIntoView = false,
}: {
  children: ReactNode;
  /** Fallback height before the footer is measured. */
  spacerClassName?: string;
  /** Feedback footers: scroll the just-appeared panel fully into view
   *  above the fixed button instead of leaving it under the tab bar. */
  scrollIntoView?: boolean;
}) {
  const spacerRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const [footerHeight, setFooterHeight] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = footerRef.current;
    if (!el) return;
    const measure = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      setFooterHeight((prev) => (prev === h ? prev : h));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!scrollIntoView) return;
    const timer = setTimeout(() => {
      const el = spacerRef.current;
      if (!el) return;
      // Scroll only as far as needed for the feedback panel (just above
      // this spacer) to clear the fixed footer + host tab bar; if it is
      // already visible, stay put so the question stays on screen.
      const rect = el.getBoundingClientRect();
      const footer = footerRef.current?.getBoundingClientRect().height ?? 150;
      const desiredTop = window.innerHeight - footer;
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
        className={footerHeight == null ? spacerClassName : undefined}
        style={{
          height: footerHeight == null ? undefined : `${footerHeight}px`,
          scrollMarginBottom:
            "calc(max(var(--bottom-padding, 0px), var(--twsa-safe-area-inset-bottom, 0px)) + 6rem)",
        }}
      />
      <div
        ref={footerRef}
        className="fixed inset-x-0 bottom-0 z-40"
        style={{
          // Solid all the way down, including the host/safe-area gap:
          // text must never show through beneath the button.
          background:
            "linear-gradient(to top, var(--bg) calc(100% - 0.75rem), transparent)",
          // Clear the host's bottom tab bar (reported as --bottom-padding)
          // and the device safe area, whichever is taller, plus a gap.
          paddingBottom:
            "calc(max(var(--bottom-padding, 0px), var(--twsa-safe-area-inset-bottom, 0px), 1.25rem) + 0.75rem)",
        }}
      >
        <div
          className="mx-auto w-full max-w-2xl px-4 pt-3"
        >
          {children}
        </div>
      </div>
    </>
  );
}
