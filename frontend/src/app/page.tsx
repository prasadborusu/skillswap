import Link from "next/link";
import { ArrowRight, BookOpen, Calendar, Compass, Sparkles, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";

export default function LandingPage() {
  return (
    <AppShell>
      <section className="py-8 md:py-12 space-y-14">
        <div className="grid items-center gap-8 lg:grid-cols-2 rounded-2xl bg-white border border-slate-200/80 p-6 sm:p-10 shadow-sm">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-blue-700 mb-4">
              <Sparkles className="h-3.5 w-3.5" />
              Campus Peer-to-Peer Learning Platform
            </span>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#0f294a] leading-tight">
              Share What You Know.{" "}
              <span className="text-blue-600">Learn What You Don&apos;t.</span>
            </h1>
            <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed">
              SkillSwap connects university students to exchange skills directly, collaborate in
              mentor-guided Learning Hubs, and discover official campus hackathons and workshops.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register">
                <Button size="lg" className="bg-gradient-to-r from-[#0f294a] to-blue-600 shadow-sm">
                  Get Started as Student
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="outline" size="sm" className="h-11 px-5 text-base">
                  Sign In
                </Button>
              </Link>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            <img
              src="/images/hero-campus.jpg"
              alt="Students collaborating on SkillSwap"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-t-4 border-t-blue-600 hover:shadow-md transition-shadow">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 mb-3">
              <Compass className="h-5 w-5" />
            </div>
            <CardTitle>Skill Exchange</CardTitle>
            <p className="mt-2 text-sm text-slate-600">
              List what you can teach and what you want to learn. Discover mutual peer matches across departments.
            </p>
          </Card>
          <Card className="border-t-4 border-t-emerald-600 hover:shadow-md transition-shadow">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 mb-3">
              <BookOpen className="h-5 w-5" />
            </div>
            <CardTitle>Learning Hubs</CardTitle>
            <p className="mt-2 text-sm text-slate-600">
              Join structured communities with assigned mentors, Q&amp;A discussions, study sessions, and resources.
            </p>
          </Card>
          <Card className="border-t-4 border-t-violet-600 hover:shadow-md transition-shadow">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 mb-3">
              <Users className="h-5 w-5" />
            </div>
            <CardTitle>Mentor Guidance</CardTitle>
            <p className="mt-2 text-sm text-slate-600">
              Teachers and student coordinators moderate discussions, answer doubts, and schedule live sessions.
            </p>
          </Card>
          <Card className="border-t-4 border-t-amber-500 hover:shadow-md transition-shadow">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 mb-3">
              <Calendar className="h-5 w-5" />
            </div>
            <CardTitle>Campus Events</CardTitle>
            <p className="mt-2 text-sm text-slate-600">
              Browse official hackathons, workshops, and career events, bookmark favorites, and register easily.
            </p>
          </Card>
        </div>
      </section>
    </AppShell>
  );
}
