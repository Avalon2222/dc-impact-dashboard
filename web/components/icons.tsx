import type { ReactNode, SVGProps } from "react";

const make = (d: ReactNode) =>
  function Icon({ size = 20, ...p }: SVGProps<SVGSVGElement> & { size?: number }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
        {d}
      </svg>
    );
  };

export const Search = make(<><circle cx="10.8" cy="10.8" r="6.3" /><path d="m15.6 15.6 4.4 4.4" /></>);
export const Close = make(<path d="m6 6 12 12M18 6 6 18" />);
export const Menu = make(<path d="M4 8h16M4 16h16" />);
export const Sun = make(<><circle cx="12" cy="12" r="3.8" /><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6" /></>);
export const Moon = make(<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7Z" />);
export const Auto = make(<><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" stroke="none" /></>);
export const Arrow = make(<path d="M5 12h14M13 6l6 6-6 6" />);
export const Back = make(<path d="M19 12H5M11 6l-6 6 6 6" />);
export const Down = make(<path d="m6 9 6 6 6-6" />);
export const Out = make(<path d="M8 16 17 7M9 7h8v8" />);
export const Star = make(<path d="m12 4 2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7Z" />);
export const StarFull = make(<path fill="currentColor" d="m12 4 2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7Z" />);
export const Columns = make(<><rect x="4" y="5" width="6.5" height="14" rx="1.6" /><rect x="13.5" y="5" width="6.5" height="14" rx="1.6" /></>);
export const Share = make(<><path d="M12 15V4M8 7.5 12 4l4 3.5" /><path d="M6 12v6.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V12" /></>);
export const Print = make(<><path d="M7 9V4h10v5M7 17H5.5A1.5 1.5 0 0 1 4 15.500V10.500A1.500 1.500 0 0 1 5.500 9h13a1.500 1.500 0 0 1 1.500 1.500V15.500a1.500 1.500 0 0 1-1.500 1.500H17" /><path d="M7 14h10v6H7z" /></>);
export const Filter = make(<path d="M4 7h16M7 12h10M10 17h4" />);
export const Locate = make(<><circle cx="12" cy="12" r="5.500" /><path d="M12 3v3.500M12 17.500V21M3 12h3.500M17.500 12H21" /></>);
export const Plus = make(<path d="M12 5v14M5 12h14" />);
export const Minus = make(<path d="M5 12h14" />);
export const Globe = make(<><circle cx="12" cy="12" r="8" /><path d="M4 12h16M12 4c2.400 2.300 3.600 5 3.600 8s-1.200 5.700-3.600 8c-2.400-2.300-3.600-5-3.600-8S9.600 6.300 12 4Z" /></>);
export const Play = make(<path d="M8 5.500v13l10.500-6.500Z" fill="currentColor" />);
export const Pause = make(<path d="M8.500 6v12M15.500 6v12" strokeWidth={2.600} />);
export const Send = make(<path d="M12 19V5M6 11l6-6 6 6" />);
export const Check = make(<path d="m5 12.500 4.500 4.500L19 7.500" />);
export const Download = make(<path d="M12 4v11M8 11.500l4 3.500 4-3.500M5 19.500h14" />);
export const Pin = make(<><path d="M12 21c4.300-4.300 6.500-7.700 6.500-10.500a6.500 6.500 0 1 0-13 0C5.500 13.300 7.700 16.700 12 21Z" /><circle cx="12" cy="10.500" r="2.300" /></>);
export const Info = make(<><circle cx="12" cy="12" r="8" /><path d="M12 11v5M12 8v.01" /></>);

/* Enam lensa peta. */
export const LensPower = make(<path d="M13 3 6 13.500h5L10.500 21 18 10.500h-5.300Z" />);
export const LensWater = make(<path d="M12 3.500c3.800 4.300 5.800 7.500 5.800 10.200a5.800 5.800 0 0 1-11.600 0C6.200 11 8.200 7.800 12 3.500Z" />);
export const LensCarbon = make(<path d="M7 17.500h9.500a3.700 3.700 0 0 0 .600-7.350A5.500 5.500 0 0 0 6.600 11 3.300 3.300 0 0 0 7 17.500Z" />);
export const LensHeat = make(<><path d="M10 13.800V5.700a2 2 0 1 1 4 0v8.100a4 4 0 1 1-4 0Z" /><path d="M12 9v7" /></>);
export const LensHazard = make(<><path d="M12 4.500 20.500 19h-17Z" /><path d="M12 10v4M12 16.500v.010" /></>);
export const LensNetwork = make(<><circle cx="6" cy="17" r="2.200" /><circle cx="18" cy="7" r="2.200" /><path d="M8.200 17c6 0 1.600-10 7.600-10" /></>);

export const LENS_ICON = { power: LensPower, water: LensWater, carbon: LensCarbon, heat: LensHeat, hazard: LensHazard, network: LensNetwork } as const;

/** Tanda Aquarius: tiga menara server berdiri di atas dua gelombang air. */
export function Mark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
      <path d="M6.6 11.2V8.4M12 11.2V2.8M17.4 11.2V5.8" strokeWidth="2.7" />
      <path d="M2.2 16.4 5.45 14l3.3 2.4L12 14l3.25 2.4 3.3-2.4 3.25 2.4M2.2 21.200 5.450 18.800l3.300 2.400L12 18.800l3.250 2.400 3.300-2.400 3.250 2.400" strokeWidth="1.900" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
