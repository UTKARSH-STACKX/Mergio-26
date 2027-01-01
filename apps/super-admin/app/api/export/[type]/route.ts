import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@repo/db";
import { readBoard } from "@repo/scoring/server";
import { requireAdmin } from "@/lib/dal";

function toCsvRow(items: (string | number | boolean | null | undefined)[]): string {
  return items
    .map((item) => {
      if (item === null || item === undefined) return '""';
      if (typeof item === "number" || typeof item === "boolean") {
        return String(item);
      }
      let str = String(item).replace(/"/g, '""');
      // Prevent CSV formula injection (OWASP) on string values:
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str}"`;
    })
    .join(",");
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ type: string }> }
) {
  await requireAdmin();
  const { type } = await params;
  const searchParams = request.nextUrl.searchParams;
  const seasonId = searchParams.get("seasonId") || undefined;
  const now = new Date();

  // Every branch below sets both, or returns early for an unknown type.
  let filename: string;
  let csvContent: string;

  if (type === "contributors") {
    filename = `contributors-${new Date().toISOString().split("T")[0]}.csv`;
    const users = await prisma.user.findMany({
      include: {
        profile: true,
        registrations: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const headers = [
      "User ID",
      "Name",
      "Email",
      "GitHub Login",
      "College",
      "Graduation Year",
      "Phone",
      "Discord",
      "Roles",
      "Is Admin",
      "Is Banned",
      "Ban Reason",
      "Registered At",
    ];
    const rows = users.map((u) => [
      u.id,
      u.name,
      u.email,
      u.githubLogin,
      u.profile?.college,
      u.profile?.graduationYear,
      u.profile?.phone,
      u.profile?.discord,
      u.registrations.map((r) => `${r.role}(${r.status})`).join("; "),
      u.isAdmin,
      !!u.bannedAt,
      u.banReason,
      u.createdAt.toISOString(),
    ]);

    csvContent = [toCsvRow(headers), ...rows.map(toCsvRow)].join("\n");
  } else if (type === "prs") {
    filename = `prs-${new Date().toISOString().split("T")[0]}.csv`;
    const scoreEvents = await prisma.scoreEvent.findMany({
      where: {
        seasonId,
      },
      include: {
        user: { select: { name: true, githubLogin: true, email: true } },
        season: { select: { name: true } },
        pullRequest: { select: { number: true, title: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const headers = [
      "Event ID",
      "User Name",
      "User Email",
      "GitHub Login",
      "PR Number",
      "PR Title",
      "Points",
      "Kind",
      "Rule Key",
      "Description",
      "Season",
      "Created At",
    ];
    const rows = scoreEvents.map((s) => [
      s.id,
      s.user.name,
      s.user.email,
      s.user.githubLogin,
      s.pullRequest?.number ?? "",
      s.pullRequest?.title ?? "",
      s.points,
      s.kind,
      s.ruleKey,
      s.description,
      s.season.name,
      s.createdAt.toISOString(),
    ]);

    csvContent = [toCsvRow(headers), ...rows.map(toCsvRow)].join("\n");
  } else if (type === "leaderboard") {
    if (!seasonId) return new NextResponse("seasonId is required", { status: 400 });
    const season = await prisma.season.findUnique({
      where: { id: seasonId },
      select: {
        id: true,
        codingEndsAt: true,
        leaderboardAutoFreeze: true,
        leaderboardFrozenAt: true,
        freezeSnapshotId: true,
        finalizedAt: true,
        finalSnapshotId: true,
      },
    });
    if (!season) return new NextResponse("Season not found", { status: 404 });

    filename = `leaderboard-${new Date().toISOString().split("T")[0]}.csv`;

    const board = await readBoard(season, { family: "overall" }, 0, 100_000, now);
    const candidateIds = board.rows.map((r) => r.id);
    const [users, eventCounts] = await Promise.all([
      prisma.user.findMany({
        where: { id: { in: candidateIds }, bannedAt: null },
        include: { profile: true },
      }),
      prisma.scoreEvent.groupBy({
        by: ["userId"],
        where: { seasonId, userId: { in: candidateIds }, effectiveAt: { lte: now } },
        _count: { id: true },
      }),
    ]);
    const userMap = new Map(users.map((u) => [u.id, u]));
    const countMap = new Map(eventCounts.map((c) => [c.userId, c._count.id]));
    const rankedRows = board.rows.filter((r) => userMap.has(r.id));

    const headers = [
      "Rank",
      "User ID",
      "Name",
      "Email",
      "GitHub Login",
      "College",
      "Graduation Year",
      "Total Score",
      "Score Events Count",
    ];

    const rows = rankedRows.map((r, index) => {
      const u = userMap.get(r.id)!;
      return [
        index + 1,
        r.id,
        u.name,
        u.email,
        u.githubLogin,
        u.profile?.college,
        u.profile?.graduationYear,
        r.points,
        countMap.get(r.id) ?? 0,
      ];
    });

    csvContent = [toCsvRow(headers), ...rows.map(toCsvRow)].join("\n");
  } else if (type === "certificates") {
    if (!seasonId) return new NextResponse("seasonId is required", { status: 400 });
    filename = `certificates-${new Date().toISOString().split("T")[0]}.csv`;

    // Users with approved registrations and active standing
    const approvedRegistrations = await prisma.registration.findMany({
      where: { status: "APPROVED" },
      include: {
        user: {
          include: {
            profile: true,
            scoreEvents: { where: { seasonId, effectiveAt: { lte: now } } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const headers = [
      "Registration ID",
      "Name",
      "Email",
      "GitHub Login",
      "Role",
      "College",
      "Graduation Year",
      "Total Score",
      "Is Eligible",
    ];

    const rows = approvedRegistrations.map((reg) => {
      const totalScore = reg.user.scoreEvents.reduce((acc: number, s: { points: number }) => acc + s.points, 0);
      const isEligible = !reg.user.bannedAt && (reg.role !== "CONTRIBUTOR" || totalScore > 0);
      return [
        reg.id,
        reg.user.name,
        reg.user.email,
        reg.user.githubLogin,
        reg.role,
        reg.user.profile?.college,
        reg.user.profile?.graduationYear,
        totalScore,
        isEligible ? "YES" : "NO",
      ];
    });

    csvContent = [toCsvRow(headers), ...rows.map(toCsvRow)].join("\n");
  } else {
    return new NextResponse("Invalid export type", { status: 400 });
  }

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
