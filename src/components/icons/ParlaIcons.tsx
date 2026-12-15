import React from "react";

interface IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
}

function Svg({ size = 16, children, className = "", ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      {...props}
    >
      {children}
    </svg>
  );
}

export function IconToday(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.5" y="2.5" width="6" height="6" />
      <rect x="11.5" y="2.5" width="6" height="6" />
      <rect x="2.5" y="11.5" width="6" height="6" />
      <rect x="11.5" y="11.5" width="6" height="6" fill="currentColor" />
    </Svg>
  );
}

export function IconPath(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.5" y="3" width="4" height="4" />
      <rect x="13.5" y="8" width="4" height="4" />
      <rect x="2.5" y="13" width="4" height="4" fill="currentColor" />
      <path d="M6.5 5H15.5V8M13.5 10H4.5V13" />
    </Svg>
  );
}

export function IconMic(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="7" y="2.5" width="6" height="9" />
      <path d="M4.5 9.5V11C4.5 14 6.9 16 10 16C13.1 16 15.5 14 15.5 11V9.5" />
      <path d="M10 16V18.2M7 18.2H13" />
    </Svg>
  );
}

export function IconMicOff(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="7" y="2.5" width="6" height="9" />
      <path d="M4.5 11C4.5 14 6.9 16 10 16C13.1 16 15.5 14 15.5 11" />
      <path d="M2.5 2.5L17.5 17.5" />
    </Svg>
  );
}

export function IconHeadphones(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 11V9.5C3 5.6 6.1 2.5 10 2.5C13.9 2.5 17 5.6 17 9.5V11" />
      <rect x="2.5" y="11" width="3.5" height="6" />
      <rect x="14" y="11" width="3.5" height="6" />
    </Svg>
  );
}

export function IconVocab(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="3" width="14" height="14" />
      <path d="M7.5 3V17M10.5 7H14.5M10.5 10.5H14.5" />
    </Svg>
  );
}

export function IconProgress(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M2.5 17.5H17.5" />
      <rect x="3.5" y="11.5" width="3" height="6" />
      <rect x="8.5" y="7.5" width="3" height="10" />
      <rect x="13.5" y="3.5" width="3" height="14" fill="currentColor" />
    </Svg>
  );
}

export function IconSettings(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M2.5 5.5H17.5M2.5 10H17.5M2.5 14.5H17.5" />
      <rect x="5.5" y="3.8" width="3.2" height="3.4" fill="currentColor" />
      <rect x="12" y="8.3" width="3.2" height="3.4" fill="currentColor" />
      <rect x="7" y="12.8" width="3.2" height="3.4" fill="currentColor" />
    </Svg>
  );
}

export function IconLogout(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8.5 3H3V17H8.5" />
      <path d="M8 10H17M13.5 6.5L17 10L13.5 13.5" />
    </Svg>
  );
}

export function IconAudio(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M2.5 7.5H6L10.5 4V16L6 12.5H2.5V7.5Z" />
      <path d="M13.5 7.2V12.8M16.5 5V15" />
    </Svg>
  );
}

export function IconArrowRight(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 10H16.5M12 5.5L16.5 10L12 14.5" />
    </Svg>
  );
}

export function IconArrowLeft(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M17 10H3.5M8 5.5L3.5 10L8 14.5" />
    </Svg>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3.5 10.5L8 15L16.5 5" />
    </Svg>
  );
}

export function IconClose(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 4.5L15.5 15.5M15.5 4.5L4.5 15.5" />
    </Svg>
  );
}

export function IconPlay(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 3.5L16 10L5 16.5V3.5Z" fill="currentColor" />
    </Svg>
  );
}

export function IconStop(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4.5" y="4.5" width="11" height="11" fill="currentColor" />
    </Svg>
  );
}

export function IconLock(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="9" width="12" height="8.5" />
      <path d="M6.5 9V6.5C6.5 4.5 8 3 10 3C12 3 13.5 4.5 13.5 6.5V9" />
    </Svg>
  );
}

export function IconRefresh(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M16 10A6 6 0 1 1 14.2 5.7" />
      <path d="M15.5 2.5V6.5H11.5" />
    </Svg>
  );
}

export function IconPlus(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10 3.5V16.5M3.5 10H16.5" />
    </Svg>
  );
}

export function IconAlert(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10 2.8L17.5 16.5H2.5L10 2.8Z" />
      <path d="M10 8V11.8M10 14.2V14.5" />
    </Svg>
  );
}

export function IconInfo(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.5" y="2.5" width="15" height="15" />
      <path d="M10 9V14M10 6V6.3" />
    </Svg>
  );
}

export function IconSkip(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 4.5L11.5 10L4 15.5V4.5Z" />
      <path d="M15 4.5V15.5" />
    </Svg>
  );
}

export function IconSend(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 10H16.5M12 5L17 10L12 15" />
      <path d="M3 5.5V14.5" />
    </Svg>
  );
}
