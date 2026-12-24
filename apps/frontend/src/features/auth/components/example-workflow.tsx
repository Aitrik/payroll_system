import { Check, Globe, Server, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { StatusBadge, type Tone } from "@/shared/components/status-badge";
import { cn } from "@/shared/utils/cn";

interface Step {
  title: string;
  detail: string;
  state: "done" | "now" | "next";
  /** The project's status in the app at this step. */
  status?: { label: string; tone: Tone };
}

const STEPS: Step[] = [
  { title: "Client added", detail: "Example Traders", state: "done" },
  { title: "Project planned", detail: "Due 30 June", state: "done", status: { label: "Planned", tone: "info" } },
  { title: "Work started", detail: "Lead: Sam Sample", state: "now", status: { label: "Active", tone: "success" } },
  { title: "Project done", detail: "Not yet", state: "next", status: { label: "Completed", tone: "secondary" } },
];

/** A picture for the sign-in page: one made-up project, from new client to done, with its renewals. */
export function ExampleWorkflow() {
  return (
    <div aria-hidden className="grid max-w-2xl grid-cols-[4fr_3fr] items-start gap-4">
      <Card title="New website" note="Example">
        <ol>
          {STEPS.map((step, index) => (
            <li key={step.title} className="relative flex gap-3 pb-3 last:pb-0">
              {index < STEPS.length - 1 && (
                <span className={cn("absolute top-5 bottom-0 left-2 w-px", step.state === "done" ? "bg-brand" : "bg-input")} />
              )}
              <Marker state={step.state} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className={cn("block font-medium", step.state === "next" && "text-muted-foreground")}>{step.title}</span>
                <span className="text-muted-foreground mt-0.5 block truncate">{step.detail}</span>
              </span>
              {step.status && (
                <span className={cn(step.state === "next" && "opacity-60")}>
                  <StatusBadge tone={step.status.tone}>{step.status.label}</StatusBadge>
                </span>
              )}
            </li>
          ))}
        </ol>
      </Card>
      <Card title="Renewals" className="mt-6">
        <div className="space-y-3">
          <Renewal icon={Globe} name="example.com" kind="Domain" due="In 12 days" soon />
          <Renewal icon={Server} name="web-server-1" kind="VM" due="1 June" />
        </div>
      </Card>
    </div>
  );
}

function Card({ title, note, className, children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("bg-card rounded-xl border text-[13px] shadow-sm", className)}>
      <div className="flex items-baseline justify-between gap-2 border-b px-4 py-2.5">
        <span className="text-sm font-semibold">{title}</span>
        {note && <span className="text-muted-foreground">{note}</span>}
      </div>
      <div className="px-4 py-3.5">{children}</div>
    </div>
  );
}

function Marker({ state }: { state: Step["state"] }) {
  return (
    <span
      className={cn(
        "mt-px flex size-4 shrink-0 items-center justify-center rounded-full",
        state === "done" ? "bg-brand text-card" : "border-2",
        state === "now" && "border-brand",
        state === "next" && "border-input",
      )}
    >
      {state === "done" && <Check className="size-2.5" strokeWidth={3.5} />}
      {state === "now" && <span className="bg-brand size-1.5 rounded-full" />}
    </span>
  );
}

function Renewal({ icon: Icon, name, kind, due, soon }: { icon: LucideIcon; name: string; kind: string; due: string; soon?: boolean }) {
  return (
    <div className="flex gap-2.5">
      <Icon className="text-muted-foreground mt-px size-4 shrink-0" />
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-medium">{name}</span>
        <span className="text-muted-foreground mt-0.5 block">{kind}</span>
        <span className={cn("mt-0.5 block", soon ? "text-warning font-medium" : "text-muted-foreground")}>{due}</span>
      </span>
    </div>
  );
}
