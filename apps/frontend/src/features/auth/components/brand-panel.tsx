import { Banknote, Handshake, Users } from "lucide-react";
import { APP_NAME } from "@/config/app";
import { Logo } from "@/shared/components/logo";
import { ExampleWorkflow } from "./example-workflow";

const FEATURES = [
  { icon: Handshake, title: "Client work", text: "Track clients, projects, domains and VMs." },
  { icon: Users, title: "People", text: "Keep employee records and departments." },
  { icon: Banknote, title: "Pay", text: "Run monthly payroll and share payslips." },
];

/** What the app is for, shown beside the sign-in forms on wide screens. */
export function BrandPanel() {
  return (
    <aside aria-label={`About ${APP_NAME}`} className="bg-info-soft hidden border-r lg:block">
      <div className="sticky top-0 flex min-h-dvh flex-col gap-8 p-10 xl:px-16">
        <div className="flex items-center gap-2.5">
          <Logo large />
        </div>
        <div className="my-auto max-w-2xl space-y-8">
          <p className="max-w-lg text-3xl leading-tight font-semibold tracking-tight text-balance">
            Clients, projects, people and pay in one place.
          </p>
          {/* Left out on very short windows, so the text always fits. */}
          <div className="[@media(max-height:619px)]:hidden">
            <ExampleWorkflow />
          </div>
          <ul className="grid grid-cols-3 gap-6">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="text-sm">
                <Icon className="text-brand mb-2 size-5" aria-hidden />
                <p className="font-medium">{title}</p>
                <p className="text-muted-foreground mt-0.5 text-[13px]">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}
