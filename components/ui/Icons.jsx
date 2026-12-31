function Svg({ className = "h-4 w-4", children, ...props }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {children}
    </svg>
  );
}

export function SearchIcon({ className }) {
  return (
    <Svg className={className}>
      <circle cx="11" cy="11" r="7.5" />
      <path d="m20 20-3.5-3.5" />
    </Svg>
  );
}

export function MenuIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Svg>
  );
}

export function CloseIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M18 6 6 18M6 6l12 12" />
    </Svg>
  );
}

export function ChevronDownIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="m6 9 6 6 6-6" />
    </Svg>
  );
}

export function ArrowRightIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </Svg>
  );
}

export function ArrowLeftIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M19 12H5M11 18l-6-6 6-6" />
    </Svg>
  );
}

export function MapPinIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M12 21s-6.5-5.3-6.5-11a6.5 6.5 0 1 1 13 0c0 5.7-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.2" />
    </Svg>
  );
}

export function UserIcon({ className }) {
  return (
    <Svg className={className}>
      <circle cx="12" cy="8" r="4" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </Svg>
  );
}

export function UsersIcon({ className }) {
  return (
    <Svg className={className}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 5.5a3 3 0 0 1 0 5.5M18 14a5 5 0 0 1 3.5 6" />
    </Svg>
  );
}

export function BuildingIcon({ className }) {
  return (
    <Svg className={className}>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M9 7h1.5M13.5 7H15M9 11h1.5M13.5 11H15M9 15h1.5M13.5 15H15M10 21v-3h4v3" />
    </Svg>
  );
}

export function ClockIcon({ className }) {
  return (
    <Svg className={className}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </Svg>
  );
}

export function CalendarIcon({ className }) {
  return (
    <Svg className={className}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
    </Svg>
  );
}

export function BookmarkIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M6.5 4.5h11a1 1 0 0 1 1 1V20l-6.5-3.8L5.5 20V5.5a1 1 0 0 1 1-1Z" />
    </Svg>
  );
}

export function BellIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M6.5 10a5.5 5.5 0 1 1 11 0c0 4.5 1.8 6 1.8 6H4.7S6.5 14.5 6.5 10Z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </Svg>
  );
}

export function CheckCircleIcon({ className }) {
  return (
    <Svg className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.2 2.3 2.3 4.7-4.8" />
    </Svg>
  );
}

/** Solid green Facebook/TikTok-style scalloped seal verified badge with white tick */
export function VerifiedBadgeIcon({ className = "h-4 w-4", title = "Verified" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-label={title}
      className={`inline-block shrink-0 ${className}`}
    >
      {title ? <title>{title}</title> : null}
      <path
        d="M12 1.75l2.12 1.67 2.68-.33 1.08 2.48 2.48 1.08-.33 2.68L22.25 12l-1.67 2.12.33 2.68-2.48 1.08-1.08 2.48-2.68-.33L12 22.25l-2.12-1.67-2.68.33-1.08-2.48-2.48-1.08.33-2.68L1.75 12l1.67-2.12-.33-2.68 2.48-1.08 1.08-2.48 2.68.33L12 1.75z"
        fill="#1D9D21"
      />
      <path
        d="M8.7 12.2l2.15 2.15 4.55-4.7"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ShieldIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z" />
      <path d="m9.5 12 1.8 1.8 3.5-3.6" />
    </Svg>
  );
}

export function FlagIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M5 21V4m0 0h11l-1.8 4L16 12H5" />
    </Svg>
  );
}

export function StarIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9L12 3.5Z" />
    </Svg>
  );
}

export function ShoppingBagIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M6 8h12l1 12.5H5L6 8Z" />
      <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
    </Svg>
  );
}

export function BriefcaseIcon({ className }) {
  return (
    <Svg className={className}>
      <rect x="3.5" y="7" width="17" height="13" rx="2" />
      <path d="M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2" />
    </Svg>
  );
}

