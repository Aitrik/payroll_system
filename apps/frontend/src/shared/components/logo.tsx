import { cn } from "@/shared/utils/cn";

/** Used before sign-in, when the company isn't known yet, and in browser tab titles. */
export const APP_NAME = "Payroll";

/** The same icon for every company, until companies can have their own. */
const LOGO = "/images/salary-voucher.png";

export const tabTitle = (page: string) => (page === APP_NAME ? page : `${page} · ${APP_NAME}`);

interface LogoProps {
  /** The company's name once someone has signed in. */
  name?: string;
  large?: boolean;
}

export function Logo({ name = APP_NAME, large }: LogoProps) {
  return (
    <>
      <img src={LOGO} alt="" className={cn("shrink-0", large ? "size-10" : "size-8")} />
      <span title={name} className={cn("truncate font-semibold tracking-tight", large && "text-lg")}>
        {name}
      </span>
    </>
  );
}
