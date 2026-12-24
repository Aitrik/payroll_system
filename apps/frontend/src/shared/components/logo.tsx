import { APP_NAME } from "@/config/app";
import { cn } from "@/shared/utils/cn";

/** The app's own icon, also used by companies without a logo. */
const LOGO = "/images/salary-voucher.png";

export const tabTitle = (page: string) => (page === APP_NAME ? page : `${page} · ${APP_NAME}`);

/** Logos are usually made for paper, so they keep a white background in dark mode. */
export function CompanyLogo({ src, alt = "", className }: { src: string; alt?: string; className?: string }) {
  return <img src={src} alt={alt} className={cn("rounded object-contain dark:bg-white dark:p-0.5", className)} />;
}

interface LogoProps {
  /** The company's name once someone has signed in. */
  name?: string;
  /** The company's logo. It takes the place of the icon and the name. */
  src?: string | null;
  large?: boolean;
  /** Stretches a company logo across the space it is in. */
  fullWidth?: boolean;
}

export function Logo({ name = APP_NAME, src, large, fullWidth }: LogoProps) {
  if (src) return <CompanyLogo src={src} alt={name} className={fullWidth ? "max-h-24 w-full" : "h-10 max-w-full"} />;
  return (
    <>
      <img src={LOGO} alt="" className={cn("shrink-0", large ? "size-10" : "size-8")} />
      <span title={name} className={cn("truncate font-semibold tracking-tight", large && "text-lg")}>
        {name}
      </span>
    </>
  );
}
