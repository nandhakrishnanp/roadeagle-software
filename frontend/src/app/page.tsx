import type { Metadata } from "next";
import { CtaBand, Footer } from "@/components/landing/cta-footer";
import { DefectClasses } from "@/components/landing/defect-classes";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { LandingNav } from "@/components/landing/nav";
import { ScanDemo } from "@/components/landing/scan-demo";
import { Showcase } from "@/components/landing/showcase";
import { Statement } from "@/components/landing/statement";
import { SystemFlow } from "@/components/landing/system-flow";

export const metadata: Metadata = {
  title: "RoadEagle — Drone-based road defect detection",
  description:
    "RoadEagle flies a Raspberry Pi drone over roads, detects defects on board, verifies them with AI and plots everything GPS-tagged on a live dashboard.",
};

export default function Home() {
  return (
    <div className="min-h-screen bg-background">
      <LandingNav />
      <main>
        <Hero />
        <Statement />
        <HowItWorks />
        <ScanDemo />
        <Showcase />
        <DefectClasses />
        <SystemFlow />
        <CtaBand />
      </main>
      <Footer />
    </div>
  );
}
