import { cn } from "cn";

/**
 * The opentrove faceted gem mark for the docs portal - the same brand mark
 * shipped in `apps/web`, keeping the two apps visually identical.
 */
export function OpenTroveLogo({
  className,
  tag,
}: Readonly<{
  className?: string;
  tag?: string;
}>) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        viewBox="0 0 64 64"
        fill="none"
        role="img"
        aria-label="opentrove"
        className="size-7 shrink-0"
      >
        <defs>
          <linearGradient
            id="ot-docs-gem-table"
            x1="26"
            y1="12"
            x2="42"
            y2="28"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#C7D2FE" />
            <stop offset="100%" stopColor="#8B93F8" />
          </linearGradient>
          <linearGradient
            id="ot-docs-gem-crown-l"
            x1="10"
            y1="28"
            x2="30"
            y2="12"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#7548D2" />
          </linearGradient>
          <linearGradient
            id="ot-docs-gem-crown-r"
            x1="34"
            y1="12"
            x2="54"
            y2="28"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#7548D2" />
            <stop offset="100%" stopColor="#261598" />
          </linearGradient>
          <linearGradient
            id="ot-docs-gem-bezel"
            x1="32"
            y1="19"
            x2="32"
            y2="30"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#261598" />
            <stop offset="100%" stopColor="#010094" />
          </linearGradient>
          <linearGradient
            id="ot-docs-gem-pav-l"
            x1="10"
            y1="28"
            x2="32"
            y2="56"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#261598" />
          </linearGradient>
          <linearGradient
            id="ot-docs-gem-pav-c"
            x1="32"
            y1="28"
            x2="32"
            y2="57"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#261598" />
            <stop offset="55%" stopColor="#010094" />
            <stop offset="100%" stopColor="#000008" />
          </linearGradient>
          <linearGradient
            id="ot-docs-gem-pav-r"
            x1="54"
            y1="28"
            x2="32"
            y2="56"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#1E1E8F" />
            <stop offset="100%" stopColor="#010094" />
          </linearGradient>
        </defs>
        <polygon points="26,12 38,12 42,19 22,19" fill="url(#ot-docs-gem-table)" />
        <polygon points="26,12 22,19 10,28" fill="url(#ot-docs-gem-crown-l)" />
        <polygon points="38,12 42,19 54,28" fill="url(#ot-docs-gem-crown-r)" />
        <polygon points="22,19 42,19 54,28 10,28" fill="url(#ot-docs-gem-bezel)" />
        <polygon points="10,28 23,28 32,56" fill="url(#ot-docs-gem-pav-l)" />
        <polygon points="23,28 41,28 32,56" fill="url(#ot-docs-gem-pav-c)" />
        <polygon points="41,28 54,28 32,56" fill="url(#ot-docs-gem-pav-r)" />
        <g stroke="#000008" strokeOpacity="0.22" strokeWidth="0.7" strokeLinejoin="round">
          <polygon points="26,12 38,12 42,19 22,19" fill="none" />
          <polygon points="26,12 22,19 10,28" fill="none" />
          <polygon points="38,12 42,19 54,28" fill="none" />
          <polygon points="22,19 42,19 54,28 10,28" fill="none" />
          <polygon points="10,28 23,28 32,56" fill="none" />
          <polygon points="23,28 41,28 32,56" fill="none" />
          <polygon points="41,28 54,28 32,56" fill="none" />
        </g>
        <path
          d="M53 8.5 L54 11 L56.5 12 L54 13 L53 15.5 L52 13 L49.5 12 L52 11 Z"
          fill="#C7D2FE"
          opacity="0.9"
        />
        <path
          d="M13.5 3.5 L14.1 5.2 L15.8 5.8 L14.1 6.4 L13.5 8.1 L12.9 6.4 L11.2 5.8 L12.9 5.2 Z"
          fill="#C7D2FE"
          opacity="0.7"
        />
      </svg>
      <span className="font-display text-lg leading-none font-bold tracking-tight">opentrove</span>
      {tag ? (
        <span className="rounded-md bg-fd-accent px-1.5 py-0.5 font-sans text-[10px] leading-none font-semibold tracking-wide text-fd-accent-foreground uppercase">
          {tag}
        </span>
      ) : null}
    </span>
  );
}
