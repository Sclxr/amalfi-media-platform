import Link from "next/link";
import { Camera } from "lucide-react";
import { redirect } from "next/navigation";
import { QuoteSheet } from "@/components/quotes/quote-sheet";
import { UnpaidList } from "@/components/today/unpaid-list";
import { Button } from "@/components/ui/button";
import { getActor } from "@/server/auth/guards";
import { listQuoteChoices } from "@/server/services/quotes";
import { getToday, type TodayGallery, type TodayQueue, type TodayShoot } from "@/server/services/today";

export const metadata = { title: "Today" };

function greeting(now: Date) {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(now),
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function easternDate(now: Date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(now);
}

function shootWhen(when: Date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(when);
}

function Thumb({ src }: { src: string | null }) {
  if (!src) {
    return (
      <div className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-accent text-muted-foreground" aria-hidden>
        <Camera className="size-5" strokeWidth={1.5} />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
  );
}

function Address({ children }: { children: string }) {
  return <span className="line-clamp-2 font-medium leading-5 [overflow-wrap:anywhere]">{children}</span>;
}

function QueueHeader({ id, title, queue }: { id: string; title: string; queue: { count: number; viewAllHref: string } }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="text-lg font-semibold tracking-tight">
        {title}
        <span className="ml-2 text-sm font-medium text-muted-foreground">{queue.count}</span>
      </h2>
      {queue.count > 0 ? (
        <Link href={queue.viewAllHref} className="text-sm font-medium text-gold">
          View all
        </Link>
      ) : null}
    </div>
  );
}

function GalleryRows({ queue, empty }: { queue: TodayQueue<TodayGallery>; empty: string }) {
  if (queue.items.length === 0) return <p className="mt-3 text-sm leading-6 text-muted-foreground">{empty}</p>;
  return (
    <div className="mt-2">
      {queue.items.map((gallery) => (
        <Link key={gallery.id} href={gallery.href} className="flex min-w-0 items-center gap-3 border-t border-border py-3 first:border-t-0">
          <Thumb src={gallery.imageSrc} />
          <span className="min-w-0 flex-1">
            <Address>{gallery.address}</Address>
            <span className="mt-0.5 block text-sm text-muted-foreground">{gallery.detail}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

export default async function TodayPage() {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  const now = new Date();
  const [today, quotes] = await Promise.all([getToday(actor, now), listQuoteChoices(actor)]);
  const first = actor.name.split(" ")[0] || actor.name;
  return (
    <div data-testid="overview" className="min-w-0 space-y-8">
      <div>
        <p className="text-sm font-medium tracking-wide text-gold">{greeting(now)}</p>
        <h1 className="mt-1 text-[2rem] font-semibold leading-none tracking-tight sm:text-4xl">Today</h1>
        <p className="mt-3 text-base text-muted-foreground">
          {easternDate(now)} · {first}
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button asChild className="border border-[#d4bc8c] bg-[#111111] text-[#d4bc8c] hover:bg-[#1c1c1c]">
          <Link href={today.newShootHref}>New shoot</Link>
        </Button>
        <QuoteSheet
          choices={quotes}
          trigger={
            <Button type="button" variant="secondary">
              Send quote
            </Button>
          }
        />
        <Button asChild variant="secondary">
          <Link href={today.uploadHref}>Upload photos</Link>
        </Button>
      </div>
      {today.requests.count > 0 ? (
        <section className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow)] sm:p-5" aria-labelledby="needs-scheduling">
          <QueueHeader id="needs-scheduling" title="Needs scheduling" queue={today.requests} />
          <div className="mt-2">
            {today.requests.items.map((request) => (
              <Link key={request.id} href={request.href} className="flex min-w-0 items-center justify-between gap-3 border-t border-border py-3 first:border-t-0">
                <span className="min-w-0">
                  <Address>{request.address}</Address>
                  <span className="mt-0.5 block truncate text-sm text-muted-foreground">{request.who} · requested, not scheduled</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      {today.draftQuotes.count > 0 && today.showMoney ? (
        <section className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow)] sm:p-5" aria-labelledby="draft-quotes">
          <QueueHeader id="draft-quotes" title="Draft quotes" queue={today.draftQuotes} />
          <GalleryRows queue={today.draftQuotes} empty="No draft quotes waiting." />
        </section>
      ) : null}
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-3">
        <section
          className={`min-w-0 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow)] sm:p-5 ${today.shoots.items.length === 0 ? "xl:self-start" : ""}`}
          aria-labelledby="upcoming-shoots"
        >
          <QueueHeader id="upcoming-shoots" title="Upcoming shoots" queue={today.shoots} />
          {today.shoots.items.length === 0 ? (
            <div className="mt-3">
              <p className="text-sm leading-6 text-muted-foreground">Nothing on the calendar yet.</p>
              <Link href={today.newShootHref} className="mt-2 inline-flex min-h-12 items-center text-sm font-medium text-gold">
                New shoot
              </Link>
            </div>
          ) : (
            <div className="mt-2">
              {today.shoots.items.map((shoot: TodayShoot) => (
                <Link key={shoot.id} href={shoot.href} className="flex min-w-0 items-center gap-3 border-t border-border py-3 first:border-t-0">
                  <Thumb src={shoot.imageSrc} />
                  <span className="min-w-0 flex-1">
                    <Address>{`${shootWhen(shoot.when)} · ${shoot.address}`}</Address>
                    <span className="mt-0.5 block truncate text-sm text-muted-foreground">{shoot.who} · {shoot.detail}</span>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
        <section className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow)] sm:p-5" aria-labelledby="unpaid">
          <QueueHeader id="unpaid" title="Unpaid" queue={today.unpaid} />
          {!today.showMoney ? (
            <p className="mt-3 text-sm leading-6 text-muted-foreground">Invoice amounts stay with the admin account.</p>
          ) : (
            <UnpaidList rows={today.unpaid.items} choices={quotes} canMarkZelle={today.canMarkZelle} />
          )}
        </section>
        <section className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow)] sm:p-5" aria-labelledby="galleries-to-send">
          <QueueHeader id="galleries-to-send" title="Galleries to send" queue={today.galleries} />
          <GalleryRows queue={today.galleries} empty="Every gallery with photos has already been sent." />
        </section>
      </div>
      {today.followUps.count > 0 ? (
        <section className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow)] sm:p-5" aria-labelledby="due-follow-ups">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="due-follow-ups" className="text-lg font-semibold tracking-tight">
              Due follow-ups
              <span className="ml-2 text-sm font-medium text-muted-foreground">{today.followUps.count}</span>
            </h2>
            <Link href="/admin/crm/follow-ups" className="text-sm font-medium text-gold">
              View all
            </Link>
          </div>
          <div className="mt-2">
            {today.followUps.tasks.map((task) => (
              <Link
                key={task.id}
                href={task.leadId ? `/admin/crm/leads/${task.leadId}` : "/admin/crm/follow-ups"}
                className="flex min-w-0 items-center justify-between gap-3 border-t border-border py-3 first:border-t-0"
              >
                <span className="min-w-0">
                  <span className="block font-medium leading-5">{task.note}</span>
                  <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                    {task.lead ? `${task.lead.firstName ?? ""} ${task.lead.lastName ?? ""}`.trim() : "Task"} · {task.user.name}
                    {task.dueAt.getTime() < now.getTime() ? " · overdue" : " · due today"}
                  </span>
                </span>
              </Link>
            ))}
            {today.followUps.leads.map((lead) => (
              <Link
                key={lead.id}
                href={`/admin/crm/leads/${lead.id}`}
                className="flex min-w-0 items-center justify-between gap-3 border-t border-border py-3 first:border-t-0"
              >
                <span className="min-w-0">
                  <span className="block font-medium leading-5">
                    {`${lead.firstName ?? ""} ${lead.lastName ?? ""}`.trim() || "Realtor"}
                  </span>
                  <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                    Realtor follow-up{lead.nextFollowUpAt && lead.nextFollowUpAt.getTime() < now.getTime() ? " · overdue" : " · due"}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      <section className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow)] sm:p-5" aria-labelledby="needs-photos">
        <QueueHeader id="needs-photos" title="Needs photos" queue={today.needsPhotos} />
        <GalleryRows queue={today.needsPhotos} empty="Every listing already has photos." />
      </section>
    </div>
  );
}