export function GraduationCapIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M2.5 9.5 12 5l9.5 4.5L12 14 2.5 9.5Z" />
      <path d="M6 11.5v5c0 1.2 2.7 2.5 6 2.5s6-1.3 6-2.5v-5" />
    </Svg>
  );
}

export function MessageSquareIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M4.5 5.5h15a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-4.5 3v-3H4.5A1.5 1.5 0 0 1 3 16V7a1.5 1.5 0 0 1 1.5-1.5Z" />
    </Svg>
  );
}

export function WrenchIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M14.7 6.3a4.5 4.5 0 0 0-5.8 5.8L4 17a1.4 1.4 0 0 0 2 2l4.9-4.9a4.5 4.5 0 0 0 5.8-5.8l-2.4 2.4-2-2 2.4-2.4Z" />
    </Svg>
  );
}

export function HomeIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M3.5 10.5 12 4l8.5 6.5" />
      <path d="M5.5 9.5V19.5h13V9.5" />
    </Svg>
  );
}

export function PenLineIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z" />
    </Svg>
  );
}

export function UtensilsIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M5 3.5v7a2.5 2.5 0 0 0 5 0v-7M7.5 3.5v17M15.5 3.5v7.5a2 2 0 0 0 2 2h1v7.5M18.5 3.5v9.5" />
    </Svg>
  );
}

export function PlusIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  );
}

export function UploadIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M12 15V4m0 0-4 4m4-4 4 4" />
      <path d="M4 16.5v2A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-2" />
    </Svg>
  );
}

export function AlertIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M12 4 3 19.5h18L12 4Z" />
      <path d="M12 10v4.5M12 17.2h.01" />
    </Svg>
  );
}

export function CategoryIcon({ iconKey, className = "h-4 w-4" }) {
  switch (iconKey) {
    case "people":
      return <UsersIcon className={className} />;
    case "communities":
      return <MessageSquareIcon className={className} />;
    case "services":
      return <WrenchIcon className={className} />;
    case "accommodation":
      return <HomeIcon className={className} />;
    case "opportunities":
      return <GraduationCapIcon className={className} />;
    case "bloggers":
      return <PenLineIcon className={className} />;
    case "lost-found":
      return <SearchIcon className={className} />;
    case "food":
      return <UtensilsIcon className={className} />;
    case "dating":
      return <HeartIcon className={className} />;
    case "advertise":
      return <MegaphoneIcon className={className} />;
    default:
      return <ShoppingBagIcon className={className} />;
  }
}

/* Read-receipt eyes: closed = delivered/unread, open = seen by recipient */
export function EyeIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </Svg>
  );
}

export function EyeOffIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M2 12s3.6 6 10 6 10-6 10-6" />
      <path d="M5 16.2 3.5 18M9 17.8 8.2 20M15 17.8l.8 2.2M19 16.2l1.5 1.8" />
    </Svg>
  );
}
export function HeartIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.2l7.8-7.7 1-1.1a5.5 5.5 0 0 0 0-7.8Z" />
    </Svg>
  );
}

export function LockIcon({ className }) {
  return (
    <Svg className={className}>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </Svg>
  );
}

export function ShareIcon({ className }) {
  return (
    <Svg className={className}>
      <circle cx="18" cy="5" r="2.75" />
      <circle cx="6" cy="12" r="2.75" />
      <circle cx="18" cy="19" r="2.75" />
      <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
    </Svg>
  );
}

export function MegaphoneIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="m3 11 15-6v14L3 13v-2Z" />
      <path d="M18 9.5a2.5 2.5 0 0 1 0 5" />
      <path d="M7 14v4.5a1.5 1.5 0 0 0 3 0V15" />
    </Svg>
  );
}

export function PinIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1Z" />
    </Svg>
  );
}

export function ExternalLinkIcon({ className }) {
  return (
    <Svg className={className}>
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </Svg>
  );
}

export function ImageIcon({ className }) {
  return (
    <Svg className={className}>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="m21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L6 19" />
    </Svg>
  );
}
