// Local SVG icons. Decorative only: hidden from screen readers, the text next to them carries
// the meaning.
import type { ReactElement } from 'react';

type IconProps = { className?: string };

const Svg = ({ className, children }: IconProps & { children: ReactElement }) => (
  <svg
    className={className}
    aria-hidden="true"
    focusable="false"
    width="1em"
    height="1em"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

export const ChevronRechts = (props: IconProps) => (
  <Svg {...props}>
    <path d="m9 6 6 6-6 6" />
  </Svg>
);

export const ChevronLinks = (props: IconProps) => (
  <Svg {...props}>
    <path d="m15 6-6 6 6 6" />
  </Svg>
);

export const Info = (props: IconProps) => (
  <Svg {...props}>
    <g>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 11v6M12 7h.01" />
    </g>
  </Svg>
);

/** A warning triangle, for a box that asks for attention. */
export const Waarschuwing = (props: IconProps) => (
  <Svg {...props}>
    <g>
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      <path d="M12 9v4M12 17h.01" />
    </g>
  </Svg>
);

/** A box with an arrow out of it, for a link to another website. */
export const ExterneWebsite = (props: IconProps) => (
  <Svg {...props}>
    <g>
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <path d="M15 3h6v6M10 14 21 3" />
    </g>
  </Svg>
);
