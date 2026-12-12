import { BookOpen, Cpu, FolderKanban, Layers, Radio, Wrench } from 'lucide-react';
import { FoundationCard } from '../components';

export function FoundationPage() {
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">NetVerse Lab Foundation</h1>
        <p className="text-sm text-slate-400">
          Modular TypeScript, React Router, and Zustand state architecture ready for upcoming platform modules.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <FoundationCard
          title="Workspace & Devices"
          description="Topology canvas, device catalog, and selection state contracts."
          icon={<Cpu className="h-4 w-4 text-sky-400" />}
        />
        <FoundationCard
          title="Projects & Persistence"
          description="Project metadata, network models, and persistence adapter interfaces."
          icon={<FolderKanban className="h-4 w-4 text-sky-400" />}
        />
        <FoundationCard
          title="Packet Simulation"
          description="Packet, event, and simulation result domain types and store state."
          icon={<Layers className="h-4 w-4 text-sky-400" />}
        />
        <FoundationCard
          title="GPON Optical Access"
          description="OLT, ONT, splitter, and optical link domain definitions."
          icon={<Radio className="h-4 w-4 text-sky-400" />}
        />
        <FoundationCard
          title="Engineering Academy"
          description="Courses, lessons, labs, and learning progress persistence."
          icon={<BookOpen className="h-4 w-4 text-sky-400" />}
        />
        <FoundationCard
          title="Engineering Tools"
          description="Subnetting, optical budget, and diagnostic module boundaries."
          icon={<Wrench className="h-4 w-4 text-sky-400" />}
        />
      </div>
    </section>
  );
}
