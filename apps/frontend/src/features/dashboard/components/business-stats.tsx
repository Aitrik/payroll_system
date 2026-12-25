import { FolderKanban, Globe, Handshake, Server } from "lucide-react";
import { ROUTES } from "@/config/routes";
import type { Client, Domain, Project, Vm } from "@/features/business";
import { StatCard } from "@/shared/components/stat-card";

interface BusinessStatsProps {
  clients?: Client[];
  projects?: Project[];
  domains?: Domain[];
  vms?: Vm[];
}

/** How many there are of each. Each card opens its list. */
export function BusinessStats({ clients, projects, domains, vms }: BusinessStatsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Clients" color="clients" icon={Handshake} loading={!clients} value={clients?.length} to={ROUTES.clients} />
      <StatCard label="Projects" color="projects" icon={FolderKanban} loading={!projects} value={projects?.length} to={ROUTES.projects} />
      <StatCard label="Domains" color="domains" icon={Globe} loading={!domains} value={domains?.length} to={ROUTES.domains} />
      <StatCard label="VMs" color="hosting" icon={Server} loading={!vms} value={vms?.length} to={ROUTES.vms} />
    </div>
  );
}
