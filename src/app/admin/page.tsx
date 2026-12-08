import React from "react";
import Link from "next/link";
import { getProjects } from "@/server/db/projects";
import { getLeads } from "@/server/db/leads";
import { getGuestbookEntries } from "@/server/db/guestbook";
import { getAnalyticsSummary, getPageViewTrend } from "@/server/db/analytics";
import type { Lead } from "@/lib/database.types";
import { logoutAction } from "@/server/actions/auth";
import { createClient } from "@/lib/supabase/server";
import { TrafficPanel } from "@/components/traffic-panel";

export const dynamic = "force-dynamic";

// Plain inline SVG icons — @ant-design/icons relies on React context internally,
// which breaks module evaluation when imported into a Server Component like this page.
function IconFolder() {
  return <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" /></svg>;
}
function IconMail() {
  return <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>;
}
function IconMessage() {
  return <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" /></svg>;
}
function IconEye() {
  return <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" /><circle cx="12" cy="12" r="3" /></svg>;
}
function IconDownload() {
  return <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>;
}
function IconCursorClick() {
  return <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m4 4 7.07 17 2.51-7.39L21 11.07Z" /></svg>;
}
function IconBolt({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" className={className}><path d="M13 2 3 14h7l-1 8 11-14h-7l0-6Z" /></svg>;
}
function IconFileText() {
  return <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h8M8 9h2" /></svg>;
}
function IconUserSwitch() {
  return <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="m18 8 3 3-3 3M22 11h-6" /></svg>;
}
function IconChevronRight({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="m9 18 6-6-6-6" /></svg>;
}

export default async function AdminDashboardPage() {
  let projectsCount = 0;
  let leadsCount = 0;
  let guestbookCount = 0;
  let totalPageViews = 0;
  let totalResumeDownloads = 0;
  let totalProjectClicks = 0;
  let trend: { date: string; count: number }[] = [];
  let recentLeads: Lead[] = [];
  let ownUsername = "";

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const userId = user?.id;

    if (userId) {
      const { data: profile } = await supabase.from("profiles").select("username").eq("id", userId).maybeSingle();
      ownUsername = (profile as any)?.username || "";
    }

    const [projects, leads, guestbook, summary, trendData] = await Promise.all([
      getProjects({ userId }),
      getLeads({ ownerId: userId }),
      getGuestbookEntries({ ownerId: userId }),
      userId ? getAnalyticsSummary({ ownerId: userId }) : Promise.resolve({ totalPageViews: 0, totalProjectClicks: 0, totalResumeDownloads: 0 }),
      userId ? getPageViewTrend(userId) : Promise.resolve([]),
    ]);

    projectsCount = projects.length;
    leadsCount = leads.length;
    guestbookCount = guestbook.length;
    totalPageViews = summary.totalPageViews;
    totalResumeDownloads = summary.totalResumeDownloads;
    totalProjectClicks = summary.totalProjectClicks;
    trend = trendData;
    recentLeads = (leads as Lead[])
      .slice()
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 6);
  } catch (error) {
    console.error("Admin stats fetch failed:", error);
  }

  const portfolioHref = ownUsername ? `/${ownUsername}` : "/";

  const stats = [
    { label: "PROJECTS", value: projectsCount, icon: <IconFolder />, color: "teal", href: "/admin/projects" },
    { label: "CLIENT_LEADS", value: leadsCount, icon: <IconMail />, color: "purple", href: "/admin/leads" },
    { label: "GUEST_SIGNATURES", value: guestbookCount, icon: <IconMessage />, color: "success", href: portfolioHref + "/guestbook" },
    { label: "PAGE_VIEWS", value: totalPageViews, icon: <IconEye />, color: "blue" },
    { label: "RESUME_DOWNLOADS", value: totalResumeDownloads, icon: <IconDownload />, color: "purple" },
    { label: "PROJECT_CLICKS", value: totalProjectClicks, icon: <IconCursorClick />, color: "teal" },
  ] as const;

  const colorMap: Record<string, { text: string; groupHoverText: string; border: string; bg: string; grad: string }> = {
    teal: { text: "text-theme-accent-teal", groupHoverText: "group-hover:text-theme-accent-teal", border: "hover:border-theme-accent-teal/30", bg: "bg-theme-accent-teal", grad: "from-theme-accent-teal to-theme-accent-blue" },
    purple: { text: "text-theme-accent-purple", groupHoverText: "group-hover:text-theme-accent-purple", border: "hover:border-theme-accent-purple/30", bg: "bg-theme-accent-purple", grad: "from-theme-accent-purple to-theme-accent-purple-light" },
    success: { text: "text-theme-success", groupHoverText: "group-hover:text-theme-success", border: "hover:border-theme-success/30", bg: "bg-theme-success", grad: "from-theme-success to-theme-accent-teal" },
    blue: { text: "text-theme-accent-blue", groupHoverText: "group-hover:text-theme-accent-blue", border: "hover:border-theme-accent-blue/30", bg: "bg-theme-accent-blue", grad: "from-theme-accent-blue to-theme-accent-purple" },
  };

  const quickActions = [
    { href: "/admin/projects", label: "Manage Projects", desc: "Create, edit, reorder & publish", icon: <IconFolder />, color: "teal" },
    { href: "/admin/resume", label: "Edit Resume", desc: "Experience, skills & about section", icon: <IconFileText />, color: "purple" },
    { href: "/admin/leads", label: "Client Inquiries", desc: "Review contact form submissions", icon: <IconMail />, color: "success" },
    { href: "/admin/account-sync", label: "Account Sync", desc: "Link GitHub & LinkedIn accounts", icon: <IconUserSwitch />, color: "blue" },
  ] as const;

  return (
    <div className="container mx-auto max-w-6xl px-6 py-16 relative z-10 select-none">

      {/* Header */}
      <div className="fade-in-up flex items-center justify-between gap-4 mb-10 border-b border-theme-border pb-6">
        <div>
          <div className="inline-block text-[9px] text-theme-accent-teal font-mono tracking-[0.25em] uppercase mb-1 bg-theme-accent-teal/10 border border-theme-accent-teal/20 px-2.5 py-0.5 rounded">
            SYS_DASHBOARD // OVERVIEW
          </div>
          <h1 className="text-4xl font-black tracking-tight text-gradient">Admin Control Panel</h1>
          <p className="text-xs text-theme-neutral-300 font-mono mt-1 uppercase tracking-wider">Manage project databases, track analytics, and handle visitor inputs</p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href={portfolioHref}
            className="shrink-0 inline-flex h-9 items-center justify-center rounded-lg border border-theme-border bg-theme-neutral-900/60 hover:bg-theme-neutral-800/80 px-4 text-xs font-mono font-bold uppercase tracking-wider text-theme-neutral-300 gap-2 transition-all duration-300"
          >
            ← VIEW_PORTFOLIO
          </Link>
          <form action={logoutAction}>
            <button
              type="submit"
              className="shrink-0 inline-flex h-9 items-center justify-center rounded-lg border border-red-900/30 bg-red-950/20 hover:bg-red-900/40 px-4 text-xs font-mono font-bold uppercase tracking-wider text-red-400 gap-2 transition-all duration-300"
            >
              LOGOUT ⏏
            </button>
          </form>
        </div>
      </div>

      {/* Stat Row */}
      <div className="fade-in-up animation-delay-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
        {stats.map((s) => {
          const c = colorMap[s.color];
          const cardInner = (
            <>
              <span className="absolute top-2 left-2 w-1.5 h-1.5 border-t border-l border-theme-border/20" />
              <div className="flex justify-between items-start mb-4">
                <h3 className={`text-[9px] font-mono uppercase tracking-wider text-theme-neutral-300 ${"href" in s ? c.groupHoverText : ""} transition-colors font-bold`}>{s.label}</h3>
                <span className={`text-sm ${c.text} opacity-70 ${"href" in s ? "group-hover:opacity-100" : ""} transition-opacity`}>{s.icon}</span>
              </div>
              <p className={`text-3xl font-black text-theme-text font-mono tracking-tight transition-colors ${"href" in s ? c.groupHoverText : ""}`}>{s.value}</p>
              <div className="mt-3 h-1 w-full bg-theme-white/5 rounded-full overflow-hidden">
                <div className={`h-full bg-gradient-to-r ${c.grad} opacity-60 w-full`} />
              </div>
            </>
          );
          const className = `relative rounded-2xl border bg-theme-bg/60 border-theme-border p-5 shadow-xl group overflow-hidden transition-all duration-300 ${c.border}`;
          return "href" in s ? (
            <Link key={s.label} href={s.href} className={className}>
              {cardInner}
            </Link>
          ) : (
            <div key={s.label} className={className}>
              {cardInner}
            </div>
          );
        })}
      </div>

      {/* 2-Column Layout */}
      <div className="grid md:grid-cols-12 gap-8 items-start">

        {/* Left Column: Traffic + Quick Actions */}
        <div className="fade-in-up animation-delay-150 md:col-span-5 flex flex-col gap-6">
          <TrafficPanel initialTrend={trend} />

          <div className="relative rounded-2xl border bg-theme-bg/60 border-theme-border p-5 shadow-xl">
            <span className="absolute top-2 left-2 w-1.5 h-1.5 border-t border-l border-theme-border/20" />
            <div className="border-b border-theme-border pb-2 mb-4 flex items-center gap-2">
              <IconBolt className="text-theme-accent-teal text-xs" />
              <h3 className="text-[10px] font-mono uppercase tracking-wider text-theme-neutral-300 font-bold">QUICK_ACTIONS</h3>
            </div>
            <div className="flex flex-col gap-2.5">
              {quickActions.map((action) => {
                const c = colorMap[action.color];
                return (
                  <Link
                    key={action.href}
                    href={action.href}
                    className={`group flex items-center gap-3 rounded-xl border border-theme-border bg-theme-input-bg/85 hover:bg-theme-card-bg px-4 py-3 transition-all duration-300 ${c.border}`}
                  >
                    <span className={`flex items-center justify-center w-8 h-8 rounded-lg border border-theme-border bg-theme-bg/60 ${c.text} text-sm shrink-0`}>
                      {action.icon}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className={`block font-mono text-[11px] uppercase tracking-widest text-theme-neutral-200 ${c.groupHoverText} transition-colors font-bold`}>{action.label}</span>
                      <span className="block text-[10px] text-theme-neutral-300 truncate">{action.desc}</span>
                    </span>
                    <IconChevronRight className={`text-[9px] text-theme-neutral-300 ${c.groupHoverText} transition-colors shrink-0`} />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Recent Enquiries */}
        <div className="fade-in-up animation-delay-250 md:col-span-7 relative rounded-2xl border bg-theme-bg/60 border-theme-border p-6 shadow-xl">
          <span className="absolute top-2 left-2 w-1.5 h-1.5 border-t border-l border-theme-border/20" />

          <div className="flex justify-between items-center border-b border-theme-border pb-4 mb-6">
            <h2 className="text-md font-bold uppercase font-mono tracking-widest text-theme-neutral-200">Recent Enquiries</h2>
            <Link href="/admin/leads" className="text-[8px] font-mono text-theme-neutral-300 hover:text-theme-accent-teal uppercase tracking-widest transition-colors">
              VIEW_ALL →
            </Link>
          </div>

          <div className="space-y-3">
            {recentLeads.map((lead) => (
              <div key={lead.id} className="relative rounded-xl border border-theme-border bg-theme-input-bg/60 p-4 hover:bg-theme-input-bg transition-all duration-300">
                <div className="flex justify-between items-start mb-2">
                  <span className="font-bold text-theme-neutral-200 text-sm font-mono">{lead.name}</span>
                  <span className="text-[8px] font-mono text-theme-neutral-300 shrink-0">{new Date(lead.created_at).toLocaleDateString()}</span>
                </div>
                <p className="text-[10px] font-mono text-theme-accent-teal mb-2">{lead.email}</p>
                <p className="text-xs text-theme-neutral-300 leading-relaxed line-clamp-2">{lead.message}</p>
              </div>
            ))}
            {recentLeads.length === 0 && (
              <p className="text-xs font-mono text-theme-neutral-300 py-4 text-center">[NO_CLIENT_INQUIRIES_LOGGED]</p>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
